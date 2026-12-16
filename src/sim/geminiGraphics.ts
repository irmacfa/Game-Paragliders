import { WEATHER_PRESETS, WeatherKey } from './constants';

export interface GeminiGraphicsConfig {
  model: string;
  titleFa: string;
  skyTop: string;
  skyHorizon: string;
  sunColor: string;
  fogColor: string;
  fogDensity: number;
  sunIntensity: number;
  hemiSkyColor: string;
  hemiGroundColor: string;
  hemiIntensity: number;
  exposure: number;
  bloomStrength: number;
  bloomThreshold: number;
  cirrusOpacity: number;
  valleyMistOpacity: number;
  rockWarmth: number;
  meadowSaturation: number;
  canopyTranslucency: number;
}

function clamp(v: number, min: number, max: number, fallback: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return fallback;
  return Math.max(min, Math.min(max, v));
}

function sanitizeHexColor(val: unknown, fallback: string): string {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  return /^#[0-9a-fA-F]{6}$/.test(trimmed) ? trimmed : fallback;
}

export function hexIntToCss(hex: number): string {
  return `#${hex.toString(16).padStart(6, '0')}`;
}

export function getDefaultGraphicsConfig(weatherKey: WeatherKey): GeminiGraphicsConfig {
  const p = WEATHER_PRESETS[weatherKey];
  const isGolden = weatherKey === 'golden_hour';
  const isGusty = weatherKey === 'pro_gusty';
  const isNoon = weatherKey === 'noon_thermal';

  return {
    model: 'gemini-4-hydrogen-baseline',
    titleFa: isGolden
      ? 'نورپردازی غروب طلایی زاگرس با مه دره و درخشش صخره‌های آهکی'
      : isNoon
        ? 'رندر اتمسفریک ظهر ترمالی با آسمان عمیق و سایه‌های پرکنتراست'
        : isGusty
          ? 'فضاسازی کوهستانی پرباد با مه ارتفاع بالا و کنتراست سنگی'
          : 'رندر شفاف بهاری بیشه‌کوه با پراکندگی نوری ریلی و مه ملایم دشت',
    skyTop: hexIntToCss(p.skyTop),
    skyHorizon: hexIntToCss(p.skyHorizon),
    sunColor: hexIntToCss(p.sunColor),
    fogColor: hexIntToCss(p.fogColor),
    fogDensity: p.fogDensity,
    sunIntensity: p.sunIntensity,
    hemiSkyColor: isGolden ? '#ffd1a4' : isGusty ? '#b9cde0' : '#d4ecff',
    hemiGroundColor: isGolden ? '#7d573a' : '#705d44',
    hemiIntensity: isNoon ? 0.88 : 0.82,
    exposure: isGolden ? 1.14 : isNoon ? 1.06 : 1.1,
    bloomStrength: isGolden ? 0.34 : 0.24,
    bloomThreshold: isGolden ? 0.82 : 0.88,
    cirrusOpacity: isGusty ? 0.52 : isGolden ? 0.42 : 0.32,
    valleyMistOpacity: isGolden ? 0.22 : isNoon ? 0.08 : 0.12,
    rockWarmth: isGolden ? 1.24 : 1.04,
    meadowSaturation: isNoon ? 1.12 : isGolden ? 1.06 : 1.15,
    canopyTranslucency: isGolden ? 0.48 : 0.38,
  };
}

export function sanitizeGeminiGraphicsConfig(
  raw: Partial<GeminiGraphicsConfig>,
  weatherKey: WeatherKey
): GeminiGraphicsConfig {
  const base = getDefaultGraphicsConfig(weatherKey);
  return {
    model: typeof raw.model === 'string' && raw.model.trim() ? raw.model.trim() : 'gemini-4-hydrogen',
    titleFa:
      typeof raw.titleFa === 'string' && raw.titleFa.trim()
        ? raw.titleFa.trim().slice(0, 140)
        : base.titleFa,
    skyTop: sanitizeHexColor(raw.skyTop, base.skyTop),
    skyHorizon: sanitizeHexColor(raw.skyHorizon, base.skyHorizon),
    sunColor: sanitizeHexColor(raw.sunColor, base.sunColor),
    fogColor: sanitizeHexColor(raw.fogColor, base.fogColor),
    fogDensity: clamp(raw.fogDensity ?? base.fogDensity, 0.00005, 0.00032, base.fogDensity),
    sunIntensity: clamp(raw.sunIntensity ?? base.sunIntensity, 1.1, 2.5, base.sunIntensity),
    hemiSkyColor: sanitizeHexColor(raw.hemiSkyColor, base.hemiSkyColor),
    hemiGroundColor: sanitizeHexColor(raw.hemiGroundColor, base.hemiGroundColor),
    hemiIntensity: clamp(raw.hemiIntensity ?? base.hemiIntensity, 0.45, 1.35, base.hemiIntensity),
    exposure: clamp(raw.exposure ?? base.exposure, 0.85, 1.35, base.exposure),
    bloomStrength: clamp(raw.bloomStrength ?? base.bloomStrength, 0.05, 0.55, base.bloomStrength),
    bloomThreshold: clamp(raw.bloomThreshold ?? base.bloomThreshold, 0.68, 0.96, base.bloomThreshold),
    cirrusOpacity: clamp(raw.cirrusOpacity ?? base.cirrusOpacity, 0.05, 0.75, base.cirrusOpacity),
    valleyMistOpacity: clamp(
      raw.valleyMistOpacity ?? base.valleyMistOpacity,
      0.05,
      0.55,
      base.valleyMistOpacity
    ),
    rockWarmth: clamp(raw.rockWarmth ?? base.rockWarmth, 0.8, 1.45, base.rockWarmth),
    meadowSaturation: clamp(
      raw.meadowSaturation ?? base.meadowSaturation,
      0.8,
      1.45,
      base.meadowSaturation
    ),
    canopyTranslucency: clamp(
      raw.canopyTranslucency ?? base.canopyTranslucency,
      0.15,
      0.7,
      base.canopyTranslucency
    ),
  };
}
