import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ParagliderAudioEngine } from './audio';
import {
  BASE_MSL,
  CAMERA_MODE_NAMES,
  CameraMode,
  FlightMode,
  FlightResult,
  GraphicsQuality,
  LZ_POS,
  PILOT_STAND_H,
  resolveGraphicsProfile,
  SHRINE_POS,
  TAKEOFF_POS,
  TelemetrySnapshot,
  WEATHER_PRESETS,
  WeatherKey,
  WingPaletteKey,
} from './constants';
import {
  GeminiGraphicsConfig,
  getDefaultGraphicsConfig,
  sanitizeGeminiGraphicsConfig,
} from './geminiGraphics';
import { createParagliderModel, ParagliderModel } from './paragliderModel';
import { getHighwayZ, sampleHighwayPose, stepHighwayTraffic } from './highway';
import {
  createInitialFlightState,
  createThermalLayout,
  FlightInput,
  FlightState,
  getCompassDirectionFa,
  getWindAt,
  stepFlightPhysics,
  ThermalData,
} from './physics';
import { RadioCommsManager } from './RadioCommsManager';
import { RadioContextInput } from './radioMessages';
import { getTerrainHeight } from './terrain';
import { LiveGpsDisplay } from './textures';
import { buildVeysWorld, WorldHandles } from './worldBuilder';

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export interface EngineCallbacks {
  onReady: () => void;
  onTelemetry: (snapshot: TelemetrySnapshot) => void;
  onResult: (result: FlightResult) => void;
  onCameraChange: (mode: CameraMode, label: string) => void;
  onThermalsChange: (visible: boolean) => void;
  onAudioChange: (enabled: boolean) => void;
  onRadioChange: (enabled: boolean) => void;
  onTogglePause: () => void;
  onContextLost: (lost: boolean) => void;
}

export class ParagliderEngine {
  private readonly container: HTMLElement;
  private readonly callbacks: EngineCallbacks;
  private readonly isSoftwareGl: boolean;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly composer: EffectComposer | null = null;
  private readonly bloomPass: UnrealBloomPass | null = null;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly pilotFillLight: THREE.DirectionalLight;
  private readonly world: WorldHandles;
  private readonly gpsDisplay: LiveGpsDisplay;
  private readonly playerModel: ParagliderModel;
  private readonly audio = new ParagliderAudioEngine();
  private readonly radioComms = new RadioCommsManager(this.audio, {
    minIntervalSec: 2.0,
    maxIntervalSec: 4.5,
  });

  private weatherKey: WeatherKey = 'spring_morning';
  private flightMode: FlightMode = 'free';
  private wingKey: WingPaletteKey = 'sunset';
  private graphicsQuality: GraphicsQuality = 'auto';
  private cloudDensityScale = 1.0;
  private currentShadowSize = 2048;
  private bloomEnabled = true;
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;
  private showThermals = true;
  private paused = false;
  private disposed = false;

  private thermals: ThermalData[] = [];
  private state: FlightState = createInitialFlightState('MENU');
  private camMode: CameraMode = 0;
  private camYawOffset = 0;
  private camPitchOffset = 0.14;

  private simTime = 0;
  private lastTime = performance.now();
  private lastHudPush = 0;
  private frameId = 0;

  private snapNextCamera = true;
  private offARiserBlend = 0;
  private crashBlend = 0;
  private crashSide = 1;
  private crashResultTimer = 0;

  private readonly keys = new Set<string>();
  private readonly touchKeys = new Set<string>();
  private isDragging = false;
  private prevMX = 0;
  private prevMY = 0;
  private minimapCtx: CanvasRenderingContext2D | null = null;
  private readonly pilotExtraGeometries: THREE.BufferGeometry[] = [];
  private readonly pilotExtraMaterials: THREE.Material[] = [];

  // Scratch math objects (zero GC in loop)
  private readonly _sunDir = new THREE.Vector3();
  private readonly _desiredCam = new THREE.Vector3();
  private readonly _lookTarget = new THREE.Vector3();
  private readonly _eyeLocal = new THREE.Vector3();
  private readonly _tipLocal = new THREE.Vector3();
  private readonly _lookDir = new THREE.Vector3();

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0xbcdaf0, 0.00012);

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(60, w / h, 0.15, 22000);

    const initQuality = resolveGraphicsProfile(
      this.graphicsQuality,
      this.isSoftwareGl,
      window.devicePixelRatio || 1
    );
    this.cloudDensityScale = initQuality.cloudDensity;
    this.currentShadowSize = initQuality.shadowMapSize;
    this.bloomEnabled = initQuality.bloomEnabled;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(initQuality.pixelRatio);
    this.renderer.shadowMap.enabled = initQuality.shadowsEnabled;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);

    // Non-shadow sky-fill key light to bring out chest harness, Cobra buckle, maillons, and glove relief
    this.pilotFillLight = new THREE.DirectionalLight(0xe0f2fe, 0.44);
    this.pilotFillLight.castShadow = false;
    this.scene.add(this.pilotFillLight);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.world = buildVeysWorld(this.scene, maxAniso);
    this.world.sunLight.castShadow = initQuality.shadowsEnabled;
    this.gpsDisplay = new LiveGpsDisplay(maxAniso);
    this.playerModel = createParagliderModel(
      this.wingKey,
      false,
      this.gpsDisplay.texture,
      maxAniso,
      { enableHdPilotPbr: true, highDetailHarness: true }
    );
    this.upgradePilotGroupPbrAndHarness(this.playerModel.pilotGroup);
    this.scene.add(this.playerModel.root);

    this.applyWeatherPreset(this.weatherKey);

    if (!this.isSoftwareGl) {
      const composer = new EffectComposer(this.renderer);
      composer.setPixelRatio(initQuality.pixelRatio);
      composer.setSize(w, h);
      composer.addPass(new RenderPass(this.scene, this.camera));
      const bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.24, 0.45, 0.88);
      bloomPass.enabled = this.bloomEnabled;
      composer.addPass(bloomPass);
      composer.addPass(new OutputPass());
      this.composer = composer;
      this.bloomPass = bloomPass;
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    if (import.meta.env.DEV) {
      (window as unknown as { __veysEngine?: ParagliderEngine }).__veysEngine = this;
    }
    this.callbacks.onReady();
    this.lastTime = performance.now();
    this.scheduleNextFrame();
  }

  private upgradePilotGroupPbrAndHarness(pilotGroup: THREE.Group): void {
    pilotGroup.name = 'PilotGroup_HD';
    const seenMaterials = new Set<THREE.Material>();

    pilotGroup.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of mats) {
        if (!mat || seenMaterials.has(mat)) continue;
        seenMaterials.add(mat);

        if (mat instanceof THREE.MeshPhysicalMaterial) {
          mat.envMapIntensity = 1.48;
          if (mat.normalMap) mat.normalScale.set(0.85, 0.85);
          mat.needsUpdate = true;
        } else if (mat instanceof THREE.MeshStandardMaterial) {
          mat.envMapIntensity = mat.metalness > 0.6 ? 1.65 : mat.roughness < 0.4 ? 1.2 : 0.88;
          if (mat.normalMap) {
            mat.normalScale.set(
              Math.max(mat.normalScale.x, 0.72),
              Math.max(mat.normalScale.y, 0.72)
            );
          }
          mat.needsUpdate = true;
        }
      }
    });

    // Add forged aluminum T-lock chest/shoulder tension hardware & lumbar stabilizer straps directly onto PilotGroup_HD
    const forgedAlloyMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      metalness: 0.92,
      roughness: 0.18,
      envMapIntensity: 1.75,
    });
    const lumbarStrapMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.56,
      metalness: 0.1,
      envMapIntensity: 0.9,
    });
    const ringGeo = new THREE.TorusGeometry(0.018, 0.0045, 14, 24);
    const adjusterGeo = new THREE.CylinderGeometry(0.011, 0.011, 0.054, 16);
    const lumbarStrapGeo = new THREE.BoxGeometry(0.036, 0.022, 0.24);
    const shoulderTrimGeo = new THREE.CylinderGeometry(0.016, 0.016, 0.028, 16);
    this.pilotExtraMaterials.push(forgedAlloyMat, lumbarStrapMat);
    this.pilotExtraGeometries.push(ringGeo, adjusterGeo, lumbarStrapGeo, shoulderTrimGeo);

    [-1, 1].forEach((side) => {
      const shoulderD = new THREE.Mesh(ringGeo, forgedAlloyMat);
      shoulderD.position.set(side * 0.215, 0.675, -0.105);
      shoulderD.rotation.y = side * 0.25;
      pilotGroup.add(shoulderD);

      const chestAdjuster = new THREE.Mesh(adjusterGeo, forgedAlloyMat);
      chestAdjuster.rotation.z = Math.PI / 2;
      chestAdjuster.position.set(side * 0.135, 0.44, -0.168);
      chestAdjuster.rotation.y = side * -0.18;
      pilotGroup.add(chestAdjuster);

      const shoulderLock = new THREE.Mesh(shoulderTrimGeo, forgedAlloyMat);
      shoulderLock.position.set(side * 0.205, 0.585, -0.12);
      shoulderLock.rotation.x = -0.18;
      pilotGroup.add(shoulderLock);

      const lumbarBridge = new THREE.Mesh(lumbarStrapGeo, lumbarStrapMat);
      lumbarBridge.position.set(side * 0.205, 0.21, 0.095);
      lumbarBridge.rotation.x = -0.32;
      lumbarBridge.rotation.y = side * 0.12;
      pilotGroup.add(lumbarBridge);
    });
  }

  public setMinimapCanvas(canvas: HTMLCanvasElement | null): void {
    this.minimapCtx = canvas ? canvas.getContext('2d') : null;
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.keys.clear();
      this.touchKeys.clear();
      this.isDragging = false;
      this.audio.silence();
    }
  }

  public setWeather(key: WeatherKey): void {
    this.applyWeatherPreset(key);
  }

  public setFlightMode(mode: FlightMode): void {
    this.flightMode = mode;
  }

  public setWingPalette(key: WingPaletteKey): void {
    this.wingKey = key;
    this.playerModel.setPalette(key);
  }

  public setGraphicsQuality(quality: GraphicsQuality): void {
    this.graphicsQuality = quality;
    const resolved = resolveGraphicsProfile(
      quality,
      this.isSoftwareGl,
      window.devicePixelRatio || 1
    );

    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.renderer.setPixelRatio(resolved.pixelRatio);
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = resolved.shadowsEnabled;
    this.world.sunLight.castShadow = resolved.shadowsEnabled;

    if (this.currentShadowSize !== resolved.shadowMapSize) {
      this.currentShadowSize = resolved.shadowMapSize;
      this.world.sunLight.shadow.mapSize.set(resolved.shadowMapSize, resolved.shadowMapSize);
      this.world.sunLight.shadow.map?.dispose();
      this.world.sunLight.shadow.map = null;
    }

    this.bloomEnabled = resolved.bloomEnabled;
    if (this.composer) {
      this.composer.setPixelRatio(resolved.pixelRatio);
      this.composer.setSize(w, h);
    }
    if (this.bloomPass) {
      this.bloomPass.enabled = resolved.bloomEnabled;
    }

    if (Math.abs(this.cloudDensityScale - resolved.cloudDensity) > 0.05) {
      this.cloudDensityScale = resolved.cloudDensity;
      this.world.rebuildCloudsAndThermals(
        this.weatherKey,
        this.thermals,
        this.showThermals,
        this.cloudDensityScale
      );
    }
  }

  public setTouchKey(code: string, active: boolean): void {
    if (active) {
      this.audio.ensureResumed();
      this.touchKeys.add(code);
    } else {
      this.touchKeys.delete(code);
    }
  }

  public startFlight(): void {
    this.audio.init();
    this.paused = false;
    this.resetToTakeoff();
    this.radioComms.preloadAllInstructorClips();
  }

  public enterMenu(): void {
    clearTimeout(this.crashResultTimer);
    this.crashBlend = 0;
    this.paused = false;
    this.keys.clear();
    this.touchKeys.clear();
    this.state = createInitialFlightState('MENU');
    this.playerModel.setCrashWreckage(0, 1);
    this.radioComms.onResetToMenu();
    this.audio.silence();
  }

  public resetToTakeoff(): void {
    clearTimeout(this.crashResultTimer);
    this.crashBlend = 0;
    this.crashSide = 1;
    this.audio.ensureResumed();
    this.paused = false;
    this.keys.clear();
    this.touchKeys.clear();
    this.state = createInitialFlightState('GROUND');
    this.playerModel.setCrashWreckage(0, 1);
    this.camYawOffset = 0;
    this.camPitchOffset = 0.14;
    this.snapNextCamera = true;
    this.offARiserBlend = 0;
    this.radioComms.onSessionStart(this.simTime);
    if (this.flightMode === 'mission') {
      this.world.rebuildMissionGates(this.state.checkpoints);
    }
    this.world.missionGroup.visible = this.flightMode === 'mission';
    this.pushTelemetry(true);
  }

  public quickLaunch(): void {
    if (this.state.phase === 'MENU') return;
    if (this.state.phase !== 'GROUND') {
      this.resetToTakeoff();
    }
    this.audio.init();
    this.radioComms.preloadAllInstructorClips();
    const startY = getTerrainHeight(TAKEOFF_POS.x, TAKEOFF_POS.z);
    this.state.phase = 'FLYING';
    this.state.inflation = 1.0;
    this.state.heading = (196 * Math.PI) / 180;
    this.state.pos = { x: TAKEOFF_POS.x - 10, y: startY + 28, z: TAKEOFF_POS.z + 40 };
    this.state.vel = {
      x: Math.sin(this.state.heading) * 10.2,
      y: -1.0,
      z: -Math.cos(this.state.heading) * 10.2,
    };
    this.snapNextCamera = true;
    this.offARiserBlend = 1;
    this.audio.triggerBeep(880, 0.14, 0.08);
    if (this.radioComms.onLaunch(this.simTime, this.buildRadioContext(), this.audio.radioEnabled)) {
      this.pushTelemetry(true);
    }
    this.pushTelemetry(true);
  }

  public cycleCamera(): void {
    this.camMode = ((this.camMode + 1) % 4) as CameraMode;
    this.camYawOffset = 0;
    if (this.camMode === 3) {
      this.snapNextCamera = true;
    }
    this.callbacks.onCameraChange(this.camMode, CAMERA_MODE_NAMES[this.camMode]);
  }

  public toggleThermals(forceVal?: boolean): void {
    this.showThermals = typeof forceVal === 'boolean' ? forceVal : !this.showThermals;
    this.world.thermalGroup.traverse((obj) => {
      if (obj.name === 'thermalHelper') obj.visible = this.showThermals;
    });
    this.callbacks.onThermalsChange(this.showThermals);
  }

  public toggleAudio(): void {
    this.audio.enabled = !this.audio.enabled;
    if (!this.audio.enabled) this.audio.silence();
    this.callbacks.onAudioChange(this.audio.enabled);
  }

  public toggleRadio(): void {
    this.audio.ensureResumed();
    this.audio.radioEnabled = !this.audio.radioEnabled;
    if (this.radioComms.setEnabled(this.audio.radioEnabled, this.simTime)) {
      this.pushTelemetry(true);
    }
    this.callbacks.onRadioChange(this.audio.radioEnabled);
  }

  private rebuildOutdoorEnvironment(cfg: GeminiGraphicsConfig, sunDir: THREE.Vector3): void {
    const envScene = new THREE.Scene();
    const skyGeo = new THREE.SphereGeometry(20, 24, 16);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: {
        uTop: { value: new THREE.Color(cfg.skyTop) },
        uHorizon: { value: new THREE.Color(cfg.skyHorizon) },
        uGround: { value: new THREE.Color(cfg.hemiGroundColor) },
        uSunCol: { value: new THREE.Color(cfg.sunColor) },
        uSunDir: { value: sunDir.clone().normalize() },
      },
      vertexShader: `varying vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`,
      fragmentShader: `uniform vec3 uTop;
uniform vec3 uHorizon;
uniform vec3 uGround;
uniform vec3 uSunCol;
uniform vec3 uSunDir;
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  vec3 col = d.y >= 0.0
    ? mix(uHorizon, uTop, pow(clamp(d.y, 0.0, 1.0), 0.55))
    : mix(uHorizon * 0.72, uGround * 0.85, pow(clamp(-d.y, 0.0, 1.0), 0.55));
  float s = max(dot(d, normalize(uSunDir)), 0.0);
  col += uSunCol * (pow(s, 14.0) * 0.45 + pow(s, 96.0) * 1.4);
  gl_FragColor = vec4(col, 1.0);
}`,
    });
    const envSphere = new THREE.Mesh(skyGeo, skyMat);
    envScene.add(envSphere);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const rt = pmrem.fromScene(envScene, 0.028);
    pmrem.dispose();
    skyGeo.dispose();
    skyMat.dispose();

    this.envRenderTarget?.dispose();
    this.envRenderTarget = rt;
    this.scene.environment = rt.texture;
    this.scene.environmentIntensity = 0.86;
  }

  private applyWeatherPreset(key: WeatherKey): void {
    this.weatherKey = key;
    const p = WEATHER_PRESETS[key];

    const elevRad = THREE.MathUtils.degToRad(p.sunElev);
    const azimRad = THREE.MathUtils.degToRad(p.sunAzim);
    this._sunDir
      .set(
        Math.cos(elevRad) * Math.sin(azimRad),
        Math.sin(elevRad),
        -Math.cos(elevRad) * Math.cos(azimRad)
      )
      .normalize();

    this.world.skyUniforms.sunDir.value.copy(this._sunDir);
    this.world.sunLight.userData.dir = this._sunDir.clone();
    this.playerModel.setSunDirection(this._sunDir);

    this.pilotFillLight.position.set(
      -this._sunDir.x * 120,
      Math.max(40, this._sunDir.y * 80),
      -this._sunDir.z * 120
    );

    this.applyGeminiGraphicsConfig(getDefaultGraphicsConfig(key));
    this.thermals = createThermalLayout(key);
    this.world.rebuildCloudsAndThermals(
      key,
      this.thermals,
      this.showThermals,
      this.cloudDensityScale
    );
  }

  public applyGeminiGraphicsConfig(rawConfig: Partial<GeminiGraphicsConfig>): GeminiGraphicsConfig {
    const cfg = sanitizeGeminiGraphicsConfig(rawConfig, this.weatherKey);
    this.world.skyUniforms.topColor.value.set(cfg.skyTop);
    this.world.skyUniforms.horizonColor.value.set(cfg.skyHorizon);
    this.world.skyUniforms.sunColor.value.set(cfg.sunColor);
    this.world.skyUniforms.uCirrusOpacity.value = cfg.cirrusOpacity;

    this.world.sunLight.color.set(cfg.sunColor);
    this.world.sunLight.intensity = cfg.sunIntensity;

    this.world.hemiLight.color.set(cfg.hemiSkyColor);
    this.world.hemiLight.groundColor.set(cfg.hemiGroundColor);
    this.world.hemiLight.intensity = cfg.hemiIntensity;

    this.world.terrainUniforms.uRockWarmth.value = cfg.rockWarmth;
    this.world.terrainUniforms.uMeadowSat.value = cfg.meadowSaturation;

    this.world.mistUniforms.uOpacity.value = cfg.valleyMistOpacity;
    this.world.mistUniforms.uColor.value.set(cfg.fogColor);

    this.scene.fog = new THREE.FogExp2(new THREE.Color(cfg.fogColor).getHex(), cfg.fogDensity);
    this.renderer.toneMappingExposure = cfg.exposure;
    this.playerModel.setCanopyTranslucency(cfg.canopyTranslucency);

    if (this.bloomPass) {
      this.bloomPass.strength = cfg.bloomStrength;
      this.bloomPass.threshold = cfg.bloomThreshold;
    }

    this.rebuildOutdoorEnvironment(cfg, this._sunDir);
    return cfg;
  }

  private readonly handleKeyDown = (e: KeyboardEvent) => {
    this.keys.add(e.code);
    this.audio.ensureResumed();
    if (this.state.phase === 'MENU') return;
    if (e.code === 'Escape' || e.code === 'KeyP') {
      e.preventDefault();
      this.callbacks.onTogglePause();
      return;
    }
    if (this.paused) return;
    if (e.code === 'KeyC') this.cycleCamera();
    else if (e.code === 'KeyR') this.resetToTakeoff();
    else if (e.code === 'KeyF') this.quickLaunch();
    else if (e.code === 'KeyT') this.toggleThermals();
    else if (e.code === 'KeyM') this.toggleAudio();
    else if (e.code === 'KeyV') this.toggleRadio();
  };

  private readonly handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private readonly handleWindowBlur = () => {
    this.keys.clear();
    this.touchKeys.clear();
    this.isDragging = false;
  };

  private readonly handleVisibilityChange = () => {
    if (document.hidden) {
      this.keys.clear();
      this.touchKeys.clear();
      this.isDragging = false;
    }
  };

  private readonly handlePointerDown = (e: PointerEvent) => {
    this.audio.ensureResumed();
    this.isDragging = true;
    this.prevMX = e.clientX;
    this.prevMY = e.clientY;
  };

  private readonly handlePointerUp = () => {
    this.isDragging = false;
  };

  private readonly handlePointerMove = (e: PointerEvent) => {
    if (!this.isDragging) return;
    this.camYawOffset -= (e.clientX - this.prevMX) * 0.0055;
    this.camPitchOffset = Math.max(-0.55, Math.min(1.05, this.camPitchOffset + (e.clientY - this.prevMY) * 0.0045));
    this.prevMX = e.clientX;
    this.prevMY = e.clientY;
  };

  private readonly handleResize = () => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const resolved = resolveGraphicsProfile(
      this.graphicsQuality,
      this.isSoftwareGl,
      window.devicePixelRatio || 1
    );
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(resolved.pixelRatio);
    if (this.composer) {
      this.composer.setPixelRatio(resolved.pixelRatio);
      this.composer.setSize(w, h);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(w, h);
    }
  };

  private readonly handleContextLost = (e: Event) => {
    e.preventDefault();
    this.callbacks.onContextLost(true);
  };

  private readonly handleContextRestored = () => {
    this.callbacks.onContextLost(false);
  };

  private bindEvents(): void {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleWindowBlur);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('resize', this.handleResize);
    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored);
  }

  private unbindEvents(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleWindowBlur);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('resize', this.handleResize);
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);
  }

  private isKeyActive(code: string): boolean {
    return this.keys.has(code) || this.touchKeys.has(code);
  }

  private readInput(): FlightInput {
    return {
      pullRun: this.isKeyActive('KeyW') || this.isKeyActive('ArrowUp') || this.isKeyActive('Space'),
      pullLeft: this.isKeyActive('KeyA') || this.isKeyActive('ArrowLeft'),
      pullRight: this.isKeyActive('KeyD') || this.isKeyActive('ArrowRight'),
      pullBoth: this.isKeyActive('KeyS') || this.isKeyActive('ArrowDown'),
      pullSpeedBar:
        this.isKeyActive('ShiftLeft') || this.isKeyActive('ShiftRight') || this.isKeyActive('KeyE'),
    };
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (status === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private readonly tick = () => {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));
    this.lastTime = now;

    if (!this.paused) {
      this.simTime += dt;
      if (this.state.phase === 'MENU') {
        const launchHdg = (196 * Math.PI) / 180;
        const takeoffGroundY = getTerrainHeight(TAKEOFF_POS.x, TAKEOFF_POS.z);
        const pilotY = takeoffGroundY + PILOT_STAND_H;
        this.playerModel.root.position.set(TAKEOFF_POS.x, pilotY, TAKEOFF_POS.z);
        this.playerModel.root.rotation.set(0, -launchHdg, 0, 'YXZ');
        this.playerModel.podSock.visible = false;
        this.playerModel.speedBarLoop.visible = false;
        this.playerModel.legL.hip.visible = true;
        this.playerModel.legR.hip.visible = true;
        this.playerModel.legL.hip.rotation.set(0.05, 0, 0);
        this.playerModel.legL.knee.rotation.set(0.04, 0, 0);
        this.playerModel.legR.hip.rotation.set(-0.06, 0, 0);
        this.playerModel.legR.knee.rotation.set(0.06, 0, 0);
        this.playerModel.riserPivot.rotation.set(
          0.045 + Math.sin(this.simTime * 1.15) * 0.022,
          Math.sin(this.simTime * 0.65) * 0.018,
          Math.sin(this.simTime * 0.85) * 0.022
        );
        this.playerModel.setArmPose(0.06, 0.06, 1.0, 0.96, 0, true);
        this.playerModel.setRadioActiveGlow(false);
        this.playerModel.updateCanopyDeform(0.08, 0.08, 0, 0, this.simTime, 0);

        const { deg } = getCompassDirectionFa(launchHdg);
        this.gpsDisplay.update(Math.round(BASE_MSL + pilotY), 0, 14, deg);

        const sDir = (this.world.sunLight.userData.dir as THREE.Vector3) || this._sunDir;
        this.world.sunLight.position
          .set(TAKEOFF_POS.x, pilotY, TAKEOFF_POS.z)
          .addScaledVector(sDir, 1500);
        this.world.sunLight.target.position.set(TAKEOFF_POS.x, pilotY, TAKEOFF_POS.z);
        this.world.sunLight.target.updateMatrixWorld();

        // Cinematic 3/4 showcase camera framing pilot, inflated wing & Bisheh-Kouh cleanly
        const isWideViewport = this.camera.aspect >= 1.15;
        const orbitAngle = launchHdg + (isWideViewport ? 0.44 : 0.52) + Math.sin(this.simTime * 0.13) * 0.20;
        const dist = isWideViewport ? 14.4 : 19.6;
        const camX = TAKEOFF_POS.x + Math.sin(orbitAngle) * dist;
        const camZ = TAKEOFF_POS.z - Math.cos(orbitAngle) * dist;
        const groundBelow = getTerrainHeight(camX, camZ);
        this.camera.position.set(
          camX,
          Math.max(
            groundBelow + 2.5,
            pilotY + (isWideViewport ? 3.2 : 2.3) + Math.sin(this.simTime * 0.18) * 0.5
          ),
          camZ
        );

        // Shift lookAt target toward screen-right on desktop, and lower on mobile so pilot+canopy clear the bottom sheet
        this._lookTarget.set(TAKEOFF_POS.x, pilotY + (isWideViewport ? 3.25 : 0.45), TAKEOFF_POS.z);
        this._lookDir.subVectors(this._lookTarget, this.camera.position).normalize();
        this._eyeLocal.set(0, 1, 0);
        this._tipLocal.crossVectors(this._lookDir, this._eyeLocal).normalize();
        this._lookTarget.addScaledVector(this._tipLocal, isWideViewport ? 2.85 : 0.0);
        this.camera.lookAt(this._lookTarget);

        this.world.skyDome.position.copy(this.camera.position);
        this.updateAmbientActors(dt);
      } else {
        const input = this.readInput();
        const ev1 = stepFlightPhysics(
          this.state,
          input,
          dt * 0.5,
          this.simTime - dt * 0.5,
          this.weatherKey,
          this.flightMode,
          this.thermals
        );
        const ev2 = stepFlightPhysics(
          this.state,
          input,
          dt * 0.5,
          this.simTime,
          this.weatherKey,
          this.flightMode,
          this.thermals
        );
        this.handlePhysicsEvents(ev1);
        this.handlePhysicsEvents(ev2);
        const radioCtx = this.buildRadioContext();
        if (this.state.phase === 'GROUND' && this.state.inflation >= 0.8) {
          if (this.radioComms.onOffARiser(this.simTime, radioCtx, this.audio.radioEnabled)) {
            this.pushTelemetry(true);
          }
        }
        if (this.radioComms.update(this.simTime, this.audio.radioEnabled, radioCtx, this.paused)) {
          this.pushTelemetry(true);
        }
        this.updateVisuals(dt);
        this.updateAmbientActors(dt);
        this.audio.update(this.state.airspeed, this.state.vario, this.state.phase === 'FLYING');
        this.renderMinimap();
        if (now - this.lastHudPush >= 75) {
          this.pushTelemetry(false);
          this.lastHudPush = now;
        }
      }
      this.world.updateAtmosphere(this.simTime);
    }

    if (this.composer && this.bloomEnabled) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
    this.scheduleNextFrame();
  };

  private buildRadioContext(): RadioContextInput {
    const s = this.state;
    const groundY = getTerrainHeight(s.pos.x, s.pos.z);
    const standOffset = s.phase === 'GROUND' || s.phase === 'LANDED' ? PILOT_STAND_H : 0.55;
    const aglNow = Math.max(0, Math.round(s.pos.y - groundY - standOffset));
    const distLz = Math.hypot(s.pos.x - LZ_POS.x, s.pos.z - LZ_POS.z);
    const nearGroundLandingWarn = s.phase === 'FLYING' && s.flightTime > 1.5 && aglNow < 20;
    const lowAltitudeDanger =
      s.phase === 'FLYING' && s.flightTime > 1.8 && aglNow < 48 && (distLz > 110 || s.vario < -2.0);
    return {
      phase: s.phase,
      pos: s.pos,
      altAGL: aglNow,
      vario: s.vario,
      flightTime: s.flightTime,
      collapseAmt: s.collapseAmt,
      weatherKey: this.weatherKey,
      stalling: s.stalling,
      nearGroundLandingWarn,
      lowAltitudeDanger,
      crashed: s.phase === 'CRASHED',
    };
  }

  private handlePhysicsEvents(ev: ReturnType<typeof stepFlightPhysics>): void {
    if (ev.launched) {
      this.audio.triggerBeep(880, 0.14, 0.08);
      this.radioComms.onLaunch(this.simTime, this.buildRadioContext(), this.audio.radioEnabled);
      this.pushTelemetry(true);
    }
    if (ev.checkpointReached !== null) {
      const idx = ev.checkpointReached;
      const mesh = this.world.checkpointMeshes[idx];
      if (mesh) {
        const mat = mesh.material as THREE.MeshBasicMaterial;
        mat.color.setHex(0x64748b);
        mat.opacity = 0.25;
      }
      const nextMesh = this.world.checkpointMeshes[idx + 1];
      if (nextMesh) {
        (nextMesh.material as THREE.MeshBasicMaterial).color.setHex(0x22c55e);
      }
      this.audio.triggerBeep(1180, 0.22, 0.09);
      this.pushTelemetry(true);
    }
    if (ev.result) {
      if (ev.result.outcome === 'CRASHED') {
        const crashResult = ev.result;
        this.crashSide = this.state.bank >= 0 ? 1 : -1;
        this.crashBlend = 0.28;
        this.audio.triggerCrashImpact();
        this.radioComms.onCrash(this.simTime, this.buildRadioContext(), this.audio.radioEnabled);
        this.pushTelemetry(true);
        clearTimeout(this.crashResultTimer);
        this.crashResultTimer = window.setTimeout(() => {
          if (!this.disposed && this.state.phase === 'CRASHED') {
            this.callbacks.onResult(crashResult);
          }
        }, 1350);
      } else {
        this.radioComms.onResetToMenu();
        this.audio.silence();
        this.pushTelemetry(true);
        this.callbacks.onResult(ev.result);
      }
    }
  }

  private updateAmbientActors(dt: number): void {
    const w = getWindAt(
      TAKEOFF_POS.x,
      getTerrainHeight(TAKEOFF_POS.x, TAKEOFF_POS.z) + 5,
      TAKEOFF_POS.z,
      this.simTime,
      this.weatherKey,
      this.thermals
    );
    const wSpd = Math.hypot(w.wx, w.wz);
    const wYaw = Math.atan2(w.wx, w.wz);
    for (let i = 0; i < this.world.windsocks.length; i++) {
      this.world.windsocks[i].rotation.y = wYaw + Math.sin(this.simTime * 5 + i) * 0.06;
      this.world.windsocks[i].rotation.x =
        Math.max(0.05, 0.9 - wSpd * 0.11) + Math.sin(this.simTime * 8 + i) * 0.04;
    }
    if (this.world.anemometerHead) {
      this.world.anemometerHead.rotation.y += wSpd * dt * 2.4;
    }

    const cars = this.world.highwayCars;
    if (cars.length > 0) {
      stepHighwayTraffic(cars, dt);
      for (let i = 0; i < cars.length; i++) {
        const car = cars[i];
        const pose = sampleHighwayPose(car.t, car.dir, car.laneOffset);
        car.mesh.position.set(pose.x, getTerrainHeight(pose.x, pose.z) + 0.7, pose.z);
        car.mesh.rotation.y = pose.yaw;
      }
    }

    for (const h of this.world.hawks) {
      h.ang += h.speed * dt;
      h.mesh.position.set(
        h.cx + Math.cos(h.ang) * h.r,
        h.y + Math.sin(this.simTime * 0.5 + h.ang) * 14,
        h.cz + Math.sin(h.ang) * h.r
      );
      h.mesh.rotation.y = -h.ang;
      h.mesh.rotation.z = 0.32;
    }

    for (const ai of this.world.aiGliders) {
      const t = this.simTime * ai.speed + ai.phase;
      const x = ai.cx + Math.sin(t) * ai.rx;
      const z = ai.cz + Math.sin(t * 2) * ai.rz;
      const y = ai.baseY + Math.cos(t * 1.5) * 35;
      const hdg = Math.atan2(
        Math.cos(t) * ai.rx * ai.speed,
        -Math.cos(t * 2) * 2 * ai.rz * ai.speed
      );
      ai.model.root.position.set(x, y, z);
      ai.model.root.rotation.set(0, -hdg, -Math.sin(t) * 0.25, 'YXZ');
    }
  }

  private updateVisuals(dt: number): void {
    const s = this.state;
    this.playerModel.root.position.set(s.pos.x, s.pos.y, s.pos.z);

    if (s.phase === 'CRASHED') {
      this.crashBlend = Math.min(1, this.crashBlend + dt * 3.8);
      this.playerModel.root.rotation.set(
        s.pitch * (1 - this.crashBlend),
        -s.heading,
        -s.bank * (1 - this.crashBlend * 0.6),
        'YXZ'
      );
      this.playerModel.riserPivot.rotation.set(
        -1.32 * this.crashBlend,
        this.crashSide * 0.28 * this.crashBlend,
        this.crashSide * 0.45 * this.crashBlend
      );
      this.playerModel.podSock.visible = false;
      this.playerModel.speedBarLoop.visible = false;
      this.playerModel.setRadioActiveGlow(this.radioComms.getActiveRadio() !== null);
      this.playerModel.setCrashWreckage(this.crashBlend, this.crashSide);
      this.playerModel.updateCanopyDeform(
        s.leftBrake,
        s.rightBrake,
        this.crashSide,
        Math.max(s.collapseAmt, this.crashBlend),
        this.simTime,
        this.crashBlend
      );
    } else {
      this.crashBlend = 0;
      this.playerModel.setCrashWreckage(0, 1);
      this.playerModel.root.rotation.set(s.pitch, -s.heading, -s.bank, 'YXZ');
      this.playerModel.riserPivot.rotation.set((1 - s.inflation) * 1.25, 0, -s.bank * 0.18);

      // Keep hands low & angled backward throughout GROUND takeoff (pulling A-risers < 0.8 and
      // low Off-riser brake control >= 0.8); lift to seated toggle height only once FLYING
      const isGroundTakeoff = s.phase === 'GROUND' || s.phase === 'LANDED';
      const targetOffARiser =
        s.phase === 'FLYING' || (s.phase === 'GROUND' && s.inflation >= 0.8) ? 1 : 0;
      this.offARiserBlend += (targetOffARiser - this.offARiserBlend) * (1 - Math.exp(-6.5 * dt));
      const armInflation = isGroundTakeoff ? s.inflation : 1;
      this.playerModel.setArmPose(
        s.leftBrake,
        s.rightBrake,
        this.offARiserBlend,
        armInflation,
        s.bank,
        isGroundTakeoff
      );
      this.playerModel.setRadioActiveGlow(this.radioComms.getActiveRadio() !== null);

      if (s.phase === 'GROUND' || s.phase === 'LANDED') {
        this.playerModel.podSock.visible = false;
        this.playerModel.speedBarLoop.visible = false;
        this.playerModel.legL.hip.visible = true;
        this.playerModel.legR.hip.visible = true;
        const osc =
          s.phase === 'GROUND'
            ? Math.sin(this.simTime * (4 + s.runSpeed * 2.2)) * Math.min(0.75, s.runSpeed * 0.16)
            : 0;
        this.playerModel.legL.hip.rotation.x = osc;
        this.playerModel.legL.knee.rotation.x = Math.max(0, -osc * 0.9);
        this.playerModel.legR.hip.rotation.x = -osc;
        this.playerModel.legR.knee.rotation.x = Math.max(0, osc * 0.9);
      } else {
        this.playerModel.podSock.visible = true;
        this.playerModel.speedBarLoop.visible = true;
        this.playerModel.legL.hip.visible = false;
        this.playerModel.legR.hip.visible = false;
      }

      this.playerModel.updateCanopyDeform(
        s.leftBrake,
        s.rightBrake,
        s.collapseSide,
        s.collapseAmt,
        this.simTime,
        0
      );
    }

    const { deg } = getCompassDirectionFa(s.heading);
    this.gpsDisplay.update(
      Math.round(BASE_MSL + s.pos.y),
      s.vario,
      Number((s.airspeed * 3.6).toFixed(0)),
      deg
    );

    const w = getWindAt(s.pos.x, s.pos.y, s.pos.z, this.simTime, this.weatherKey, this.thermals);
    const mPos = this.world.moteGeo.attributes.position as THREE.BufferAttribute;
    const offsets = this.world.moteOffsets;
    for (let i = 0; i < offsets.length; i++) {
      const o = offsets[i];
      o.x += w.wx * dt * 0.8;
      o.z += w.wz * dt * 0.8;
      o.y += w.wy * dt * 0.8;
      if (o.x > 35) o.x -= 70;
      if (o.x < -35) o.x += 70;
      if (o.z > 35) o.z -= 70;
      if (o.z < -35) o.z += 70;
      if (o.y > 18) o.y -= 36;
      if (o.y < -18) o.y += 36;
      mPos.setXYZ(i, s.pos.x + o.x, s.pos.y + o.y, s.pos.z + o.z);
    }
    mPos.needsUpdate = true;

    const sDir = (this.world.sunLight.userData.dir as THREE.Vector3) || this._sunDir;
    this.world.sunLight.position.set(s.pos.x, s.pos.y, s.pos.z).addScaledVector(sDir, 1500);
    this.world.sunLight.target.position.set(s.pos.x, s.pos.y, s.pos.z);
    this.world.sunLight.target.updateMatrixWorld();
    this.world.skyDome.position.copy(this.camera.position);

    // Camera modes with smooth exponential damping (snaps cleanly on spawn/reset)
    const snap = this.snapNextCamera;
    this.snapNextCamera = false;
    const totalYaw = s.heading + this.camYawOffset;
    const fX = Math.sin(totalYaw);
    const fZ = -Math.cos(totalYaw);

    if (this.camMode === 0) {
      const isCrashed = s.phase === 'CRASHED';
      const dist = isCrashed ? 11.5 : s.phase === 'GROUND' ? 12.5 : 14.5;
      const heightOff = isCrashed ? 4.2 : s.phase === 'GROUND' ? 5.6 : 3.1;
      this._desiredCam.set(
        s.pos.x - fX * dist,
        s.pos.y + heightOff + Math.sin(this.camPitchOffset) * 6,
        s.pos.z - fZ * dist
      );
      const minCamY = getTerrainHeight(this._desiredCam.x, this._desiredCam.z) + 1.8;
      if (this._desiredCam.y < minCamY) this._desiredCam.y = minCamY;
      this.camera.position.lerp(this._desiredCam, snap ? 1 : 1 - Math.exp(-8 * dt));
      this._lookTarget.set(
        s.pos.x + fX * (isCrashed ? 1.5 : 8),
        s.pos.y + (isCrashed ? 0.55 : s.phase === 'GROUND' ? 3.0 : 3.7),
        s.pos.z + fZ * (isCrashed ? 1.5 : 8)
      );
      this.camera.lookAt(this._lookTarget);
    } else if (this.camMode === 1) {
      this._eyeLocal.set(0, 1.04, -0.18).applyEuler(this.playerModel.root.rotation);
      this.camera.position.set(s.pos.x, s.pos.y, s.pos.z).add(this._eyeLocal);
      this._lookDir.set(
        Math.sin(totalYaw) * Math.cos(this.camPitchOffset - 0.18),
        -Math.sin(this.camPitchOffset - 0.18),
        -Math.cos(totalYaw) * Math.cos(this.camPitchOffset - 0.18)
      );
      this._lookTarget.copy(this.camera.position).addScaledVector(this._lookDir, 50);
      this.camera.lookAt(this._lookTarget);
    } else if (this.camMode === 2) {
      this._tipLocal.set(3.7, 5.1, -3.2).applyEuler(this.playerModel.root.rotation);
      this.camera.position.set(s.pos.x, s.pos.y, s.pos.z).add(this._tipLocal);
      this.camera.lookAt(s.pos.x, s.pos.y + 0.7, s.pos.z);
    } else {
      // 3/4 front close-up view showcasing HD gloved fingers, Cobra chest buckle, harness & cockpit
      const frontAngle = totalYaw + 0.58;
      const cX = Math.sin(frontAngle);
      const cZ = -Math.cos(frontAngle);
      const dist = 2.05;
      this._desiredCam.set(
        s.pos.x + cX * dist,
        s.pos.y + 0.88 + Math.sin(this.camPitchOffset) * 1.1,
        s.pos.z + cZ * dist
      );
      const minCamY = getTerrainHeight(this._desiredCam.x, this._desiredCam.z) + 0.6;
      if (this._desiredCam.y < minCamY) this._desiredCam.y = minCamY;
      this.camera.position.lerp(this._desiredCam, snap ? 1 : 1 - Math.exp(-10 * dt));
      this.camera.lookAt(s.pos.x + fX * 0.08, s.pos.y + 0.36, s.pos.z + fZ * 0.08);
    }
  }

  private renderMinimap(): void {
    const mmCtx = this.minimapCtx;
    if (!mmCtx) return;

    mmCtx.fillStyle = '#0f172a';
    mmCtx.fillRect(0, 0, 220, 220);
    const toMM = (wx: number, wz: number): [number, number] => [
      110 + (wx / 5200) * 105,
      65 + (wz / 5200) * 105,
    ];

    mmCtx.strokeStyle = 'rgba(168,162,158,0.4)';
    mmCtx.lineWidth = 10;
    mmCtx.beginPath();
    let p1 = toMM(-2200, -490);
    let p2 = toMM(2200, 110);
    mmCtx.moveTo(p1[0], p1[1]);
    mmCtx.lineTo(p2[0], p2[1]);
    mmCtx.stroke();

    mmCtx.strokeStyle = 'rgba(30,41,59,0.9)';
    mmCtx.lineWidth = 6;
    mmCtx.beginPath();
    p1 = toMM(-5000, getHighwayZ(-5000));
    p2 = toMM(5000, getHighwayZ(5000));
    mmCtx.moveTo(p1[0], p1[1]);
    mmCtx.lineTo(p2[0], p2[1]);
    mmCtx.stroke();

    mmCtx.strokeStyle = 'rgba(251,191,36,0.85)';
    mmCtx.lineWidth = 2;
    mmCtx.beginPath();
    mmCtx.moveTo(p1[0], p1[1]);
    mmCtx.lineTo(p2[0], p2[1]);
    mmCtx.stroke();

    mmCtx.fillStyle = 'rgba(253,224,71,0.92)';
    mmCtx.font = 'bold 10px sans-serif';
    mmCtx.textAlign = 'left';
    mmCtx.fillText('روانسر', 6, Math.max(12, Math.min(210, p1[1] - 6)));
    mmCtx.textAlign = 'right';
    mmCtx.fillText('کرمانشاه', 214, Math.max(12, Math.min(210, p2[1] - 6)));

    if (this.showThermals) {
      mmCtx.fillStyle = 'rgba(56,189,248,0.22)';
      for (const th of this.thermals) {
        const p = toMM(th.x, th.z);
        mmCtx.beginPath();
        mmCtx.arc(p[0], p[1], 5, 0, Math.PI * 2);
        mmCtx.fill();
      }
    }

    const drawDot = (pos: { x: number; z: number }, col: string, r: number) => {
      const p = toMM(pos.x, pos.z);
      mmCtx.fillStyle = col;
      mmCtx.beginPath();
      mmCtx.arc(p[0], p[1], r, 0, Math.PI * 2);
      mmCtx.fill();
    };
    drawDot(TAKEOFF_POS, '#22c55e', 4);
    drawDot(SHRINE_POS, '#f59e0b', 4);
    drawDot(LZ_POS, '#38bdf8', 5);

    const pp = toMM(this.state.pos.x, this.state.pos.z);
    mmCtx.save();
    mmCtx.translate(pp[0], pp[1]);
    mmCtx.rotate(this.state.heading);
    mmCtx.fillStyle = '#fff';
    mmCtx.beginPath();
    mmCtx.moveTo(0, -7);
    mmCtx.lineTo(5, 6);
    mmCtx.lineTo(0, 3);
    mmCtx.lineTo(-5, 6);
    mmCtx.closePath();
    mmCtx.fill();
    mmCtx.restore();
  }

  private pushTelemetry(force: boolean): void {
    void force;
    const s = this.state;
    const groundY = getTerrainHeight(s.pos.x, s.pos.z);
    const standOffset = s.phase === 'GROUND' || s.phase === 'LANDED' ? PILOT_STAND_H : 0.55;
    const aglNow = Math.max(0, Math.round(s.pos.y - groundY - standOffset));
    const { deg, dirFa } = getCompassDirectionFa(s.heading);
    const pW = WEATHER_PRESETS[this.weatherKey];

    let nextCheckpointName: string | null = null;
    let allCheckpointsDone = false;
    let mStr = '';
    if (this.flightMode === 'mission') {
      const nCp = s.checkpoints.find((c) => !c.done);
      if (nCp) {
        nextCheckpointName = nCp.name;
        mStr = ` · گیت بعدی: ${nCp.name}`;
      } else {
        allCheckpointsDone = true;
        mStr = ' · مسیر تکمیل شد! به محل فرود بروید';
      }
    }

    const offARiser = s.phase === 'FLYING' || s.inflation >= 0.8;
    let promptText = '';
    if (s.phase === 'GROUND') {
      promptText = offARiser
        ? 'بال بالای سر تثبیت شد — دست از A-Riser جدا شد (Off A-Riser)! به دویدن رو به شیب ادامه دهید...'
        : 'دست‌ها روی A-Riser — برای بالاکشیدن بال از پشت سر و دویدن روی شیب بیشه‌کوه، W یا ↑ را نگه دارید!';
    } else if (s.phase === 'FLYING' && aglNow < 22 && s.flightTime > 4) {
      promptText = 'نزدیک زمین هستید! برای فرود نرم (Flare) ترمز S را بکشید';
    }

    const distLz = Math.hypot(s.pos.x - LZ_POS.x, s.pos.z - LZ_POS.z);
    let alertText = '';
    if (s.stalling) {
      alertText = 'هشدار استال! دست‌ها را بالا ببرید (S را رها کنید)';
    } else if (s.phase === 'FLYING' && s.flightTime > 1.5 && aglNow < 20) {
      alertText = 'ارتفاع زیر ۲۰ متر! یک محل صاف و باز در دشت بریموند برای فرود انتخاب کن!';
    } else if (s.phase === 'FLYING' && s.flightTime > 1.8 && aglNow < 48 && (distLz > 110 || s.vario < -2.0)) {
      alertText = 'هشدار ارتفاع کم! برو تو دشت بریموند، به کوه نزدیک نشو!';
    } else if (s.collapseAmt > 0.3) {
      alertText = 'کلاپس نامتقارن لبه بال! با ترمز مخالف بال را باز کنید';
    }

    this.callbacks.onTelemetry({
      phase: s.phase,
      altMSL: Math.round(BASE_MSL + s.pos.y),
      altAGL: aglNow,
      airspeedKmh: Math.round(s.airspeed * 3.6),
      groundspeedKmh: Math.round(s.groundspeed * 3.6),
      vario: s.vario,
      headingDeg: deg,
      compassDir: dirFa,
      glideRatio: s.vario < -0.15 ? Math.min(25, s.groundspeed / -s.vario).toFixed(1) : '∞',
      leftBrake: s.leftBrake,
      rightBrake: s.rightBrake,
      speedBar: s.speedBar,
      inflation: s.inflation,
      flightTime: s.flightTime,
      distanceFlownKm: s.distanceFlown,
      stalling: s.stalling,
      collapseAmt: s.collapseAmt,
      promptText,
      alertText,
      windText: `باد: ${Math.round(pW.windSpeed * 3.6)} km/h (${pW.name})${mStr}`,
      nextCheckpointName,
      allCheckpointsDone,
      offARiser,
      activeRadio: this.radioComms.getActiveRadio(),
    });
  }

  public dispose(): void {
    this.disposed = true;
    if (import.meta.env.DEV) {
      delete (window as unknown as { __veysEngine?: ParagliderEngine }).__veysEngine;
    }
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    clearTimeout(this.crashResultTimer);
    this.unbindEvents();
    this.audio.dispose();
    this.gpsDisplay.dispose();
    this.playerModel.dispose();
    for (const g of this.pilotExtraGeometries) g.dispose();
    for (const m of this.pilotExtraMaterials) m.dispose();
    this.pilotFillLight.dispose();
    this.composer?.dispose();
    this.envRenderTarget?.dispose();
    this.scene.environment = null;
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
