import TCPHttpServer from './tcpHttpServer';

export type RemoteAction =
  | { type: 'search'; query: string }
  | { type: 'nav'; route: '/' | '/live' | '/search' | '/me' | '/settings' }
  | { type: 'player'; cmd: 'togglePlay' | 'seekBack' | 'seekForward' | 'prevEp' | 'nextEp' | 'fullscreen' };

type ActionListener = (action: RemoteAction) => void;

const getIceRemoteHTML = () => `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no" />
  <title>IceTV 手机遥控器</title>
  <style>
    * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
    body {
      margin: 0; padding: 20px 16px 36px;
      background: #0d0e11; color: #eceef1;
      font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif;
    }
    .wrap { max-width: 440px; margin: 0 auto; display: flex; flex-direction: column; gap: 16px; }
    .head { display: flex; align-items: center; gap: 10px; }
    .logo {
      width: 32px; height: 32px; border-radius: 8px; background: #3d8dc6;
      display: flex; align-items: center; justify-content: center; font-weight: 700; font-size: 14px;
    }
    .title { font-size: 18px; font-weight: 700; }
    .sub { font-size: 12px; color: #8c929c; margin-left: auto; }
    .card {
      background: #181a1f; border: 1px solid rgba(255,255,255,0.06);
      border-radius: 16px; padding: 14px; display: flex; flex-direction: column; gap: 10px;
    }
    .label { font-size: 12px; color: #8c929c; font-weight: 600; }
    .search-row { display: flex; gap: 8px; }
    input {
      flex: 1; height: 42px; border-radius: 999px; border: 1px solid rgba(255,255,255,0.1);
      background: rgba(255,255,255,0.07); color: #fff; padding: 0 16px; font-size: 15px; outline: none;
    }
    input:focus { border-color: #5fa8d8; background: rgba(255,255,255,0.11); }
    button {
      border: none; border-radius: 12px; background: rgba(255,255,255,0.07);
      color: #eceef1; font-size: 14px; font-weight: 600; padding: 12px 10px; cursor: pointer;
    }
    button:active { opacity: 0.75; transform: scale(0.97); }
    .btn-primary { background: #3d8dc6; color: #fff; border-radius: 999px; padding: 0 20px; height: 42px; }
    .grid3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
    .grid5 { display: grid; grid-template-columns: repeat(5, 1fr); gap: 6px; }
    .grid5 button { font-size: 12px; padding: 10px 4px; }
    .toast {
      position: fixed; bottom: 20px; left: 50%; transform: translateX(-50%);
      background: #3d8dc6; color: #fff; padding: 8px 16px; border-radius: 999px;
      font-size: 13px; opacity: 0; transition: opacity .2s; pointer-events: none;
    }
    .toast.show { opacity: 1; }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="head">
      <div class="logo">▶</div>
      <div class="title">IceTV 遥控器</div>
      <div class="sub" id="status">已连接</div>
    </div>

    <div class="card">
      <div class="label">搜索影片（直接推送到电视）</div>
      <form class="search-row" onsubmit="event.preventDefault(); sendSearch();">
        <input id="q" placeholder="输入片名、演员或关键词..." autocomplete="off" />
        <button type="submit" class="btn-primary">搜索</button>
      </form>
    </div>

    <div class="card">
      <div class="label">播放控制</div>
      <div class="grid3">
        <button onclick="sendPlayer('seekBack')">⏪ -15秒</button>
        <button style="background:#3d8dc6;color:#fff" onclick="sendPlayer('togglePlay')">⏯ 播放/暂停</button>
        <button onclick="sendPlayer('seekForward')">⏩ +15秒</button>
        <button onclick="sendPlayer('prevEp')">⏮ 上一集</button>
        <button onclick="sendPlayer('fullscreen')">⛶ 全屏切换</button>
        <button onclick="sendPlayer('nextEp')">⏭ 下一集</button>
      </div>
    </div>

    <div class="card">
      <div class="label">快捷跳转</div>
      <div class="grid5">
        <button onclick="sendNav('/')">首页</button>
        <button onclick="sendNav('/live')">直播</button>
        <button onclick="sendNav('/search')">搜索</button>
        <button onclick="sendNav('/me')">我的</button>
        <button onclick="sendNav('/settings')">设置</button>
      </div>
    </div>
  </div>
  <div class="toast" id="toast">已发送</div>
  <script>
    function showToast(t) {
      var el = document.getElementById('toast');
      el.textContent = t;
      el.classList.add('show');
      clearTimeout(window._tt);
      window._tt = setTimeout(function(){ el.classList.remove('show'); }, 1400);
    }
    function post(payload, label) {
      fetch('/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      }).then(function() { showToast(label || '已发送'); })
        .catch(function() { showToast('发送失败，请检查 Wi-Fi'); });
    }
    function sendSearch() {
      var inp = document.getElementById('q');
      var val = (inp.value || '').trim();
      if (!val) return;
      post({ type: 'search', query: val }, '已搜索：' + val);
      inp.value = '';
    }
    function sendPlayer(cmd) { post({ type: 'player', cmd: cmd }, '已执行'); }
    function sendNav(route) { post({ type: 'nav', route: route }, '已切换页面'); }
  </script>
</body>
</html>`;

class IceRemoteService {
  private server = new TCPHttpServer();
  private listeners = new Set<ActionListener>();
  private serverUrl = '';

  constructor() {
    this.server.setRequestHandler((req) => {
      if (req.method === 'GET' && (req.url === '/' || req.url.startsWith('/?'))) {
        return {
          statusCode: 200,
          headers: { 'Content-Type': 'text/html; charset=utf-8' },
          body: getIceRemoteHTML(),
        };
      }
      if (req.method === 'POST' && req.url === '/action') {
        try {
          const action = JSON.parse(req.body || '{}') as RemoteAction;
          if (action && action.type) {
            this.listeners.forEach((fn) => fn(action));
          }
          return {
            statusCode: 200,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ok: true }),
          };
        } catch {
          return {
            statusCode: 400,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ error: 'Invalid JSON' }),
          };
        }
      }
      return {
        statusCode: 404,
        headers: { 'Content-Type': 'text/plain' },
        body: 'Not Found',
      };
    });
  }

  subscribe(fn: ActionListener): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  async ensureStarted(): Promise<string> {
    if (this.server.getIsRunning() && this.serverUrl) {
      return this.serverUrl;
    }
    this.serverUrl = await this.server.start();
    return this.serverUrl;
  }

  getUrl(): string {
    return this.serverUrl;
  }
}

export const iceRemoteService = new IceRemoteService();
