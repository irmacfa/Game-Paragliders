import {
  BASE_MSL,
  FlightMode,
  FlightPhase,
  FlightResult,
  INITIAL_CHECKPOINTS,
  LZ_POS,
  MissionCheckpoint,
  PILOT_STAND_H,
  TAKEOFF_POS,
  WEATHER_PRESETS,
  WeatherKey,
} from './constants';
import { getTerrainHeight, getTerrainNormalTuple } from './terrain';

export interface ThermalData {
  x: number;
  z: number;
  groundY: number;
  topY: number;
  radius: number;
  strength: number;
}

export interface WindSample {
  wx: number;
  wy: number;
  wz: number;
  agl: number;
  groundY: number;
}

export interface FlightInput {
  pullRun: boolean;
  pullLeft: boolean;
  pullRight: boolean;
  pullBoth: boolean;
  pullSpeedBar: boolean;
}

export interface FlightState {
  phase: FlightPhase;
  pos: { x: number; y: number; z: number };
  vel: { x: number; y: number; z: number };
  heading: number;
  bank: number;
  pitch: number;
  inflation: number;
  runSpeed: number;
  leftBrake: number;
  rightBrake: number;
  speedBar: number;
  airspeed: number;
  groundspeed: number;
  vario: number;
  stalling: boolean;
  collapseSide: number;
  collapseAmt: number;
  collapseTimer: number;
  flightTime: number;
  maxAltMSL: number;
  maxVario: number;
  distanceFlown: number;
  lastPos2D: { x: number; z: number };
  checkpoints: MissionCheckpoint[];
}

export interface PhysicsEvents {
  launched: boolean;
  checkpointReached: number | null;
  result: FlightResult | null;
}

const THERMAL_SPOTS: ReadonlyArray<[number, number]> = [
  [-260, 260],
  [340, 140],
  [-780, 190],
  [920, 310],
  [-180, 1050],
  [560, 1320],
  [-1150, 920],
  [1480, 740],
  [110, -280],
  [-650, -340],
  [720, 1950],
  [-820, 1780],
  [1900, 1420],
  [-1850, 480],
];

export function createThermalLayout(weatherKey: WeatherKey): ThermalData[] {
  const preset = WEATHER_PRESETS[weatherKey];
  const thermals: ThermalData[] = [];
  for (let i = 0; i < preset.thermalCount; i++) {
    const spot = THERMAL_SPOTS[i % THERMAL_SPOTS.length];
    const tx = spot[0] + Math.sin(i * 3.1) * 90;
    const tz = spot[1] + Math.cos(i * 2.7) * 90;
    const groundY = getTerrainHeight(tx, tz);
    const topY = 1480 + (i % 4) * 140;
    const radius = 145 + (i % 3) * 35;
    const strength = preset.thermalStrength * (0.78 + (i % 3) * 0.16);
    thermals.push({ x: tx, z: tz, groundY, topY, radius, strength });
  }
  return thermals;
}

export function getWindAt(
  x: number,
  y: number,
  z: number,
  t: number,
  weatherKey: WeatherKey,
  thermals: ReadonlyArray<ThermalData>
): WindSample {
  const p = WEATHER_PRESETS[weatherKey];
  const dirTo = ((p.windDirDeg + 180) * Math.PI) / 180;
  const gust = Math.sin(t * 0.45 + x * 0.004) * Math.cos(t * 0.28 + z * 0.004) * p.gustAmp;
  const spd = Math.max(0.5, (p.windSpeed + gust) * (0.8 + 0.35 * Math.min(1, y / 600)));
  const wx = Math.sin(dirTo) * spd;
  const wz = -Math.cos(dirTo) * spd;
  let wy = 0;
  const groundY = getTerrainHeight(x, z);
  const agl = Math.max(0, y - groundY);

  if (agl < 340) {
    const [nx, , nz] = getTerrainNormalTuple(x, z);
    const slopeDot = -(wx * nx + wz * nz);
    wy += slopeDot * (slopeDot > 0 ? 1.15 : 0.85) * Math.exp(-agl / 155);
  }

  for (let i = 0; i < thermals.length; i++) {
    const th = thermals[i];
    if (y < th.groundY || y > th.topY) continue;
    const tilt = (y - th.groundY) * 0.14;
    const dist = Math.hypot(x - (th.x + Math.sin(dirTo) * tilt), z - (th.z - Math.cos(dirTo) * tilt));
    if (dist < th.radius * 1.4) {
      const normR = dist / th.radius;
      const prof = Math.sin(Math.min(1, (y - th.groundY) / (th.topY - th.groundY)) * Math.PI);
      if (normR < 1.0) {
        wy += th.strength * (1 - normR * normR) * (0.4 + 0.75 * prof);
      } else {
        wy -= th.strength * 0.22 * (1 - (normR - 1.0) / 0.4);
      }
    }
  }

  return { wx, wy, wz, agl, groundY };
}

export function createInitialFlightState(phase: FlightPhase = 'GROUND'): FlightState {
  const startY = getTerrainHeight(TAKEOFF_POS.x, TAKEOFF_POS.z);
  return {
    phase,
    pos: { x: TAKEOFF_POS.x, y: startY + PILOT_STAND_H, z: TAKEOFF_POS.z },
    vel: { x: 0, y: 0, z: 0 },
    heading: (196 * Math.PI) / 180,
    bank: 0,
    pitch: 0,
    inflation: 0.08,
    runSpeed: 0,
    leftBrake: 0,
    rightBrake: 0,
    speedBar: 0,
    airspeed: 0,
    groundspeed: 0,
    vario: 0,
    stalling: false,
    collapseSide: 0,
    collapseAmt: 0,
    collapseTimer: 0,
    flightTime: 0,
    maxAltMSL: BASE_MSL + startY,
    maxVario: 0,
    distanceFlown: 0,
    lastPos2D: { x: TAKEOFF_POS.x, z: TAKEOFF_POS.z },
    checkpoints: INITIAL_CHECKPOINTS.map((c) => ({ ...c, done: false })),
  };
}

export function computeLandingOutcome(
  pos: { x: number; z: number },
  impactSink: number,
  stalling: boolean,
  flightTime: number,
  maxAltMSL: number,
  distanceFlownKm: number,
  maxVario: number
): FlightResult {
  const distLZ = Math.hypot(pos.x - LZ_POS.x, pos.z - LZ_POS.z);
  const distTakeoff = Math.hypot(pos.x - TAKEOFF_POS.x, pos.z - TAKEOFF_POS.z);

  if (impactSink > 4.2 || (stalling && impactSink > 3.2)) {
    return {
      outcome: 'CRASHED',
      title: '💥 فرود سنگین!',
      desc: 'سرعت نزول هنگام برخورد با زمین زیاد بود. قبل از زمین ترمز (S) بگیرید.',
      flightTime,
      maxAltMSL,
      distanceFlownKm,
      maxVario,
    };
  }

  let title = '🎯 فرود موفق!';
  let desc = 'فرود نرم و ایمن در دامنه و دشت ویس کرمانشاه';
  if (distLZ < 26) {
    title = '🏆 فرود دقیق روی مرکز هدف (Bullseye)!';
    desc = `دقیقاً در فاصله ${distLZ.toFixed(1)} متری مرکز دایره فرود LZ نشستید.`;
  } else if (distLZ < 140) {
    title = '✅ فرود عالی در محل فرود رسمی (LZ)';
    desc = `فرود استاندارد در ${Math.round(distLZ)} متری مرکز محل فرود دشت بریموند.`;
  } else if (distTakeoff < 75 && flightTime > 12) {
    title = '🦅 تاپلندینگ حرفه‌ای (Top Landing)!';
    desc = 'بازگشت و فرود دقیق روی سایت تیکاف ویس!';
  }

  return {
    outcome: 'LANDED',
    title,
    desc,
    flightTime,
    maxAltMSL,
    distanceFlownKm,
    maxVario,
  };
}

export function stepFlightPhysics(
  state: FlightState,
  input: FlightInput,
  dt: number,
  simTime: number,
  weatherKey: WeatherKey,
  mode: FlightMode,
  thermals: ReadonlyArray<ThermalData>,
  rng: () => number = Math.random
): PhysicsEvents {
  const events: PhysicsEvents = {
    launched: false,
    checkpointReached: null,
    result: null,
  };

  if (state.phase === 'MENU' || state.phase === 'LANDED' || state.phase === 'CRASHED') {
    return events;
  }

  const pullRun = input.pullRun ? 1 : 0;
  const pullLeft = input.pullLeft ? 1 : 0;
  const pullRight = input.pullRight ? 1 : 0;
  const pullBoth = input.pullBoth ? 1 : 0;
  const pullSpeedBar = input.pullSpeedBar ? 1 : 0;

  state.leftBrake += (Math.min(1, pullLeft * 0.9 + pullBoth * 0.95) - state.leftBrake) * Math.min(1, dt * 8);
  state.rightBrake += (Math.min(1, pullRight * 0.9 + pullBoth * 0.95) - state.rightBrake) * Math.min(1, dt * 8);
  state.speedBar +=
    (((pullBoth || pullLeft || pullRight) ? 0 : pullSpeedBar) - state.speedBar) * Math.min(1, dt * 5);

  const wind = getWindAt(state.pos.x, state.pos.y, state.pos.z, simTime, weatherKey, thermals);

  if (state.phase === 'GROUND') {
    if (pullLeft && !pullRight) state.heading -= 1.05 * dt;
    if (pullRight && !pullLeft) state.heading += 1.05 * dt;
    const fX = Math.sin(state.heading);
    const fZ = -Math.cos(state.heading);
    const hw = -(wind.wx * fX + wind.wz * fZ);

    state.inflation = pullRun
      ? Math.min(1.0, state.inflation + (0.65 + Math.max(0, hw) * 0.14) * dt)
      : Math.max(0.08, state.inflation - 0.35 * dt);
    state.runSpeed =
      pullRun && state.inflation > 0.55
        ? Math.min(7.8, state.runSpeed + 4.8 * dt)
        : Math.max(0, state.runSpeed - 6.5 * dt);

    const gCurr = getTerrainHeight(state.pos.x, state.pos.z);
    const gAhead = getTerrainHeight(state.pos.x + fX * 2, state.pos.z + fZ * 2);
    const slopeDown = (gCurr - gAhead) / 2.0;
    if (slopeDown > 0.08 && state.runSpeed > 1) {
      state.runSpeed = Math.min(8.6, state.runSpeed + slopeDown * 3.5 * dt);
    }

    state.pos.x += fX * state.runSpeed * dt;
    state.pos.z += fZ * state.runSpeed * dt;
    state.pos.y = getTerrainHeight(state.pos.x, state.pos.z) + PILOT_STAND_H;

    const airSpd = Math.max(0, state.runSpeed + hw);
    state.airspeed = airSpd;
    state.groundspeed = state.runSpeed;
    state.vario = 0;

    if (state.inflation >= 0.92 && airSpd >= 6.3 && (slopeDown > 0.06 || wind.wy > 0.25)) {
      state.phase = 'FLYING';
      state.pos.y += 0.35;
      state.vel.x = fX * state.runSpeed + wind.wx * 0.25;
      state.vel.y = Math.max(0.4, wind.wy * 0.6);
      state.vel.z = fZ * state.runSpeed + wind.wz * 0.25;
      events.launched = true;
    }
    return events;
  }

  // FLYING
  state.flightTime += dt;
  const avgBrake = (state.leftBrake + state.rightBrake) * 0.5;
  const brakeDiff = state.rightBrake - state.leftBrake;
  let targetAirspeed = 10.4 - avgBrake * 4.4 + state.speedBar * 4.4;
  let polarSink =
    avgBrake <= 0.45
      ? -1.12 + (avgBrake / 0.45) * 0.18
      : -0.94 - Math.pow((avgBrake - 0.45) / 0.55, 2) * 1.45;
  polarSink -= state.speedBar * 0.82;

  state.stalling = avgBrake > 0.84;
  if (state.stalling) {
    targetAirspeed = 4.8;
    polarSink = -4.2;
  }

  const pW = WEATHER_PRESETS[weatherKey];
  if (state.collapseTimer > 0) {
    state.collapseTimer -= dt;
    if (state.collapseTimer <= 0) state.collapseAmt = 0;
    else state.collapseAmt = Math.min(1, state.collapseTimer * 0.9);
    if ((state.collapseSide < 0 && state.rightBrake > 0.4) || (state.collapseSide > 0 && state.leftBrake > 0.4)) {
      state.collapseTimer -= dt * 1.4;
    }
  } else if (pW.turbulence > 0.5 && wind.agl > 40 && rng() < pW.turbulence * 0.003) {
    state.collapseSide = rng() < 0.5 ? -1 : 1;
    state.collapseTimer = 1.8;
    state.collapseAmt = 0.85;
  }

  state.airspeed += (targetAirspeed - state.airspeed) * Math.min(1, dt * 2.4);
  const targetBank = brakeDiff * 0.78 + state.collapseSide * state.collapseAmt * 0.48;
  state.bank += (targetBank - state.bank) * Math.min(1, dt * 3.8);
  state.heading += (((Math.tan(state.bank) * 9.81) / Math.max(6.5, state.airspeed)) * 0.62) * dt;
  const targetPitch = avgBrake * 0.22 - state.speedBar * 0.18 - Math.abs(state.bank) * 0.14;
  state.pitch += (targetPitch - state.pitch) * Math.min(1, dt * 4.5);

  const fX = Math.sin(state.heading);
  const fZ = -Math.cos(state.heading);
  state.vel.x += (fX * state.airspeed + wind.wx - state.vel.x) * Math.min(1, dt * 3.5);
  state.vel.z += (fZ * state.airspeed + wind.wz - state.vel.z) * Math.min(1, dt * 3.5);
  state.vel.y +=
    (polarSink - state.bank * state.bank * 1.55 - state.collapseAmt * 1.6 + wind.wy - state.vel.y) *
    Math.min(1, dt * 2.8);

  state.pos.x = Math.max(-5400, Math.min(5400, state.pos.x + state.vel.x * dt));
  state.pos.y += state.vel.y * dt;
  state.pos.z = Math.max(-5400, Math.min(5400, state.pos.z + state.vel.z * dt));

  state.groundspeed = Math.hypot(state.vel.x, state.vel.z);
  state.vario = state.vel.y;
  const curMSL = BASE_MSL + state.pos.y;
  if (curMSL > state.maxAltMSL) state.maxAltMSL = curMSL;
  if (state.vario > state.maxVario) state.maxVario = state.vario;
  state.distanceFlown += Math.hypot(state.pos.x - state.lastPos2D.x, state.pos.z - state.lastPos2D.z) / 1000;
  state.lastPos2D.x = state.pos.x;
  state.lastPos2D.z = state.pos.z;

  if (mode === 'mission') {
    const nextIdx = state.checkpoints.findIndex((c) => !c.done);
    if (nextIdx >= 0) {
      const cp = state.checkpoints[nextIdx];
      if (Math.hypot(state.pos.x - cp.x, state.pos.y - cp.y, state.pos.z - cp.z) < cp.r + 18) {
        cp.done = true;
        events.checkpointReached = nextIdx;
      }
    }
  }

  const groundYNow = getTerrainHeight(state.pos.x, state.pos.z);
  const aglNow = state.pos.y - groundYNow - 0.55;

  if (aglNow <= 0.15) {
    state.pos.y = groundYNow + PILOT_STAND_H;
    const impactSink = -state.vel.y;
    const result = computeLandingOutcome(
      state.pos,
      impactSink,
      state.stalling,
      state.flightTime,
      state.maxAltMSL,
      state.distanceFlown,
      state.maxVario
    );
    state.phase = result.outcome;
    events.result = result;
  }

  return events;
}

export function getCompassDirectionFa(headingRad: number): { deg: number; dirFa: string } {
  const deg = Math.round((((headingRad * 180) / Math.PI) % 360 + 360) % 360);
  const dirs = ['شمال', 'شمال‌شرق', 'شرق', 'جنوب‌شرق', 'جنوب', 'جنوب‌غرب', 'غرب', 'شمال‌غرب'];
  return { deg, dirFa: dirs[Math.round(deg / 45) % 8] };
}

export function formatFlightTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
