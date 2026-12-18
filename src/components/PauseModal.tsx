import { GRAPHICS_QUALITY_PRESETS, GraphicsQuality } from '../sim/constants';

interface PauseModalProps {
  quality: GraphicsQuality;
  onSelectQuality: (quality: GraphicsQuality) => void;
  onResume: () => void;
  onRestart: () => void;
  onOpenMenu: () => void;
  onOpenThermalGuide: () => void;
}

const QUALITY_LIST = Object.values(GRAPHICS_QUALITY_PRESETS);

export function PauseModal({
  quality,
  onSelectQuality,
  onResume,
  onRestart,
  onOpenMenu,
  onOpenThermalGuide,
}: PauseModalProps) {
  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#040c17]/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pause-title"
    >
      <div className="w-full max-w-[400px] rounded-[22px] border border-sky-200/15 bg-[#081525]/96 p-6 text-center shadow-2xl">
        <h2 id="pause-title" className="text-xl font-black text-white m-0 mb-2">
          توقف موقت پرواز
        </h2>
        <p className="text-sm text-slate-400 m-0 mb-4">
          شبیه‌ساز متوقف شده است. برای ادامه پرواز دکمه زیر را بزنید یا Esc را فشار دهید.
        </p>

        <div className="mb-4 text-right">
          <div className="text-xs font-bold text-slate-300 mb-1.5">کیفیت گرافیک</div>
          <div className="grid grid-cols-5 gap-1 rounded-xl bg-[#040c17]/80 p-1 border border-white/10">
            {QUALITY_LIST.map((q) => {
              const active = quality === q.key;
              return (
                <button
                  key={q.key}
                  type="button"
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
        </div>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="w-full rounded-xl bg-[#ff9100] hover:bg-[#ff9f24] text-[#081525] font-black py-3 px-4 text-sm cursor-pointer"
          >
            ادامه پرواز
          </button>
          <button
            type="button"
            onClick={onOpenThermalGuide}
            className="w-full rounded-xl border border-amber-400/45 bg-[#10263d]/70 hover:bg-[#10263d] text-amber-200 font-bold py-2.5 px-4 text-sm cursor-pointer"
          >
            راهنمای کامل ترمال فلایینگ [G]
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="w-full rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-white font-bold py-2.5 px-4 text-sm cursor-pointer"
          >
            شروع مجدد از تیکاف ویس
          </button>
          <button
            type="button"
            onClick={onOpenMenu}
            className="w-full rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-slate-300 font-bold py-2.5 px-4 text-sm cursor-pointer"
          >
            بازگشت به منوی تنظیمات
          </button>
        </div>
      </div>
    </div>
  );
}
