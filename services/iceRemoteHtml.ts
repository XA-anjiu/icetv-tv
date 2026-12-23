export const getIceRemoteHTML = () => `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover" />
  <title>IceTV 手机控制端</title>
  <style>
    * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
    :root {
      --bg: #0d0e11; --card: #16181d; --card2: #1e2128; --glass: rgba(255,255,255,0.07);
      --border: rgba(255,255,255,0.08); --brand: #3d8dc6; --brand2: #5fa8d8;
      --text: #eceef1; --muted: #8c929c; --ok: #34d399; --err: #fb7185; --amber: #fcd34d;
    }
    html, body { margin: 0; padding: 0; background: var(--bg); color: var(--text); font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif; }
    body { padding-bottom: 136px; }
    .topbar {
      position: sticky; top: 0; z-index: 30;
      display: flex; align-items: center; gap: 10px;
      padding: 11px 14px; background: rgba(13,14,17,0.94); backdrop-filter: blur(12px);
      border-bottom: 1px solid var(--border);
    }
    .logo {
      width: 30px; height: 30px; border-radius: 8px; background: var(--brand);
      display: flex; align-items: center; justify-content: center; font-weight: 700; font-size: 13px; color: #fff;
    }
    .brand-title { font-size: 16px; font-weight: 700; letter-spacing: -0.2px; }
    .pill {
      margin-left: auto; font-size: 11px; padding: 4px 10px; border-radius: 999px;
      background: rgba(52,211,153,0.14); color: var(--ok); font-weight: 600;
    }
    .pill.offline { background: rgba(251,113,133,0.14); color: var(--err); }
    .page { max-width: 540px; margin: 0 auto; padding: 12px 14px; display: flex; flex-direction: column; gap: 11px; }
    .hidden { display: none !important; }
    .card {
      background: var(--card); border: 1px solid var(--border);
      border-radius: 16px; padding: 13px; display: flex; flex-direction: column; gap: 10px;
    }
    .row { display: flex; gap: 8px; align-items: center; }
    .between { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .section-title { font-size: 14px; font-weight: 700; color: #fff; }
    .label { font-size: 12px; color: var(--muted); font-weight: 600; }
    .muted { font-size: 12px; color: var(--muted); line-height: 1.5; }
    .badge {
      font-size: 11px; color: var(--brand2); background: rgba(61,141,198,0.16);
      padding: 3px 8px; border-radius: 999px; font-weight: 600; white-space: nowrap;
    }
    input {
      flex: 1; height: 40px; border-radius: 999px; border: 1px solid rgba(255,255,255,0.12);
      background: var(--glass); color: #fff; padding: 0 14px; font-size: 14px; outline: none; min-width: 0;
    }
    input:focus { border-color: var(--brand2); background: rgba(255,255,255,0.11); }
    button {
      border: none; border-radius: 11px; background: var(--glass);
      color: var(--text); font-size: 13px; font-weight: 600; padding: 10px 12px; cursor: pointer;
    }
    button:active { opacity: 0.75; transform: scale(0.97); }
    button:disabled { opacity: 0.45; }
    .btn-primary { background: var(--brand); color: #fff; }
    .btn-round { border-radius: 999px; padding: 0 16px; height: 40px; }
    .chips-scroll { display: flex; gap: 7px; overflow-x: auto; padding-bottom: 2px; scrollbar-width: none; }
    .chips-scroll::-webkit-scrollbar { display: none; }
    .chips { display: flex; flex-wrap: wrap; gap: 7px; }
    .chip {
      padding: 7px 13px; border-radius: 999px; font-size: 12px; white-space: nowrap;
      background: var(--glass); color: var(--muted); border: 1px solid transparent; flex-shrink: 0;
    }
    .chip.active { background: rgba(61,141,198,0.24); border-color: var(--brand2); color: #fff; }
    .chip-sm { padding: 5px 11px; font-size: 12px; }
    .filter-box { display: flex; flex-direction: column; gap: 7px; }
    /* Poster 3-col grid — strict uniform 2:3 sizing across all Android/iOS WebViews */
    .poster-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; width: 100%; }
    .poster-card {
      display: flex; flex-direction: column; gap: 5px; background: transparent;
      padding: 0; text-align: left; border-radius: 10px;
      width: 100%; min-width: 0; max-width: 100%; overflow: hidden;
    }
    .poster-wrap {
      position: relative; width: 100%; height: 0; padding-top: 150%; border-radius: 10px;
      overflow: hidden; background: var(--card2); border: 1px solid var(--border);
    }
    .poster-wrap img { position: absolute; top: 0; left: 0; width: 100%; height: 100%; object-fit: cover; display: block; }
    .poster-rate {
      position: absolute; top: 5px; right: 5px; z-index: 2; font-size: 10px; font-weight: 700;
      padding: 2px 5px; border-radius: 6px; background: rgba(0,0,0,0.74); color: var(--amber);
    }
    .poster-title {
      font-size: 12px; font-weight: 600; color: var(--text); width: 100%;
      overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    }
    .poster-sub {
      font-size: 11px; color: var(--muted); width: 100%;
      overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    }
    .load-more-btn {
      width: 100%; padding: 12px; border-radius: 12px;
      background: rgba(61,141,198,0.16); color: var(--brand2);
      border: 1px solid rgba(95,168,216,0.3); font-size: 13px; font-weight: 700;
    }
    /* Grids & Lists */
    .grid2 { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; }
    .grid3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
    .ep-grid {
      display: grid; grid-template-columns: repeat(5, 1fr); gap: 7px;
      max-height: 260px; overflow-y: auto; padding-right: 2px;
    }
    .ep-btn { padding: 10px 4px; font-size: 12px; border-radius: 9px; background: rgba(255,255,255,0.06); }
    .ep-btn.active { background: var(--brand); color: #fff; }
    .list { display: flex; flex-direction: column; gap: 7px; max-height: 52vh; overflow-y: auto; }
    .item {
      display: flex; align-items: center; justify-content: space-between; gap: 10px;
      padding: 10px 12px; border-radius: 12px; background: rgba(255,255,255,0.05);
      border: 1px solid transparent; text-align: left; width: 100%;
    }
    .item.active { background: rgba(61,141,198,0.22); border-color: var(--brand2); }
    .item-thumb { width: 42px; height: 58px; border-radius: 7px; object-fit: cover; background: var(--card2); flex-shrink: 0; }
    .item-body { flex: 1; min-width: 0; }
    .item-title { font-size: 13px; font-weight: 600; color: #fff; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .item-sub { font-size: 11px; color: var(--muted); margin-top: 3px; }
    .range { width: 100%; accent-color: var(--brand2); height: 28px; }
    .time-row { display: flex; justify-content: space-between; font-size: 12px; color: var(--muted); }
    .prog-track { height: 6px; border-radius: 999px; background: rgba(255,255,255,0.1); overflow: hidden; }
    .prog-fill { height: 100%; background: var(--brand2); transition: width .2s; }
    /* Mini floating now-playing bar */
    .mini-bar {
      position: fixed; left: 10px; right: 10px; bottom: 64px; z-index: 35;
      max-width: 520px; margin: 0 auto;
      display: flex; align-items: center; gap: 10px;
      padding: 9px 12px; border-radius: 14px;
      background: rgba(24, 28, 36, 0.96); backdrop-filter: blur(14px);
      border: 1px solid rgba(95, 168, 216, 0.35); box-shadow: 0 8px 24px rgba(0,0,0,0.45);
    }
    .mini-info { flex: 1; min-width: 0; }
    .mini-title { font-size: 13px; font-weight: 700; color: #fff; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .mini-sub { font-size: 11px; color: var(--brand2); margin-top: 2px; }
    .mini-btn { padding: 7px 11px; border-radius: 999px; font-size: 12px; }
    /* Bottom 4-tab nav */
    .bottom-nav {
      position: fixed; left: 0; right: 0; bottom: 0; z-index: 40;
      display: grid; grid-template-columns: repeat(4, 1fr);
      background: rgba(16, 18, 23, 0.96); backdrop-filter: blur(16px);
      border-top: 1px solid var(--border); padding: 6px 8px calc(6px + env(safe-area-inset-bottom));
    }
    .bnav-btn {
      background: transparent; color: var(--muted); padding: 6px 4px;
      display: flex; flex-direction: column; align-items: center; gap: 2px;
      font-size: 11px; font-weight: 600; border-radius: 10px;
    }
    .bnav-btn .ico { font-size: 17px; line-height: 1.1; }
    .bnav-btn.active { color: var(--brand2); background: rgba(61,141,198,0.12); }
    .toast {
      position: fixed; top: 62px; left: 50%; transform: translateX(-50%);
      background: var(--brand); color: #fff; padding: 8px 16px; border-radius: 999px;
      font-size: 13px; opacity: 0; transition: opacity .2s; pointer-events: none; z-index: 60; white-space: nowrap;
    }
    .toast.show { opacity: 1; }
  </style>
</head>
<body>
  <div class="topbar">
    <div class="logo">▶</div>
    <div class="brand-title">IceTV 手机控制端</div>
    <div class="pill" id="connPill">连接中…</div>
  </div>

  <!-- TAB 1: 选片 & 搜片（完整同步电视 7 大频道 + 多级地区/类型筛选 + 分页加载更多） -->
  <div id="tab-browse" class="page">
    <div class="card">
      <form class="row" onsubmit="event.preventDefault(); doPhoneSearch();">
        <input id="searchInput" placeholder="输入片名、演员搜索（点结果电视直接播）" autocomplete="off" />
        <button type="submit" class="btn-primary btn-round">搜索</button>
      </form>
      <div id="searchPanel" class="hidden" style="display:flex;flex-direction:column;gap:8px;">
        <div class="between">
          <span class="label" id="searchStatus">搜索结果</span>
          <button style="padding:4px 10px;font-size:11px;" onclick="clearPhoneSearch()">关闭搜索</button>
        </div>
        <div id="searchList" class="list"></div>
      </div>
    </div>

    <!-- Top 7 TV Channels -->
    <div class="chips-scroll" id="catChips">
      <button class="chip active" data-cat="home" onclick="selectChannel('home')">首页</button>
      <button class="chip" data-cat="movie" onclick="selectChannel('movie')">电影</button>
      <button class="chip" data-cat="tv" onclick="selectChannel('tv')">剧集</button>
      <button class="chip" data-cat="anime" onclick="selectChannel('anime')">动漫</button>
      <button class="chip" data-cat="show" onclick="selectChannel('show')">综艺</button>
      <button class="chip" data-cat="short" onclick="selectChannel('short')">短剧</button>
      <button class="chip" data-cat="manju" onclick="selectChannel('manju')">漫剧</button>
    </div>

    <!-- Sub-filters (Primary / Secondary Region / Weekday / Classes) -->
    <div id="filterBox" class="filter-box hidden">
      <div id="primaryChips" class="chips-scroll hidden"></div>
      <div id="secondaryChips" class="chips-scroll hidden"></div>
      <div id="classChips" class="chips-scroll hidden"></div>
    </div>

    <div class="between">
      <div id="browseStatus" class="muted">正在加载片单…</div>
      <button style="padding:4px 10px;font-size:11px;" onclick="reloadBrowse()">刷新</button>
    </div>

    <!-- Home Multi-section View -->
    <div id="homeSections" style="display:flex;flex-direction:column;gap:14px;"></div>

    <!-- Channel Grid + Load More -->
    <div id="browseGrid" class="poster-grid hidden"></div>
    <button id="loadMoreBtn" class="load-more-btn hidden" onclick="loadMoreBrowse()">加载更多影片</button>
  </div>

  <!-- TAB 2: 播控 & 选集 & 换源 -->
  <div id="tab-play" class="page hidden">
    <div class="card">
      <div class="between">
        <div style="min-width:0;flex:1;">
          <div class="section-title" id="playTitle" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">当前未在播放影片</div>
          <div class="muted" id="playSub">去「选片」点一部影片，电视就会立刻播放</div>
        </div>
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

      <div class="between">
        <div class="chips" id="rateChips"></div>
        <button id="favBtn" onclick="sendPlayer('toggleFav')" style="padding:7px 12px;font-size:12px;">♡ 收藏</button>
      </div>

      <div class="row" style="gap:6px;padding-top:4px;border-top:1px solid var(--border);">
        <button id="playMuteBtn" style="padding:7px 10px;font-size:12px;" onclick="toggleVolumeMute('player')">🔊</button>
        <button style="padding:7px 10px;font-size:12px;" onclick="stepVolume(-10,'player')">－</button>
        <input id="playVolSlider" class="range" type="range" min="0" max="100" value="100"
          oninput="onVolInput(this.value)" onchange="onVolCommit(this.value,'player')" />
        <button style="padding:7px 10px;font-size:12px;" onclick="stepVolume(10,'player')">＋</button>
        <span class="label" id="playVolVal" style="width:34px;text-align:right;">100%</span>
      </div>
    </div>

    <div class="card">
      <div class="between">
        <span class="section-title" id="epTitle">选集</span>
        <button style="padding:5px 10px;font-size:11px;" id="epSortBtn" onclick="toggleEpOrder()">倒序</button>
      </div>
      <div class="ep-grid" id="epGrid">
        <div class="muted" style="grid-column:1/-1;">正在播放影片时，这里会同步显示全部剧集</div>
      </div>
    </div>

    <div class="card">
      <div class="between">
        <span class="section-title">切换播放源</span>
        <div class="row" style="gap:6px;">
          <span class="label" id="srcCountLabel">0 个源</span>
          <button id="btnPlaySpeed" class="btn-primary" style="padding:5px 10px;font-size:11px;border-radius:999px;" onclick="sendPlayer('speedTest')">⚡ 测速换源</button>
        </div>
      </div>
      <div class="list" id="srcList" style="max-height:220px;">
        <div class="muted">播放影片卡顿时，可在这里一键测速并切换最快源</div>
      </div>
    </div>
  </div>

  <!-- TAB 3: 直播 -->
  <div id="tab-live" class="page hidden">
    <div class="card">
      <div class="between">
        <div style="min-width:0;flex:1;">
          <div class="section-title" id="liveNowTitle" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">电视直播</div>
          <div class="muted" id="liveSourceSub">点下方频道，电视立即切台</div>
        </div>
        <span class="badge" id="liveCountBadge">0 台</span>
      </div>
      <div class="grid2">
        <button id="btnLiveSpeed" class="btn-primary" onclick="sendLive('speedTest')">⚡ 测速选最快路线</button>
        <button onclick="sendLive('fullscreen')">⛶ 全屏切换</button>
        <button onclick="sendLive('retry')">↻ 重试播放</button>
        <button onclick="sendNav('/live')">📺 打开直播页</button>
      </div>
      <div class="row" style="gap:6px;padding-top:4px;border-top:1px solid var(--border);">
        <button id="liveMuteBtn" style="padding:7px 10px;font-size:12px;" onclick="toggleVolumeMute('live')">🔊</button>
        <button style="padding:7px 10px;font-size:12px;" onclick="stepVolume(-10,'live')">－</button>
        <input id="liveVolSlider" class="range" type="range" min="0" max="100" value="100"
          oninput="onVolInput(this.value)" onchange="onVolCommit(this.value,'live')" />
        <button style="padding:7px 10px;font-size:12px;" onclick="stepVolume(10,'live')">＋</button>
        <span class="label" id="liveVolVal" style="width:34px;text-align:right;">100%</span>
      </div>
      <div id="liveSourcesWrap" class="chips"></div>
      <div id="liveLinesWrap" class="chips"></div>
    </div>

    <div class="card">
      <div class="row">
        <input id="liveFilter" placeholder="搜索频道（如 CCTV、卫视、电影…）" oninput="renderLiveChannels()" />
      </div>
      <div id="liveChannelList" class="list">
        <div class="muted">正在同步直播频道，若电视未在直播页请点上方「打开直播页」。</div>
      </div>
    </div>
  </div>

  <!-- TAB 4: 我的 / 更新 -->
  <div id="tab-mine" class="page hidden">
    <div class="card">
      <div class="between">
        <span class="section-title">继续观看</span>
        <button style="padding:4px 10px;font-size:11px;" onclick="loadMine()">刷新</button>
      </div>
      <div id="recordsList" class="list" style="max-height:220px;">
        <div class="muted">加载中…</div>
      </div>
    </div>

    <div class="card">
      <span class="section-title">我的收藏</span>
      <div id="favsList" class="list" style="max-height:180px;">
        <div class="muted">暂无收藏</div>
      </div>
    </div>

    <div class="card">
      <div class="between">
        <span class="section-title">电视快捷操作</span>
      </div>
      <div class="grid3">
        <button onclick="sendNav('back')">← 电视返回</button>
        <button onclick="sendNav('/')">🏠 电视回首页</button>
        <button onclick="sendNav('/settings')">⚙ 电视设置</button>
      </div>
    </div>

    <div class="card">
      <div class="between">
        <span class="section-title">电视在线更新</span>
        <span class="badge" id="verBadge">v--</span>
      </div>
      <div class="muted" id="updStatus">应用启动时会自动检查更新；你也可以随时在这里手动检测或触发安装。</div>
      <div id="updProgBox" class="hidden" style="display:flex;flex-direction:column;gap:6px;">
        <div class="between">
          <span class="label">电视下载进度</span>
          <span class="badge" id="updProgText">0%</span>
        </div>
        <div class="prog-track"><div class="prog-fill" id="updProgFill" style="width:0%"></div></div>
      </div>
      <div class="grid2">
        <button id="btnCheckUpd" onclick="sendUpdate('check')">🔍 检查新版本</button>
        <button id="btnInstallUpd" class="btn-primary" onclick="sendUpdate('install')">⬇ 立即下载安装</button>
      </div>
    </div>
  </div>

  <!-- Floating Mini Now-Playing Bar -->
  <div id="miniBar" class="mini-bar hidden" onclick="switchTab('play')">
    <div class="mini-info">
      <div class="mini-title" id="miniTitle">正在播放</div>
      <div class="mini-sub" id="miniSub">点此选集 / 换源 / 拖进度</div>
    </div>
    <button class="mini-btn btn-primary" onclick="event.stopPropagation(); sendPlayer('togglePlay')" id="miniPlayBtn">⏯</button>
    <button class="mini-btn" onclick="event.stopPropagation(); switchTab('play')">选集</button>
  </div>

  <!-- Bottom Navigation -->
  <div class="bottom-nav">
    <button class="bnav-btn active" id="nav-browse" onclick="switchTab('browse')"><span class="ico">🎬</span><span>选片</span></button>
    <button class="bnav-btn" id="nav-play" onclick="switchTab('play')"><span class="ico">🎛</span><span>播控/选集</span></button>
    <button class="bnav-btn" id="nav-live" onclick="switchTab('live')"><span class="ico">📡</span><span>直播</span></button>
    <button class="bnav-btn" id="nav-mine" onclick="switchTab('mine')"><span class="ico">👤</span><span>我的/更新</span></button>
  </div>

  <div class="toast" id="toast">已发送</div>

  <script>
    var S = null;
    var activeTab = 'browse';
    var B = {
      cat: 'home',
      primary: '',
      secondary: '',
      weekday: '',
      classId: '',
      page: 1,
      hasMore: false,
      loading: false,
      items: []
    };
    var epReverse = false;
    var seeking = false;
    var seekLockUntil = 0;
    var volLockUntil = 0;
    var curVol = 100;
    var curMuted = false;
    var liveChannelsCache = [];
    var fetchedLiveVer = -1;
    var lastLiveSig = '';
    var lastEpSig = '';
    var lastSrcSig = '';
    var pollTimer = null;
    var pollInFlight = false;
    var browseMem = {};
    var lastStateJson = '';
    var lastRateSig = '';
    var lastLiveSrcSig = '';
    var lastLiveLinesSig = '';

    function esc(s) {
      return String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
    }
    function fmt(sec) {
      sec = Math.max(0, Math.floor(sec || 0));
      var h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
      var pad = function(n){ return n < 10 ? '0' + n : '' + n; };
      return h > 0 ? (h + ':' + pad(m) + ':' + pad(s)) : (pad(m) + ':' + pad(s));
    }
    function showToast(t) {
      var el = document.getElementById('toast');
      el.textContent = t;
      el.classList.add('show');
      clearTimeout(window._tt);
      window._tt = setTimeout(function(){ el.classList.remove('show'); }, 1600);
    }
    function setText(id, txt) {
      var el = document.getElementById(id);
      if (el && el.textContent !== txt) el.textContent = txt;
    }
    function switchTab(name) {
      activeTab = name;
      ['browse','play','live','mine'].forEach(function(k){
        document.getElementById('tab-' + k).classList.toggle('hidden', k !== name);
        document.getElementById('nav-' + k).classList.toggle('active', k === name);
      });
      if (name === 'mine') loadMine();
      if (name === 'live' && S && S.page !== 'live' && (!S.live || !S.live.channels || !S.live.channels.length)) {
        sendNav('/live');
      }
      updateMiniBar();
    }
    function post(payload, label) {
      return fetch('/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      }).then(function() { if (label) showToast(label); schedulePoll(260); })
        .catch(function() { showToast('发送失败，请检查 Wi-Fi'); });
    }
    function sendNav(route, channelType) { post({ type: 'nav', route: route, channelType: channelType }, '已切换电视页面'); }
    function sendPlayer(cmd, value) { post({ type: 'player', cmd: cmd, value: value }, '已执行'); }
    function sendLive(cmd, value) { post({ type: 'live', cmd: cmd, value: value }, '已切换'); }
    function sendUpdate(cmd) { post({ type: 'update', cmd: cmd }, cmd === 'check' ? '电视正在检查更新…' : '电视开始下载更新…'); }

    function playItem(it) {
      if (it.source && it.id) {
        post({
          type: 'playSourceItem',
          id: it.id,
          title: it.title,
          poster: it.poster || '',
          year: it.year || '',
          source: it.source,
          sourceName: it.sourceName || it.source
        }, '电视正在起播：' + it.title);
      } else {
        post({ type: 'playDouban', title: it.title, year: it.year || '', poster: it.poster || '' }, '电视正在起播：' + it.title);
      }
      switchTab('play');
    }
    window._playBrowseItem = function(idx) {
      var it = B.items[idx];
      if (it) playItem(it);
    };
    window._homeMap = {};
    window._playHomeItem = function(key) {
      var it = window._homeMap[key];
      if (it) playItem(it);
    };

    function renderPosterCard(it, onclickStr) {
      return '<button class="poster-card" onclick="' + onclickStr + '">'
        + '<div class="poster-wrap">'
        + (it.poster ? '<img loading="lazy" src="' + esc(it.poster) + '" alt="" />' : '')
        + (it.rate ? '<span class="poster-rate">★ ' + esc(it.rate) + '</span>' : '')
        + '</div>'
        + '<div class="poster-title">' + esc(it.title) + '</div>'
        + '<div class="poster-sub">' + esc(it.year || '点击播放') + '</div>'
        + '</button>';
    }

    function selectChannel(cat) {
      B.cat = cat;
      B.primary = '';
      B.secondary = '';
      B.weekday = '';
      B.classId = '';
      B.page = 1;
      B.items = [];
      B.hasMore = false;
      document.querySelectorAll('#catChips .chip').forEach(function(btn){
        btn.classList.toggle('active', btn.getAttribute('data-cat') === cat);
      });
      fetchBrowse(false, false);
    }
    function selectPrimary(v) {
      B.primary = v;
      B.page = 1;
      B.items = [];
      fetchBrowse(false, false);
    }
    function selectSecondary(v) {
      B.secondary = v;
      B.classId = '';
      B.page = 1;
      B.items = [];
      fetchBrowse(false, false);
    }
    function selectWeekday(v) {
      B.weekday = v;
      B.page = 1;
      B.items = [];
      fetchBrowse(false, false);
    }
    function selectClassId(v) {
      B.classId = v;
      B.page = 1;
      B.items = [];
      fetchBrowse(false, false);
    }
    function reloadBrowse() {
      // 手动刷新时清掉当前频道的内存缓存，强制走网络
      Object.keys(browseMem).forEach(function(k){
        if (k.indexOf(B.cat + '|') === 0) delete browseMem[k];
      });
      B.page = 1;
      B.items = [];
      fetchBrowse(false, false);
    }
    function loadMoreBrowse() {
      if (B.loading || !B.hasMore) return;
      B.page += 1;
      fetchBrowse(true, false);
    }

    function browseKeyOf(cat, primary, secondary, weekday, classId, page) {
      return cat + '|' + primary + '|' + secondary + '|' + weekday + '|' + classId + '|' + page;
    }
    function rememberBrowse(key, data) {
      if (!data) return;
      var ok = data.cat === 'home'
        ? !!(data.sections && data.sections.length)
        : !!(data.items && data.items.length);
      if (ok) browseMem[key] = { ts: Date.now(), data: data };
    }
    function renderFilterBar(data) {
      var box = document.getElementById('filterBox');
      var pEl = document.getElementById('primaryChips');
      var sEl = document.getElementById('secondaryChips');
      var cEl = document.getElementById('classChips');

      if (B.cat === 'home') {
        box.classList.add('hidden');
        return;
      }

      var hasAny = false;
      if (data.primaryOptions && data.primaryOptions.length) {
        hasAny = true;
        pEl.classList.remove('hidden');
        pEl.innerHTML = data.primaryOptions.map(function(o){
          return '<button class="chip chip-sm' + (o.value === data.activePrimary ? ' active' : '') + '" onclick="selectPrimary(' + JSON.stringify(o.value).replace(/"/g,'&quot;') + ')">' + esc(o.label) + '</button>';
        }).join('');
      } else {
        pEl.classList.add('hidden');
      }

      if (data.weekdayOptions && data.weekdayOptions.length) {
        hasAny = true;
        sEl.classList.remove('hidden');
        sEl.innerHTML = data.weekdayOptions.map(function(o){
          return '<button class="chip chip-sm' + (o.value === data.activeWeekday ? ' active' : '') + '" onclick="selectWeekday(' + JSON.stringify(o.value).replace(/"/g,'&quot;') + ')">' + esc(o.label) + '</button>';
        }).join('');
      } else if (data.secondaryOptions && data.secondaryOptions.length && data.activePrimary !== '全部') {
        hasAny = true;
        sEl.classList.remove('hidden');
        sEl.innerHTML = data.secondaryOptions.map(function(o){
          return '<button class="chip chip-sm' + (o.value === data.activeSecondary ? ' active' : '') + '" onclick="selectSecondary(' + JSON.stringify(o.value).replace(/"/g,'&quot;') + ')">' + esc(o.label) + '</button>';
        }).join('');
      } else {
        sEl.classList.add('hidden');
      }

      if (data.classes && data.classes.length) {
        hasAny = true;
        cEl.classList.remove('hidden');
        var allOpt = '<button class="chip chip-sm' + (!data.activeClassId ? ' active' : '') + '" onclick="selectClassId(\\'\\')">全部类型</button>';
        cEl.innerHTML = allOpt + data.classes.map(function(cl){
          return '<button class="chip chip-sm' + (String(cl.id) === String(data.activeClassId) ? ' active' : '') + '" onclick="selectClassId(' + JSON.stringify(String(cl.id)).replace(/"/g,'&quot;') + ')">' + esc(cl.name) + '</button>';
        }).join('');
      } else {
        cEl.classList.add('hidden');
      }

      box.classList.toggle('hidden', !hasAny);
    }

    function fetchBrowse(append, isRetry) {
      B.loading = true;
      var reqCat = B.cat;
      var reqPrimary = B.primary;
      var reqSecondary = B.secondary;
      var reqWeekday = B.weekday;
      var reqClassId = B.classId;
      var reqPage = B.page;
      var reqKey = browseKeyOf(reqCat, reqPrimary, reqSecondary, reqWeekday, reqClassId, reqPage);
      var st = document.getElementById('browseStatus');
      var homeEl = document.getElementById('homeSections');
      var gridEl = document.getElementById('browseGrid');
      var moreBtn = document.getElementById('loadMoreBtn');

      if (!append) {
        st.textContent = '正在加载片单…';
        if (B.cat === 'home') {
          homeEl.classList.remove('hidden');
          gridEl.classList.add('hidden');
          moreBtn.classList.add('hidden');
          homeEl.innerHTML = '';
        } else {
          homeEl.classList.add('hidden');
          gridEl.classList.remove('hidden');
          gridEl.innerHTML = '';
          moreBtn.classList.add('hidden');
        }
      } else {
        moreBtn.disabled = true;
        moreBtn.textContent = '正在加载更多…';
      }

      var qs = 'cat=' + encodeURIComponent(B.cat)
        + '&primary=' + encodeURIComponent(B.primary)
        + '&secondary=' + encodeURIComponent(B.secondary)
        + '&weekday=' + encodeURIComponent(B.weekday)
        + '&classId=' + encodeURIComponent(B.classId)
        + '&page=' + B.page
        + '&_t=' + Date.now();

      // 手机端内存缓存：2 分钟内再次回到同一频道/同一页直接秒开，不再等电视 JS 线程转发
      var hit = browseMem[reqKey];
      var browseReq;
      if (hit && Date.now() - hit.ts < 120000) {
        browseReq = Promise.resolve(hit.data);
      } else {
        browseReq = fetch('/api/browse?' + qs).then(function(r){ return r.json(); });
      }
      browseReq
        .then(function(data){
          B.loading = false;
          if (B.cat !== reqCat) return;
          rememberBrowse(reqKey, data);
          rememberBrowse(
            browseKeyOf(data.cat || reqCat, data.activePrimary || reqPrimary, data.activeSecondary || reqSecondary, data.activeWeekday || reqWeekday, reqClassId, data.page || reqPage),
            data
          );
          if (data.activePrimary) B.primary = data.activePrimary;
          if (data.activeSecondary) B.secondary = data.activeSecondary;
          if (data.activeWeekday) B.weekday = data.activeWeekday;

          renderFilterBar(data);

          if (B.cat === 'home') {
            var secs = data.sections || [];
            if (!secs.length) {
              st.textContent = data.message || '正在等待电视同步片单…';
              if (!isRetry) setTimeout(function(){ if (B.cat === 'home') fetchBrowse(false, true); }, 2500);
              return;
            }
            st.textContent = '首页精选 · 点任意海报电视直接开播';
            window._homeMap = {};
            homeEl.innerHTML = secs.map(function(sec){
              var cards = (sec.items || []).map(function(it, i){
                var hk = sec.key + '_' + i;
                window._homeMap[hk] = it;
                return renderPosterCard(it, '_playHomeItem(\\'' + hk + '\\')');
              }).join('');
              return '<div style="display:flex;flex-direction:column;gap:8px;">'
                + '<div class="between"><span class="section-title">' + esc(sec.title) + '</span>'
                + '<button style="padding:4px 10px;font-size:11px;" onclick="selectChannel(\\'' + sec.key + '\\')">更多筛选 →</button></div>'
                + '<div class="poster-grid">' + cards + '</div></div>';
            }).join('');
            return;
          }

          var newItems = data.items || [];
          var prevCount = append ? B.items.length : 0;
          B.items = append ? B.items.concat(newItems) : newItems;
          B.hasMore = !!data.hasMore;

          if (!B.items.length) {
            st.textContent = data.message || '该分类暂无数据，可切换上方筛选或直接搜片';
            moreBtn.classList.add('hidden');
            if (!isRetry && !append) setTimeout(function(){ if (B.cat === reqCat) fetchBrowse(false, true); }, 2500);
            return;
          }

          st.textContent = '已显示 ' + B.items.length + ' 部影片 · 点任意海报电视直接开播';
          if (append && prevCount > 0) {
            // 增量追加新一页海报，保留已加载海报 DOM 及其图片缓存/解码结果
            if (newItems.length) {
              gridEl.insertAdjacentHTML('beforeend', newItems.map(function(it, i){
                return renderPosterCard(it, '_playBrowseItem(' + (prevCount + i) + ')');
              }).join(''));
            }
          } else {
            gridEl.innerHTML = B.items.map(function(it, idx){
              return renderPosterCard(it, '_playBrowseItem(' + idx + ')');
            }).join('');
          }

          if (B.hasMore) {
            moreBtn.classList.remove('hidden');
            moreBtn.disabled = false;
            moreBtn.textContent = '加载更多影片（当前 ' + B.items.length + ' 部）';
          } else {
            moreBtn.classList.add('hidden');
          }
        })
        .catch(function(){
          B.loading = false;
          st.textContent = '加载失败，请检查与电视的 Wi-Fi 连接';
          moreBtn.disabled = false;
          moreBtn.textContent = '重试加载更多';
        });
    }

    function doPhoneSearch() {
      var q = (document.getElementById('searchInput').value || '').trim();
      if (!q) return;
      var panel = document.getElementById('searchPanel');
      var st = document.getElementById('searchStatus');
      var list = document.getElementById('searchList');
      panel.classList.remove('hidden');
      st.textContent = '正在全网聚合搜索「' + q + '」…';
      list.innerHTML = '<div class="muted">正在搜索 22 个片源与 IceTV 源，请稍等几秒…</div>';
      fetch('/api/search?q=' + encodeURIComponent(q))
        .then(function(r){ return r.json(); })
        .then(function(data){
          var arr = data.results || [];
          st.textContent = '「' + q + '」找到 ' + arr.length + ' 部作品（点一下电视直接播）';
          if (!arr.length) {
            list.innerHTML = '<div class="muted">没有找到匹配的可播放片源</div>';
            return;
          }
          list.innerHTML = arr.map(function(g){
            return '<button class="item" onclick="playPhoneSearch(' + g.index + ',' + JSON.stringify(g.title).replace(/"/g,'&quot;') + ')">'
              + (g.poster ? '<img class="item-thumb" loading="lazy" src="' + esc(g.poster) + '" />' : '')
              + '<div class="item-body"><div class="item-title">' + esc(g.title) + '</div>'
              + '<div class="item-sub">' + (g.year ? g.year + ' · ' : '') + g.sourceCount + ' 个源' + (g.epCount > 1 ? (' · 共 ' + g.epCount + ' 集') : '') + '</div></div>'
              + '<span class="badge">▶ 播放</span></button>';
          }).join('');
        })
        .catch(function(){ st.textContent = '搜索失败，请重试'; });
    }
    function playPhoneSearch(idx, title) {
      post({ type: 'playPhoneSearch', index: idx }, '电视正在起播：' + title);
      switchTab('play');
    }
    function clearPhoneSearch() {
      document.getElementById('searchPanel').classList.add('hidden');
      document.getElementById('searchInput').value = '';
    }

    function loadMine() {
      fetch('/api/mine')
        .then(function(r){ return r.json(); })
        .then(function(data){
          var recs = data.records || [];
          var favs = data.favorites || [];
          document.getElementById('recordsList').innerHTML = recs.length
            ? recs.map(function(r){
                return '<button class="item" onclick="playRecord(' + JSON.stringify(r.key).replace(/"/g,'&quot;') + ',' + JSON.stringify(r.title).replace(/"/g,'&quot;') + ')">'
                  + (r.poster ? '<img class="item-thumb" loading="lazy" src="' + esc(r.poster) + '" />' : '')
                  + '<div class="item-body"><div class="item-title">' + esc(r.title) + '</div>'
                  + '<div class="item-sub">第 ' + (r.epIndex + 1) + ' 集' + (r.pct > 0 ? (' · 已看 ' + r.pct + '%') : '') + '</div></div>'
                  + '<span class="badge">继续看</span></button>';
              }).join('')
            : '<div class="muted">还没有播放记录</div>';
          document.getElementById('favsList').innerHTML = favs.length
            ? favs.map(function(f){
                return '<button class="item" onclick="playFav(' + JSON.stringify(f.key).replace(/"/g,'&quot;') + ',' + JSON.stringify(f.title).replace(/"/g,'&quot;') + ')">'
                  + (f.poster ? '<img class="item-thumb" loading="lazy" src="' + esc(f.poster) + '" />' : '')
                  + '<div class="item-body"><div class="item-title">' + esc(f.title) + '</div>'
                  + '<div class="item-sub">' + esc(f.sourceName || '已收藏') + '</div></div>'
                  + '<span class="badge">▶ 播放</span></button>';
              }).join('')
            : '<div class="muted">还没有收藏</div>';
        }).catch(function(){});
    }
    function playRecord(key, title) {
      post({ type: 'playRecord', key: key }, '继续播放：' + title);
      switchTab('play');
    }
    function playFav(key, title) {
      post({ type: 'playFav', key: key }, '正在播放：' + title);
      switchTab('play');
    }

    function toggleEpOrder() {
      epReverse = !epReverse;
      document.getElementById('epSortBtn').textContent = epReverse ? '正序' : '倒序';
      lastEpSig = '';
      if (S) renderPlayer(S.player || {});
    }
    function syncVolUI(v, m) {
      curVol = Math.max(0, Math.min(100, Math.round(v)));
      curMuted = !!m;
      var icon = (curMuted || curVol === 0) ? '🔇' : '🔊';
      var txt = curMuted ? '静音' : (curVol + '%');
      var sv = String(curVol);
      ['playVolSlider','liveVolSlider'].forEach(function(id){ var el = document.getElementById(id); if (el && el.value !== sv) el.value = sv; });
      ['playVolVal','liveVolVal'].forEach(function(id){ var el = document.getElementById(id); if (el && el.textContent !== txt) el.textContent = txt; });
      ['playMuteBtn','liveMuteBtn'].forEach(function(id){ var el = document.getElementById(id); if (el && el.textContent !== icon) el.textContent = icon; });
    }
    function onVolInput(v) {
      volLockUntil = Date.now() + 2000;
      syncVolUI(Number(v), false);
    }
    function onVolCommit(v, target) {
      volLockUntil = Date.now() + 2000;
      var nv = Math.max(0, Math.min(100, Math.round(Number(v))));
      syncVolUI(nv, nv === 0);
      post({ type: target, cmd: 'setVolume', value: nv }, '音量 ' + nv + '%');
    }
    function stepVolume(delta, target) {
      var nv = Math.max(0, Math.min(100, (curMuted ? 0 : curVol) + delta));
      onVolCommit(nv, target);
    }
    function toggleVolumeMute(target) {
      volLockUntil = Date.now() + 2000;
      syncVolUI(curVol, !curMuted);
      post({ type: target, cmd: 'toggleMute' }, !curMuted ? '已静音' : '已取消静音');
    }
    function onSeekInput(v) { seeking = true; document.getElementById('playPos').textContent = fmt(Number(v)); }
    function onSeekCommit(v) {
      seeking = false;
      seekLockUntil = Date.now() + 2200;
      document.getElementById('playPos').textContent = fmt(Number(v));
      sendPlayer('seekTo', Number(v));
    }

    function renderPlayer(pl) {
      setText('playTitle', pl.title || '当前未在播放影片');
      setText('playSub', pl.title
        ? ((pl.sourceName ? ('当前源：' + pl.sourceName + ' · ') : '') + (pl.epCount > 0 ? ('共 ' + pl.epCount + ' 集') : '正在匹配片源与剧集…'))
        : '去「选片」点一部影片，电视就会立刻播放');
      setText('playEpBadge', pl.epCount > 0 ? ('第 ' + (pl.epIndex + 1) + ' / ' + pl.epCount + ' 集') : '--');
      setText('playPauseBtn', pl.isPlaying ? '⏸ 暂停' : '▶ 播放');
      setText('favBtn', pl.isFav ? '♥ 已收藏' : '♡ 收藏');
      if (!seeking && Date.now() > seekLockUntil) {
        var sl = document.getElementById('seekSlider');
        var maxSec = Math.max(1, Math.floor(pl.durationSec || 0));
        var curSec = Math.min(maxSec, Math.floor(pl.positionSec || 0));
        if (Number(sl.max) !== maxSec) sl.max = maxSec;
        if (Number(sl.value) !== curSec) sl.value = curSec;
        setText('playPos', fmt(pl.positionSec));
        setText('playDur', fmt(pl.durationSec));
      }
      var rateSig = String(pl.rate || 1);
      if (rateSig !== lastRateSig) {
        lastRateSig = rateSig;
      document.getElementById('rateChips').innerHTML = [0.75, 1, 1.25, 1.5, 2].map(function(r){
        return '<button class="chip chip-sm' + (Math.abs((pl.rate || 1) - r) < 0.05 ? ' active' : '') + '" onclick="sendPlayer(\\'setRate\\',' + r + ')">' + r + 'x</button>';
      }).join('');
      }

      var epSig = (pl.epCount || 0) + ':' + (pl.epIndex || 0) + ':' + (epReverse ? 1 : 0);
      if (epSig !== lastEpSig) {
        lastEpSig = epSig;
        document.getElementById('epTitle').textContent = pl.epCount > 0 ? ('选集（共 ' + pl.epCount + ' 集）') : '选集';
        var epHtml = '';
        if (pl.epCount > 0) {
          var arr = [];
          for (var i = 0; i < pl.epCount; i++) arr.push(i);
          if (epReverse) arr.reverse();
          epHtml = arr.map(function(ei){
            return '<button class="ep-btn' + (ei === pl.epIndex ? ' active' : '') + '" onclick="sendPlayer(\\'selectEp\\',' + ei + ')">第' + (ei + 1) + '集</button>';
          }).join('');
        } else {
          epHtml = '<div class="muted" style="grid-column:1/-1;">' + (pl.title ? '正在加载剧集列表…' : '播放影片后将在这里同步显示全部剧集') + '</div>';
        }
        document.getElementById('epGrid').innerHTML = epHtml;
      }

      var btnPs = document.getElementById('btnPlaySpeed');
      if (btnPs) {
        var psBusy = !!pl.speedTesting;
        var psTxt = psBusy ? '深度测速中…' : '⚡ 测速换源';
        if (btnPs.disabled !== psBusy) btnPs.disabled = psBusy;
        if (btnPs.textContent !== psTxt) btnPs.textContent = psTxt;
      }

      var srcs = pl.sources || [];
      var srcSig = (pl.speedTesting ? '1' : '0') + '|' + srcs.map(function(x){ return x.index + ':' + x.active + ':' + x.epCount + ':' + (x.speedOk === undefined ? '' : (x.speedOk ? x.latencyMs : 'X')); }).join('|');
      if (srcSig !== lastSrcSig) {
        lastSrcSig = srcSig;
        document.getElementById('srcCountLabel').textContent = srcs.length + ' 个源';
        document.getElementById('srcList').innerHTML = srcs.length
          ? srcs.map(function(sr){
              var spBadge = '';
              if (sr.speedOk === true && sr.latencyMs) {
                var col = sr.latencyMs < 900 ? '#34d399' : (sr.latencyMs < 2000 ? '#5fa8d8' : '#fcd34d');
                spBadge = '<span class="badge" style="color:' + col + ';background:rgba(255,255,255,0.08);">' + sr.latencyMs + 'ms</span>';
              } else if (sr.speedOk === false) {
                spBadge = '<span class="badge" style="color:#fb7185;background:rgba(251,113,133,0.14);">不可用</span>';
              }
              return '<button class="item' + (sr.active ? ' active' : '') + '" onclick="sendPlayer(\\'selectSource\\',' + sr.index + ')">'
                + '<div class="item-body"><div class="item-title">' + esc(sr.name) + '</div></div>'
                + '<div class="row" style="gap:5px;">' + spBadge + '<span class="badge">' + sr.epCount + ' 集</span></div></button>';
            }).join('')
          : '<div class="muted">暂无可切换的其他片源</div>';
      }
    }

    function renderLiveChannels() {
      if (!S || !S.live) return;
      var q = (document.getElementById('liveFilter').value || '').trim().toLowerCase();
      var list = liveChannelsCache || [];
      var filtered = q ? list.filter(function(c){ return c.name.toLowerCase().indexOf(q) >= 0; }) : list;
      var box = document.getElementById('liveChannelList');
      if (!filtered.length) {
        box.innerHTML = '<div class="muted">' + (S.live.loading ? '正在加载频道…' : esc(S.live.errorText || '暂无频道，请点上方「打开直播页」')) + '</div>';
        return;
      }
      box.innerHTML = filtered.map(function(c){
        var act = c.groupKey === S.live.currentGroupKey ? ' active' : '';
        return '<button class="item' + act + '" onclick="sendLive(\\'selectChannel\\',' + JSON.stringify(c.groupKey).replace(/"/g,'&quot;') + ')">'
          + '<div class="item-body"><div class="item-title">' + esc(c.name) + '</div>'
          + '<div class="item-sub">' + (c.lineCount > 1 ? (c.lineCount + ' 条线路') : '高清直播') + '</div></div>'
          + (act ? '<span class="badge">播放中</span>' : '')
          + '</button>';
      }).join('');
    }

    function fetchLiveChannelsIfNeeded(ver) {
      if (ver === fetchedLiveVer) return;
      fetchedLiveVer = ver;
      fetch('/api/live-channels?_t=' + Date.now())
        .then(function(r){ return r.json(); })
        .then(function(d){
          liveChannelsCache = d.channels || [];
          renderLiveChannels();
        })
        .catch(function(){ fetchedLiveVer = -1; });
    }

    function updateMiniBar() {
      var bar = document.getElementById('miniBar');
      if (!S || !S.player || !S.player.title || activeTab === 'play') {
        bar.classList.add('hidden');
        return;
      }
      bar.classList.remove('hidden');
      setText('miniTitle', S.player.title);
      setText('miniSub', (S.player.epCount > 0 ? ('第 ' + (S.player.epIndex + 1) + '/' + S.player.epCount + ' 集 · ') : '') + fmt(S.player.positionSec) + ' / ' + fmt(S.player.durationSec));
      setText('miniPlayBtn', S.player.isPlaying ? '⏸' : '▶');
    }

    function renderState() {
      if (!S) return;
      var pill = document.getElementById('connPill');
      setText('connPill', '已同步 · ' + ({home:'首页',channel:'频道',live:'直播',play:'播放',search:'搜索',me:'我的',settings:'设置'}[S.page] || S.page));
      if (pill.classList.contains('offline')) pill.classList.remove('offline');

      renderPlayer(S.player || {});
      updateMiniBar();
      if (Date.now() > volLockUntil && typeof S.volume === 'number') {
        syncVolUI(S.volume, !!S.muted);
      }

      // Live panel
      var lv = S.live || {};
      setText('liveNowTitle', lv.currentChannelName ? ('正在看：' + lv.currentChannelName) : '电视直播');
      setText('liveSourceSub', lv.sourceName ? ('当前直播源：' + lv.sourceName) : '点上方「打开直播页」同步频道');
      setText('liveCountBadge', (lv.channelCount || 0) + ' 台');
      if ((lv.channelCount || 0) > 0 && (lv.channelsVersion || 0) !== fetchedLiveVer) {
        fetchLiveChannelsIfNeeded(lv.channelsVersion || 0);
      }
      var liveSrcSig = (lv.sourceKey || '') + '|' + (lv.sources || []).map(function(src){ return src.key + ':' + src.name; }).join(',');
      if (liveSrcSig !== lastLiveSrcSig) {
        lastLiveSrcSig = liveSrcSig;
      document.getElementById('liveSourcesWrap').innerHTML = (lv.sources || []).map(function(src){
        return '<button class="chip chip-sm' + (src.key === lv.sourceKey ? ' active' : '') + '" onclick="sendLive(\\'selectSource\\',' + JSON.stringify(src.key).replace(/"/g,'&quot;') + ')">' + esc(src.name) + '</button>';
      }).join('');
      }
      var btnLs = document.getElementById('btnLiveSpeed');
      if (btnLs) {
        var lsBusy = !!lv.speedTesting;
        var lsTxt = lsBusy ? '正在测速路线…' : '⚡ 测速选最快路线';
        if (btnLs.disabled !== lsBusy) btnLs.disabled = lsBusy;
        if (btnLs.textContent !== lsTxt) btnLs.textContent = lsTxt;
      }
      var lSpeedMap = {};
      (lv.lineSpeeds || []).forEach(function(item){ lSpeedMap[item.index] = item; });
      var lHtml = '';
      if ((lv.lineCount || 0) > 0) {
        for (var li = 0; li < lv.lineCount; li++) {
          var sp = lSpeedMap[li];
          var spTxt = sp ? (sp.ok ? (' · ' + sp.latencyMs + 'ms') : ' · 不可用') : '';
          lHtml += '<button class="chip chip-sm' + (li === lv.lineIndex ? ' active' : '') + '" onclick="sendLive(\\'selectLine\\',' + li + ')">线路 ' + (li + 1) + spTxt + '</button>';
        }
      }
      var liveLinesSig = (lv.lineCount || 0) + '|' + (lv.lineIndex || 0) + '|' + (lv.lineSpeeds || []).map(function(item){ return item.index + ':' + (item.ok ? item.latencyMs : 'x'); }).join(',');
      if (liveLinesSig !== lastLiveLinesSig) {
        lastLiveLinesSig = liveLinesSig;
      document.getElementById('liveLinesWrap').innerHTML = lHtml;
      }
      var liveSig = lv.sourceKey + '|' + lv.currentGroupKey + '|' + (lv.channelCount || 0) + '|' + lv.loading + '|' + lv.errorText;
      if (liveSig !== lastLiveSig) {
        lastLiveSig = liveSig;
        renderLiveChannels();
      }

      // Update panel
      var up = S.update || {};
      setText('verBadge', 'v' + (up.currentVersion || '--'));
      setText('updStatus', up.error
        ? ('出错：' + up.error)
        : up.downloading
          ? ('电视正在下载 v' + up.latestVersion + '（' + up.progress + '%）…下载完成后自动弹出安装确认')
          : up.checking
            ? '正在检查新版本…'
            : up.hasUpdate
              ? ('发现新版本 v' + up.latestVersion + '！点击右侧按钮即可立即下载安装。')
              : (up.message || '当前已是最新版本（应用启动时也会自动检查并更新）。'));
      var btnCk = document.getElementById('btnCheckUpd');
      var ckBusy = !!(up.checking || up.downloading);
      if (btnCk.disabled !== ckBusy) btnCk.disabled = ckBusy;
      var btnIns = document.getElementById('btnInstallUpd');
      var insBusy = !up.hasUpdate || !!up.downloading;
      var insTxt = up.downloading ? ('下载中 ' + up.progress + '%') : (up.hasUpdate ? ('⬇ 更新至 v' + up.latestVersion) : '已是最新版');
      if (btnIns.disabled !== insBusy) btnIns.disabled = insBusy;
      if (btnIns.textContent !== insTxt) btnIns.textContent = insTxt;
      var pBox = document.getElementById('updProgBox');
      pBox.classList.toggle('hidden', !up.downloading);
      if (up.downloading) {
        setText('updProgText', (up.progress || 0) + '%');
        var pFill = document.getElementById('updProgFill');
        var pWidth = (up.progress || 0) + '%';
        if (pFill.style.width !== pWidth) pFill.style.width = pWidth;
      }
    }

    function schedulePoll(ms) {
      clearTimeout(pollTimer);
      if (document.hidden) return;
      pollTimer = setTimeout(poll, ms);
    }

    function poll() {
      if (document.hidden || pollInFlight) return;
      pollInFlight = true;
      var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      var abortTimer = ctrl ? setTimeout(function(){ ctrl.abort(); }, 3000) : null;
      fetch('/state', ctrl ? { signal: ctrl.signal } : undefined)
        .then(function(r){ return r.json(); })
        .then(function(data){
          var js = JSON.stringify(data);
          if (js !== lastStateJson) {
            lastStateJson = js;
            S = data;
            renderState();
          }
        })
        .catch(function(){
          lastStateJson = '';
          var pill = document.getElementById('connPill');
          pill.textContent = '连接断开';
          pill.classList.add('offline');
        })
        .finally(function(){
          if (abortTimer) clearTimeout(abortTimer);
          pollInFlight = false;
          schedulePoll(1800);
        });
    }

    document.addEventListener('visibilitychange', function(){
      if (!document.hidden) poll();
    });

    selectChannel('home');
    poll();
  </script>
</body>
</html>`;
