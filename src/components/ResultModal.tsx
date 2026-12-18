import { FlightResult } from '../sim/constants';
import { formatFlightTime } from '../sim/physics';

interface ResultModalProps {
  result: FlightResult;
  onFlyAgain: () => void;
  onOpenMenu: () => void;
}

export function ResultModal({ result, onFlyAgain, onOpenMenu }: ResultModalProps) {
  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#040c17]/80 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="result-title"
    >
      <div className="w-full max-w-[460px] rounded-[22px] border border-sky-200/15 bg-[#081525]/96 p-6 text-center shadow-2xl">
        <div className="text-[11px] font-bold text-[#ff9100] tracking-wide mb-1">
          گزارش پرواز · سایت ویس کرمانشاه
        </div>
        <h2 id="result-title" className="text-xl font-black text-white m-0 mb-2">
          {result.title}
        </h2>
        <p className="text-sm text-slate-300 m-0 mb-5 leading-relaxed">{result.desc}</p>

        <div className="grid grid-cols-2 gap-2.5 mb-5 text-right">
          <div className="rounded-xl border border-white/10 bg-[#10263d]/60 p-3">
            <span className="block text-xs text-slate-400">مدت پرواز</span>
            <span className="font-telemetry text-lg font-extrabold text-white" dir="ltr">
              {formatFlightTime(result.flightTime)}
            </span>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#10263d]/60 p-3">
            <span className="block text-xs text-slate-400">اوج ارتفاع (MSL)</span>
            <span className="font-telemetry text-lg font-extrabold text-[#ff9100]" dir="ltr">
              {Math.round(result.maxAltMSL)} m
            </span>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#10263d]/60 p-3">
            <span className="block text-xs text-slate-400">مسافت طی‌شده</span>
            <span className="font-telemetry text-lg font-extrabold text-sky-300" dir="ltr">
              {result.distanceFlownKm.toFixed(2)} km
            </span>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#10263d]/60 p-3">
            <span className="block text-xs text-slate-400">بهترین ترمال</span>
            <span className="font-telemetry text-lg font-extrabold text-emerald-400" dir="ltr">
              +{result.maxVario.toFixed(1)} m/s
            </span>
          </div>
        </div>

        <div className="flex gap-2.5">
          <button
            type="button"
            data-start="true"
            onClick={onFlyAgain}
            className="flex-1 rounded-xl bg-[#ff9100] hover:bg-[#ff9f24] text-[#081525] font-black py-3 px-4 text-sm cursor-pointer"
          >
            پرواز مجدد از تیکاف ویس
          </button>
          <button
            type="button"
            onClick={onOpenMenu}
            className="rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-slate-200 font-bold py-3 px-4 text-sm cursor-pointer"
          >
            منو
          </button>
        </div>

        <p className="mt-4 mb-0 text-[10px] text-slate-500">
          شبیه‌ساز سرگرمی و آشنایی با سایت — جایگزین آموزش پروازی رسمی نیست
        </p>
      </div>
    </div>
  );
}
