import { useState } from 'react';
import {
  FlightMode,
  GRAPHICS_QUALITY_PRESETS,
  GraphicsQuality,
  WEATHER_PRESETS,
  WeatherKey,
  WING_PALETTES,
  WingPaletteKey,
} from '../sim/constants';

interface SetupModalProps {
  weather: WeatherKey;
  mode: FlightMode;
  wing: WingPaletteKey;
  quality: GraphicsQuality;
  geminiGraphicsLoading: boolean;
  geminiGraphicsNote: string | null;
  geminiGraphicsError: string | null;
  onSelectWeather: (key: WeatherKey) => void;
  onSelectMode: (mode: FlightMode) => void;
  onSelectWing: (wing: WingPaletteKey) => void;
  onSelectQuality: (quality: GraphicsQuality) => void;
  onApplyGeminiGraphics: () => void;
  onStartFlight: () => void;
  onOpenThermalGuide: () => void;
}

const WEATHER_LIST = Object.values(WEATHER_PRESETS);
const WING_LIST = Object.values(WING_PALETTES);
const QUALITY_LIST = Object.values(GRAPHICS_QUALITY_PRESETS);

export function SetupModal({
  weather,
  mode,
  wing,
  quality,
  geminiGraphicsLoading,
  geminiGraphicsNote,
  geminiGraphicsError,
  onSelectWeather,
  onSelectMode,
  onSelectWing,
  onSelectQuality,
  onApplyGeminiGraphics,
  onStartFlight,
  onOpenThermalGuide,
}: SetupModalProps) {
  const [controlsOpen, setControlsOpen] = useState(false);
  const activeWeather = WEATHER_PRESETS[weather];

  return (
    <div
      className="fixed inset-0 z-40 pointer-events-none"
      role="dialog"
      aria-modal="false"
      aria-labelledby="setup-title"
    >
      {/* Top-left subtle site nameplate over unobstructed live Zagros 3D backdrop */}
      <div className="hidden lg:flex fixed top-5 left-5 pointer-events-none flex-col gap-1 rounded-xl border border-white/15 bg-[#081525]/82 px-3.5 py-2.5 shadow-lg">
        <div className="flex items-center gap-2">
          <span className="inline-block w-2 h-2 rounded-full bg-[#ff9100]" aria-hidden="true" />
          <span className="text-xs font-extrabold text-slate-100">
            سایت پروازی ویس · کوهستان بیشه‌کوه
          </span>
        </div>
        <div className="font-telemetry text-[11px] text-sky-300/95" dir="ltr">
          34°31′38″N 46°50′57″E · TAKEOFF 1675m AMSL
        </div>
      </div>

      {/* RTL Right-Docked Control Rail (Desktop) / Compact Bottom Control Sheet (Mobile) */}
      <aside className="pointer-events-auto fixed bottom-2.5 left-2.5 right-2.5 md:left-auto md:top-4 md:bottom-4 md:right-4 md:w-[388px] max-h-[54vh] md:max-h-none flex flex-col rounded-2xl border border-sky-200/15 bg-[#081525]/92 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-4 pt-3 pb-2.5 border-b border-white/10 bg-[#10263d]/65 shrink-0">
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <svg
                width="30"
                height="30"
                viewBox="0 0 36 36"
                fill="none"
                aria-hidden="true"
                className="shrink-0"
              >
                <path
                  d="M4 16C9 7 27 7 32 16C26 14 21 15 18 16C15 15 10 14 4 16Z"
                  fill="#ff9100"
                  stroke="#f8fafc"
                  strokeWidth="1.4"
                />
                <path d="M8 15.5L18 28M28 15.5L18 28M14 15L18 28M22 15L18 28" stroke="#94a3b8" strokeWidth="1.1" />
                <circle cx="18" cy="29.5" r="2.2" fill="#38bdf8" />
              </svg>
              <div className="min-w-0">
                <h1 id="setup-title" className="m-0 text-base sm:text-lg font-black text-white truncate">
                  شبیه‌ساز پاراگلایدر ویس
                </h1>
                <p className="m-0 text-[11px] text-sky-200/80 truncate">
                  بال ۴۲ سلولی Shark-Nose · آرامگاه ویس نازار · دشت بریموند
                </p>
              </div>
            </div>
            <span className="md:hidden font-telemetry text-[10px] text-amber-300 shrink-0" dir="ltr">
              1675m
            </span>
          </div>
        </div>

        {/* Scrollable Pre-flight Configuration */}
        <div className="flex-1 overflow-y-auto px-4 py-2.5 space-y-2.5 md:space-y-3.5">
          {/* 1. Weather */}
          <section aria-label="شرایط جوی">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-extrabold text-slate-200">شرایط جوی و باد کوهستان</span>
              <span className="font-telemetry text-[11px] text-sky-300" dir="ltr">
                {Math.round(activeWeather.windSpeed * 3.6)} km/h
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {WEATHER_LIST.map((preset) => {
                const active = weather === preset.key;
                return (
                  <button
                    key={preset.key}
                    type="button"
                    onClick={() => onSelectWeather(preset.key)}
                    className={`flex flex-col items-start rounded-xl border px-2.5 py-2 text-right transition-colors cursor-pointer ${
                      active
                        ? 'border-[#ff9100] bg-[#10263d] text-white'
                        : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-sky-400/45 hover:bg-[#10263d]/60'
                    }`}
                  >
                    <span className="text-xs font-bold leading-tight">{preset.name}</span>
                    <span className="font-telemetry text-[10px] text-slate-400 mt-0.5" dir="ltr">
                      {Math.round(preset.windSpeed * 3.6)} km/h · +{preset.thermalStrength.toFixed(1)}m/s
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="mt-1.5 mb-0 text-[11px] text-slate-400 leading-relaxed">
              {activeWeather.desc}
            </p>
          </section>

          {/* 2. Flight Mode */}
          <section aria-label="حالت پرواز">
            <div className="text-xs font-extrabold text-slate-200 mb-1.5">حالت پرواز</div>
            <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#040c17]/75 p-1 border border-white/10">
              <button
                type="button"
                onClick={() => onSelectMode('free')}
                className={`rounded-lg px-2.5 py-2 text-xs font-bold transition-colors cursor-pointer ${
                  mode === 'free'
                    ? 'bg-[#10263d] text-white border border-sky-400/60'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                }`}
              >
                پرواز آزاد (XC)
              </button>
              <button
                type="button"
                onClick={() => onSelectMode('mission')}
                className={`rounded-lg px-2.5 py-2 text-xs font-bold transition-colors cursor-pointer ${
                  mode === 'mission'
                    ? 'bg-[#10263d] text-white border border-sky-400/60'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                }`}
              >
                مسیر و فرود دقیق
              </button>
            </div>
          </section>

          {/* 3. Wing Palette */}
          <section aria-label="طرح بال">
            <div className="text-xs font-extrabold text-slate-200 mb-1.5">طرح بال مسابقه‌ای (Ripstop 3D)</div>
            <div className="grid grid-cols-4 gap-1.5">
              {WING_LIST.map((pal) => {
                const active = wing === pal.key;
                return (
                  <button
                    key={pal.key}
                    type="button"
                    onClick={() => onSelectWing(pal.key)}
                    title={pal.label}
                    className={`flex flex-col items-center rounded-xl border px-1.5 py-2 transition-colors cursor-pointer ${
                      active
                        ? 'border-[#ff9100] bg-[#10263d] text-white'
                        : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-sky-400/45'
                    }`}
                  >
                    <div className="inline-flex w-full h-2.5 rounded overflow-hidden border border-white/25 mb-1">
                      <span className="flex-1 h-full" style={{ backgroundColor: pal.main }} />
                      <span className="flex-1 h-full" style={{ backgroundColor: pal.accent }} />
                      <span className="flex-1 h-full" style={{ backgroundColor: pal.tip }} />
                    </div>
                    <span className="font-telemetry text-[10px] font-bold tracking-wider" dir="ltr">
                      {pal.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 4. Graphics Quality */}
          <section aria-label="کیفیت گرافیک">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-extrabold text-slate-200">کیفیت رندر و سایه‌ها</span>
              <span className="text-[11px] text-slate-400">
                {GRAPHICS_QUALITY_PRESETS[quality].shortLabel}
              </span>
            </div>
            <div className="grid grid-cols-5 gap-1 rounded-xl bg-[#040c17]/75 p-1 border border-white/10">
              {QUALITY_LIST.map((q) => {
                const active = quality === q.key;
                return (
                  <button
                    key={q.key}
                    type="button"
                    data-testid={`quality-${q.key}`}
                    onClick={() => onSelectQuality(q.key)}
                    className={`rounded-lg py-1.5 text-[11px] font-bold transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#10263d] text-[#ff9100] border border-[#ff9100]/60'
                        : 'text-slate-400 hover:text-slate-200 border border-transparent'
                    }`}
                  >
                    {q.shortLabel}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Collapsible Controls Drawer */}
          <section className="rounded-xl border border-white/10 bg-[#040c17]/55 overflow-hidden">
            <button
              type="button"
              onClick={() => setControlsOpen((v) => !v)}
              aria-expanded={controlsOpen}
              className="w-full flex items-center justify-between px-3 py-2 text-xs font-bold text-slate-200 hover:bg-white/[0.04] cursor-pointer"
            >
              <span>کلیدهای کنترل پرواز</span>
              <span className="font-telemetry text-sky-300 text-[11px]" dir="ltr">
                {controlsOpen ? '▲' : 'W A S D · Shift · C'}
              </span>
            </button>
            {controlsOpen && (
              <div className="px-3 pb-2.5 pt-1 border-t border-white/10 space-y-1.5 text-[11px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-300">اینفلیشن و دویدن روی شیب</span>
                  <span className="font-telemetry text-amber-300" dir="ltr">W / ↑</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-300">ترمز چپ و راست (گردش)</span>
                  <span className="font-telemetry text-amber-300" dir="ltr">A / D · ← / →</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-300">ترمز دوطرفه / فلیر فرود</span>
                  <span className="font-telemetry text-amber-300" dir="ltr">S / ↓</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-300">اسپیدبار / دوربین / ترمال / مخفی HUD</span>
                  <span className="font-telemetry text-amber-300" dir="ltr">Shift · C · T · H</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-300">تیکاف فوری / ریست / توقف</span>
                  <span className="font-telemetry text-amber-300" dir="ltr">F · R · Esc</span>
                </div>
              </div>
            )}
          </section>

          {(geminiGraphicsNote || geminiGraphicsError) && (
            <div
              className={`rounded-xl border px-3 py-2 text-[11px] leading-relaxed ${
                geminiGraphicsError
                  ? 'border-amber-400/40 bg-amber-500/10 text-amber-200'
                  : 'border-emerald-400/40 bg-emerald-500/10 text-emerald-200'
              }`}
            >
              {geminiGraphicsError ?? `Gemini 4: ${geminiGraphicsNote}`}
            </div>
          )}
        </div>

        {/* Sticky Action Footer */}
        <div className="px-4 py-3 border-t border-white/10 bg-[#081525] space-y-2 shrink-0">
          <button
            type="button"
            data-start="true"
            onClick={onStartFlight}
            className="w-full rounded-xl bg-[#ff9100] hover:bg-[#ff9f24] active:bg-[#e58200] text-[#081525] font-black text-sm sm:text-base py-3 px-4 shadow-lg transition-colors cursor-pointer"
          >
            شروع پرواز از تیکاف بیشه‌کوه
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              data-testid="open-thermal-guide-setup"
              onClick={onOpenThermalGuide}
              className="flex-1 rounded-xl border border-amber-400/35 bg-[#10263d]/70 hover:bg-[#10263d] text-amber-200 font-bold text-[11px] py-2 px-2.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              راهنمای ترمال [G]
            </button>
            <button
              type="button"
              data-testid="gemini-graphics-btn"
              disabled={geminiGraphicsLoading}
              onClick={onApplyGeminiGraphics}
              className="flex-1 rounded-xl border border-emerald-400/35 bg-emerald-500/10 hover:bg-emerald-500/20 disabled:opacity-60 text-emerald-200 font-bold text-[11px] py-2 px-2.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              {geminiGraphicsLoading ? 'تنظیم نور...' : 'بهینه‌سازی نور Gemini 4'}
            </button>
          </div>
          <p className="m-0 text-center text-[10px] text-slate-500">
            محیط گرافیکی رویه‌ای برای تجربه پرواز تفریحی — جایگزین آموزش واقعی نیست
          </p>
        </div>
      </aside>
    </div>
  );
}
