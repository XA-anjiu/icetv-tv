import TCPHttpServer from './tcpHttpServer';
import { CURRENT_APP_VERSION } from './iceUpdate';

export type RemoteAction =
  | { type: 'search'; query: string }
  | { type: 'searchPlay'; index: number }
  | {
      type: 'nav';
      route:
        | '/'
        | '/channel'
        | '/live'
        | '/search'
        | '/me'
        | '/settings'
        | 'back';
      channelType?: 'movie' | 'tv' | 'anime' | 'show' | 'short' | 'manju';
    }
  | {
      type: 'player';
      cmd:
        | 'togglePlay'
        | 'seekBack'
        | 'seekForward'
        | 'seekTo'
        | 'prevEp'
        | 'nextEp'
        | 'selectEp'
        | 'selectSource'
        | 'setRate'
        | 'toggleFav'
        | 'fullscreen';
      value?: number;
    }
  | {
      type: 'live';
      cmd: 'selectChannel' | 'selectLine' | 'selectSource' | 'fullscreen' | 'retry';
      value?: string | number;
    }
  | {
      type: 'update';
      cmd: 'check' | 'install';
    };

export interface RemoteLiveState {
  active: boolean;
  sourceKey: string;
  sourceName: string;
  sources: Array<{ key: string; name: string }>;
  currentGroupKey: string;
  currentChannelName: string;
  lineIndex: number;
  lineCount: number;
  fullscreen: boolean;
  loading: boolean;
  errorText: string;
  channels: Array<{ groupKey: string; name: string; lineCount: number }>;
}

export interface RemotePlayerState {
  active: boolean;
  title: string;
  sourceName: string;
  epIndex: number;
  epCount: number;
  isPlaying: boolean;
  positionSec: number;
  durationSec: number;
  rate: number;
  fullscreen: boolean;
  isFav: boolean;
  sources: Array<{ index: number; name: string; epCount: number; active: boolean }>;
}

export interface RemoteSearchState {
  query: string;
  loading: boolean;
  results: Array<{ index: number; title: string; year: string; sourceCount: number }>;
}

export interface RemoteUpdateState {
  currentVersion: string;
  checking: boolean;
  hasUpdate: boolean;
  latestVersion: string;
  notes: string;
  downloading: boolean;
  progress: number;
  message: string;
  error: string;
}

export interface RemoteSyncState {
  page: 'home' | 'channel' | 'live' | 'play' | 'search' | 'me' | 'settings';
  live: RemoteLiveState;
  player: RemotePlayerState;
  search: RemoteSearchState;
  update: RemoteUpdateState;
}

type ActionListener = (action: RemoteAction) => void;

const getIceRemoteHTML = () => `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no" />
  <title>IceTV 手机双屏遥控</title>
  <style>
    * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
    :root {
      --bg: #0d0e11; --card: #181a1f; --glass: rgba(255,255,255,0.07);
      --border: rgba(255,255,255,0.08); --brand: #3d8dc6; --brand2: #5fa8d8;
      --text: #eceef1; --muted: #8c929c; --ok: #34d399; --err: #fb7185;
    }
    body {
      margin: 0; padding: 14px 14px 86px; background: var(--bg); color: var(--text);
      font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif;
    }
    .wrap { max-width: 480px; margin: 0 auto; display: flex; flex-direction: column; gap: 12px; }
    .head { display: flex; align-items: center; gap: 10px; }
    .logo {
      width: 32px; height: 32px; border-radius: 9px; background: var(--brand);
      display: flex; align-items: center; justify-content: center; font-weight: 700; font-size: 14px;
    }
    .title { font-size: 17px; font-weight: 700; }
    .pill {
      margin-left: auto; font-size: 11px; padding: 4px 10px; border-radius: 999px;
      background: rgba(52,211,153,0.14); color: var(--ok); font-weight: 600;
    }
    .pill.offline { background: rgba(251,113,133,0.14); color: var(--err); }
    .tabs {
      display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px;
      background: var(--card); border: 1px solid var(--border); border-radius: 14px; padding: 5px;
      position: sticky; top: 8px; z-index: 20;
    }
    .tab {
      border: none; border-radius: 10px; background: transparent; color: var(--muted);
      font-size: 13px; font-weight: 600; padding: 9px 4px; cursor: pointer;
    }
    .tab.active { background: var(--brand); color: #fff; }
    .card {
      background: var(--card); border: 1px solid var(--border);
      border-radius: 16px; padding: 13px; display: flex; flex-direction: column; gap: 10px;
    }
    .label-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .label { font-size: 12px; color: var(--muted); font-weight: 600; }
    .badge {
      font-size: 11px; color: var(--brand2); background: rgba(61,141,198,0.16);
      padding: 2px 8px; border-radius: 999px; font-weight: 600;
    }
    .row { display: flex; gap: 8px; align-items: center; }
    input {
      flex: 1; height: 40px; border-radius: 999px; border: 1px solid rgba(255,255,255,0.12);
      background: var(--glass); color: #fff; padding: 0 14px; font-size: 14px; outline: none;
    }
    input:focus { border-color: var(--brand2); background: rgba(255,255,255,0.11); }
    button {
      border: none; border-radius: 11px; background: var(--glass);
      color: var(--text); font-size: 13px; font-weight: 600; padding: 11px 10px; cursor: pointer;
    }
    button:active { opacity: 0.75; transform: scale(0.97); }
    button:disabled { opacity: 0.5; }
    .btn-primary { background: var(--brand); color: #fff; }
    .btn-round { border-radius: 999px; padding: 0 18px; height: 40px; }
    .grid2 { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; }
    .grid3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
    .grid4 { display: grid; grid-template-columns: repeat(4, 1fr); gap: 7px; }
    .grid5 { display: grid; grid-template-columns: repeat(5, 1fr); gap: 6px; }
    .grid5 button { font-size: 12px; padding: 10px 4px; }
    .chips { display: flex; flex-wrap: wrap; gap: 7px; }
    .chip {
      padding: 7px 12px; border-radius: 999px; font-size: 12px;
      background: var(--glass); color: var(--text); border: 1px solid transparent;
    }
    .chip.active { background: rgba(61,141,198,0.22); border-color: var(--brand2); color: #fff; }
    .ep-grid {
      display: grid; grid-template-columns: repeat(5, 1fr); gap: 7px;
      max-height: 220px; overflow-y: auto; padding-right: 2px;
    }
    .ep-btn { padding: 9px 4px; font-size: 12px; border-radius: 9px; }
    .ep-btn.active { background: var(--brand); color: #fff; }
    .list { display: flex; flex-direction: column; gap: 7px; max-height: 46vh; overflow-y: auto; }
    .item {
      display: flex; align-items: center; justify-content: space-between; gap: 10px;
      padding: 11px 12px; border-radius: 12px; background: rgba(255,255,255,0.05);
      border: 1px solid transparent; text-align: left; width: 100%;
    }
    .item.active { background: rgba(61,141,198,0.22); border-color: var(--brand2); }
    .item-title { font-size: 14px; font-weight: 600; color: #fff; }
    .item-sub { font-size: 11px; color: var(--muted); margin-top: 2px; }
    .range { width: 100%; accent-color: var(--brand2); height: 26px; }
    .time-row { display: flex; justify-content: space-between; font-size: 12px; color: var(--muted); }
    .prog-track { height: 6px; border-radius: 999px; background: rgba(255,255,255,0.1); overflow: hidden; }
    .prog-fill { height: 100%; background: var(--brand2); transition: width .2s; }
    .hidden { display: none !important; }
    .muted { font-size: 12px; color: var(--muted); line-height: 1.5; }
    .toast {
      position: fixed; bottom: 20px; left: 50%; transform: translateX(-50%);
      background: var(--brand); color: #fff; padding: 8px 16px; border-radius: 999px;
      font-size: 13px; opacity: 0; transition: opacity .2s; pointer-events: none; z-index: 50;
    }
    .toast.show { opacity: 1; }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="head">
      <div class="logo">▶</div>
      <div class="title">IceTV 双屏遥控</div>
      <div class="pill" id="connPill">同步中…</div>
    </div>

    <div class="tabs">
      <button class="tab active" id="tab-home" onclick="switchTab('home', true)">遥控</button>
      <button class="tab" id="tab-live" onclick="switchTab('live', true)">直播</button>
      <button class="tab" id="tab-play" onclick="switchTab('play', true)">播控</button>
      <button class="tab" id="tab-sys" onclick="switchTab('sys', true)">更新</button>
    </div>

    <!-- PANEL 1: 遥控 & 搜片 -->
    <div id="panel-home" class="wrap" style="padding:0;gap:12px;">
      <div class="card">
        <div class="label-row">
          <div class="label">手机搜片（结果同步到手机，点一下电视直接播）</div>
        </div>
        <form class="row" onsubmit="event.preventDefault(); sendSearch();">
          <input id="q" placeholder="输入片名、演员或关键词..." autocomplete="off" />
          <button type="submit" class="btn-primary btn-round">搜索</button>
        </form>
        <div id="searchResultBox" class="list hidden"></div>
      </div>

      <div class="card">
        <div class="label-row">
          <div class="label">全部频道导航</div>
          <button style="padding:5px 10px;font-size:12px;" onclick="sendNav('back')">← 电视返回</button>
        </div>
        <div class="grid5">
          <button onclick="sendNav('/')">首页</button>
          <button onclick="sendNav('/channel','movie')">电影</button>
          <button onclick="sendNav('/channel','tv')">剧集</button>
          <button onclick="sendNav('/channel','anime')">动漫</button>
          <button onclick="sendNav('/channel','show')">综艺</button>
          <button onclick="sendNav('/channel','short')">短剧</button>
          <button onclick="sendNav('/channel','manju')">漫剧</button>
          <button onclick="sendNav('/live')">直播</button>
          <button onclick="sendNav('/me')">我的</button>
          <button onclick="sendNav('/settings')">设置</button>
        </div>
      </div>
    </div>

    <!-- PANEL 2: 直播同步 -->
    <div id="panel-live" class="wrap hidden" style="padding:0;gap:12px;">
      <div class="card">
        <div class="label-row">
          <div class="label" id="liveNowTitle">当前直播：未打开直播页</div>
          <span class="badge" id="liveCountBadge">0 台</span>
        </div>
        <div class="grid3">
          <button class="btn-primary" onclick="sendLive('fullscreen')">⛶ 全屏切换</button>
          <button onclick="sendLive('retry')">↻ 重试播放</button>
          <button onclick="sendNav('/live')">打开直播页</button>
        </div>
        <div id="liveSourcesWrap" class="chips"></div>
        <div id="liveLinesWrap" class="chips"></div>
      </div>

      <div class="card">
        <div class="row">
          <input id="liveFilter" placeholder="搜索频道（如 CCTV、卫视、电影…）" oninput="renderLiveChannels()" />
        </div>
        <div id="liveChannelList" class="list">
          <div class="muted">请先点上方「打开直播页」，频道列表会自动同步到这里。</div>
        </div>
      </div>
    </div>

    <!-- PANEL 3: 播放同步 -->
    <div id="panel-play" class="wrap hidden" style="padding:0;gap:12px;">
      <div class="card">
        <div class="label-row">
          <div class="label" id="playTitle">当前未在播放影片</div>
          <span class="badge" id="playEpBadge">--</span>
        </div>
        <input id="seekSlider" class="range" type="range" min="0" max="100" value="0"
          oninput="onSeekInput(this.value)" onchange="onSeekCommit(this.value)" />
        <div class="time-row">
          <span id="playPos">00:00</span>
          <span id="playDur">00:00</span>
        </div>
        <div class="grid3">
          <button onclick="sendPlayer('seekBack')">⏪ -15秒</button>
          <button class="btn-primary" id="playPauseBtn" onclick="sendPlayer('togglePlay')">⏯ 播放/暂停</button>
          <button onclick="sendPlayer('seekForward')">⏩ +15秒</button>
          <button onclick="sendPlayer('prevEp')">⏮ 上一集</button>
          <button onclick="sendPlayer('fullscreen')">⛶ 全屏切换</button>
          <button onclick="sendPlayer('nextEp')">⏭ 下一集</button>
        </div>
        <div class="row" style="justify-content:space-between;">
          <div class="chips" id="rateChips"></div>
          <button id="favBtn" onclick="sendPlayer('toggleFav')">♡ 收藏</button>
        </div>
      </div>

      <div class="card" id="epCard">
        <div class="label">选集（点一下电视立刻切集）</div>
        <div class="ep-grid" id="epGrid"></div>
      </div>

      <div class="card" id="srcCard">
        <div class="label">切换播放源</div>
        <div class="list" id="srcList" style="max-height:180px;"></div>
      </div>
    </div>

    <!-- PANEL 4: 应用更新（手机一键检查 & 安装） -->
    <div id="panel-sys" class="wrap hidden" style="padding:0;gap:12px;">
      <div class="card">
        <div class="label-row">
          <div class="label">电视端在线更新（GitHub Release）</div>
          <span class="badge" id="verBadge">v--</span>
        </div>
        <div class="muted" id="updStatus">点击下方按钮让电视检查新版本；检测到新版后直接在手机点「立即下载并安装」即可。</div>
        <div id="updProgBox" class="hidden" style="display:flex;flex-direction:column;gap:6px;">
          <div class="label-row">
            <span class="label">电视正在下载安装包…</span>
            <span class="badge" id="updProgText">0%</span>
          </div>
          <div class="prog-track"><div class="prog-fill" id="updProgFill" style="width:0%"></div></div>
        </div>
        <div class="grid2">
          <button id="btnCheckUpd" onclick="sendUpdate('check')">🔍 检查新版本</button>
          <button id="btnInstallUpd" class="btn-primary" onclick="sendUpdate('install')">⬇ 立即下载安装</button>
        </div>
        <div id="updNotes" class="muted hidden" style="white-space:pre-wrap;background:rgba(255,255,255,0.04);padding:10px;border-radius:10px;"></div>
      </div>
    </div>
  </div>
  <div class="toast" id="toast">已发送</div>

  <script>
    var S = null;
    var activeTab = 'home';
    var manualTabUntil = 0;
    var seeking = false;
    var lastLiveSig = '';
    var lastSearchSig = '';

    function fmt(sec) {
      sec = Math.max(0, Math.floor(sec || 0));
      var h = Math.floor(sec / 3600);
      var m = Math.floor((sec % 3600) / 60);
      var s = sec % 60;
      var pad = function(n){ return n < 10 ? '0' + n : '' + n; };
      return h > 0 ? (h + ':' + pad(m) + ':' + pad(s)) : (pad(m) + ':' + pad(s));
    }
    function showToast(t) {
      var el = document.getElementById('toast');
      el.textContent = t;
      el.classList.add('show');
      clearTimeout(window._tt);
      window._tt = setTimeout(function(){ el.classList.remove('show'); }, 1500);
    }
    function switchTab(name, isManual) {
      activeTab = name;
      if (isManual) manualTabUntil = Date.now() + 25000;
      ['home','live','play','sys'].forEach(function(k){
        document.getElementById('tab-' + k).classList.toggle('active', k === name);
        document.getElementById('panel-' + k).classList.toggle('hidden', k !== name);
      });
    }
    function post(payload, label) {
      fetch('/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      }).then(function() { if (label) showToast(label); setTimeout(poll, 250); })
        .catch(function() { showToast('发送失败，请检查 Wi-Fi'); });
    }
    function sendSearch() {
      var inp = document.getElementById('q');
      var val = (inp.value || '').trim();
      if (!val) return;
      post({ type: 'search', query: val }, '电视正在搜索：' + val);
    }
    function sendNav(route, channelType) {
      post({ type: 'nav', route: route, channelType: channelType }, '已切换电视页面');
    }
    function sendPlayer(cmd, value) {
      post({ type: 'player', cmd: cmd, value: value }, '已执行');
    }
    function sendLive(cmd, value) {
      post({ type: 'live', cmd: cmd, value: value }, '已切换');
    }
    function sendUpdate(cmd) {
      post({ type: 'update', cmd: cmd }, cmd === 'check' ? '电视正在检查更新…' : '电视开始下载更新…');
    }
    function onSeekInput(v) {
      seeking = true;
      document.getElementById('playPos').textContent = fmt(Number(v));
    }
    function onSeekCommit(v) {
      seeking = false;
      sendPlayer('seekTo', Number(v));
    }
    function esc(s) {
      return String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
    }

    function renderLiveChannels() {
      if (!S || !S.live) return;
      var q = (document.getElementById('liveFilter').value || '').trim().toLowerCase();
      var list = S.live.channels || [];
      var filtered = q ? list.filter(function(c){ return c.name.toLowerCase().indexOf(q) >= 0; }) : list;
      var box = document.getElementById('liveChannelList');
      if (!filtered.length) {
        box.innerHTML = '<div class="muted">' + (S.live.loading ? '正在加载频道…' : (S.live.errorText || '暂无频道，请点上方「打开直播页」')) + '</div>';
        return;
      }
      var html = '';
      for (var i = 0; i < filtered.length; i++) {
        var c = filtered[i];
        var act = c.groupKey === S.live.currentGroupKey ? ' active' : '';
        html += '<button class="item' + act + '" onclick="sendLive(\\'selectChannel\\',' + JSON.stringify(c.groupKey).replace(/"/g,'&quot;') + ')">'
          + '<div><div class="item-title">' + esc(c.name) + '</div>'
          + '<div class="item-sub">' + (c.lineCount > 1 ? (c.lineCount + ' 条线路') : '高清直播') + '</div></div>'
          + (act ? '<span class="badge">播放中</span>' : '')
          + '</button>';
      }
      box.innerHTML = html;
    }

    function renderState() {
      if (!S) return;
      var pill = document.getElementById('connPill');
      pill.textContent = '已同步 · ' + ({home:'首页',channel:'频道',live:'直播',play:'播放',search:'搜索',me:'我的',settings:'设置'}[S.page] || S.page);
      pill.classList.remove('offline');

      // Auto-follow TV page when user hasn't manually pinned another tab
      if (Date.now() > manualTabUntil) {
        if (S.page === 'live' && activeTab !== 'live') switchTab('live', false);
        else if (S.page === 'play' && activeTab !== 'play') switchTab('play', false);
      }

      // Search results
      var sr = S.search || { results: [] };
      var srSig = sr.query + ':' + sr.loading + ':' + (sr.results || []).length;
      if (srSig !== lastSearchSig) {
        lastSearchSig = srSig;
        var sbox = document.getElementById('searchResultBox');
        if (sr.query) {
          sbox.classList.remove('hidden');
          if (sr.loading && (!sr.results || !sr.results.length)) {
            sbox.innerHTML = '<div class="muted">正在搜索「' + esc(sr.query) + '」…</div>';
          } else if (!sr.results || !sr.results.length) {
            sbox.innerHTML = '<div class="muted">未找到「' + esc(sr.query) + '」的片源</div>';
          } else {
            sbox.innerHTML = sr.results.map(function(g){
              return '<button class="item" onclick="post({type:\\'searchPlay\\',index:' + g.index + '},\\'电视起播：' + esc(g.title) + '\\')">'
                + '<div><div class="item-title">' + esc(g.title) + '</div>'
                + '<div class="item-sub">' + (g.year ? g.year + ' · ' : '') + g.sourceCount + ' 个可用源</div></div>'
                + '<span class="badge">▶ 播放</span></button>';
            }).join('');
          }
        } else {
          sbox.classList.add('hidden');
        }
      }

      // Live panel
      var lv = S.live || {};
      document.getElementById('liveNowTitle').textContent = lv.currentChannelName
        ? ('正在看：' + lv.currentChannelName + (lv.sourceName ? ' · ' + lv.sourceName : ''))
        : '当前直播：未打开直播页';
      document.getElementById('liveCountBadge').textContent = (lv.channels ? lv.channels.length : 0) + ' 台';
      document.getElementById('liveSourcesWrap').innerHTML = (lv.sources || []).map(function(src){
        var act = src.key === lv.sourceKey ? ' active' : '';
        return '<button class="chip' + act + '" onclick="sendLive(\\'selectSource\\',' + JSON.stringify(src.key).replace(/"/g,'&quot;') + ')">' + esc(src.name) + '</button>';
      }).join('');
      var lHtml = '';
      if ((lv.lineCount || 0) > 1) {
        for (var li = 0; li < lv.lineCount; li++) {
          lHtml += '<button class="chip' + (li === lv.lineIndex ? ' active' : '') + '" onclick="sendLive(\\'selectLine\\',' + li + ')">线路 ' + (li + 1) + '</button>';
        }
      }
      document.getElementById('liveLinesWrap').innerHTML = lHtml;
      var liveSig = lv.sourceKey + '|' + lv.currentGroupKey + '|' + (lv.channels ? lv.channels.length : 0) + '|' + lv.loading + '|' + lv.errorText;
      if (liveSig !== lastLiveSig) {
        lastLiveSig = liveSig;
        renderLiveChannels();
      }

      // Player panel
      var pl = S.player || {};
      document.getElementById('playTitle').textContent = pl.title
        ? (pl.title + (pl.sourceName ? ' · ' + pl.sourceName : ''))
        : '当前未在播放影片';
      document.getElementById('playEpBadge').textContent = pl.epCount > 0 ? ('第 ' + (pl.epIndex + 1) + ' / ' + pl.epCount + ' 集') : '--';
      document.getElementById('playPauseBtn').textContent = pl.isPlaying ? '⏸ 暂停' : '▶ 播放';
      document.getElementById('favBtn').textContent = pl.isFav ? '♥ 已收藏' : '♡ 收藏';
      if (!seeking) {
        var sl = document.getElementById('seekSlider');
        sl.max = Math.max(1, Math.floor(pl.durationSec || 0));
        sl.value = Math.min(Number(sl.max), Math.floor(pl.positionSec || 0));
        document.getElementById('playPos').textContent = fmt(pl.positionSec);
        document.getElementById('playDur').textContent = fmt(pl.durationSec);
      }
      document.getElementById('rateChips').innerHTML = [0.75, 1, 1.25, 1.5, 2].map(function(r){
        return '<button class="chip' + (Math.abs((pl.rate || 1) - r) < 0.05 ? ' active' : '') + '" onclick="sendPlayer(\\'setRate\\',' + r + ')">' + r + 'x</button>';
      }).join('');
      var epHtml = '';
      for (var ei = 0; ei < (pl.epCount || 0); ei++) {
        epHtml += '<button class="ep-btn' + (ei === pl.epIndex ? ' active' : '') + '" onclick="sendPlayer(\\'selectEp\\',' + ei + ')">' + (ei + 1) + '</button>';
      }
      document.getElementById('epGrid').innerHTML = epHtml || '<div class="muted">暂无选集</div>';
      document.getElementById('srcList').innerHTML = (pl.sources || []).map(function(srItem){
        return '<button class="item' + (srItem.active ? ' active' : '') + '" onclick="sendPlayer(\\'selectSource\\',' + srItem.index + ')">'
          + '<div class="item-title">' + esc(srItem.name) + '</div>'
          + '<span class="badge">' + srItem.epCount + ' 集</span></button>';
      }).join('') || '<div class="muted">暂无其他播放源</div>';

      // Update panel
      var up = S.update || {};
      document.getElementById('verBadge').textContent = 'v' + (up.currentVersion || '--');
      var st = up.error
        ? ('出错：' + up.error)
        : up.downloading
          ? ('正在下载 v' + up.latestVersion + '（' + up.progress + '%）…下载完成后电视将自动弹出安装确认')
          : up.checking
            ? '电视正在连接 GitHub 镜像检查新版本…'
            : up.hasUpdate
              ? ('发现新版本 v' + up.latestVersion + '！点击右侧「立即下载安装」即可远程升级电视。')
              : (up.message || '当前已是最新版本，可随时点击「检查新版本」。');
      document.getElementById('updStatus').textContent = st;
      document.getElementById('btnCheckUpd').disabled = !!(up.checking || up.downloading);
      var btnIns = document.getElementById('btnInstallUpd');
      btnIns.disabled = !up.hasUpdate || !!up.downloading;
      btnIns.textContent = up.downloading ? ('下载中 ' + up.progress + '%') : (up.hasUpdate ? ('⬇ 更新至 v' + up.latestVersion) : '已是最新版');
      var pBox = document.getElementById('updProgBox');
      pBox.classList.toggle('hidden', !up.downloading);
      if (up.downloading) {
        document.getElementById('updProgText').textContent = (up.progress || 0) + '%';
        document.getElementById('updProgFill').style.width = (up.progress || 0) + '%';
      }
      var nBox = document.getElementById('updNotes');
      if (up.hasUpdate && up.notes) {
        nBox.classList.remove('hidden');
        nBox.textContent = up.notes;
      } else {
        nBox.classList.add('hidden');
      }
    }

    function poll() {
      fetch('/state').then(function(r){ return r.json(); }).then(function(data){
        S = data;
        renderState();
      }).catch(function(){
        var pill = document.getElementById('connPill');
        pill.textContent = '连接断开';
        pill.classList.add('offline');
      });
    }
    poll();
    setInterval(poll, 1400);
  </script>
</body>
</html>`;

class IceRemoteService {
  private server = new TCPHttpServer();
  private listeners = new Set<ActionListener>();
  private serverUrl = '';
  private state: RemoteSyncState = {
    page: 'home',
    live: {
      active: false,
      sourceKey: '',
      sourceName: '',
      sources: [],
      currentGroupKey: '',
      currentChannelName: '',
      lineIndex: 0,
      lineCount: 0,
      fullscreen: false,
      loading: false,
      errorText: '',
      channels: [],
    },
    player: {
      active: false,
      title: '',
      sourceName: '',
      epIndex: 0,
      epCount: 0,
      isPlaying: false,
      positionSec: 0,
      durationSec: 0,
      rate: 1,
      fullscreen: false,
      isFav: false,
      sources: [],
    },
    search: {
      query: '',
      loading: false,
      results: [],
    },
    update: {
      currentVersion: CURRENT_APP_VERSION,
      checking: false,
      hasUpdate: false,
      latestVersion: '',
      notes: '',
      downloading: false,
      progress: 0,
      message: '',
      error: '',
    },
  };

  constructor() {
    this.server.setRequestHandler((req) => {
      if (req.method === 'GET' && (req.url === '/' || req.url.startsWith('/?'))) {
        return {
          statusCode: 200,
          headers: { 'Content-Type': 'text/html; charset=utf-8' },
          body: getIceRemoteHTML(),
        };
      }
      if (req.method === 'GET' && (req.url === '/state' || req.url.startsWith('/state?'))) {
        return {
          statusCode: 200,
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store',
          } as Record<string, string>,
          body: JSON.stringify(this.state),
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

  setPage(page: RemoteSyncState['page']) {
    this.state.page = page;
  }

  updateLiveState(patch: Partial<RemoteLiveState>) {
    this.state.live = { ...this.state.live, ...patch };
  }

  updatePlayerState(patch: Partial<RemotePlayerState>) {
    this.state.player = { ...this.state.player, ...patch };
  }

  updateSearchState(patch: Partial<RemoteSearchState>) {
    this.state.search = { ...this.state.search, ...patch };
  }

  updateOtaState(patch: Partial<RemoteUpdateState>) {
    this.state.update = { ...this.state.update, ...patch };
  }

  getState(): RemoteSyncState {
    return this.state;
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
