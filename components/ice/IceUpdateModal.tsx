import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Download, RefreshCw, X } from 'lucide-react-native';
import { ICE_COLORS } from '@/constants/IceTheme';
import { iceRemoteService } from '@/services/iceRemote';
import {
  CURRENT_APP_VERSION,
  downloadAndInstallApk,
  launchApkInstaller,
  ReleaseInfo,
} from '@/services/iceUpdate';
import { TVPressable as Pressable } from './TVPressable';

interface IceUpdateModalProps {
  visible: boolean;
  release: ReleaseInfo | null;
  autoStart?: boolean;
  onClose: () => void;
}

export function IceUpdateModal({ visible, release, autoStart = false, onClose }: IceUpdateModalProps) {
  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [downloadedUri, setDownloadedUri] = useState('');
  const [error, setError] = useState('');
  const [focusedKey, setFocusedKey] = useState<string | null>(null);
  const autoTriggeredRef = useRef<string>('');

  const handleUpdate = useCallback(async () => {
    if (!release) return;
    if (downloadedUri) {
      launchApkInstaller(downloadedUri).catch((e: any) =>
        setError(String(e?.message || e)),
      );
      return;
    }
    setDownloading(true);
    setError('');
    setProgress(0);
    iceRemoteService.updateOtaState({
      downloading: true,
      progress: 0,
      error: '',
      message: `正在自动下载 v${release.version}…`,
    });
    try {
      const uri = await downloadAndInstallApk(release.downloadUrls, (pct) => {
        setProgress(pct);
        iceRemoteService.updateOtaState({ progress: pct });
      });
      setDownloadedUri(uri);
      iceRemoteService.updateOtaState({
        downloading: false,
        progress: 100,
        message: '下载完成，请在电视上确认安装',
      });
    } catch (e: any) {
      const msg = String(e?.message || e);
      setError(msg);
      iceRemoteService.updateOtaState({
        downloading: false,
        error: msg,
      });
    } finally {
      setDownloading(false);
    }
  }, [release, downloadedUri]);

  useEffect(() => {
    if (!visible || !release || !autoStart) return;
    if (autoTriggeredRef.current === release.version) return;
    autoTriggeredRef.current = release.version;
    handleUpdate();
  }, [visible, release, autoStart, handleUpdate]);

  if (!release) return null;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.panel}>
          <View style={styles.head}>
            <View style={styles.iconBox}>
              <Download size={18} color={ICE_COLORS.brand[300]} />
            </View>
            <View style={styles.headText}>
              <Text style={styles.title}>发现新版本 v{release.version}</Text>
              <Text style={styles.sub}>当前版本 v{CURRENT_APP_VERSION}</Text>
            </View>
            {!downloading && (
              <Pressable
                onPress={onClose}
                onFocus={() => setFocusedKey('close')}
                onBlur={() => setFocusedKey(null)}
                style={[styles.closeBtn, focusedKey === 'close' && styles.focusBrand]}
              >
                <X size={16} color={ICE_COLORS.gray[200]} />
              </Pressable>
            )}
          </View>

          <ScrollView style={styles.notesBox} showsVerticalScrollIndicator={false}>
            <Text style={styles.notesText}>
              {release.notes || '包含体验优化与问题修复，建议立即升级。'}
            </Text>
          </ScrollView>

          {downloading && (
            <View style={styles.progressWrap}>
              <View style={styles.progressRow}>
                <ActivityIndicator size="small" color={ICE_COLORS.brand[400]} />
                <Text style={styles.progressText}>正在下载安装包… {progress}%</Text>
              </View>
              <View style={styles.progressTrack}>
                <View style={[styles.progressFill, { width: `${progress}%` }]} />
              </View>
            </View>
          )}

          {!!error && <Text style={styles.errorText}>{error}</Text>}

          <View style={styles.actions}>
            <Pressable
              disabled={downloading}
              onPress={handleUpdate}
              onFocus={() => setFocusedKey('install')}
              onBlur={() => setFocusedKey(null)}
              hasTVPreferredFocus
              style={[
                styles.primaryBtn,
                downloading && styles.btnDisabled,
                focusedKey === 'install' && styles.focusWhite,
              ]}
            >
              <RefreshCw size={15} color={ICE_COLORS.white} />
              <Text style={styles.primaryText}>
                {downloading
                  ? `下载中 ${progress}%`
                  : downloadedUri
                    ? '立即安装'
                    : '立即下载更新'}
              </Text>
            </Pressable>

            {!downloading && (
              <Pressable
                onPress={onClose}
                onFocus={() => setFocusedKey('later')}
                onBlur={() => setFocusedKey(null)}
                style={[styles.secondaryBtn, focusedKey === 'later' && styles.focusBrand]}
              >
                <Text style={styles.secondaryText}>稍后再说</Text>
              </Pressable>
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.74)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  panel: {
    width: '100%',
    maxWidth: 460,
    borderRadius: 18,
    backgroundColor: ICE_COLORS.gray[900],
    borderWidth: 1,
    borderColor: ICE_COLORS.borderMedium,
    padding: 22,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 14,
  },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: ICE_COLORS.brandTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headText: {
    flex: 1,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: ICE_COLORS.white,
  },
  sub: {
    marginTop: 2,
    fontSize: 12,
    color: ICE_COLORS.gray[400],
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 999,
    backgroundColor: ICE_COLORS.glass07,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  notesBox: {
    maxHeight: 140,
    borderRadius: 12,
    backgroundColor: ICE_COLORS.glass06,
    padding: 12,
    marginBottom: 16,
  },
  notesText: {
    fontSize: 13,
    lineHeight: 20,
    color: ICE_COLORS.gray[200],
  },
  progressWrap: {
    marginBottom: 14,
    gap: 8,
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  progressText: {
    fontSize: 13,
    color: ICE_COLORS.brand[300],
    fontWeight: '600',
  },
  progressTrack: {
    height: 6,
    borderRadius: 999,
    backgroundColor: ICE_COLORS.glass10,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: ICE_COLORS.brand[500],
  },
  errorText: {
    fontSize: 12,
    color: ICE_COLORS.rose400,
    marginBottom: 12,
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
  },
  primaryBtn: {
    flex: 1,
    height: 42,
    borderRadius: 999,
    backgroundColor: ICE_COLORS.brand[500],
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  btnDisabled: {
    opacity: 0.7,
  },
  primaryText: {
    fontSize: 14,
    fontWeight: '700',
    color: ICE_COLORS.white,
  },
  secondaryBtn: {
    height: 42,
    paddingHorizontal: 18,
    borderRadius: 999,
    backgroundColor: ICE_COLORS.glass10,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  secondaryText: {
    fontSize: 14,
    color: ICE_COLORS.gray[200],
  },
  focusBrand: {
    borderColor: ICE_COLORS.brand[400],
  },
  focusWhite: {
    borderColor: ICE_COLORS.white,
  },
});
