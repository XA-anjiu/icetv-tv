import { ChannelType } from '@/services/iceTypes';

export const ICE_COLORS = {
  brand: {
    50: '#f0f7fc',
    100: '#dcedf8',
    200: '#bddcf1',
    300: '#8fc4e6',
    400: '#5fa8d8',
    500: '#3d8dc6',
    600: '#2d73a9',
    700: '#265d89',
    800: '#234f72',
    900: '#21435f',
    950: '#152b3f',
  },
  gray: {
    50: '#f6f7f9',
    100: '#eceef1',
    200: '#dadde3',
    300: '#babfc8',
    400: '#8c929c',
    500: '#6b717b',
    600: '#535861',
    700: '#3d4149',
    800: '#272a31',
    900: '#181a1f',
    950: '#0d0e11',
  },
  white: '#ffffff',
  black: '#000000',
  amber300: '#fcd34d',
  rose400: '#fb7185',
  rose500: '#f43f5e',
  emerald400: '#34d399',
  borderSubtle: 'rgba(255, 255, 255, 0.06)',
  borderMedium: 'rgba(255, 255, 255, 0.12)',
  glass06: 'rgba(255, 255, 255, 0.06)',
  glass07: 'rgba(255, 255, 255, 0.07)',
  glass10: 'rgba(255, 255, 255, 0.10)',
  glass11: 'rgba(255, 255, 255, 0.11)',
  glass14: 'rgba(255, 255, 255, 0.14)',
  glass15: 'rgba(255, 255, 255, 0.15)',
  badgeBg: 'rgba(0, 0, 0, 0.70)',
  headerSolid: 'rgba(13, 14, 17, 0.92)',
  brandGlow: 'rgba(61, 141, 198, 0.25)',
  brandRing: 'rgba(95, 168, 216, 0.45)',
  brandTint: 'rgba(61, 141, 198, 0.20)',
};

export interface ChannelOption {
  label: string;
  value: string;
}

export const CHANNEL_TITLE: Record<ChannelType, string> = {
  movie: '电影',
  tv: '剧集',
  anime: '动漫',
  show: '综艺',
  short: '短剧',
  manju: '漫剧',
};

export const WEEKDAYS: ChannelOption[] = [
  { label: '周一', value: 'Mon' },
  { label: '周二', value: 'Tue' },
  { label: '周三', value: 'Wed' },
  { label: '周四', value: 'Thu' },
  { label: '周五', value: 'Fri' },
  { label: '周六', value: 'Sat' },
  { label: '周日', value: 'Sun' },
];

const WEEKDAY_KEYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const todayWeekday = () => WEEKDAY_KEYS[new Date().getDay()];

export const PRIMARY_OPTIONS: Record<'movie' | 'tv' | 'show' | 'anime', ChannelOption[]> = {
  movie: [
    { label: '全部', value: '全部' },
    { label: '热门电影', value: '热门' },
    { label: '最新电影', value: '最新' },
    { label: '豆瓣高分', value: '豆瓣高分' },
    { label: '冷门佳片', value: '冷门佳片' },
  ],
  tv: [
    { label: '全部', value: '全部' },
    { label: '最近热门', value: '最近热门' },
  ],
  show: [
    { label: '全部', value: '全部' },
    { label: '最近热门', value: '最近热门' },
  ],
  anime: [
    { label: '每日放送', value: '每日放送' },
    { label: '番剧', value: '番剧' },
    { label: '剧场版', value: '剧场版' },
  ],
};

export const SECONDARY_OPTIONS: Record<'movie' | 'tv' | 'show', ChannelOption[]> = {
  movie: [
    { label: '全部', value: '全部' },
    { label: '华语', value: '华语' },
    { label: '欧美', value: '欧美' },
    { label: '韩国', value: '韩国' },
    { label: '日本', value: '日本' },
  ],
  tv: [
    { label: '全部', value: 'tv' },
    { label: '国产', value: 'tv_domestic' },
    { label: '欧美', value: 'tv_american' },
    { label: '日本', value: 'tv_japanese' },
    { label: '韩国', value: 'tv_korean' },
    { label: '动漫', value: 'tv_animation' },
    { label: '纪录片', value: 'tv_documentary' },
  ],
  show: [
    { label: '全部', value: 'show' },
    { label: '国内', value: 'show_domestic' },
    { label: '国外', value: 'show_foreign' },
  ],
};
