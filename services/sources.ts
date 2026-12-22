export interface LocalCmsSource {
  key: string;
  name: string;
  api: string;
  host: string;
}

export const CHROME_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export const DEFAULT_ICETV_BASE_URL = 'https://myicetv.com';
export const DEFAULT_LIVE_M3U_URL = 'https://iptv-org.github.io/iptv/countries/cn.m3u';

export const LOCAL_SOURCES: LocalCmsSource[] = [
  { key: 's1', name: '非凡资源', api: 'http://ffzy5.tv/api.php/provide/vod', host: 'ffzy5.tv' },
  { key: 's2', name: '暴風采集', api: 'https://bfzyapi.com/api.php/provide/vod', host: 'bfzyapi.com' },
  { key: 's3', name: '影视电影天堂', api: 'https://api.dyttcj.com/api.php/provide/vod', host: 'api.dyttcj.com' },
  { key: 's4', name: '影视非凡[直连', api: 'http://ffzy.tv/api.php/provide/vod/', host: 'ffzy.tv' },
  { key: 's5', name: '影视量子[直连', api: 'https://lzzyapi.com/api.php/provide/vod/?ac=list', host: 'lzzyapi.com' },
  { key: 's6', name: '影视星光4K[直连', api: 'https://xkykmovie.com/api/maccms', host: 'xkykmovie.com' },
  { key: 's7', name: '影视尤酷[直连', api: 'https://api.ukuapi88.com/api.php/provide/vod/', host: 'api.ukuapi88.com' },
  { key: 's8', name: '影视暴風[直连', api: 'https://apibfzy.com/api.php/provide/vod/', host: 'apibfzy.com' },
  { key: 's9', name: '极速采集', api: 'https://jszyapi.com/api.php/provide/vod/', host: 'jszyapi.com' },
  { key: 's10', name: '影视巨量', api: 'https://api.juliang.live/api/provide/vod/', host: 'api.juliang.live' },
  { key: 's11', name: '金鹰影视', api: 'https://jyzyapi.com/provide/vod/', host: 'jyzyapi.com' },
  { key: 's12', name: '玛丽秒播', api: 'https://360zy.com/api.php/provide/vod', host: '360zy.com' },
  { key: 's13', name: '影视魔都', api: 'https://caiji.moduapi.cc/api.php/provide/vod/', host: 'caiji.moduapi.cc' },
  { key: 's14', name: '影视无尽', api: 'https://api.wujinapi.com/api.php/provide/vod/', host: 'api.wujinapi.com' },
  { key: 's15', name: '红牛采集', api: 'https://www.hongniuzy2.com/api.php/provide/vod/', host: 'www.hongniuzy2.com' },
  { key: 's16', name: '影视最大', api: 'https://api.zuidapi.com/api.php/provide/vod/', host: 'api.zuidapi.com' },
  { key: 's17', name: '火狐秒播', api: 'https://hhzyapi.com/api.php/provide/vod/?ac=list', host: 'hhzyapi.com' },
  { key: 's18', name: '非凡资源', api: 'http://cj.ffzyapi.com/api.php/provide/vod/', host: 'cj.ffzyapi.com' },
  { key: 's19', name: '量子资源', api: 'http://cj.lziapi.com/api.php/provide/vod/', host: 'cj.lziapi.com' },
  { key: 's20', name: '爱坤影视', api: 'https://ikunzyapi.com/api.php/provide/vod/from/ikm3u8/at/json', host: 'ikunzyapi.com' },
  { key: 's21', name: '高清2K', api: 'https://api.1080zyku.com/inc/apijson.php', host: 'api.1080zyku.com' },
  { key: 's22', name: '琥珀影视', api: 'https://www.huyaapi.com/api.php/provide/vod/from/hym3u8', host: 'www.huyaapi.com' },
];
