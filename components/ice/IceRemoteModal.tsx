import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, StyleSheet, Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { Smartphone, X } from 'lucide-react-native';
import { ICE_COLORS } from '@/constants/IceTheme';
import { iceRemoteService } from '@/services/iceRemote';
import { TVPressable as Pressable } from './TVPressable';

interface IceRemoteModalProps {
  visible: boolean;
  onClose: () => void;
}

export function IceRemoteModal({ visible, onClose }: IceRemoteModalProps) {
  const [url, setUrl] = useState(iceRemoteService.getUrl());
  const [error, setError] = useState('');
  const [focusedClose, setFocusedClose] = useState(false);

  useEffect(() => {
    if (!visible) return;
    let alive = true;
    setError('');
    iceRemoteService
      .ensureStarted()
      .then((u) => {
        if (alive) setUrl(u);
      })
      .catch((e: any) => {
        if (alive) setError(String(e?.message || e));
      });
    return () => {
      alive = false;
    };
  }, [visible]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.panel}>
          <View style={styles.head}>
            <View style={styles.iconBox}>
              <Smartphone size={18} color={ICE_COLORS.brand[300]} />
            </View>
            <Text style={styles.title}>手机扫码遥控 / 搜片</Text>
            <Pressable
              onPress={onClose}
              onFocus={() => setFocusedClose(true)}
              onBlur={() => setFocusedClose(false)}
              hasTVPreferredFocus
              style={[styles.closeBtn, focusedClose && styles.closeBtnFocused]}
            >
              <X size={18} color={ICE_COLORS.gray[200]} />
            </Pressable>
          </View>

          <View style={styles.qrBox}>
            {url ? (
              <QRCode value={url} size={188} backgroundColor="#ffffff" color="#0d0e11" />
            ) : error ? (
              <Text style={styles.errText}>启动遥控服务失败：{error}</Text>
            ) : (
              <ActivityIndicator size="large" color={ICE_COLORS.brand[400]} />
            )}
          </View>

          <Text style={styles.desc}>
            手机与电视连接同一 Wi-Fi，用手机浏览器或微信扫上方二维码即可直接打字搜片、控制播放与切页（无需安装 App）。
          </Text>
          {!!url && <Text style={styles.urlText}>{url}</Text>}
          {url.includes('10.0.2.') && (
            <Text style={styles.natHint}>
              提示：当前检测到模拟器内网地址（10.0.2.x），实机电视连同一 Wi-Fi 后即可直接扫码连接；模拟器需在网络设置里开启「桥接模式」。
            </Text>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  panel: {
    width: '100%',
    maxWidth: 420,
    borderRadius: 18,
    backgroundColor: ICE_COLORS.gray[900],
    borderWidth: 1,
    borderColor: ICE_COLORS.borderMedium,
    padding: 22,
    alignItems: 'center',
  },
  head: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 18,
  },
  iconBox: {
    width: 34,
    height: 34,
    borderRadius: 9,
    backgroundColor: ICE_COLORS.brandTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    flex: 1,
    fontSize: 17,
    fontWeight: '700',
    color: ICE_COLORS.white,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 999,
    backgroundColor: ICE_COLORS.glass07,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  closeBtnFocused: {
    borderColor: ICE_COLORS.brand[400],
    backgroundColor: ICE_COLORS.glass15,
  },
  qrBox: {
    width: 212,
    height: 212,
    borderRadius: 14,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  desc: {
    fontSize: 13,
    lineHeight: 20,
    color: ICE_COLORS.gray[300],
    textAlign: 'center',
  },
  urlText: {
    marginTop: 10,
    fontSize: 13,
    fontWeight: '600',
    color: ICE_COLORS.brand[300],
  },
  natHint: {
    marginTop: 8,
    fontSize: 11,
    lineHeight: 16,
    color: ICE_COLORS.amber300,
    textAlign: 'center',
  },
  errText: {
    fontSize: 12,
    color: ICE_COLORS.rose400,
    textAlign: 'center',
    padding: 12,
  },
});
