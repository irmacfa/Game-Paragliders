import {
  FlightMode,
  WEATHER_PRESETS,
  WeatherKey,
  WING_PALETTES,
  WingPaletteKey,
} from '../sim/constants';

interface SetupModalProps {
  weather: WeatherKey;
  mode: FlightMode;
  wing: WingPaletteKey;
  geminiGraphicsLoading: boolean;
  geminiGraphicsNote: string | null;
  geminiGraphicsError: string | null;
  onSelectWeather: (key: WeatherKey) => void;
  onSelectMode: (mode: FlightMode) => void;
  onSelectWing: (wing: WingPaletteKey) => void;
  onApplyGeminiGraphics: () => void;
  onStartFlight: () => void;
  onOpenThermalGuide: () => void;
}

const WEATHER_LIST = Object.values(WEATHER_PRESETS);
const WING_LIST = Object.values(WING_PALETTES);

export function SetupModal({
  weather,
  mode,
  wing,
  geminiGraphicsLoading,
  geminiGraphicsNote,
  geminiGraphicsError,
  onSelectWeather,
  onSelectMode,
  onSelectWing,
  onApplyGeminiGraphics,
  onStartFlight,
  onOpenThermalGuide,
}: SetupModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#040911]/45 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="setup-title"
    >
      <div className="w-full max-w-[840px] max-h-[94vh] overflow-y-auto rounded-[22px] border border-white/15 bg-[#080e18]/94 px-6 py-5 shadow-2xl">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 border-b border-white/10 pb-3.5 mb-4">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-3">
              <svg
                width="34"
                height="34"
                viewBox="0 0 36 36"
                fill="none"
                aria-hidden="true"
                className="shrink-0"
              >
                <path
                  d="M4 16C9 7 27 7 32 16C26 14 21 15 18 16C15 15 10 14 4 16Z"
                  fill="#38bdf8"
                  stroke="#f8fafc"
                  strokeWidth="1.5"
                />
                <path d="M8 15.5L18 28M28 15.5L18 28M14 15L18 28M22 15L18 28" stroke="#94a3b8" strokeWidth="1.1" />
                <circle cx="18" cy="29.5" r="2.2" fill="#fde047" />
              </svg>
              <h1
                id="setup-title"
                className="m-0 text-xl sm:text-2xl font-black text-sky-300"
              >
                شبیه‌ساز گرافیکی پاراگلایدر — سایت ویس کرمانشاه (HD)
              </h1>
            </div>
            <p className="mt-1.5 mb-0 text-xs sm:text-sm text-slate-400">
              تیکاف واقعی از بیشه‌کوه (۱۶۷۵m) · بال ۳۴ سلولی Shark-Nose · خلبان و کاکپیت GPS زنده · آرامگاه سلجوقی ویس نازار
            </p>
          </div>
          <div className="font-telemetry text-xs text-sky-300 whitespace-nowrap shrink-0 pt-1" dir="ltr">
            34°31′38″N 46°50′57″E · 1675m
          </div>
        </div>

        <div className="text-sm font-bold text-slate-200 mt-3 mb-2">
          ۱. شرایط جوی، نور خورشید و باد کوهستان
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {WEATHER_LIST.map((preset) => {
            const active = weather === preset.key;
            return (
              <button
                key={preset.key}
                type="button"
                onClick={() => onSelectWeather(preset.key)}
                className={`flex flex-col items-stretch justify-start rounded-xl border p-3 text-right transition-colors cursor-pointer ${
                  active
                    ? 'border-sky-400 bg-sky-500/20 text-white'
                    : 'border-white/10 bg-white/5 text-slate-100 hover:border-sky-400/50 hover:bg-sky-500/10'
                }`}
              >
                <span className="block w-full text-right text-sm font-bold mb-1">{preset.label}</span>
                <span className="block w-full text-right text-xs text-slate-400 leading-relaxed">{preset.desc}</span>
              </button>
            );
          })}
        </div>

        <div className="text-sm font-bold text-slate-200 mt-4 mb-2">۲. حالت پرواز</div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => onSelectMode('free')}
            className={`flex flex-col items-stretch justify-start rounded-xl border p-3 text-right transition-colors cursor-pointer ${
              mode === 'free'
                ? 'border-sky-400 bg-sky-500/20 text-white'
                : 'border-white/10 bg-white/5 text-slate-100 hover:border-sky-400/50 hover:bg-sky-500/10'
            }`}
          >
            <span className="block w-full text-right text-sm font-bold mb-1">پرواز آزاد و ترمال‌گیری (XC)</span>
            <span className="block w-full text-right text-xs text-slate-400 leading-relaxed">
              ساعت‌ها روی دیواره بیشه‌کوه و فراز آرامگاه ویس نازار پرواز کن و در دشت بنشین
            </span>
          </button>
          <button
            type="button"
            onClick={() => onSelectMode('mission')}
            className={`flex flex-col items-stretch justify-start rounded-xl border p-3 text-right transition-colors cursor-pointer ${
              mode === 'mission'
                ? 'border-sky-400 bg-sky-500/20 text-white'
                : 'border-white/10 bg-white/5 text-slate-100 hover:border-sky-400/50 hover:bg-sky-500/10'
            }`}
          >
            <span className="block w-full text-right text-sm font-bold mb-1">مسیر چالشی و فرود دقیق</span>
            <span className="block w-full text-right text-xs text-slate-400 leading-relaxed">
              عبور از گیت‌های بیشه‌کوه و آرامگاه تا دایره فرود LZ کنار جاده روانسر
            </span>
          </button>
        </div>

        <div className="text-sm font-bold text-slate-200 mt-4 mb-2">
          ۳. طرح بال پاراگلایدر مسابقه‌ای (Ripstop 3D)
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {WING_LIST.map((pal) => {
            const active = wing === pal.key;
            return (
              <button
                key={pal.key}
                type="button"
                onClick={() => onSelectWing(pal.key)}
                className={`flex flex-col items-start justify-start rounded-xl border p-3 text-right transition-colors cursor-pointer ${
                  active
                    ? 'border-sky-400 bg-sky-500/20 text-white'
                    : 'border-white/10 bg-white/5 text-slate-100 hover:border-sky-400/50 hover:bg-sky-500/10'
                }`}
              >
                <div className="inline-flex w-10 h-3 rounded overflow-hidden border border-white/30 mb-1.5">
                  <span className="flex-1 h-full" style={{ backgroundColor: pal.main }} />
                  <span className="flex-1 h-full" style={{ backgroundColor: pal.accent }} />
                  <span className="flex-1 h-full" style={{ backgroundColor: pal.tip }} />
                </div>
                <span className="block w-full text-right text-xs sm:text-sm font-bold">{pal.label}</span>
              </button>
            );
          })}
        </div>

        <div className="mt-4 rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5 grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-1.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-300">بالا کشیدن بال (اینفلیشن) و دویدن</span>
            <span className="font-telemetry text-amber-300 whitespace-nowrap" dir="ltr">W / ↑</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-300">ترمز دوطرفه / فلیر فرود</span>
            <span className="font-telemetry text-amber-300 whitespace-nowrap" dir="ltr">S / ↓</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-300">ترمز چپ و راست (گردش)</span>
            <span className="font-telemetry text-amber-300 whitespace-nowrap" dir="ltr">A / D · ← / →</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-300">رکاب اسپیدبار (سرعت بیشتر)</span>
            <span className="font-telemetry text-amber-300 whitespace-nowrap" dir="ltr">Shift</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-300">تغییر دوربین / ترمال‌ها / توقف</span>
            <span className="font-telemetry text-amber-300 whitespace-nowrap" dir="ltr">C / T / Esc</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-300">تیکاف سریع / ریست به تیکاف ویس</span>
            <span className="font-telemetry text-amber-300 whitespace-nowrap" dir="ltr">F / R</span>
          </div>
        </div>

        {(geminiGraphicsNote || geminiGraphicsError) && (
          <div
            className={`mt-3 rounded-xl border px-3.5 py-2 text-xs ${
              geminiGraphicsError
                ? 'border-amber-400/40 bg-amber-500/10 text-amber-200'
                : 'border-emerald-400/40 bg-emerald-500/10 text-emerald-200'
            }`}
          >
            {geminiGraphicsError ?? `Gemini 4 Hydrogen: ${geminiGraphicsNote}`}
          </div>
        )}

        <div className="mt-4 flex flex-col sm:flex-row gap-2.5">
          <button
            type="button"
            data-start="true"
            onClick={onStartFlight}
            className="flex-1 rounded-xl bg-sky-500 hover:bg-sky-400 active:bg-sky-600 text-slate-950 font-black text-base py-3.5 px-6 shadow-lg transition-colors cursor-pointer"
          >
            ورود به سایت ویس کرمانشاه و شروع پرواز
          </button>
          <button
            type="button"
            data-testid="gemini-graphics-btn"
            disabled={geminiGraphicsLoading}
            onClick={onApplyGeminiGraphics}
            className="sm:w-auto rounded-xl border border-emerald-400/50 bg-emerald-500/15 hover:bg-emerald-500/25 disabled:opacity-60 text-emerald-200 font-bold text-sm py-3.5 px-4 transition-colors cursor-pointer whitespace-nowrap"
          >
            {geminiGraphicsLoading ? 'تنظیم گرافیک...' : 'گرافیک با Gemini 4'}
          </button>
          <button
            type="button"
            data-testid="open-thermal-guide-setup"
            onClick={onOpenThermalGuide}
            className="sm:w-auto rounded-xl border border-amber-400/50 bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 font-bold text-sm py-3.5 px-5 transition-colors cursor-pointer whitespace-nowrap"
          >
            راهنمای کامل ترمال فلایینگ [G]
          </button>
        </div>
      </div>
    </div>
  );
}
