import TcpSocket from 'react-native-tcp-socket';
import NetInfo from '@react-native-community/netinfo';
import Logger from '@/utils/Logger';

const logger = Logger.withTag('TCPHttpServer');

const PORT = 12346;

interface HttpRequest {
  method: string;
  url: string;
  headers: { [key: string]: string };
  body: string;
}

interface HttpResponse {
  statusCode: number;
  headers: { [key: string]: string };
  body: string;
}

type RequestHandler = (request: HttpRequest) => HttpResponse | Promise<HttpResponse>;

// Pure-JS UTF-8 byte length (Hermes on RN 0.74 does not provide TextEncoder!)
function utf8ByteLength(str: string): number {
  let bytes = 0;
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    if (code <= 0x7f) {
      bytes += 1;
    } else if (code <= 0x7ff) {
      bytes += 2;
    } else if (code >= 0xd800 && code <= 0xdbff) {
      bytes += 4;
      i++; // surrogate pair
    } else {
      bytes += 3;
    }
  }
  return bytes;
}

class TCPHttpServer {
  private server: TcpSocket.Server | null = null;
  private isRunning = false;
  private requestHandler: RequestHandler | null = null;
  private restartTimer: ReturnType<typeof setTimeout> | null = null;
  private netUnsub: (() => void) | null = null;

  private parseHttpRequest(data: string): HttpRequest | null {
    try {
      const sepIndex = data.indexOf('\r\n\r\n');
      if (sepIndex < 0) return null;

      const headerPart = data.slice(0, sepIndex);
      const body = data.slice(sepIndex + 4);
      const lines = headerPart.split('\r\n');
      const requestLine = lines[0].split(' ');

      if (requestLine.length < 2) return null;

      const method = requestLine[0].toUpperCase();
      const url = requestLine[1];
      const headers: { [key: string]: string } = {};

      for (let i = 1; i < lines.length; i++) {
        const line = lines[i];
        const colonIndex = line.indexOf(':');
        if (colonIndex > 0) {
          const key = line.substring(0, colonIndex).trim().toLowerCase();
          const value = line.substring(colonIndex + 1).trim();
          headers[key] = value;
        }
      }

      return { method, url, headers, body };
    } catch (error) {
      logger.info('[TCPHttpServer] Error parsing HTTP request:', error);
      return null;
    }
  }

  private formatHttpResponse(response: HttpResponse): string {
    const statusTexts: { [key: number]: string } = {
      200: 'OK',
      204: 'No Content',
      400: 'Bad Request',
      404: 'Not Found',
      500: 'Internal Server Error',
    };

    const statusText = statusTexts[response.statusCode] || 'OK';
    const body = response.body || '';
    const headers: Record<string, string> = {
      'Content-Length': String(utf8ByteLength(body)),
      Connection: 'close',
      ...response.headers,
    };

    let httpResponse = `HTTP/1.1 ${response.statusCode} ${statusText}\r\n`;
    for (const [key, value] of Object.entries(headers)) {
      httpResponse += `${key}: ${value}\r\n`;
    }
    httpResponse += '\r\n';
    httpResponse += body;
    return httpResponse;
  }

  public setRequestHandler(handler: RequestHandler) {
    this.requestHandler = handler;
  }

  public async start(): Promise<string> {
    const netState = await NetInfo.fetch();
    let ipAddress: string | null = (netState.details as any)?.ipAddress ?? null;

    if (!ipAddress) {
      throw new Error('无法获取设备局域网 IP，请确认电视已连接 Wi-Fi 或网线。');
    }

    if (this.isRunning) {
      return `http://${ipAddress}:${PORT}`;
    }

    return new Promise((resolve, reject) => {
      try {
        this.server = TcpSocket.createServer((socket: TcpSocket.Socket) => {
          let requestData = '';
          let handled = false;
          let closed = false;

          const cleanupSocket = () => {
            if (closed) return;
            closed = true;
            clearTimeout(idleTimer);
            try {
              socket.destroy();
            } catch {
              // ignore
            }
          };

          // Prevent zombie half-open sockets from piling up over long TV sessions
          const idleTimer = setTimeout(cleanupSocket, 5000);

          const sendAndClose = (res: HttpResponse) => {
            try {
              const payload = this.formatHttpResponse(res);
              socket.write(payload, undefined, () => {
                setTimeout(() => {
                  try {
                    socket.end();
                  } catch {
                    // ignore
                  }
                  setTimeout(cleanupSocket, 80);
                }, 40);
              });
            } catch {
              cleanupSocket();
            }
          };

          socket.on('data', async (data: string | Buffer) => {
            if (handled) return;
            requestData += typeof data === 'string' ? data : data.toString('utf8');

            const sepIdx = requestData.indexOf('\r\n\r\n');
            if (sepIdx < 0) return;

            const request = this.parseHttpRequest(requestData);
            if (!request) {
              handled = true;
              sendAndClose({
                statusCode: 400,
                headers: { 'Content-Type': 'text/plain' },
                body: 'Bad Request',
              });
              return;
            }

            // Wait for full POST body if Content-Length specifies more bytes
            const expectedLen = parseInt(request.headers['content-length'] || '0', 10) || 0;
            if (expectedLen > 0 && utf8ByteLength(request.body) < expectedLen) {
              return;
            }

            handled = true;
            try {
              if (request.method === 'OPTIONS') {
                sendAndClose({
                  statusCode: 204,
                  headers: {},
                  body: '',
                });
              } else if (this.requestHandler) {
                const response = await this.requestHandler(request);
                sendAndClose(response);
              } else {
                sendAndClose({
                  statusCode: 404,
                  headers: { 'Content-Type': 'text/plain' },
                  body: 'Not Found',
                });
              }
            } catch (error) {
              logger.info('[TCPHttpServer] Error handling request:', error);
              sendAndClose({
                statusCode: 500,
                headers: { 'Content-Type': 'text/plain' },
                body: 'Internal Server Error',
              });
            }
          });

          socket.on('error', () => {
            cleanupSocket();
          });
          socket.on('close', () => {
            clearTimeout(idleTimer);
            closed = true;
          });
        });

        this.server.listen({ port: PORT, host: '0.0.0.0' }, () => {
          this.isRunning = true;
          this.watchNetworkRecovery();
          resolve(`http://${ipAddress}:${PORT}`);
        });

        this.server.on('error', (error: Error) => {
          logger.info('[TCPHttpServer] Server error:', error);
          this.isRunning = false;
          this.scheduleRestart();
          reject(error);
        });

        this.server.on('close', () => {
          this.isRunning = false;
          this.scheduleRestart();
        });
      } catch (error) {
        reject(error);
      }
    });
  }

  private scheduleRestart() {
    if (this.restartTimer) return;
    this.restartTimer = setTimeout(() => {
      this.restartTimer = null;
      if (!this.isRunning) {
        this.start().catch(() => {});
      }
    }, 2500);
  }

  private watchNetworkRecovery() {
    if (this.netUnsub) return;
    this.netUnsub = NetInfo.addEventListener((state) => {
      const ip = (state.details as any)?.ipAddress;
      if (state.isConnected && ip && !this.isRunning) {
        this.start().catch(() => {});
      }
    });
  }

  public stop() {
    if (this.restartTimer) {
      clearTimeout(this.restartTimer);
      this.restartTimer = null;
    }
    if (this.netUnsub) {
      this.netUnsub();
      this.netUnsub = null;
    }
    if (this.server && this.isRunning) {
      this.server.close();
      this.server = null;
      this.isRunning = false;
    }
  }

  public getIsRunning(): boolean {
    return this.isRunning;
  }
}

export default TCPHttpServer;
