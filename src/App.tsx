import { useCallback, useEffect, useRef, useState } from 'react';
import { FlightHud } from './components/FlightHud';
import { PauseModal } from './components/PauseModal';
import { ResultModal } from './components/ResultModal';
import { SetupModal } from './components/SetupModal';
import { ThermalGuideModal } from './components/ThermalGuideModal';
import {
  CAMERA_MODE_NAMES,
  FlightHudMode,
  FlightMode,
  FlightResult,
  GameScreenState,
  GraphicsQuality,
  TelemetrySnapshot,
  WEATHER_PRESETS,
  WeatherKey,
  WingPaletteKey,
} from './sim/constants';
import { GeminiGraphicsConfig } from './sim/geminiGraphics';
import { ParagliderEngine } from './sim/ParagliderEngine';

const INITIAL_TELEMETRY: TelemetrySnapshot = {
  phase: 'GROUND',
  altMSL: 1676,
  altAGL: 0,
  airspeedKmh: 0,
  groundspeedKmh: 0,
  vario: 0,
  headingDeg: 196,
  compassDir: 'جنوب',
  glideRatio: '∞',
  leftBrake: 0,
  rightBrake: 0,
  speedBar: 0,
  inflation: 0.08,
  flightTime: 0,
  distanceFlownKm: 0,
  stalling: false,
  collapseAmt: 0,
  promptText:
    'برای بالاکشیدن بال از پشت سر (اینفلیشن) و دویدن روی شیب بیشه‌کوه، دکمه W یا ↑ را نگه دارید!',
  alertText: '',
  windText: 'باد: 13 km/h (صبح بهاری)',
  nextCheckpointName: null,
  allCheckpointsDone: false,
  offARiser: false,
  activeRadio: null,
};

function loadSavedQuality(): GraphicsQuality {
  try {
    const val = localStorage.getItem('veys_graphics_quality');
    if (val === 'auto' || val === 'low' || val === 'medium' || val === 'high' || val === 'ultra') {
      return val;
    }
  } catch {
    // ignore storage errors
  }
  return 'auto';
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const minimapRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<ParagliderEngine | null>(null);

  const [ready, setReady] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [screenState, setScreenState] = useState<GameScreenState>('title');
  const [weather, setWeather] = useState<WeatherKey>('spring_morning');
  const [mode, setMode] = useState<FlightMode>('free');
  const [wing, setWing] = useState<WingPaletteKey>('sunset');
  const [quality, setQuality] = useState<GraphicsQuality>(() => loadSavedQuality());
  const [hudMode, setHudMode] = useState<FlightHudMode>('full');

  const [cameraLabel, setCameraLabel] = useState<string>(CAMERA_MODE_NAMES[0]);
  const [showThermals, setShowThermals] = useState(true);
  const [audioEnabled, setAudioEnabled] = useState(true);
  const [radioEnabled, setRadioEnabled] = useState(true);
  const [telemetry, setTelemetry] = useState<TelemetrySnapshot>(INITIAL_TELEMETRY);
  const [result, setResult] = useState<FlightResult | null>(null);
  const [showThermalGuide, setShowThermalGuide] = useState(false);
  const [geminiGraphicsLoading, setGeminiGraphicsLoading] = useState(false);
  const [geminiGraphicsNote, setGeminiGraphicsNote] = useState<string | null>(null);
  const [geminiGraphicsError, setGeminiGraphicsError] = useState<string | null>(null);

  const screenStateRef = useRef(screenState);
  screenStateRef.current = screenState;
  const showGuideRef = useRef(showThermalGuide);
  showGuideRef.current = showThermalGuide;

  useEffect(() => {
    document.body.dataset.state = screenState;
  }, [screenState]);

  const handleSelectQuality = useCallback((nextQuality: GraphicsQuality) => {
    setQuality(nextQuality);
    try {
      localStorage.setItem('veys_graphics_quality', nextQuality);
    } catch {
      // ignore storage errors
    }
    engineRef.current?.setGraphicsQuality(nextQuality);
  }, []);

  const handleCycleHudMode = useCallback(() => {
    setHudMode((prev) => (prev === 'full' ? 'minimal' : prev === 'minimal' ? 'hidden' : 'full'));
  }, []);

  const handleStartFlight = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    setResult(null);
    setScreenState('playing');
    document.body.dataset.state = 'playing';
    engineRef.current?.startFlight();
  }, []);

  const handleTogglePause = useCallback(() => {
    setScreenState((prev) => {
      if (prev === 'playing') {
        engineRef.current?.setPaused(true);
        return 'paused';
      }
      if (prev === 'paused') {
        engineRef.current?.setPaused(false);
        return 'playing';
      }
      return prev;
    });
  }, []);

  const handleOpenMenu = useCallback(() => {
    setShowThermalGuide(false);
    setResult(null);
    setScreenState('title');
    engineRef.current?.enterMenu();
  }, []);

  const handleOpenThermalGuide = useCallback(() => {
    if (screenStateRef.current === 'playing') {
      engineRef.current?.setPaused(true);
    }
    setShowThermalGuide(true);
  }, []);

  const handleCloseThermalGuide = useCallback(() => {
    setShowThermalGuide(false);
    if (screenStateRef.current === 'playing') {
      engineRef.current?.setPaused(false);
    }
  }, []);

  const handleFlyAgain = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    setResult(null);
    setScreenState('playing');
    engineRef.current?.resetToTakeoff();
  }, []);

  const handleApplyGeminiGraphics = useCallback(async () => {
    const preset = WEATHER_PRESETS[weather];
    setGeminiGraphicsLoading(true);
    setGeminiGraphicsError(null);
    try {
      const resp = await fetch('/api/gemini-graphics', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          weatherKey: weather,
          weatherLabel: preset.label,
          wingKey: wing,
          sunElev: preset.sunElev,
          sunAzim: preset.sunAzim,
        }),
      });
      const data = (await resp.json()) as Partial<GeminiGraphicsConfig> & { error?: string };
      if (!resp.ok) {
        throw new Error(data.error || 'خطا در دریافت تنظیمات گرافیکی از Gemini 4');
      }
      const applied = engineRef.current?.applyGeminiGraphicsConfig(data);
      setGeminiGraphicsNote(applied?.titleFa || data.titleFa || 'گرافیک با Gemini 4 Hydrogen تنظیم شد.');
    } catch (err) {
      setGeminiGraphicsError(err instanceof Error ? err.message : 'خطا در ارتباط با سرور Gemini 4');
    } finally {
      setGeminiGraphicsLoading(false);
    }
  }, [weather, wing]);

  const callbacksRef = useRef({
    onReady: () => {
      setReady(true);
    },
    onTelemetry: (snap: TelemetrySnapshot) => {
      setTelemetry(snap);
    },
    onResult: (res: FlightResult) => {
      setResult(res);
      setScreenState('gameover');
    },
    onCameraChange: (_mode: number, label: string) => {
      setCameraLabel(label);
    },
    onThermalsChange: (visible: boolean) => {
      setShowThermals(visible);
    },
    onAudioChange: (enabled: boolean) => {
      setAudioEnabled(enabled);
    },
    onRadioChange: (enabled: boolean) => {
      setRadioEnabled(enabled);
    },
    onTogglePause: () => {
      handleTogglePause();
    },
    onContextLost: (lost: boolean) => {
      setContextLost(lost);
    },
  });

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;
    const engine = new ParagliderEngine(mount, {
      onReady: () => callbacksRef.current.onReady(),
      onTelemetry: (s) => callbacksRef.current.onTelemetry(s),
      onResult: (r) => callbacksRef.current.onResult(r),
      onCameraChange: (m, l) => callbacksRef.current.onCameraChange(m, l),
      onThermalsChange: (v) => callbacksRef.current.onThermalsChange(v),
      onAudioChange: (a) => callbacksRef.current.onAudioChange(a),
      onRadioChange: (r) => callbacksRef.current.onRadioChange(r),
      onTogglePause: () => callbacksRef.current.onTogglePause(),
      onContextLost: (lost) => callbacksRef.current.onContextLost(lost),
    });
    engine.setGraphicsQuality(loadSavedQuality());
    engineRef.current = engine;

    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      setScreenState('playing');
      document.body.dataset.state = 'playing';
      engine.startFlight();
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (ready && (screenState === 'playing' || screenState === 'paused') && minimapRef.current) {
      engineRef.current?.setMinimapCanvas(minimapRef.current);
    } else {
      engineRef.current?.setMinimapCanvas(null);
    }
  }, [ready, screenState, hudMode]);

  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyG') {
        e.preventDefault();
        if (showGuideRef.current) {
          handleCloseThermalGuide();
        } else {
          handleOpenThermalGuide();
        }
        return;
      }
      if (e.code === 'KeyH' && !showGuideRef.current && screenStateRef.current === 'playing') {
        e.preventDefault();
        handleCycleHudMode();
        return;
      }
      if (showGuideRef.current && e.code === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        handleCloseThermalGuide();
        return;
      }
      if (
        !showGuideRef.current &&
        screenStateRef.current === 'title' &&
        (e.code === 'Enter' || e.code === 'Space')
      ) {
        if (document.activeElement?.tagName === 'BUTTON') return;
        e.preventDefault();
        handleStartFlight();
      }
    };
    window.addEventListener('keydown', onGlobalKey, { capture: true });
    return () => window.removeEventListener('keydown', onGlobalKey, { capture: true });
  }, [handleCloseThermalGuide, handleCycleHudMode, handleOpenThermalGuide, handleStartFlight]);

  return (
    <main className="relative w-full h-full overflow-hidden bg-[#081525]">
      <div
        ref={canvasMountRef}
        data-testid="sim-canvas-container"
        className="fixed inset-0 z-[1]"
      />

      {!ready && (
        <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center gap-4 bg-[#081525] p-6 text-center">
          <div className="w-12 h-12 rounded-full border-4 border-[#ff9100]/25 border-t-[#ff9100] animate-spin" />
          <h2 className="m-0 text-lg font-extrabold text-white">
            در حال رندر کوهستان بیشه‌کوه، بافت صخره‌ها و پاراگلایدر سه‌بعدی...
          </h2>
          <p className="m-0 text-sm text-slate-400">
            ساخت بافت پارچه Ripstop، هارنس خلبان، آرامگاه ویس نازار و دشت کرمانشاه
          </p>
        </div>
      )}

      {contextLost && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-[#081525]/95 p-6 text-center">
          <div className="max-w-md rounded-2xl border border-white/15 bg-[#10263d] p-6">
            <h2 className="text-lg font-bold text-white mb-2">وقفه موقت در رندر سه‌بعدی</h2>
            <p className="text-sm text-slate-300">
              دسترسی WebGL به صورت موقت متوقف شد. در حال بازیابی تصویر کوهستان ویس...
            </p>
          </div>
        </div>
      )}

      {ready && screenState === 'title' && (
        <SetupModal
          weather={weather}
          mode={mode}
          wing={wing}
          quality={quality}
          geminiGraphicsLoading={geminiGraphicsLoading}
          geminiGraphicsNote={geminiGraphicsNote}
          geminiGraphicsError={geminiGraphicsError}
          onSelectWeather={(k) => {
            setWeather(k);
            setGeminiGraphicsNote(null);
            setGeminiGraphicsError(null);
            engineRef.current?.setWeather(k);
          }}
          onSelectMode={(m) => {
            setMode(m);
            engineRef.current?.setFlightMode(m);
          }}
          onSelectWing={(w) => {
            setWing(w);
            engineRef.current?.setWingPalette(w);
          }}
          onSelectQuality={handleSelectQuality}
          onApplyGeminiGraphics={handleApplyGeminiGraphics}
          onStartFlight={handleStartFlight}
          onOpenThermalGuide={handleOpenThermalGuide}
        />
      )}

      {ready && (screenState === 'playing' || screenState === 'paused') && (
        <FlightHud
          telemetry={telemetry}
          cameraLabel={cameraLabel}
          hudMode={hudMode}
          showThermals={showThermals}
          audioEnabled={audioEnabled}
          radioEnabled={radioEnabled}
          minimapRef={minimapRef}
          onCycleCamera={() => engineRef.current?.cycleCamera()}
          onCycleHudMode={handleCycleHudMode}
          onToggleThermals={() => engineRef.current?.toggleThermals()}
          onToggleAudio={() => engineRef.current?.toggleAudio()}
          onToggleRadio={() => engineRef.current?.toggleRadio()}
          onQuickLaunch={() => engineRef.current?.quickLaunch()}
          onReset={handleFlyAgain}
          onPause={handleTogglePause}
          onOpenMenu={handleOpenMenu}
          onOpenThermalGuide={handleOpenThermalGuide}
          onTouchKey={(code, active) => engineRef.current?.setTouchKey(code, active)}
        />
      )}

      {ready && screenState === 'paused' && (
        <PauseModal
          quality={quality}
          onSelectQuality={handleSelectQuality}
          onResume={handleTogglePause}
          onRestart={handleFlyAgain}
          onOpenMenu={handleOpenMenu}
          onOpenThermalGuide={handleOpenThermalGuide}
        />
      )}

      {ready && screenState === 'gameover' && result && (
        <ResultModal
          result={result}
          onFlyAgain={handleFlyAgain}
          onOpenMenu={handleOpenMenu}
        />
      )}

      {showThermalGuide && <ThermalGuideModal onClose={handleCloseThermalGuide} />}
    </main>
  );
}
