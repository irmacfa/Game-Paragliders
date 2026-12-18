import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BASE_MSL,
  GRAPHICS_QUALITY_PRESETS,
  LZ_POS,
  PILOT_STAND_H,
  resolveGraphicsProfile,
  SHRINE_POS,
  TAKEOFF_POS,
} from './constants';
import { getTerrainHeight, getTerrainNormalTuple } from './terrain';
import {
  computeLandingOutcome,
  createInitialFlightState,
  createThermalLayout,
  formatFlightTime,
  getCompassDirectionFa,
  getWindAt,
  stepFlightPhysics,
} from './physics';
import { pickContextualRadioMessage, RadioTransmission, VEYS_RADIO_BANK } from './radioMessages';
import { RadioCommsManager } from './RadioCommsManager';
import {
  computeCrashCanopyOffset,
  computeCrashPilotPose,
  computeLaunchArmKinematics,
} from './paragliderModel';
import { getDefaultGraphicsConfig, sanitizeGeminiGraphicsConfig } from './geminiGraphics';
import {
  createHighwayTrafficSchedule,
  getHighwayZ,
  sampleHighwayPose,
  stepHighwayTraffic,
} from './highway';

test('VHF radio bank includes Ostad Yasemi (furious), Ostad Sohrabi, and Ostad Abdolmohammadi with Persian TTS voices', () => {
  const callers = VEYS_RADIO_BANK.map((m) => m.caller).join(' ');
  assert.ok(callers.includes('استاد یاسمی'), 'Should include استاد یاسمی');
  assert.ok(callers.includes('استاد سهرابی'), 'Should include استاد سهرابی');
  assert.ok(callers.includes('استاد عبدالمحمدی'), 'Should include استاد عبدالمحمدی');

  const yasemiCalls = VEYS_RADIO_BANK.filter((m) => m.instructorId === 'yasemi');
  assert.ok(yasemiCalls.length >= 4, 'Yasemi should have multiple harsh transmissions');
  for (const yc of yasemiCalls) {
    assert.equal(yc.intensity, 'furious', 'Yasemi calls must be marked furious');
  }

  for (const m of VEYS_RADIO_BANK) {
    assert.ok(['Charon', 'Fenrir', 'Puck', 'Orus'].includes(m.voiceName));
    assert.ok(m.textFa.length > 10);
  }
});

const NO_INPUT = {
  pullRun: false,
  pullLeft: false,
  pullRight: false,
  pullBoth: false,
  pullSpeedBar: false,
};

test('Bisheh Kuh terrain elevations match real-world Veys site anchors', () => {
  const takeoffH = getTerrainHeight(TAKEOFF_POS.x, TAKEOFF_POS.z);
  const takeoffMSL = BASE_MSL + takeoffH;
  assert.ok(takeoffMSL >= 1670 && takeoffMSL <= 1685, `Expected ~1675m MSL, got ${takeoffMSL}`);

  const shrineH = getTerrainHeight(SHRINE_POS.x, SHRINE_POS.z);
  assert.ok(shrineH > 400 && shrineH < 430, `Expected shrine plateau ~415m, got ${shrineH}`);

  const lzH = getTerrainHeight(LZ_POS.x, LZ_POS.z);
  assert.ok(lzH >= 28 && lzH <= 32, `Expected flat LZ ~30m, got ${lzH}`);

  // Slope ahead of takeoff descends southward (+Z / -X direction)
  const aheadH = getTerrainHeight(TAKEOFF_POS.x - 10, TAKEOFF_POS.z + 35);
  assert.ok(aheadH < takeoffH, 'Takeoff slope should descend in launch direction');
});

test('Terrain normal is unit-length and points upward', () => {
  const [nx, ny, nz] = getTerrainNormalTuple(TAKEOFF_POS.x, TAKEOFF_POS.z);
  const len = Math.hypot(nx, ny, nz);
  assert.ok(Math.abs(len - 1) < 1e-6);
  assert.ok(ny > 0.7);
});

test('Ground inflation and running on Bisheh Kuh slope launches pilot into FLYING phase', () => {
  const thermals = createThermalLayout('spring_morning');
  const state = createInitialFlightState('GROUND');
  assert.equal(state.phase, 'GROUND');
  assert.ok(Math.abs(state.pos.y - (getTerrainHeight(TAKEOFF_POS.x, TAKEOFF_POS.z) + PILOT_STAND_H)) < 0.01);

  let launched = false;
  for (let i = 0; i < 200; i++) {
    const ev = stepFlightPhysics(
      state,
      { ...NO_INPUT, pullRun: true },
      0.025,
      i * 0.025,
      'spring_morning',
      'free',
      thermals,
      () => 0.5
    );
    if (ev.launched) {
      launched = true;
      break;
    }
  }
  assert.equal(launched, true, 'Pilot should launch after inflating wing and running downslope');
  assert.equal(state.phase, 'FLYING');
});

test('Full brakes induce stall warning and high sink rate', () => {
  const thermals = createThermalLayout('spring_morning');
  const state = createInitialFlightState('FLYING');
  state.inflation = 1.0;
  state.pos.y = 600;
  state.vel.z = 10;

  for (let i = 0; i < 40; i++) {
    stepFlightPhysics(
      state,
      { ...NO_INPUT, pullBoth: true },
      0.025,
      i * 0.025,
      'spring_morning',
      'free',
      thermals,
      () => 0.5
    );
  }
  assert.equal(state.stalling, true);
  assert.ok(state.vario < -2.0, `Expected steep sink during stall, got ${state.vario}`);
});

test('Thermal core provides upward lift in noon_thermal preset', () => {
  const thermals = createThermalLayout('noon_thermal');
  assert.equal(thermals.length, 14);
  const th = thermals[0];
  const wind = getWindAt(th.x, th.groundY + 250, th.z, 0, 'noon_thermal', thermals);
  assert.ok(wind.wy > 1.0, `Expected strong positive thermal lift, got ${wind.wy}`);
});

test('Landing outcome distinguishes Bullseye, LZ, Top Landing, and Heavy Crash', () => {
  const bullseye = computeLandingOutcome({ x: LZ_POS.x + 5, z: LZ_POS.z }, 1.2, false, 120, 1750, 2.4, 3.1);
  assert.equal(bullseye.outcome, 'LANDED');
  assert.ok(bullseye.title.includes('Bullseye'));

  const topLand = computeLandingOutcome({ x: TAKEOFF_POS.x + 10, z: TAKEOFF_POS.z }, 1.5, false, 35, 1700, 0.5, 1.8);
  assert.equal(topLand.outcome, 'LANDED');
  assert.ok(topLand.title.includes('تاپلندینگ'));

  const crash = computeLandingOutcome({ x: 0, z: 600 }, 5.0, false, 45, 1680, 0.8, 0.2);
  assert.equal(crash.outcome, 'CRASHED');
});

test('Compass direction and flight time formatters', () => {
  assert.equal(formatFlightTime(125), '02:05');
  assert.deepEqual(getCompassDirectionFa((196 * Math.PI) / 180), { deg: 196, dirFa: 'جنوب' });
  assert.deepEqual(getCompassDirectionFa((225 * Math.PI) / 180), { deg: 225, dirFa: 'جنوب‌غرب' });
});

test('Contextual VHF radio selector picks situation-appropriate pilot calls without immediate repeat', () => {
  const groundMsg = pickContextualRadioMessage(
    {
      phase: 'GROUND',
      pos: { x: TAKEOFF_POS.x, y: 376, z: TAKEOFF_POS.z },
      altAGL: 0,
      vario: 0,
      flightTime: 0,
      collapseAmt: 0,
      weatherKey: 'spring_morning',
    },
    [],
    () => 0
  );
  assert.equal(groundMsg.category, 'ground');

  const secondGround = pickContextualRadioMessage(
    {
      phase: 'GROUND',
      pos: { x: TAKEOFF_POS.x, y: 376, z: TAKEOFF_POS.z },
      altAGL: 0,
      vario: 0,
      flightTime: 0,
      collapseAmt: 0,
      weatherKey: 'spring_morning',
    },
    [groundMsg.id],
    () => 0
  );
  assert.equal(secondGround.category, 'ground');
  assert.notEqual(secondGround.id, groundMsg.id);

  const thermalMsg = pickContextualRadioMessage(
    {
      phase: 'FLYING',
      pos: { x: -450, y: 650, z: 450 },
      altAGL: 350,
      vario: 3.1,
      flightTime: 40,
      collapseAmt: 0,
      weatherKey: 'noon_thermal',
    },
    [],
    () => 0.1
  );
  assert.equal(thermalMsg.category, 'thermal');

  const shrineMsg = pickContextualRadioMessage(
    {
      phase: 'FLYING',
      pos: { x: SHRINE_POS.x + 60, y: 520, z: SHRINE_POS.z - 40 },
      altAGL: 105,
      vario: 0.8,
      flightTime: 25,
      collapseAmt: 0,
      weatherKey: 'spring_morning',
    },
    [],
    () => 0.2
  );
  assert.equal(shrineMsg.category, 'shrine');

  const lzMsg = pickContextualRadioMessage(
    {
      phase: 'FLYING',
      pos: { x: LZ_POS.x + 100, y: 110, z: LZ_POS.z - 150 },
      altAGL: 80,
      vario: -1.1,
      flightTime: 180,
      collapseAmt: 0,
      weatherKey: 'spring_morning',
    },
    [],
    () => 0.2
  );
  assert.equal(lzMsg.category, 'lz');
});

test('RadioCommsManager preloads clips, avoids cutting active playback, triggers Yasemi Off A-Riser & stall scolding', () => {
  const played: RadioTransmission[] = [];
  let preloadedCount = 0;
  let stoppedCount = 0;
  let playing = false;
  let rngVal = 0.25;

  const manager = new RadioCommsManager(
    {
      preloadRadioMessages: (msgs) => {
        preloadedCount += msgs.length;
      },
      playRadioTransmission: (msg) => {
        played.push(msg);
        playing = true;
      },
      stopRadio: () => {
        stoppedCount++;
        playing = false;
      },
      isPlaying: () => playing,
    },
    {
      minIntervalSec: 2.5,
      maxIntervalSec: 5.5,
      bannerDurationSec: 5,
      rng: () => rngVal,
    }
  );

  manager.onSessionStart(0);
  assert.ok(preloadedCount >= 14, 'Should preload all instructor clips on session start');

  const ctx = {
    phase: 'GROUND' as const,
    pos: { x: TAKEOFF_POS.x, y: 376, z: TAKEOFF_POS.z },
    altAGL: 0,
    vario: 0,
    flightTime: 0,
    collapseAmt: 0,
    weatherKey: 'spring_morning' as const,
    stalling: false,
  };

  // Fires initial call after ~0.7s
  assert.equal(manager.update(0.3, true, ctx, false), false);
  assert.equal(manager.update(1.5, true, ctx, false), true);
  assert.equal(played.length, 1);
  assert.ok(manager.getActiveRadio() !== null);

  // While playback is active, routine ambient update does NOT cut off the speaking instructor
  assert.equal(manager.update(12.0, true, ctx, false), false);
  assert.equal(played.length, 1);

  // Playback ends -> banner expires after 0.6s grace and next call fires after short 2.5-5.5s gap
  playing = false;
  assert.equal(manager.update(12.7, true, ctx, false), true);
  assert.equal(manager.getActiveRadio(), null);
  assert.equal(manager.update(16.5, true, ctx, false), true);
  assert.equal(played.length, 2);

  // Off A-Riser callout triggers Yasemi furious clip once
  playing = false;
  assert.equal(manager.onOffARiser(17.0, ctx, true), true);
  assert.equal(played[2].id, 'yasemi_angry_ariser');
  assert.equal(played[2].intensity, 'furious');
  assert.equal(manager.onOffARiser(17.1, ctx, true), false);

  // Stall mistake triggers Yasemi stall warning immediately
  playing = false;
  assert.equal(
    manager.update(18.0, true, { ...ctx, phase: 'FLYING', altAGL: 120, stalling: true }, false),
    true
  );
  assert.equal(played[3].id, 'yasemi_stall_yell');
  assert.equal(played[3].intensity, 'furious');

  // Disabling radio stops playback and clears active banner
  assert.equal(manager.setEnabled(false, 20.5), true);
  assert.equal(manager.getActiveRadio(), null);
  assert.ok(stoppedCount >= 1);
});

test('Every radio bank clip has a valid RIFF WAV file on disk and 12 sequential calls never repeat', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');

  for (const msg of VEYS_RADIO_BANK) {
    const directPath = path.resolve(process.cwd(), 'public/audio/radio', `${msg.id}.wav`);
    const fallbackPath = msg.fallbackAudioId
      ? path.resolve(process.cwd(), 'public/audio/radio', `${msg.fallbackAudioId}.wav`)
      : '';
    const resolvedPath = fs.existsSync(directPath) ? directPath : fallbackPath;
    assert.ok(resolvedPath && fs.existsSync(resolvedPath), `Missing WAV file for ${msg.id}`);
    const head = fs.readFileSync(resolvedPath).subarray(0, 4).toString('ascii');
    assert.equal(head, 'RIFF', `Invalid RIFF header for ${msg.id}`);
  }

  const played: RadioTransmission[] = [];
  let step = 0;
  const manager = new RadioCommsManager(
    {
      preloadRadioMessages: () => {},
      playRadioTransmission: (m) => played.push(m),
      stopRadio: () => {},
      isPlaying: () => false,
    },
    {
      minIntervalSec: 2.0,
      maxIntervalSec: 4.0,
      rng: () => {
        step = (step + 0.37) % 1;
        return step;
      },
    }
  );

  manager.onSessionStart(0);
  const groundCtx = {
    phase: 'GROUND' as const,
    pos: { x: TAKEOFF_POS.x, y: 376, z: TAKEOFF_POS.z },
    altAGL: 0,
    vario: 0,
    flightTime: 0,
    collapseAmt: 0,
    weatherKey: 'spring_morning' as const,
  };
  const flyingCtx = {
    phase: 'FLYING' as const,
    pos: { x: SHRINE_POS.x + 50, y: 520, z: SHRINE_POS.z - 20 },
    altAGL: 110,
    vario: 2.4,
    flightTime: 30,
    collapseAmt: 0,
    weatherKey: 'noon_thermal' as const,
  };

  for (let i = 1; i <= 12; i++) {
    manager.update(i * 5, true, i <= 5 ? groundCtx : flyingCtx, false);
  }

  assert.equal(played.length, 12, 'Should fire 12 sequential transmissions');
  const uniqueIds = new Set(played.map((m) => m.id));
  assert.equal(uniqueIds.size, 12, '12 consecutive radio calls must not repeat any clip');
  const instructors = new Set(played.map((m) => m.instructorId));
  assert.equal(instructors.size, 3, 'Sequence must include all three instructors');
  for (let i = 1; i < played.length; i++) {
    assert.notEqual(
      played[i].instructorId,
      played[i - 1].instructorId,
      'Consecutive transmissions should alternate instructors when available'
    );
  }
});

test('Launch arm kinematics keep hands low and tilted backward throughout GROUND riser pull and Off-riser control', () => {
  const ready = computeLaunchArmKinematics(0, 0, 0, 0.08, true);
  assert.ok(ready.lSX < 0, `Expected backward-tilted shoulder angle at start of GROUND, got ${ready.lSX}`);
  assert.ok(ready.lEX < 0.35, `Expected low forearm at start of GROUND, got ${ready.lEX}`);
  assert.equal(ready.holdingToggles, false);

  const midPull = computeLaunchArmKinematics(0, 0, 0, 0.55, true);
  assert.ok(midPull.lSX < ready.lSX, 'Hands pull further backward along A-risers during GROUND inflation');
  assert.ok(midPull.lEX < 0.5, 'Hands remain low at hip height instead of lifting up');

  const groundOffRiser = computeLaunchArmKinematics(0, 0, 1.0, 0.88, true);
  assert.ok(groundOffRiser.lSX < 0, `Hands stay tilted back in GROUND Off-riser, got ${groundOffRiser.lSX}`);
  assert.ok(groundOffRiser.lEX < 0.5, `Hands remain low in GROUND Off-riser, got ${groundOffRiser.lEX}`);
  assert.equal(groundOffRiser.holdingToggles, true);

  const releasing = computeLaunchArmKinematics(0, 0, 0.5, 0.85, true);
  assert.ok(releasing.gripL < 0.35, 'Fingers open cleanly during Off-riser release');
  assert.ok(Math.abs(releasing.lSZ) > 0.45, 'Arms sweep outward during Off-riser');

  const flying = computeLaunchArmKinematics(0.8, 0, 1.0, 1.0, false);
  assert.equal(flying.holdingToggles, true);
  assert.ok(flying.gripL > 0.85);
  assert.ok(flying.lSX < computeLaunchArmKinematics(0, 0, 1.0, 1.0, false).lSX);
});

test('Low-altitude danger triggers urgent instructor shouting ("برو تو دشت کجا میای") and crash triggers wreckage yell + visual deformation', () => {
  const played: RadioTransmission[] = [];
  const manager = new RadioCommsManager(
    {
      preloadRadioMessages: () => {},
      playRadioTransmission: (m) => played.push(m),
      stopRadio: () => {},
      isPlaying: () => false,
    },
    { minIntervalSec: 2.0, maxIntervalSec: 4.0, rng: () => 0.1 }
  );
  manager.onSessionStart(0);

  const lowAltCtx = {
    phase: 'FLYING' as const,
    pos: { x: TAKEOFF_POS.x - 80, y: 260, z: TAKEOFF_POS.z + 220 },
    altAGL: 24,
    vario: -2.4,
    flightTime: 8,
    collapseAmt: 0,
    weatherKey: 'spring_morning' as const,
    lowAltitudeDanger: true,
  };

  assert.equal(manager.update(3.0, true, lowAltCtx, false), true);
  assert.equal(played[0].category, 'low_alt');
  assert.ok(played[0].textFa.includes('برو تو دشت کجا میای'));
  assert.equal(played[0].intensity, 'furious');

  // Calling again after cooldown alternates instructors
  assert.equal(manager.update(10.0, true, lowAltCtx, false), true);
  assert.equal(played[1].category, 'low_alt');
  assert.notEqual(played[1].instructorId, played[0].instructorId);

  // Impact crash triggers crash yelling
  assert.equal(manager.onCrash(11.0, { ...lowAltCtx, phase: 'CRASHED', crashed: true }, true), true);
  assert.equal(played[2].category, 'crash');
  assert.equal(played[2].intensity, 'furious');

  // Pilot & Canopy crash wreckage deformation
  const crashedPose = computeCrashPilotPose(1.0, 1);
  assert.ok(crashedPose.pilotPosY < -0.5, 'Pilot should sprawl downward onto slope');
  assert.ok(crashedPose.pilotRotX > 0.9, 'Pilot body should tip flat on crash');
  assert.ok(Math.abs(crashedPose.armShoulderRotZ) > 0.8, 'Arms should splay out on impact');

  const [wx, wy, wz] = computeCrashCanopyOffset(4.2, 6.4, 0.2, 0.7, 0.5, 80, 1.0, 1);
  assert.ok(wy < 1.5, `Canopy should crumple downward on crash, got y=${wy}`);
  assert.ok(Math.abs(wx - 4.2) > 0.4, 'Canopy should fold laterally on crash');
  assert.ok(Math.abs(wz - 0.2) > 0.2, 'Canopy chord should bunch up on crash');

  const resetPose = computeCrashPilotPose(0, 1);
  assert.equal(resetPose.pilotPosY, 0);
  assert.equal(resetPose.pilotRotX, 0);
});

test('Altitude AGL < 20 triggers automatic instructor plain landing-spot warning', () => {
  const played: RadioTransmission[] = [];
  const manager = new RadioCommsManager(
    {
      preloadRadioMessages: () => {},
      playRadioTransmission: (m) => played.push(m),
      stopRadio: () => {},
      isPlaying: () => false,
    },
    { minIntervalSec: 2.0, maxIntervalSec: 4.0, rng: () => 0.2 }
  );
  manager.onSessionStart(0);

  const nearGroundCtx = {
    phase: 'FLYING' as const,
    pos: { x: LZ_POS.x + 25, y: 45, z: LZ_POS.z + 15 },
    altAGL: 16,
    vario: -1.2,
    flightTime: 18,
    collapseAmt: 0,
    weatherKey: 'spring_morning' as const,
    nearGroundLandingWarn: true,
    lowAltitudeDanger: false,
  };

  assert.equal(manager.update(2.5, true, nearGroundCtx, false), true);
  assert.equal(played[0].category, 'landing_plain');
  assert.ok(played[0].textFa.includes('بیست متر') || played[0].textFa.includes('دشت'));

  // Next trigger alternates instructors with another landing-plain warning
  assert.equal(manager.update(9.5, true, nearGroundCtx, false), true);
  assert.equal(played[1].category, 'landing_plain');
  assert.notEqual(played[1].instructorId, played[0].instructorId);
});

test('Gemini 4 Hydrogen graphics config validates hex colors and clamps numeric shader ranges', () => {
  const base = getDefaultGraphicsConfig('golden_hour');
  assert.equal(base.model, 'gemini-4-hydrogen-baseline');
  assert.ok(base.skyHorizon.startsWith('#'));

  const sanitized = sanitizeGeminiGraphicsConfig(
    {
      model: 'gemini-4-hydrogen',
      skyTop: 'bad-color',
      sunIntensity: 99,
      fogDensity: -1,
      exposure: 5.0,
      bloomStrength: 2.5,
      rockWarmth: 0.1,
      meadowSaturation: 8,
      canopyTranslucency: 5,
    },
    'spring_morning'
  );
  assert.equal(sanitized.model, 'gemini-4-hydrogen');
  assert.equal(sanitized.skyTop, getDefaultGraphicsConfig('spring_morning').skyTop);
  assert.equal(sanitized.sunIntensity, 2.5);
  assert.equal(sanitized.fogDensity, 0.00005);
  assert.equal(sanitized.exposure, 1.35);
  assert.equal(sanitized.bloomStrength, 0.55);
  assert.equal(sanitized.rockWarmth, 0.8);
  assert.equal(sanitized.meadowSaturation, 1.45);
  assert.equal(sanitized.canopyTranslucency, 0.7);
});

test('resolveGraphicsProfile scales pixel ratio, shadows, bloom, and clouds across hardware and software WebGL tiers', () => {
  const autoSw = resolveGraphicsProfile('auto', true, 2);
  assert.equal(autoSw.effectiveTier, 'low');
  assert.equal(autoSw.pixelRatio, 1);
  assert.equal(autoSw.shadowsEnabled, false);
  assert.equal(autoSw.bloomEnabled, false);

  const ultraHw = resolveGraphicsProfile('ultra', false, 2);
  assert.equal(ultraHw.effectiveTier, 'ultra');
  assert.equal(ultraHw.pixelRatio, 2);
  assert.equal(ultraHw.shadowsEnabled, true);
  assert.equal(ultraHw.bloomEnabled, true);
  assert.equal(ultraHw.shadowMapSize, GRAPHICS_QUALITY_PRESETS.ultra.shadowMapSize);

  const lowHw = resolveGraphicsProfile('low', false, 2);
  assert.equal(lowHw.pixelRatio, 1);
  assert.equal(lowHw.shadowsEnabled, false);
  assert.ok(lowHw.cloudDensity < ultraHw.cloudDensity);
});

test('Kermanshah-Ravansar divided highway assigns opposing carriageways, forward headings, and safe spacing', () => {
  assert.equal(Math.round(getHighwayZ(-450)), 2108); // Meets Veys access road junction

  const schedule = createHighwayTrafficSchedule(22);
  assert.equal(schedule.length, 88);

  const eastInner = schedule.filter((v) => v.dir === 1 && v.laneIndex === 0);
  const westInner = schedule.filter((v) => v.dir === -1 && v.laneIndex === 0);
  assert.equal(eastInner.length, 22);
  assert.equal(westInner.length, 22);

  const poseEast = sampleHighwayPose(0.5, 1, eastInner[0].laneOffset);
  const poseWest = sampleHighwayPose(0.5, -1, westInner[0].laneOffset);
  // Right-hand traffic: Eastbound sits south (+Z) of centerline; Westbound sits north (-Z)
  assert.ok(poseEast.z > getHighwayZ(poseEast.x));
  assert.ok(poseWest.z < getHighwayZ(poseWest.x));
  // Opposite travel directions (~PI radians apart)
  const yawDiff = Math.abs(Math.abs(poseEast.yaw - poseWest.yaw) - Math.PI);
  assert.ok(yawDiff < 0.05);

  const beforeTs = schedule.map((v) => v.t);
  stepHighwayTraffic(schedule, 0.05);
  for (let i = 0; i < schedule.length; i++) {
    assert.notEqual(schedule[i].t, beforeTs[i]);
  }
});



