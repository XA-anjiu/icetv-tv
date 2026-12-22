import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { TVPressable as Pressable } from '@/components/ice/TVPressable';
import { Database, Download, Globe, LogOut, ShieldCheck, User } from 'lucide-react-native';
import { ICE_COLORS } from '@/constants/IceTheme';
import { IceTopNav } from '@/components/ice/IceTopNav';
import { IceUpdateModal } from '@/components/ice/IceUpdateModal';
import {
  checkLatestRelease,
  CURRENT_APP_VERSION,
  GITHUB_REPO,
  ReleaseInfo,
} from '@/services/iceUpdate';
import { DEFAULT_ICETV_BASE_URL, LOCAL_SOURCES } from '@/services/sources';
import { useIceStore } from '@/stores/iceStore';

export default function SettingsScreen() {
  const auth = useIceStore((s) => s.auth);
  const disabledSources = useIceStore((s) => s.disabledSources);
  const login = useIceStore((s) => s.login);
  const logout = useIceStore((s) => s.logout);
  const toggleSource = useIceStore((s) => s.toggleSource);
  const setAllSourcesEnabled = useIceStore((s) => s.setAllSourcesEnabled);

  const [baseUrl, setBaseUrl] = useState(auth.baseUrl || DEFAULT_ICETV_BASE_URL);
  const [username, setUsername] = useState(auth.username || '');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [isErr, setIsErr] = useState(false);
  const [focusedKey, setFocusedKey] = useState<string | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateMsg, setUpdateMsg] = useState('');
  const [releaseInfo, setReleaseInfo] = useState<ReleaseInfo | null>(null);
  const [updateModalOpen, setUpdateModalOpen] = useState(false);
  const [showAccountForm, setShowAccountForm] = useState(!auth.loggedIn);

  const handleCheckUpdate = async () => {
    setCheckingUpdate(true);
    setUpdateMsg('');
    try {
      const info = await checkLatestRelease();
      if (info.hasUpdate) {
        setReleaseInfo(info);
        setUpdateModalOpen(true);
      } else {
        setUpdateMsg(`当前 v${CURRENT_APP_VERSION} 已是最新版本`);
      }
    } catch (e: any) {
      setUpdateMsg(`检查失败：${String(e?.message || e)}`);
    } finally {
      setCheckingUpdate(false);
    }
  };

  const enabledCount = useMemo(
    () => LOCAL_SOURCES.filter((s) => !disabledSources[s.key]).length,
    [disabledSources],
  );

  const handleLogin = async () => {
    if (!username.trim() || !password) {
      setIsErr(true);
      setMsg('请填写账号和密码');
      return;
    }
    setBusy(true);
    setMsg('');
    setIsErr(false);
    try {
      await login(username.trim(), password, baseUrl.trim() || DEFAULT_ICETV_BASE_URL);
      setPassword('');
      setShowAccountForm(false);
      setMsg('登录成功，已启用豆瓣推荐与 IceTV 搜索');
    } catch (e: any) {
      setIsErr(true);
      setMsg(String(e?.message || e));
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    setShowAccountForm(true);
    setIsErr(false);
    setMsg('已退出登录');
  };

  return (
    <View style={styles.screen}>
      <IceTopNav activeKey="settings" />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.pageTitle}>设置</Text>

        {/* IceTV Account Group */}
        <Text style={styles.groupLabel}>IceTV 账号</Text>
        <View style={styles.groupCard}>
          <View style={styles.row}>
            <View style={styles.rowIcon}>
              <ShieldCheck size={16} color={auth.loggedIn ? ICE_COLORS.emerald400 : ICE_COLORS.gray[400]} />
            </View>
            <View style={styles.rowBody}>
              <Text style={styles.rowTitle}>登录状态</Text>
              <Text style={styles.rowSub}>
                {auth.loggedIn ? `已登录：${auth.username}（${auth.baseUrl}）` : '未登录（本地 22 源仍可免登录使用）'}
              </Text>
            </View>
            {auth.loggedIn && (
              <View style={styles.batchBtns}>
                <Pressable
                  onPress={() => setShowAccountForm((v) => !v)}
                  onFocus={() => setFocusedKey('toggleForm')}
                  onBlur={() => setFocusedKey(null)}
                  style={[styles.smallBtn, focusedKey === 'toggleForm' && styles.focusRing]}
                >
                  <Text style={styles.smallBtnText}>
                    {showAccountForm ? '收起表单' : '切换账号'}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={handleLogout}
                  onFocus={() => setFocusedKey('logout')}
                  onBlur={() => setFocusedKey(null)}
                  style={[styles.logoutBtn, focusedKey === 'logout' && styles.focusRing]}
                >
                  <LogOut size={14} color={ICE_COLORS.rose400} />
                  <Text style={styles.logoutText}>退出</Text>
                </Pressable>
              </View>
            )}
          </View>

          {showAccountForm && (
            <>
              <View style={styles.divider} />

              <View style={styles.formBlock}>
            <View style={styles.inputRow}>
              <View style={styles.rowIcon}>
                <Globe size={16} color={ICE_COLORS.gray[300]} />
              </View>
              <TextInput
                style={[styles.input, focusedKey === 'baseUrl' && styles.inputFocused]}
                value={baseUrl}
                onChangeText={setBaseUrl}
                placeholder="https://myicetv.com"
                placeholderTextColor={ICE_COLORS.gray[500]}
                autoCapitalize="none"
                onFocus={() => setFocusedKey('baseUrl')}
                onBlur={() => setFocusedKey(null)}
              />
            </View>

            <View style={styles.inputRow}>
              <View style={styles.rowIcon}>
                <User size={16} color={ICE_COLORS.gray[300]} />
              </View>
              <TextInput
                style={[styles.input, focusedKey === 'username' && styles.inputFocused]}
                value={username}
                onChangeText={setUsername}
                placeholder="用户名（例如 xa-anjiu）"
                placeholderTextColor={ICE_COLORS.gray[500]}
                autoCapitalize="none"
                onFocus={() => setFocusedKey('username')}
                onBlur={() => setFocusedKey(null)}
              />
            </View>

            <View style={styles.inputRow}>
              <View style={styles.rowIcon}>
                <ShieldCheck size={16} color={ICE_COLORS.gray[300]} />
              </View>
              <TextInput
                style={[styles.input, focusedKey === 'password' && styles.inputFocused]}
                value={password}
                onChangeText={setPassword}
                placeholder="密码（仅保存在本机用于自动续登）"
                placeholderTextColor={ICE_COLORS.gray[500]}
                secureTextEntry
                returnKeyType="done"
                onSubmitEditing={handleLogin}
                onFocus={() => setFocusedKey('password')}
                onBlur={() => setFocusedKey(null)}
              />
            </View>

            <View style={styles.submitRow}>
              <Pressable
                disabled={busy}
                onPress={handleLogin}
                onFocus={() => setFocusedKey('loginBtn')}
                onBlur={() => setFocusedKey(null)}
                style={[styles.loginBtn, focusedKey === 'loginBtn' && styles.loginBtnFocused]}
              >
                {busy ? (
                  <ActivityIndicator size="small" color={ICE_COLORS.white} />
                ) : (
                  <Text style={styles.loginBtnText}>{auth.loggedIn ? '重新登录' : '登录 IceTV'}</Text>
                )}
              </Pressable>
              {!!msg && (
                <Text style={[styles.msgText, isErr ? styles.msgErr : styles.msgOk]}>{msg}</Text>
              )}
            </View>
          </View>
            </>
          )}
        </View>

        {/* App Update Group */}
        <Text style={styles.groupLabel}>应用更新（GitHub Release 自动拉取）</Text>
        <View style={styles.groupCard}>
          <Pressable
            disabled={checkingUpdate}
            onPress={handleCheckUpdate}
            onFocus={() => setFocusedKey('checkUpdate')}
            onBlur={() => setFocusedKey(null)}
            style={[styles.row, focusedKey === 'checkUpdate' && styles.rowFocused]}
          >
            <View style={styles.rowIcon}>
              <Download size={16} color={ICE_COLORS.brand[300]} />
            </View>
            <View style={styles.rowBody}>
              <Text style={styles.rowTitle}>检查新版本（当前 v{CURRENT_APP_VERSION}）</Text>
              <Text style={styles.rowSub}>
                {updateMsg || `仓库：${GITHUB_REPO}（发现新版自动下载并安装）`}
              </Text>
            </View>
            {checkingUpdate ? (
              <ActivityIndicator size="small" color={ICE_COLORS.brand[400]} />
            ) : (
              <View style={styles.checkBadge}>
                <Text style={styles.checkBadgeText}>检查更新</Text>
              </View>
            )}
          </Pressable>
        </View>

        {/* Local 22 CMS Sources Group */}
        <View style={styles.sourcesHead}>
          <Text style={styles.groupLabel}>
            本地 CMS 影视源（已启用 {enabledCount} / {LOCAL_SOURCES.length}）
          </Text>
          <View style={styles.batchBtns}>
            <Pressable
              onPress={() => setAllSourcesEnabled(true, LOCAL_SOURCES.map((s) => s.key))}
              onFocus={() => setFocusedKey('enableAll')}
              onBlur={() => setFocusedKey(null)}
              style={[styles.smallBtn, focusedKey === 'enableAll' && styles.focusRing]}
            >
              <Text style={styles.smallBtnText}>全部开启</Text>
            </Pressable>
            <Pressable
              onPress={() => setAllSourcesEnabled(false, LOCAL_SOURCES.map((s) => s.key))}
              onFocus={() => setFocusedKey('disableAll')}
              onBlur={() => setFocusedKey(null)}
              style={[styles.smallBtn, focusedKey === 'disableAll' && styles.focusRing]}
            >
              <Text style={styles.smallBtnText}>全部关闭</Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.groupCard}>
          {LOCAL_SOURCES.map((s, idx) => {
            const enabled = !disabledSources[s.key];
            const isHttp = s.api.startsWith('http://');
            const fk = `src-${s.key}`;
            return (
              <React.Fragment key={s.key}>
                {idx > 0 && <View style={styles.divider} />}
                <Pressable
                  onPress={() => toggleSource(s.key)}
                  onFocus={() => setFocusedKey(fk)}
                  onBlur={() => setFocusedKey(null)}
                  style={[styles.row, focusedKey === fk && styles.rowFocused]}
                >
                  <View style={styles.rowIcon}>
                    <Database size={15} color={enabled ? ICE_COLORS.brand[300] : ICE_COLORS.gray[500]} />
                  </View>
                  <View style={styles.rowBody}>
                    <View style={styles.sourceTitleRow}>
                      <Text style={styles.rowTitle}>{s.name}</Text>
                      <View style={[styles.protoBadge, isHttp && styles.protoBadgeHttp]}>
                        <Text style={[styles.protoText, isHttp && styles.protoTextHttp]}>
                          {isHttp ? 'HTTP' : 'HTTPS'}
                        </Text>
                      </View>
                    </View>
                    <Text style={styles.rowSub} numberOfLines={1}>
                      {s.host}
                    </Text>
                  </View>
                  <View pointerEvents="none" style={[styles.toggleTrack, enabled && styles.toggleTrackOn]}>
                    <View style={[styles.toggleThumb, enabled && styles.toggleThumbOn]} />
                  </View>
                </Pressable>
              </React.Fragment>
            );
          })}
        </View>
      </ScrollView>
      <IceUpdateModal
        visible={updateModalOpen}
        release={releaseInfo}
        onClose={() => setUpdateModalOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: ICE_COLORS.gray[950],
  },
  scroll: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 32,
    paddingTop: 22,
    paddingBottom: 56,
    maxWidth: 820,
    width: '100%',
    alignSelf: 'center',
  },
  pageTitle: {
    fontSize: 26,
    fontWeight: '700',
    color: ICE_COLORS.gray[50],
    marginBottom: 20,
  },
  groupLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: ICE_COLORS.gray[400],
    marginBottom: 10,
  },
  groupCard: {
    borderRadius: 16,
    backgroundColor: ICE_COLORS.gray[900],
    borderWidth: 1,
    borderColor: ICE_COLORS.borderSubtle,
    overflow: 'hidden',
    marginBottom: 28,
  },
  row: {
    minHeight: 56,
    paddingHorizontal: 16,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  rowFocused: {
    backgroundColor: ICE_COLORS.glass07,
  },
  rowIcon: {
    width: 34,
    height: 34,
    borderRadius: 8,
    backgroundColor: ICE_COLORS.glass07,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowBody: {
    flex: 1,
  },
  rowTitle: {
    fontSize: 15,
    fontWeight: '500',
    color: ICE_COLORS.gray[100],
  },
  rowSub: {
    marginTop: 2,
    fontSize: 12,
    color: ICE_COLORS.gray[500],
  },
  divider: {
    height: 1,
    backgroundColor: ICE_COLORS.borderSubtle,
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(244, 63, 94, 0.12)',
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  logoutText: {
    fontSize: 13,
    color: ICE_COLORS.rose400,
    fontWeight: '600',
  },
  formBlock: {
    padding: 16,
    gap: 12,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  input: {
    flex: 1,
    height: 42,
    borderRadius: 10,
    backgroundColor: ICE_COLORS.glass07,
    paddingHorizontal: 14,
    color: ICE_COLORS.gray[100],
    fontSize: 14,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  inputFocused: {
    backgroundColor: ICE_COLORS.glass11,
    borderColor: ICE_COLORS.brand[400],
  },
  submitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginTop: 4,
    paddingLeft: 46,
  },
  loginBtn: {
    height: 42,
    paddingHorizontal: 24,
    borderRadius: 999,
    backgroundColor: ICE_COLORS.brand[500],
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  loginBtnFocused: {
    backgroundColor: ICE_COLORS.brand[600],
    borderColor: ICE_COLORS.white,
  },
  loginBtnText: {
    color: ICE_COLORS.white,
    fontSize: 14,
    fontWeight: '600',
  },
  msgText: {
    fontSize: 13,
    flex: 1,
  },
  msgOk: {
    color: ICE_COLORS.emerald400,
  },
  msgErr: {
    color: ICE_COLORS.rose400,
  },
  sourcesHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  batchBtns: {
    flexDirection: 'row',
    gap: 8,
  },
  smallBtn: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: ICE_COLORS.glass07,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  smallBtnText: {
    fontSize: 12,
    color: ICE_COLORS.gray[300],
  },
  sourceTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  protoBadge: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 4,
    backgroundColor: ICE_COLORS.glass07,
  },
  protoBadgeHttp: {
    backgroundColor: 'rgba(252, 211, 77, 0.14)',
  },
  protoText: {
    fontSize: 10,
    fontWeight: '600',
    color: ICE_COLORS.gray[400],
  },
  protoTextHttp: {
    color: ICE_COLORS.amber300,
  },
  focusRing: {
    borderColor: ICE_COLORS.brand[400],
  },
  checkBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: ICE_COLORS.brandTint,
  },
  checkBadgeText: {
    fontSize: 12,
    fontWeight: '600',
    color: ICE_COLORS.brand[300],
  },
  toggleTrack: {
    width: 44,
    height: 24,
    borderRadius: 12,
    backgroundColor: ICE_COLORS.gray[700],
    padding: 2,
    justifyContent: 'center',
  },
  toggleTrackOn: {
    backgroundColor: ICE_COLORS.brand[500],
  },
  toggleThumb: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: ICE_COLORS.white,
    alignSelf: 'flex-start',
  },
  toggleThumbOn: {
    alignSelf: 'flex-end',
  },
});
