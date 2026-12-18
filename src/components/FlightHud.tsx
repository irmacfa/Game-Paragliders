import { RefObject } from 'react';
import { formatFlightTime } from '../sim/physics';
import { FlightHudMode, TelemetrySnapshot } from '../sim/constants';

interface FlightHudProps {
  telemetry: TelemetrySnapshot;
  cameraLabel: string;
  hudMode: FlightHudMode;
  showThermals: boolean;
  audioEnabled: boolean;
  radioEnabled: boolean;
  minimapRef: RefObject<HTMLCanvasElement | null>;
  onCycleCamera: () => void;
  onCycleHudMode: () => void;
  onToggleThermals: () => void;
  onToggleAudio: () => void;
  onToggleRadio: () => void;
  onQuickLaunch: () => void;
  onReset: () => void;
  onPause: () => void;
  onOpenMenu: () => void;
  onOpenThermalGuide: () => void;
  onTouchKey: (code: string, active: boolean) => void;
}

export function FlightHud({
  telemetry,
  cameraLabel,
  hudMode,
  showThermals,
  audioEnabled,
  radioEnabled,
  minimapRef,
  onCycleCamera,
  onCycleHudMode,
  onToggleThermals,
  onToggleAudio,
  onToggleRadio,
  onQuickLaunch,
  onReset,
  onPause,
  onOpenMenu,
  onOpenThermalGuide,
  onTouchKey,
}: FlightHudProps) {
  const phaseLabel =
    telemetry.phase === 'GROUND'
      ? 'روی زمین — آماده تیکاف'
      : telemetry.phase === 'FLYING'
        ? telemetry.vario > 0.3
          ? 'در حال صعود ترمالی'
          : 'در حال پرواز'
        : telemetry.phase === 'LANDED'
          ? 'فرود موفق'
          : 'فرود سنگین';

  const varioColor =
    telemetry.vario > 0.2
      ? 'text-emerald-400'
      : telemetry.vario < -1.8
        ? 'text-red-400'
        : 'text-slate-50';
  const vPct = Math.min(50, Math.abs(telemetry.vario / 5.0) * 50);
  const vLeft = telemetry.vario >= 0 ? '50%' : `${50 - vPct}%`;
  const inflationPct = Math.round(telemetry.inflation * 100);
  const hudModeLabel = hudMode === 'full' ? 'کامل' : hudMode === 'minimal' ? 'خلاصه' : 'مخفی';

  if (hudMode === 'hidden') {
    return (
      <div className="fixed inset-0 z-10 pointer-events-none">
        <div className="pointer-events-auto absolute top-3 left-3 flex items-center gap-1.5">
          <button
            type="button"
            onClick={onCycleHudMode}
            className="rounded-xl border border-white/15 bg-[#081525]/85 hover:bg-[#10263d] text-slate-200 px-3 py-1.5 text-xs font-bold cursor-pointer"
          >
            نمایش ابزارها [H]
          </button>
          <button
            type="button"
            onClick={onPause}
            className="rounded-xl border border-white/15 bg-[#081525]/85 hover:bg-[#10263d] text-slate-200 px-2.5 py-1.5 text-xs font-bold cursor-pointer"
          >
            توقف [P]
          </button>
        </div>

        {telemetry.activeRadio && (
          <div
            data-testid="vhf-radio-banner"
            className={`absolute top-3 right-3 max-w-[320px] rounded-2xl border px-3 py-2 flex flex-col gap-1 shadow-lg ${
              telemetry.activeRadio.intensity === 'furious'
                ? 'border-red-400/70 bg-[#1f0a0e]/94'
                : 'border-emerald-400/45 bg-[#081525]/92'
            }`}
          >
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span
                className={`font-extrabold truncate ${
                  telemetry.activeRadio.intensity === 'furious' ? 'text-red-300' : 'text-emerald-300'
                }`}
              >
                بیسیم: {telemetry.activeRadio.caller}
              </span>
              <span className="font-telemetry text-[10px] text-emerald-400/90" dir="ltr">
                {telemetry.activeRadio.channel}
              </span>
            </div>
            <p className="m-0 text-xs text-slate-100 leading-relaxed">
              «{telemetry.activeRadio.textFa}»
            </p>
          </div>
        )}

        {telemetry.alertText && (
          <div className="absolute top-16 left-1/2 -translate-x-1/2 animate-stall rounded-xl border border-red-300 bg-red-700/90 px-4 py-1.5 text-xs sm:text-sm font-extrabold text-white">
            {telemetry.alertText}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-10 pointer-events-none">
      {/* Top Bar */}
      <div className="absolute top-2.5 sm:top-3.5 left-2.5 sm:left-3.5 right-2.5 sm:right-3.5 flex flex-col sm:flex-row sm:justify-between sm:items-start gap-2 sm:gap-4 pointer-events-none">
        <div className="pointer-events-auto flex flex-col gap-1.5 sm:shrink-0 max-w-[330px]">
          <div className="rounded-2xl border border-sky-200/15 bg-[#081525]/90 px-3 py-1.5 sm:px-3.5 sm:py-2 flex flex-col gap-0.5">
            <div className="flex items-center justify-between sm:justify-start gap-2 text-xs sm:text-sm font-extrabold text-white">
              <span className="truncate">سایت پرواز ویس کرمانشاه</span>
              <span className="text-slate-500 hidden sm:inline" aria-hidden="true">·</span>
              <span className="text-[11px] sm:text-xs font-bold text-[#ff9100] whitespace-nowrap">{phaseLabel}</span>
            </div>
            <div className="text-[11px] sm:text-xs text-slate-400 truncate">{telemetry.windText}</div>
          </div>

          {telemetry.activeRadio && (
            <div
              data-testid="vhf-radio-banner"
              className={`rounded-2xl border px-3 py-2 flex flex-col gap-1 shadow-lg ${
                telemetry.activeRadio.intensity === 'furious'
                  ? 'border-red-400/70 bg-[#1f0a0e]/94'
                  : 'border-emerald-400/45 bg-[#081525]/92'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span
                  className={`font-extrabold truncate ${
                    telemetry.activeRadio.intensity === 'furious' ? 'text-red-300' : 'text-emerald-300'
                  }`}
                >
                  بیسیم: {telemetry.activeRadio.caller}
                </span>
                <span
                  className={`font-telemetry text-[10px] shrink-0 ${
                    telemetry.activeRadio.intensity === 'furious'
                      ? 'text-amber-300'
                      : 'text-emerald-400/90'
                  }`}
                  dir="ltr"
                >
                  {telemetry.activeRadio.channel}
                </span>
              </div>
              <p className="m-0 text-[11px] sm:text-xs text-slate-100 leading-relaxed">
                «{telemetry.activeRadio.textFa}»
              </p>
            </div>
          )}
        </div>

        {/* Center Compass */}
        <div className="hidden lg:flex flex-col rounded-2xl border border-sky-200/15 bg-[#081525]/90 px-4 py-2 min-w-[205px] shrink-0">
          <div className="flex items-center justify-between gap-4 text-xs font-bold">
            <span className="text-slate-200">{telemetry.compassDir}</span>
            <span className="font-telemetry text-base text-[#ff9100]" dir="ltr">
              {telemetry.headingDeg}°
            </span>
            <span className="font-telemetry text-sky-300" dir="ltr">
              L/D {telemetry.glideRatio}
            </span>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="pointer-events-auto flex flex-wrap gap-1.5 justify-start sm:justify-end">
          <button
            type="button"
            onClick={onCycleCamera}
            className="rounded-xl border border-sky-200/15 bg-[#081525]/90 hover:bg-[#10263d] text-slate-100 px-2 sm:px-2.5 py-1.5 text-[11px] sm:text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            دوربین: {cameraLabel} [C]
          </button>
          <button
            type="button"
            onClick={onCycleHudMode}
            className="rounded-xl border border-sky-200/15 bg-[#081525]/90 hover:bg-[#10263d] text-slate-200 px-2 sm:px-2.5 py-1.5 text-[11px] sm:text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            نمایش: {hudModeLabel} [H]
          </button>

          {hudMode === 'full' && (
            <>
              <button
                type="button"
                onClick={onToggleThermals}
                className={`rounded-xl border px-2 sm:px-2.5 py-1.5 text-[11px] sm:text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                  showThermals
                    ? 'border-sky-400 bg-[#10263d] text-white'
                    : 'border-sky-200/15 bg-[#081525]/90 text-slate-300 hover:bg-[#10263d]'
                }`}
              >
                ترمال‌ها: {showThermals ? 'روشن' : 'مخفی'} [T]
              </button>
              <button
                type="button"
                onClick={onToggleAudio}
                className={`rounded-xl border px-2 sm:px-2.5 py-1.5 text-[11px] sm:text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                  audioEnabled
                    ? 'border-sky-400 bg-[#10263d] text-white'
                    : 'border-sky-200/15 bg-[#081525]/90 text-slate-300 hover:bg-[#10263d]'
                }`}
              >
                {audioEnabled ? 'صدا: روشن' : 'بی‌صدا'} [M]
              </button>
              <button
                type="button"
                onClick={onToggleRadio}
                className={`rounded-xl border px-2 sm:px-2.5 py-1.5 text-[11px] sm:text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                  radioEnabled
                    ? 'border-emerald-400 bg-emerald-500/20 text-white'
                    : 'border-sky-200/15 bg-[#081525]/90 text-slate-300 hover:bg-emerald-500/20'
                }`}
              >
                بیسیم: {radioEnabled ? 'روشن' : 'خاموش'} [V]
              </button>
              <button
                type="button"
                onClick={onQuickLaunch}
                className="rounded-xl border border-sky-200/15 bg-[#081525]/90 hover:bg-[#10263d] text-slate-100 px-2 sm:px-2.5 py-1.5 text-[11px] sm:text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                تیکاف فوری [F]
              </button>
              <button
                type="button"
                onClick={onReset}
                className="rounded-xl border border-sky-200/15 bg-[#081525]/90 hover:bg-[#10263d] text-slate-100 px-2 sm:px-2.5 py-1.5 text-[11px] sm:text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                ریست [R]
              </button>
            </>
          )}

          <button
            type="button"
            onClick={onPause}
            className="rounded-xl border border-sky-200/15 bg-[#081525]/90 hover:bg-[#10263d] text-slate-100 px-2 sm:px-2.5 py-1.5 text-[11px] sm:text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            توقف [P]
          </button>
          {hudMode === 'full' && (
            <>
              <button
                type="button"
                data-testid="open-thermal-guide-hud"
                onClick={onOpenThermalGuide}
                className="rounded-xl border border-[#ff9100]/45 bg-[#ff9100]/15 hover:bg-[#ff9100]/25 text-amber-200 px-2 sm:px-2.5 py-1.5 text-[11px] sm:text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                راهنمای ترمال [G]
              </button>
              <button
                type="button"
                onClick={onOpenMenu}
                className="rounded-xl border border-sky-200/15 bg-[#081525]/90 hover:bg-[#10263d] text-slate-100 px-2 sm:px-2.5 py-1.5 text-[11px] sm:text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                منو
              </button>
            </>
          )}
        </div>
      </div>

      {/* Transient Center Prompt & Inflation Meter */}
      {(telemetry.alertText || telemetry.promptText || telemetry.phase === 'GROUND') && (
        <div className="absolute top-[132px] sm:top-[84px] left-1/2 -translate-x-1/2 flex flex-col items-center gap-2 w-[min(92vw,480px)] text-center pointer-events-none">
          {telemetry.alertText && (
            <div className="animate-stall rounded-xl border border-red-300 bg-red-700/90 px-4 py-1.5 text-xs sm:text-sm font-extrabold text-white">
              {telemetry.alertText}
            </div>
          )}
          {telemetry.promptText && (
            <div className="rounded-xl border border-sky-400/35 bg-[#081525]/90 px-3.5 py-2 text-xs sm:text-sm text-slate-100 leading-relaxed">
              {telemetry.promptText}
            </div>
          )}
          {telemetry.phase === 'GROUND' && (
            <div className="w-[275px] rounded-xl border border-sky-200/15 bg-[#081525]/90 px-3 py-2 text-xs">
              <div className="flex justify-between items-center mb-1.5 gap-2">
                <span className="text-slate-200">بادگیری بال (Inflation)</span>
                <span
                  className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                    telemetry.offARiser
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                      : 'bg-amber-500/20 text-amber-300 border border-amber-400/40'
                  }`}
                >
                  {telemetry.offARiser ? 'Off A-Riser ✓' : 'روی A-Riser'}
                </span>
                <span className="font-telemetry font-bold text-[#ff9100]" dir="ltr">
                  {inflationPct}%
                </span>
              </div>
              <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#ff9100] to-emerald-500 transition-[width] duration-75"
                  style={{ width: `${inflationPct}%` }}
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* Bottom-Right Flight Telemetry Deck */}
      <div className="pointer-events-auto absolute bottom-2.5 sm:bottom-3.5 right-2.5 sm:right-3.5 w-[212px] sm:w-[268px] rounded-2xl border border-sky-200/15 bg-[#081525]/90 p-2 sm:p-3 flex flex-col gap-1.5 sm:gap-2">
        <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-[#10263d]/55 px-2 py-1 sm:px-2.5 sm:py-1.5">
          <span className="text-[11px] sm:text-xs text-slate-400">واریومتر</span>
          <div className="flex-1 h-2.5 rounded-full bg-white/10 relative overflow-hidden">
            <div className="absolute left-1/2 top-0 bottom-0 w-0.5 bg-white/50 -translate-x-1/2" />
            <div
              className="absolute top-0 bottom-0 transition-all duration-75"
              style={{
                left: vLeft,
                width: `${vPct}%`,
                backgroundColor: telemetry.vario >= 0 ? '#22c55e' : '#ef4444',
              }}
            />
          </div>
          <span className={`font-telemetry text-xs sm:text-sm font-extrabold min-w-[54px] text-left ${varioColor}`} dir="ltr">
            {telemetry.vario >= 0 ? '+' : ''}
            {telemetry.vario.toFixed(1)} m/s
          </span>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <div className="rounded-xl border border-white/10 bg-[#10263d]/55 px-2 py-1 sm:px-2.5 sm:py-1.5">
            <span className="block text-[10px] sm:text-[11px] text-slate-400">ارتفاع (MSL)</span>
            <span className="font-telemetry text-sm sm:text-base font-extrabold text-white" dir="ltr">
              {telemetry.altMSL}
            </span>
            <span className="text-[10px] sm:text-[11px] text-slate-400 mr-1">m</span>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#10263d]/55 px-2 py-1 sm:px-2.5 sm:py-1.5">
            <span className="block text-[10px] sm:text-[11px] text-slate-400">از زمین (AGL)</span>
            <span className="font-telemetry text-sm sm:text-base font-extrabold text-white" dir="ltr">
              {telemetry.altAGL}
            </span>
            <span className="text-[10px] sm:text-[11px] text-slate-400 mr-1">m</span>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#10263d]/55 px-2 py-1 sm:px-2.5 sm:py-1.5">
            <span className="block text-[10px] sm:text-[11px] text-slate-400">سرعت هوایی</span>
            <span className="font-telemetry text-sm sm:text-base font-extrabold text-sky-300" dir="ltr">
              {telemetry.airspeedKmh}
            </span>
            <span className="text-[10px] sm:text-[11px] text-slate-400 mr-1">km/h</span>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#10263d]/55 px-2 py-1 sm:px-2.5 sm:py-1.5">
            <span className="block text-[10px] sm:text-[11px] text-slate-400">سرعت زمینی</span>
            <span className="font-telemetry text-sm sm:text-base font-extrabold text-white" dir="ltr">
              {telemetry.groundspeedKmh}
            </span>
            <span className="text-[10px] sm:text-[11px] text-slate-400 mr-1">km/h</span>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-1.5 text-[10px] sm:text-[11px] text-center text-slate-400">
          <div>
            <span>ترمز چپ</span>
            <div className="h-1.5 rounded-full bg-white/10 overflow-hidden mt-1">
              <div
                className="h-full bg-sky-400"
                style={{ width: `${Math.round(telemetry.leftBrake * 100)}%` }}
              />
            </div>
          </div>
          <div>
            <span>اسپیدبار</span>
            <div className="h-1.5 rounded-full bg-white/10 overflow-hidden mt-1">
              <div
                className="h-full bg-[#ff9100]"
                style={{ width: `${Math.round(telemetry.speedBar * 100)}%` }}
              />
            </div>
          </div>
          <div>
            <span>ترمز راست</span>
            <div className="h-1.5 rounded-full bg-white/10 overflow-hidden mt-1">
              <div
                className="h-full bg-sky-400"
                style={{ width: `${Math.round(telemetry.rightBrake * 100)}%` }}
              />
            </div>
          </div>
        </div>

        <div className="flex justify-between items-center text-[11px] sm:text-xs text-slate-400 border-t border-white/10 pt-1">
          <span>
            مسافت:{' '}
            <strong className="font-telemetry text-slate-100" dir="ltr">
              {telemetry.distanceFlownKm.toFixed(2)} km
            </strong>
          </span>
          <span>
            زمان:{' '}
            <strong className="font-telemetry text-slate-100" dir="ltr">
              {formatFlightTime(telemetry.flightTime)}
            </strong>
          </span>
        </div>
      </div>

      {/* Bottom-Left Minimap (Full HUD only) */}
      {hudMode === 'full' && (
        <div className="pointer-events-auto absolute bottom-2.5 sm:bottom-3.5 left-2.5 sm:left-3.5 rounded-2xl border border-sky-200/15 bg-[#081525]/90 p-1.5 sm:p-2 flex flex-col items-center gap-1">
          <canvas
            ref={minimapRef}
            width={220}
            height={220}
            className="w-[116px] h-[116px] sm:w-[172px] sm:h-[172px] rounded-xl border border-white/15 bg-slate-900"
            aria-label="نقشه هوایی سایت ویس"
          />
          <div className="w-full flex justify-between text-[10px] sm:text-[11px] text-slate-400 px-0.5">
            <span className="text-emerald-400">تیکاف ویس</span>
            <span className="text-amber-400">آرامگاه</span>
            <span className="text-sky-400">فرود LZ</span>
          </div>
        </div>
      )}

      {/* Mobile Touch Controls */}
      <div className="flex md:hidden fixed bottom-[258px] left-2.5 right-2.5 justify-between pointer-events-none z-20">
        <div className="flex gap-2 pointer-events-auto">
          <button
            type="button"
            onPointerDown={() => onTouchKey('KeyA', true)}
            onPointerUp={() => onTouchKey('KeyA', false)}
            onPointerLeave={() => onTouchKey('KeyA', false)}
            className="w-12 h-12 rounded-xl border border-white/20 bg-[#081525]/90 text-white text-xs font-bold"
          >
            چپ
          </button>
          <button
            type="button"
            onPointerDown={() => onTouchKey('KeyD', true)}
            onPointerUp={() => onTouchKey('KeyD', false)}
            onPointerLeave={() => onTouchKey('KeyD', false)}
            className="w-12 h-12 rounded-xl border border-white/20 bg-[#081525]/90 text-white text-xs font-bold"
          >
            راست
          </button>
        </div>
        <div className="flex gap-2 pointer-events-auto">
          <button
            type="button"
            onPointerDown={() => onTouchKey('KeyS', true)}
            onPointerUp={() => onTouchKey('KeyS', false)}
            onPointerLeave={() => onTouchKey('KeyS', false)}
            className="w-12 h-12 rounded-xl border border-white/20 bg-[#081525]/90 text-white text-xs font-bold"
          >
            ترمز
          </button>
          <button
            type="button"
            onPointerDown={() => onTouchKey('KeyW', true)}
            onPointerUp={() => onTouchKey('KeyW', false)}
            onPointerLeave={() => onTouchKey('KeyW', false)}
            className="w-12 h-12 rounded-xl border border-sky-400/50 bg-sky-600/85 text-white text-xs font-bold"
          >
            تیکاف
          </button>
          <button
            type="button"
            onPointerDown={() => onTouchKey('ShiftLeft', true)}
            onPointerUp={() => onTouchKey('ShiftLeft', false)}
            onPointerLeave={() => onTouchKey('ShiftLeft', false)}
            className="w-12 h-12 rounded-xl border border-[#ff9100]/60 bg-[#ff9100]/85 text-[#081525] text-xs font-black"
          >
            اسپید
          </button>
        </div>
      </div>
    </div>
  );
}
