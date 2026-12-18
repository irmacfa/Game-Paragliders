export const BASE_MSL = 1300;
export const WORLD_SIZE = 12000;
export const WORLD_HALF = WORLD_SIZE / 2;

export const TAKEOFF_POS = { x: 0, z: -12 } as const;
export const SHRINE_POS = { x: 270, z: -155 } as const;
export const LZ_POS = { x: -240, z: 1850 } as const;
export const VILLAGE_POS = { x: 880, z: 2350 } as const;
export const PILOT_STAND_H = 0.96;

export type WeatherKey = 'spring_morning' | 'noon_thermal' | 'golden_hour' | 'pro_gusty';
export type FlightMode = 'free' | 'mission';
export type WingPaletteKey = 'sunset' | 'zagros' | 'neon' | 'persian';
export type GraphicsQuality = 'auto' | 'low' | 'medium' | 'high' | 'ultra';
export type FlightHudMode = 'full' | 'minimal' | 'hidden';
export type FlightPhase = 'MENU' | 'GROUND' | 'FLYING' | 'LANDED' | 'CRASHED';
export type GameScreenState = 'title' | 'playing' | 'paused' | 'gameover';
export type CameraMode = 0 | 1 | 2 | 3;

export interface GraphicsQualityProfile {
  key: GraphicsQuality;
  label: string;
  shortLabel: string;
  desc: string;
  maxPixelRatio: number;
  shadowsEnabled: boolean;
  shadowMapSize: number;
  bloomEnabled: boolean;
  cloudDensity: number;
}

export const GRAPHICS_QUALITY_PRESETS: Record<GraphicsQuality, GraphicsQualityProfile> = {
  auto: {
    key: 'auto',
    label: 'خودکار (پیشنهادی)',
    shortLabel: 'خودکار',
    desc: 'تنظیم هوشمند بر اساس توان گرافیکی دستگاه',
    maxPixelRatio: 1.75,
    shadowsEnabled: true,
    shadowMapSize: 2048,
    bloomEnabled: true,
    cloudDensity: 1.0,
  },
  low: {
    key: 'low',
    label: 'سبک (Performance)',
    shortLabel: 'سبک',
    desc: 'نرخ فریم حداکثری، بدون سایه و افکت پس‌پردازش',
    maxPixelRatio: 1.0,
    shadowsEnabled: false,
    shadowMapSize: 1024,
    bloomEnabled: false,
    cloudDensity: 0.45,
  },
  medium: {
    key: 'medium',
    label: 'متوسط (Balanced)',
    shortLabel: 'متوسط',
    desc: 'تعادل میان وضوح تصویر و نرمی اجرا',
    maxPixelRatio: 1.35,
    shadowsEnabled: true,
    shadowMapSize: 1024,
    bloomEnabled: false,
    cloudDensity: 0.75,
  },
  high: {
    key: 'high',
    label: 'بالا (High HD)',
    shortLabel: 'بالا',
    desc: 'سایه‌های نرم و نورپردازی اتمسفریک کامل',
    maxPixelRatio: 1.75,
    shadowsEnabled: true,
    shadowMapSize: 2048,
    bloomEnabled: true,
    cloudDensity: 1.0,
  },
  ultra: {
    key: 'ultra',
    label: 'نهایی (Ultra)',
    shortLabel: 'نهایی',
    desc: 'حداکثر رزولوشن، سایه‌های دقیق و ابرهای متراکم',
    maxPixelRatio: 2.0,
    shadowsEnabled: true,
    shadowMapSize: 2048,
    bloomEnabled: true,
    cloudDensity: 1.0,
  },
};

export interface ResolvedGraphicsSettings {
  effectiveTier: Exclude<GraphicsQuality, 'auto'>;
  pixelRatio: number;
  shadowsEnabled: boolean;
  shadowMapSize: number;
  bloomEnabled: boolean;
  cloudDensity: number;
}

export function resolveGraphicsProfile(
  quality: GraphicsQuality,
  isSoftwareGl: boolean,
  devicePixelRatio = 1
): ResolvedGraphicsSettings {
  const safeDpr = Number.isFinite(devicePixelRatio) && devicePixelRatio > 0 ? devicePixelRatio : 1;
  if (isSoftwareGl && quality === 'auto') {
    return {
      effectiveTier: 'low',
      pixelRatio: 1,
      shadowsEnabled: false,
      shadowMapSize: 1024,
      bloomEnabled: false,
      cloudDensity: 0.55,
    };
  }
  const effectiveTier: Exclude<GraphicsQuality, 'auto'> =
    quality === 'auto' ? (safeDpr > 1.5 ? 'high' : 'high') : quality;
  const preset = GRAPHICS_QUALITY_PRESETS[effectiveTier];
  return {
    effectiveTier,
    pixelRatio: isSoftwareGl ? 1 : Math.min(safeDpr, preset.maxPixelRatio),
    shadowsEnabled: !isSoftwareGl && preset.shadowsEnabled,
    shadowMapSize: preset.shadowMapSize,
    bloomEnabled: !isSoftwareGl && preset.bloomEnabled,
    cloudDensity: preset.cloudDensity,
  };
}

export interface WeatherPreset {
  key: WeatherKey;
  label: string;
  name: string;
  desc: string;
  windDirDeg: number;
  windSpeed: number;
  gustAmp: number;
  thermalCount: number;
  thermalStrength: number;
  turbulence: number;
  sunElev: number;
  sunAzim: number;
  skyTop: number;
  skyHorizon: number;
  fogColor: number;
  fogDensity: number;
  sunColor: number;
  sunIntensity: number;
}

export const WEATHER_PRESETS: Record<WeatherKey, WeatherPreset> = {
  spring_morning: {
    key: 'spring_morning',
    label: 'صبح بهاری زاگرس',
    name: 'صبح بهاری',
    desc: 'نور شفاف صبح، باد ۱۲ km/h جنوب‌غرب، ریج‌سورینگ آرام و بدون آشفتگی',
    windDirDeg: 205,
    windSpeed: 3.5,
    gustAmp: 0.35,
    thermalCount: 7,
    thermalStrength: 2.6,
    turbulence: 0.1,
    sunElev: 32,
    sunAzim: 118,
    skyTop: 0x114780,
    skyHorizon: 0xc2e2f7,
    fogColor: 0xbcdaf0,
    fogDensity: 0.00012,
    sunColor: 0xfff5dc,
    sunIntensity: 1.7,
  },
  noon_thermal: {
    key: 'noon_thermal',
    label: 'ظهر ترمالی (پرواز کراس‌کانتری)',
    name: 'ظهر ترمالی زاگرس',
    desc: 'نور ظهر، باد ۱۸ km/h، ترمال‌های قوی زیر ابرهای کومولوس تا +۴.۸ m/s',
    windDirDeg: 212,
    windSpeed: 5.0,
    gustAmp: 1.1,
    thermalCount: 14,
    thermalStrength: 4.8,
    turbulence: 0.42,
    sunElev: 60,
    sunAzim: 185,
    skyTop: 0x0b4382,
    skyHorizon: 0xcce5f8,
    fogColor: 0xc8e0f2,
    fogDensity: 0.0001,
    sunColor: 0xffffff,
    sunIntensity: 1.95,
  },
  golden_hour: {
    key: 'golden_hour',
    label: 'عصر طلایی بیشه‌کوه',
    name: 'عصر طلایی بیشه‌کوه',
    desc: 'سایه‌های بلند طلایی غروب روی صخره‌ها و دشت بریموند، ریج مخملی ۱۶ km/h',
    windDirDeg: 198,
    windSpeed: 4.5,
    gustAmp: 0.3,
    thermalCount: 5,
    thermalStrength: 2.1,
    turbulence: 0.1,
    sunElev: 12,
    sunAzim: 256,
    skyTop: 0x162d54,
    skyHorizon: 0xf6a964,
    fogColor: 0xdf9f6c,
    fogDensity: 0.00015,
    sunColor: 0xffa95c,
    sunIntensity: 1.85,
  },
  pro_gusty: {
    key: 'pro_gusty',
    label: 'باد تند و چالشی (SIV)',
    name: 'باد تند چالشی (SIV)',
    desc: 'باد ۲۷ km/h با گاست، کلاپس نامتقارن لبه بال و روتور پشت کوه',
    windDirDeg: 222,
    windSpeed: 7.5,
    gustAmp: 2.4,
    thermalCount: 12,
    thermalStrength: 5.4,
    turbulence: 0.85,
    sunElev: 46,
    sunAzim: 215,
    skyTop: 0x173a61,
    skyHorizon: 0xb7c9d9,
    fogColor: 0xaabcc9,
    fogDensity: 0.00016,
    sunColor: 0xfef3dc,
    sunIntensity: 1.55,
  },
};

export interface WingPalette {
  key: WingPaletteKey;
  label: string;
  name: string;
  main: string;
  accent: string;
  tip: string;
  under: string;
  stripe: string;
}

export const WING_PALETTES: Record<WingPaletteKey, WingPalette> = {
  sunset: {
    key: 'sunset',
    label: 'غروب زاگرس (قرمز و طلایی)',
    name: 'ZAGROS',
    main: '#ef4444',
    accent: '#f97316',
    tip: '#fde047',
    under: '#f8fafc',
    stripe: '#7f1d1d',
  },
  zagros: {
    key: 'zagros',
    label: 'آسمان شاهو (آبی فیروزه‌ای)',
    name: 'SHAHU',
    main: '#0369a1',
    accent: '#38bdf8',
    tip: '#f8fafc',
    under: '#e0f2fe',
    stripe: '#0c4a6e',
  },
  neon: {
    key: 'neon',
    label: 'کربن و سبز نئون',
    name: 'APEX',
    main: '#18181b',
    accent: '#84cc16',
    tip: '#d9f99d',
    under: '#27272a',
    stripe: '#4d7c0f',
  },
  persian: {
    key: 'persian',
    label: 'سه‌رنگ پرچم',
    name: 'IRAN',
    main: '#059669',
    accent: '#f8fafc',
    tip: '#e11d48',
    under: '#f1f5f9',
    stripe: '#064e3b',
  },
};

export interface MissionCheckpoint {
  name: string;
  x: number;
  y: number;
  z: number;
  r: number;
  done: boolean;
}

export const INITIAL_CHECKPOINTS: ReadonlyArray<Omit<MissionCheckpoint, 'done'>> = [
  { name: 'خروج از کاسه تیکاف ویس', x: -55, y: 425, z: 220, r: 58 },
  { name: 'فراز آرامگاه ویس نازار', x: 260, y: 500, z: -120, r: 65 },
  { name: 'دیواره غربی بیشه‌کوه', x: -750, y: 495, z: 160, r: 70 },
  { name: 'عبور از جاده کرمانشاه–روانسر', x: -320, y: 220, z: 1350, r: 75 },
];

export const CAMERA_MODE_NAMES: Record<CameraMode, string> = {
  0: 'تعقیب',
  1: 'اول‌شخص خلبان',
  2: 'گوپرو بال',
  3: 'نمای نزدیک تجهیزات',
};

export interface RadioHudState {
  id: string;
  caller: string;
  channel: string;
  textFa: string;
  intensity?: 'normal' | 'furious';
}

export interface TelemetrySnapshot {
  phase: FlightPhase;
  altMSL: number;
  altAGL: number;
  airspeedKmh: number;
  groundspeedKmh: number;
  vario: number;
  headingDeg: number;
  compassDir: string;
  glideRatio: string;
  leftBrake: number;
  rightBrake: number;
  speedBar: number;
  inflation: number;
  flightTime: number;
  distanceFlownKm: number;
  stalling: boolean;
  collapseAmt: number;
  promptText: string;
  alertText: string;
  windText: string;
  nextCheckpointName: string | null;
  allCheckpointsDone: boolean;
  offARiser: boolean;
  activeRadio: RadioHudState | null;
}

export interface FlightResult {
  outcome: 'LANDED' | 'CRASHED';
  title: string;
  desc: string;
  flightTime: number;
  maxAltMSL: number;
  distanceFlownKm: number;
  maxVario: number;
}
