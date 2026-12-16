interface PauseModalProps {
  onResume: () => void;
  onRestart: () => void;
  onOpenMenu: () => void;
  onOpenThermalGuide: () => void;
}

export function PauseModal({
  onResume,
  onRestart,
  onOpenMenu,
  onOpenThermalGuide,
}: PauseModalProps) {
  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#050a12]/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pause-title"
    >
      <div className="w-full max-w-[380px] rounded-[22px] border border-white/15 bg-[#080e18]/95 p-6 text-center shadow-2xl">
        <h2 id="pause-title" className="text-xl font-black text-white m-0 mb-2">
          توقف موقت پرواز
        </h2>
        <p className="text-sm text-slate-400 m-0 mb-5">
          شبیه‌ساز متوقف شده است. برای ادامه پرواز دکمه زیر را بزنید یا Esc را فشار دهید.
        </p>
        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="w-full rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-black py-3 px-4 text-sm cursor-pointer"
          >
            ادامه پرواز
          </button>
          <button
            type="button"
            onClick={onOpenThermalGuide}
            className="w-full rounded-xl border border-amber-400/50 bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 font-bold py-2.5 px-4 text-sm cursor-pointer"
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
