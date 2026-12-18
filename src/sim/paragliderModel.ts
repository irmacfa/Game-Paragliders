import * as THREE from 'three';
import { WING_PALETTES, WingPaletteKey } from './constants';
import {
  createArmSleeveTexture,
  createBrushedMetalTextures,
  createCanopyNylonMaps,
  createCanopyTexture,
  createCarbonWeaveTextures,
  createCorduraFabricTextures,
  createGloveFingerTextures,
  createLeatherTextures,
  createPilotSuitTextures,
  createSuitJacketTexture,
  createWebbingTextures,
  PbrTextureSet,
} from './textures';

export interface ParagliderModelOptions {
  enableHdPilotPbr?: boolean;
  highDetailHarness?: boolean;
}

export interface LimbRig {
  hip: THREE.Group;
  knee: THREE.Group;
}

export interface FingerRig {
  proximal: THREE.Group;
  middle: THREE.Group;
  distal: THREE.Group;
}

export interface HandRig {
  wrist: THREE.Group;
  thumbProx: THREE.Group;
  thumbDist: THREE.Group;
  fingers: FingerRig[];
}

export interface ArmRig {
  shoulder: THREE.Group;
  elbow: THREE.Group;
  hand: HandRig;
  toggleGroup: THREE.Group;
}

export interface ParagliderModel {
  root: THREE.Group;
  pilotGroup: THREE.Group;
  riserPivot: THREE.Group;
  podSock: THREE.Group;
  legL: LimbRig;
  legR: LimbRig;
  armL: ArmRig;
  armR: ArmRig;
  speedBarLoop: THREE.Object3D;
  setArmPose: (
    leftBrake: number,
    rightBrake: number,
    offARiserBlend: number,
    inflation?: number,
    bank?: number,
    isGround?: boolean
  ) => void;
  setRadioActiveGlow: (active: boolean) => void;
  setCrashWreckage: (crashAmt: number, impactSide?: number) => void;
  updateCanopyDeform: (
    leftBrake: number,
    rightBrake: number,
    collapseSide: number,
    collapseAmt: number,
    time: number,
    crashAmt?: number
  ) => void;
  setPalette: (newKey: WingPaletteKey) => void;
  setCanopyTranslucency: (amount: number) => void;
  setSunDirection: (dir: THREE.Vector3) => void;
  dispose: () => void;
}

export interface ArmKinematicsSnapshot {
  b: number;
  infl: number;
  lSX: number;
  rSX: number;
  lEX: number;
  rEX: number;
  lSZ: number;
  rSZ: number;
  holdingToggles: boolean;
  gripL: number;
  gripR: number;
  wristTiltL: number;
  wristTiltR: number;
  releaseArc: number;
}

export function computeLaunchArmKinematics(
  leftBrake: number,
  rightBrake: number,
  offARiserBlend: number,
  inflation = 1,
  isGround = false
): ArmKinematicsSnapshot {
  const b = Math.max(0, Math.min(1, offARiserBlend));
  const infl = Math.max(0, Math.min(1, inflation));

  // GROUND Inflation / Kiting stage (inflation < 0.8): keep hands LOW at hip/thigh height
  // and tilted backward (-SX) to pull the A-risers down & back behind the torso
  const pullProg = Math.max(0, Math.min(1, infl / 0.8));
  const aRiserSX = -0.20 - pullProg * 0.24; // -0.20 -> -0.44 (low & pulling backward)
  const aRiserEX = 0.20 + pullProg * 0.22; // 0.20 -> 0.42 (forearms stay low beside hips)
  const aRiserSZMag = 0.24 + pullProg * 0.06;

  // Off A-Riser target: stay low & slightly backward in GROUND takeoff, lift to chest toggles in FLYING
  const flyLSX = isGround ? -0.14 - leftBrake * 0.28 : 0.84 - leftBrake * 0.88;
  const flyRSX = isGround ? -0.14 - rightBrake * 0.28 : 0.84 - rightBrake * 0.88;
  const flyLEX = isGround ? 0.42 + leftBrake * 0.30 : 1.14 + leftBrake * 0.54;
  const flyREX = isGround ? 0.42 + rightBrake * 0.30 : 1.14 + rightBrake * 0.54;
  const flySZMag = isGround ? 0.28 : 0.22;

  // Off-Riser release arc: hands open and sweep outward/downward off A-risers before taking toggles
  const releaseArc = Math.sin(b * Math.PI);

  const lSX = aRiserSX + (flyLSX - aRiserSX) * b - releaseArc * 0.12;
  const rSX = aRiserSX + (flyRSX - aRiserSX) * b - releaseArc * 0.12;
  const lEX = aRiserEX + (flyLEX - aRiserEX) * b - releaseArc * 0.22;
  const rEX = aRiserEX + (flyREX - aRiserEX) * b - releaseArc * 0.22;
  const lSZ = -(aRiserSZMag + (flySZMag - aRiserSZMag) * b + releaseArc * 0.42);
  const rSZ = aRiserSZMag + (flySZMag - aRiserSZMag) * b + releaseArc * 0.42;

  const holdingToggles = b > 0.48;
  const aGrip = 0.68 + pullProg * 0.22;
  const baseGripL = aGrip + (0.95 - aGrip) * b;
  const baseGripR = aGrip + (0.95 - aGrip) * b;
  const gripL = Math.max(0.14, baseGripL - releaseArc * 0.68);
  const gripR = Math.max(0.14, baseGripR - releaseArc * 0.68);

  const wristTiltA = -0.24 - pullProg * 0.14;
  const wristTiltFlyL = -0.14 - leftBrake * 0.34;
  const wristTiltFlyR = -0.14 - rightBrake * 0.34;

  return {
    b,
    infl,
    lSX,
    rSX,
    lEX,
    rEX,
    lSZ,
    rSZ,
    holdingToggles,
    gripL,
    gripR,
    wristTiltL: wristTiltA + (wristTiltFlyL - wristTiltA) * b,
    wristTiltR: wristTiltA + (wristTiltFlyR - wristTiltA) * b,
    releaseArc,
  };
}

export interface CrashPilotPose {
  c: number;
  s: number;
  pilotPosY: number;
  pilotRotX: number;
  pilotRotZ: number;
  headRotX: number;
  legHipRotX: number;
  armShoulderRotZ: number;
}

export function computeCrashPilotPose(crashAmt: number, impactSide = 1): CrashPilotPose {
  const c = Math.max(0, Math.min(1, crashAmt));
  const s = impactSide >= 0 ? 1 : -1;
  if (c === 0) {
    return {
      c: 0,
      s,
      pilotPosY: 0,
      pilotRotX: 0,
      pilotRotZ: 0,
      headRotX: 0,
      legHipRotX: 0,
      armShoulderRotZ: 0,
    };
  }
  return {
    c,
    s,
    pilotPosY: -0.54 * c,
    pilotRotX: 1.12 * c,
    pilotRotZ: s * 0.78 * c,
    headRotX: 0.36 * c,
    legHipRotX: -0.46 * c,
    armShoulderRotZ: -1.12 * c,
  };
}

export function computeCrashCanopyOffset(
  baseX: number,
  baseY: number,
  baseZ: number,
  u: number,
  v: number,
  spanIdx: number,
  crashAmt: number,
  collapseSide: number
): [number, number, number] {
  const c = Math.max(0, Math.min(1, crashAmt));
  if (c <= 0.001) return [baseX, baseY, baseZ];
  const crashFold = Math.sin(spanIdx * 0.42 + 1.1) * 0.55 + Math.cos(spanIdx * 0.9 - 0.7) * 0.32;
  const wingTipCrumple = Math.pow(Math.abs(u), 1.35) * 1.45 * c;
  const crease = Math.cos(v * Math.PI * 3.0 + spanIdx * 0.35) * 0.24 * c;
  const skewSide = (collapseSide >= 0 ? 1 : -1) * 1.05 * c;
  const x = baseX * (1 - 0.54 * c) + skewSide + crashFold * 0.45 * c;
  const collapseY = (5.25 + crashFold * 0.72 + wingTipCrumple) * c + crease;
  const y = Math.max(-0.55, baseY - collapseY);
  const z = baseZ + (Math.sin(spanIdx * 0.24) * 1.05 + v * 1.35) * c;
  return [x, y, z];
}

function createRoundedExtrudeShape(w: number, h: number, r: number): THREE.Shape {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const cr = Math.min(r, hw * 0.85, hh * 0.85);
  const shape = new THREE.Shape();
  shape.moveTo(-hw + cr, -hh);
  shape.lineTo(hw - cr, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + cr);
  shape.lineTo(hw, hh - cr);
  shape.quadraticCurveTo(hw, hh, hw - cr, hh);
  shape.lineTo(-hw + cr, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - cr);
  shape.lineTo(-hw, -hh + cr);
  shape.quadraticCurveTo(-hw, -hh, -hw + cr, -hh);
  return shape;
}

function createPalmGeo(hd = false): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  // Contoured anatomical palm trapezoid (slightly wider at knuckles, tapered at wrist)
  s.moveTo(-0.029, -0.038);
  s.lineTo(0.029, -0.038);
  s.quadraticCurveTo(0.038, -0.004, 0.036, 0.034);
  s.quadraticCurveTo(0.0, 0.044, -0.036, 0.034);
  s.quadraticCurveTo(-0.038, -0.004, -0.029, -0.038);
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.02,
    bevelEnabled: true,
    bevelThickness: 0.007,
    bevelSize: 0.0055,
    bevelSegments: hd ? 5 : 3,
    curveSegments: hd ? 18 : 10,
  });
  geo.center();
  geo.computeVertexNormals();
  return geo;
}

function createSharkFinGeo(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, -0.18);
  s.lineTo(0.18, 0.14);
  s.quadraticCurveTo(0.19, 0.25, 0.08, 0.28);
  s.lineTo(-0.24, 0.12);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.016,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.006,
    bevelSegments: 3,
    curveSegments: 10,
  });
  geo.center();
  geo.computeVertexNormals();
  return geo;
}

function createAeroBackFairingGeo(hd = false): THREE.LatheGeometry {
  // Smooth streamlined teardrop competition pod dorsal fairing:
  // t=0 sits inside seat pan (y=-0.53), t=1 closes into rounded aerodynamic rear tail tip (y=+0.53)
  const pts: THREE.Vector2[] = [];
  const steps = hd ? 28 : 20;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const y = (t - 0.5) * 1.06;
    const u = 1 - t; // 1 at seat base, 0 at rear tail tip
    const r =
      t === 1
        ? 0.0
        : Math.sin(Math.pow(u, 0.68) * Math.PI * 0.68) * 0.255 * (1 - 0.1 * Math.pow(u, 3));
    pts.push(new THREE.Vector2(Math.max(0.0, r), y));
  }
  const geo = new THREE.LatheGeometry(pts, hd ? 36 : 24);
  geo.computeVertexNormals();
  return geo;
}

function createBootUpperGeo(): THREE.ExtrudeGeometry {
  // Contoured ankle-to-toe side profile rotated upright along X
  const s = new THREE.Shape();
  s.moveTo(-0.075, -0.048); // heel bottom
  s.lineTo(0.115, -0.048); // forefoot sole line
  s.quadraticCurveTo(0.156, -0.044, 0.158, -0.014); // rounded climbing/hiking toe cap
  s.quadraticCurveTo(0.146, 0.018, 0.074, 0.036); // instep bridge slope
  s.quadraticCurveTo(0.036, 0.062, 0.018, 0.088); // front tongue collar
  s.quadraticCurveTo(-0.025, 0.098, -0.064, 0.082); // padded Achilles cuff
  s.quadraticCurveTo(-0.086, 0.015, -0.075, -0.048); // heel cup curve
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.096,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.012,
    bevelSegments: 3,
    curveSegments: 10,
  });
  geo.center();
  geo.rotateY(Math.PI / 2); // Align toe toward -Z (forward direction of pilot)
  geo.computeVertexNormals();
  return geo;
}

function createHelmetSpoilerGeo(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.068, -0.008);
  s.quadraticCurveTo(0.015, 0.022, 0.072, 0.008);
  s.lineTo(0.064, -0.01);
  s.quadraticCurveTo(0.0, -0.012, -0.068, -0.008);
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.084,
    bevelEnabled: true,
    bevelThickness: 0.009,
    bevelSize: 0.007,
    bevelSegments: 3,
    curveSegments: 8,
  });
  geo.center();
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function createArmSleeveGeo(
  len: number,
  rTop: number,
  rMid: number,
  rBot: number
): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [];
  const steps = 16;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps; // 0 = bottom cuff, 1 = top shoulder/elbow
    const y = (t - 0.5) * len;
    const bell = Math.sin(t * Math.PI);
    const fabricFold = Math.sin(t * Math.PI * 5.0) * 0.0022 * bell;
    const r = rBot + (rTop - rBot) * t + (rMid - (rTop + rBot) * 0.5) * bell * 0.9 + fabricFold;
    pts.push(new THREE.Vector2(r, y));
  }
  const geo = new THREE.LatheGeometry(pts, 24);
  geo.computeVertexNormals();
  return geo;
}

function createKnuckleArmorGeo(hd = false): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.036, -0.008);
  s.quadraticCurveTo(-0.02, -0.012, 0.0, -0.011);
  s.quadraticCurveTo(0.02, -0.012, 0.036, -0.008);
  s.lineTo(0.033, 0.011);
  s.quadraticCurveTo(0.0, 0.016, -0.033, 0.011);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.012,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.0035,
    bevelSegments: hd ? 4 : 2,
    curveSegments: hd ? 14 : 6,
  });
  geo.center();
  geo.computeVertexNormals();
  return geo;
}

function createPhalanxGeo(rTop: number, rBot: number, len: number, hd = false): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [];
  const steps = hd ? 10 : 6;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const y = -t * len;
    // Slight anatomical belly + tapered distal waist
    const belly = Math.sin(t * Math.PI) * 0.08;
    const r = (rTop + (rBot - rTop) * t) * (1 + belly);
    pts.push(new THREE.Vector2(r, y));
  }
  const geo = new THREE.LatheGeometry(pts, hd ? 18 : 10);
  geo.computeVertexNormals();
  return geo;
}

function createAnatomicalTorsoGeo(hd = false): THREE.BufferGeometry {
  const rings = hd ? 22 : 14;
  const radSegs = hd ? 32 : 20;
  const height = 0.60;
  const verts: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iy = 0; iy <= rings; iy++) {
    const t = iy / rings; // 0 = pelvis/seat base, 1 = upper trapezius/neck shoulder shelf
    const y = (t - 0.5) * height;
    // Smooth athletic V-taper: compact waist (t~0.28), broad chest/deltoids (t~0.76), rounded dome cap at top (t->1)
    const domeCap = t > 0.86 ? Math.sqrt(Math.max(0.02, 1 - Math.pow((t - 0.86) / 0.14, 2))) : 1;
    const waistCinched = 1 - 0.13 * Math.exp(-Math.pow((t - 0.28) / 0.19, 2));
    const chestBroad = 1 + 0.15 * Math.exp(-Math.pow((t - 0.72) / 0.24, 2));
    const rx = 0.228 * waistCinched * chestBroad * domeCap;
    const rz = 0.168 * waistCinched * (1 + 0.09 * Math.sin(t * Math.PI)) * domeCap;

    for (let ix = 0; ix <= radSegs; ix++) {
      const u = ix / radSegs;
      const phi = u * Math.PI * 2;
      const cosP = Math.cos(phi);
      const sinP = Math.sin(phi);

      // Subtle anatomical pectoral fullness (-Z = front) & spinal/latissimus contour (+Z = back)
      const isFront = sinP < 0 ? -sinP : 0;
      const isBack = sinP > 0 ? sinP : 0;
      const pecRelief = isFront * Math.exp(-Math.pow((t - 0.68) / 0.18, 2)) * 0.018 * (1 - 0.4 * Math.exp(-Math.pow(cosP / 0.22, 2)));
      const spineGroove = isBack * Math.exp(-Math.pow(cosP / 0.28, 2)) * -0.014 * Math.sin(t * Math.PI);

      const x = cosP * rx;
      const z = sinP * (rz + pecRelief + spineGroove);
      verts.push(x, y, z);
      uvs.push(u, t);
    }
  }

  const stride = radSegs + 1;
  for (let iy = 0; iy < rings; iy++) {
    for (let ix = 0; ix < radSegs; ix++) {
      const a = iy * stride + ix;
      const b = (iy + 1) * stride + ix;
      const c = a + 1;
      const d = b + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createAeroHelmetGeo(hd = false): THREE.BufferGeometry {
  const stacks = hd ? 26 : 18;
  const slices = hd ? 36 : 24;
  const verts: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iy = 0; iy <= stacks; iy++) {
    const v = iy / stacks;
    const phi = v * Math.PI; // 0 = crown, PI = base neck skirt
    const sinP = Math.sin(phi);
    const cosP = Math.cos(phi);
    for (let ix = 0; ix <= slices; ix++) {
      const u = ix / slices;
      const theta = u * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      // Realistic human cranial aero teardrop (+Z = rear tail, -Z = front face)
      const rearTail = sinT > 0 ? Math.pow(sinT, 1.45) * 0.036 * Math.exp(-Math.pow((v - 0.54) / 0.26, 2)) : 0;
      const browShelf = sinT < 0 ? -sinT * 0.011 * Math.exp(-Math.pow((v - 0.34) / 0.13, 2)) : 0;
      const cheekTaper = v > 0.60 ? 1 - (v - 0.60) * 0.36 : 1;

      const x = cosT * sinP * 0.138 * cheekTaper;
      const y = cosP * 0.152;
      const z = sinT * sinP * 0.165 + rearTail - browShelf;
      verts.push(x, y, z);
      uvs.push(u, 1 - v);
    }
  }

  const stride = slices + 1;
  for (let iy = 0; iy < stacks; iy++) {
    for (let ix = 0; ix < slices; ix++) {
      const a = iy * stride + ix;
      const b = (iy + 1) * stride + ix;
      const c = a + 1;
      const d = b + 1;
      indices.push(a, b, c, b, d, c);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createPodCocoonGeo(hd = false): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [];
  const steps = hd ? 30 : 18;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps; // 0 = rear hip skirt, 1 = closed aero carbon tip
    const y = (t - 0.5) * 1.48;
    const u = 1 - t;
    // Ergonomic sculpted waist-to-knee profile tapering smoothly to pointed aerodynamic tip
    const waistFlare = t < 0.16 ? 1 + (0.16 - t) * 0.45 : 1;
    const kneeFullness = 1 + 0.09 * Math.exp(-Math.pow((t - 0.40) / 0.20, 2));
    const r =
      t === 1
        ? 0.0
        : (0.092 + 0.184 * Math.pow(u, 0.74)) * waistFlare * kneeFullness * Math.min(1, (1 - t) * 9.0);
    pts.push(new THREE.Vector2(Math.max(0, r), y));
  }
  const geo = new THREE.LatheGeometry(pts, hd ? 36 : 24);
  geo.computeVertexNormals();
  return geo;
}

function createCollarGeo(hd = false): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [];
  const steps = 10;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const y = (t - 0.5) * 0.125;
    const r = 0.124 - t * 0.032 + Math.sin(t * Math.PI) * 0.01;
    pts.push(new THREE.Vector2(r, y));
  }
  const geo = new THREE.LatheGeometry(pts, hd ? 26 : 16);
  geo.computeVertexNormals();
  return geo;
}

export function createParagliderModel(
  paletteKey: WingPaletteKey = 'sunset',
  isAI = false,
  gpsTex: THREE.Texture | null = null,
  maxAnisotropy = 4,
  options: ParagliderModelOptions = {}
): ParagliderModel {
  const pal = WING_PALETTES[paletteKey] || WING_PALETTES.sunset;
  const hdPilotPbr = !isAI && (options.enableHdPilotPbr ?? true);
  const hdHarness = !isAI && (options.highDetailHarness ?? true);
  const root = new THREE.Group();
  root.rotation.order = 'YXZ';

  const pilotGroup = new THREE.Group();
  root.add(pilotGroup);

  const ownedTextureSets: PbrTextureSet[] = [];
  let carbonTex: PbrTextureSet | null = null;
  let corduraTex: PbrTextureSet | null = null;
  let suitTex: PbrTextureSet | null = null;
  let leatherTex: PbrTextureSet | null = null;
  let webbingTex: PbrTextureSet | null = null;
  let metalTex: PbrTextureSet | null = null;
  let gloveFingerTex: PbrTextureSet | null = null;
  let canopyMaps: PbrTextureSet | null = null;

  if (!isAI) {
    carbonTex = createCarbonWeaveTextures(maxAnisotropy, 5, 5);
    corduraTex = createCorduraFabricTextures(maxAnisotropy, 9, 9);
    suitTex = createPilotSuitTextures(maxAnisotropy, 6, 6);
    leatherTex = createLeatherTextures(maxAnisotropy, 3, 3);
    canopyMaps = createCanopyNylonMaps(maxAnisotropy);
    ownedTextureSets.push(carbonTex, corduraTex, suitTex, leatherTex, canopyMaps);
    if (hdPilotPbr) {
      webbingTex = createWebbingTextures(maxAnisotropy, 1, 5);
      metalTex = createBrushedMetalTextures(maxAnisotropy, 2, 2);
      gloveFingerTex = createGloveFingerTextures(maxAnisotropy, 2, 2);
      ownedTextureSets.push(webbingTex, metalTex, gloveFingerTex);
    }
  }

  const podMat = new THREE.MeshStandardMaterial({
    color: 0x0b111c,
    roughness: 0.38,
    metalness: 0.12,
    normalMap: corduraTex?.normalMap ?? null,
    normalScale: new THREE.Vector2(0.22, 0.22),
    roughnessMap: corduraTex?.roughnessMap ?? null,
  });

  const corduraMat = new THREE.MeshStandardMaterial({
    color: 0x1c2536,
    roughness: 0.64,
    metalness: 0.06,
    normalMap: corduraTex?.normalMap ?? null,
    normalScale: new THREE.Vector2(0.6, 0.6),
    roughnessMap: corduraTex?.roughnessMap ?? null,
  });

  const webbingMat = new THREE.MeshStandardMaterial({
    color: webbingTex ? 0xffffff : 0x1e293b,
    map: webbingTex?.map ?? null,
    normalMap: webbingTex?.normalMap ?? null,
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughnessMap: webbingTex?.roughnessMap ?? null,
    roughness: 0.56,
    metalness: 0.08,
  });

  const carbonMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: carbonTex?.map ?? null,
    normalMap: carbonTex?.normalMap ?? null,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: carbonTex?.roughnessMap ?? null,
    roughness: 0.26,
    metalness: 0.26,
    clearcoat: 0.68,
    clearcoatRoughness: 0.16,
  });
  if (!carbonTex) {
    carbonMat.color.setHex(0x111827);
  }

  const podTrimMat = new THREE.MeshStandardMaterial({
    color: pal.accent,
    roughness: 0.32,
    metalness: 0.16,
  });

  const jacketMat = new THREE.MeshStandardMaterial({
    color: isAI ? 0x334155 : 0x1e293b,
    roughness: 0.72,
    metalness: 0.0,
    envMapIntensity: 0.42,
    normalMap: suitTex?.normalMap ?? corduraTex?.normalMap ?? null,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughnessMap: suitTex?.roughnessMap ?? corduraTex?.roughnessMap ?? null,
  });

  const torsoJacketMat = new THREE.MeshStandardMaterial({
    color: isAI ? 0x475569 : 0xffffff,
    map: isAI ? null : createSuitJacketTexture(pal.main, pal.accent, maxAnisotropy),
    roughness: 0.76,
    metalness: 0.0,
    envMapIntensity: 0.34,
    normalMap: suitTex?.normalMap ?? corduraTex?.normalMap ?? null,
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughnessMap: suitTex?.roughnessMap ?? corduraTex?.roughnessMap ?? null,
  });

  const upperSleeveMat = new THREE.MeshStandardMaterial({
    color: isAI ? 0x334155 : 0xffffff,
    map: isAI ? null : createArmSleeveTexture(pal.main, pal.accent, true, maxAnisotropy),
    roughness: 0.76,
    metalness: 0.0,
    envMapIntensity: 0.34,
    normalMap: suitTex?.normalMap ?? corduraTex?.normalMap ?? null,
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughnessMap: suitTex?.roughnessMap ?? corduraTex?.roughnessMap ?? null,
  });

  const foreSleeveMat = new THREE.MeshStandardMaterial({
    color: isAI ? 0x334155 : 0xffffff,
    map: isAI ? null : createArmSleeveTexture(pal.main, pal.accent, false, maxAnisotropy),
    roughness: 0.78,
    metalness: 0.0,
    envMapIntensity: 0.32,
    normalMap: suitTex?.normalMap ?? corduraTex?.normalMap ?? null,
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughnessMap: suitTex?.roughnessMap ?? corduraTex?.roughnessMap ?? null,
  });

  const jacketAccentMat = new THREE.MeshStandardMaterial({
    color: pal.main,
    roughness: 0.74,
    metalness: 0.0,
    envMapIntensity: 0.34,
    normalMap: suitTex?.normalMap ?? corduraTex?.normalMap ?? null,
    normalScale: new THREE.Vector2(0.6, 0.6),
    roughnessMap: suitTex?.roughnessMap ?? null,
  });

  const gloveMat = new THREE.MeshStandardMaterial({
    color: gloveFingerTex ? 0xffffff : 0x141b26,
    map: gloveFingerTex?.map ?? null,
    roughness: 0.44,
    metalness: 0.08,
    normalMap: gloveFingerTex?.normalMap ?? leatherTex?.normalMap ?? null,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: gloveFingerTex?.roughnessMap ?? leatherTex?.roughnessMap ?? null,
  });

  const gloveLeatherMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.4,
    normalMap: leatherTex?.normalMap ?? null,
    normalScale: new THREE.Vector2(0.72, 0.72),
    roughnessMap: leatherTex?.roughnessMap ?? null,
  });

  const gloveGripMat = new THREE.MeshStandardMaterial({
    color: gloveFingerTex ? 0x94a3b8 : 0x090d14,
    map: gloveFingerTex?.map ?? null,
    roughness: 0.74,
    normalMap: gloveFingerTex?.normalMap ?? leatherTex?.normalMap ?? null,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughnessMap: gloveFingerTex?.roughnessMap ?? null,
  });

  const knuckleMat = carbonMat;

  const bootMat = new THREE.MeshStandardMaterial({
    color: 0x1c1917,
    roughness: 0.72,
    normalMap: leatherTex?.normalMap ?? null,
    normalScale: new THREE.Vector2(0.5, 0.5),
  });
  const bootSoleMat = new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.92 });

  const metalMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    metalness: 0.92,
    roughness: 0.18,
    normalMap: metalTex?.normalMap ?? null,
    normalScale: new THREE.Vector2(0.35, 0.35),
    roughnessMap: metalTex?.roughnessMap ?? null,
  });

  const binerMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    metalness: 0.86,
    roughness: 0.22,
    normalMap: metalTex?.normalMap ?? null,
    normalScale: new THREE.Vector2(0.3, 0.3),
    roughnessMap: metalTex?.roughnessMap ?? null,
  });

  const helmetMat = new THREE.MeshPhysicalMaterial({
    color: pal.accent,
    roughness: 0.16,
    metalness: 0.42,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });

  const visorMat = new THREE.MeshPhysicalMaterial({
    color: 0x041322,
    metalness: 0.94,
    roughness: 0.05,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    emissive: 0x031120,
    emissiveIntensity: 0.04,
  });

  // 1. Pro Competition Pod Harness Shell, Contoured Lumbar Cradle & Rear Speed-Fairing
  const seatPan = new THREE.Mesh(
    new THREE.SphereGeometry(0.252, hdHarness ? 36 : 24, hdHarness ? 26 : 18),
    podMat
  );
  seatPan.scale.set(0.88, 0.42, 0.98);
  seatPan.position.set(0, 0.04, 0.035);
  seatPan.castShadow = true;
  pilotGroup.add(seatPan);

  const bolsterGeo = new THREE.ExtrudeGeometry(createRoundedExtrudeShape(0.36, 0.15, 0.055), {
    depth: 0.026,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.01,
    bevelSegments: hdHarness ? 5 : 3,
    curveSegments: hdHarness ? 14 : 8,
  });
  bolsterGeo.center();
  bolsterGeo.computeVertexNormals();

  [-0.178, 0.178].forEach((sx) => {
    const bolster = new THREE.Mesh(bolsterGeo, corduraMat);
    bolster.rotation.y = Math.PI / 2;
    bolster.rotation.z = 0.08;
    bolster.position.set(sx, 0.11, 0.015);
    bolster.castShadow = true;
    pilotGroup.add(bolster);

    const sideChevron = new THREE.Mesh(
      new THREE.BoxGeometry(0.01, 0.036, 0.24),
      podTrimMat
    );
    sideChevron.position.set(sx * 1.12, 0.11, 0.0);
    sideChevron.rotation.x = 0.12;
    pilotGroup.add(sideChevron);
  });

  // Aerodynamic Sculpted Rear Speed-Fairing hugging spine + Contoured Foam Pads + Shark-Fin
  const backFairing = new THREE.Mesh(createAeroBackFairingGeo(hdHarness), podMat);
  backFairing.position.set(0, 0.42, 0.23);
  backFairing.rotation.x = 0.52;
  backFairing.scale.set(0.84, 0.92, 0.90);
  backFairing.castShadow = true;
  pilotGroup.add(backFairing);

  // Sculpted dorsal seam trim along back fairing spine
  const dorsalTrim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.011, 0.014, 0.72, 10),
    podTrimMat
  );
  dorsalTrim.position.set(0, 0.44, 0.305);
  dorsalTrim.rotation.x = 0.52;
  pilotGroup.add(dorsalTrim);

  // Ribbed lumbar & dorsal foam protection pads contoured tightly along harness back
  for (let ri = 0; ri < 4; ri++) {
    const spineRib = new THREE.Mesh(
      new THREE.CylinderGeometry(
        0.146 - ri * 0.01,
        0.152 - ri * 0.01,
        0.052,
        hdHarness ? 24 : 16,
        1,
        false,
        -0.75,
        1.5
      ),
      corduraMat
    );
    spineRib.position.set(0, 0.23 + ri * 0.115, 0.215 + ri * 0.025);
    spineRib.rotation.x = -0.32;
    spineRib.scale.set(1.08, 1, 0.42);
    pilotGroup.add(spineRib);
  }

  const sharkFin = new THREE.Mesh(createSharkFinGeo(), podTrimMat);
  sharkFin.rotation.y = Math.PI / 2;
  sharkFin.position.set(0, 0.50, 0.40);
  pilotGroup.add(sharkFin);

  const fairingIntake = new THREE.Mesh(
    new THREE.CylinderGeometry(0.068, 0.058, 0.08, hdHarness ? 24 : 16, 1, false, 0, Math.PI),
    carbonMat
  );
  fairingIntake.rotation.z = Math.PI / 2;
  fairingIntake.rotation.x = -0.3;
  fairingIntake.position.set(0, 0.78, 0.12);
  pilotGroup.add(fairingIntake);

  const intakeGrille = new THREE.Mesh(
    new THREE.BoxGeometry(0.11, 0.042, 0.02),
    new THREE.MeshStandardMaterial({ color: 0x020617, roughness: 0.92 })
  );
  intakeGrille.position.set(0, 0.775, 0.135);
  intakeGrille.rotation.x = -0.3;
  pilotGroup.add(intakeGrille);

  // Under-seat / Front-Tucked Reserve Chute Pod + Zipper Seam + Extraction T-Handle
  const reserveBox = new THREE.Mesh(
    new THREE.ExtrudeGeometry(createRoundedExtrudeShape(0.28, 0.14, 0.03), {
      depth: 0.2,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.012,
      bevelSegments: hdHarness ? 4 : 2,
      curveSegments: hdHarness ? 12 : 6,
    }),
    corduraMat
  );
  reserveBox.geometry.center();
  reserveBox.geometry.computeVertexNormals();
  reserveBox.position.set(0, -0.02, -0.22);
  reserveBox.rotation.x = 0.18;
  pilotGroup.add(reserveBox);

  const reserveZipper = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.012, 0.014), metalMat);
  reserveZipper.position.set(0, 0.02, -0.325);
  reserveZipper.rotation.x = 0.18;
  pilotGroup.add(reserveZipper);

  const reserveHandle = new THREE.Mesh(
    new THREE.TorusGeometry(0.042, 0.012, hdHarness ? 14 : 10, hdHarness ? 28 : 18),
    new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.28, metalness: 0.12 })
  );
  reserveHandle.position.set(0.175, -0.01, -0.22);
  reserveHandle.rotation.y = Math.PI / 2;
  pilotGroup.add(reserveHandle);

  // Harness Webbing Chassis, Side Skirts, Load-Bearing Carabiner Loops & Buckles
  [-0.215, 0.215].forEach((sx) => {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.54, 0.042), webbingMat);
    strap.position.set(sx, 0.51, -0.08);
    strap.rotation.x = -0.18;
    pilotGroup.add(strap);

    const strapTrim = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.44, 0.045), podTrimMat);
    strapTrim.position.set(sx, 0.51, -0.082);
    strapTrim.rotation.x = -0.18;
    pilotGroup.add(strapTrim);

    // Continuous main structural load loop bridging seatboard bolsters up into carabiner eye
    if (hdHarness) {
      const loadLoop = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.46, 0.028), webbingMat);
      loadLoop.position.set(sx * 1.13, 0.32, -0.02);
      loadLoop.rotation.z = sx < 0 ? -0.06 : 0.06;
      pilotGroup.add(loadLoop);

      // Smooth contoured Cordura side hip fairing blending torso into pod opening
      const sideSkirt = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.036, 0.24, 6, 12),
        corduraMat
      );
      sideSkirt.scale.set(0.68, 1.0, 2.35);
      sideSkirt.position.set(sx * 0.98, 0.22, 0.02);
      sideSkirt.rotation.x = -0.22;
      pilotGroup.add(sideSkirt);
    }

    // Lower hip-to-thigh webbing strap + anodized tri-glide buckle tucked flush into skirt
    const hipWebbing = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.26, 0.02), webbingMat);
    hipWebbing.position.set(sx * 0.89, 0.22, -0.095);
    hipWebbing.rotation.x = 0.34;
    pilotGroup.add(hipWebbing);

    const triGlide = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.028, 0.026), metalMat);
    triGlide.position.set(sx * 0.89, 0.27, -0.112);
    triGlide.rotation.x = 0.34;
    pilotGroup.add(triGlide);

    // Neoprene keeper sleeve around the lower carabiner junction (aligned at ±0.247)
    const riserSleeve = new THREE.Mesh(
      new THREE.CylinderGeometry(0.034, 0.038, 0.078, hdHarness ? 20 : 14),
      corduraMat
    );
    riserSleeve.position.set(sx * 1.15, 0.505, -0.02);
    pilotGroup.add(riserSleeve);

    // Sculpted D-Shaped Anodized Main Carabiner + Locking Sleeve (center at y=0.55, z=-0.02)
    const biner = new THREE.Mesh(
      new THREE.TorusGeometry(0.046, 0.0125, hdHarness ? 16 : 12, hdHarness ? 34 : 24),
      binerMat
    );
    biner.position.set(sx * 1.15, 0.55, -0.02);
    biner.rotation.y = Math.PI / 2;
    pilotGroup.add(biner);

    const binerGate = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.014, 0.044, hdHarness ? 16 : 10),
      metalMat
    );
    binerGate.position.set(sx * 1.15, 0.55, -0.065);
    pilotGroup.add(binerGate);

    const binerKeeper = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.018, 0.048), gloveGripMat);
    binerKeeper.position.set(sx * 1.15, 0.512, -0.02);
    pilotGroup.add(binerKeeper);
  });

  // CNC 2-Piece Cobra Chest Buckle + Angled Shoulder-to-Chest Webbing Gussets
  const chestStrap = new THREE.Mesh(new THREE.BoxGeometry(0.41, 0.042, 0.03), webbingMat);
  chestStrap.position.set(0, 0.44, -0.156);
  pilotGroup.add(chestStrap);

  [-0.145, 0.145].forEach((gx) => {
    const chestGusset = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.068, 0.022), corduraMat);
    chestGusset.position.set(gx, 0.44, -0.148);
    chestGusset.rotation.y = gx < 0 ? 0.22 : -0.22;
    pilotGroup.add(chestGusset);
  });

  const chestBuckle = new THREE.Mesh(new THREE.BoxGeometry(0.086, 0.056, 0.038), metalMat);
  chestBuckle.position.set(0, 0.44, -0.162);
  pilotGroup.add(chestBuckle);

  const cobraCenterPlate = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.036, 0.042), carbonMat);
  cobraCenterPlate.position.set(0, 0.44, -0.163);
  pilotGroup.add(cobraCenterPlate);

  [-0.032, 0.032].forEach((bx) => {
    const cobraTab = new THREE.Mesh(
      new THREE.BoxGeometry(0.015, 0.024, 0.046),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.78, roughness: 0.22 })
    );
    cobraTab.position.set(bx, 0.44, -0.164);
    pilotGroup.add(cobraTab);
  });

  // 2. Sculpted Anatomical Athletic Pilot Torso, Tailored Ripstop Suit & Seamless Shoulders
  const torso = new THREE.Mesh(createAnatomicalTorsoGeo(hdHarness), torsoJacketMat);
  torso.position.set(0, 0.50, 0.04);
  torso.rotation.x = -0.22;
  torso.castShadow = true;
  pilotGroup.add(torso);

  // Storm-flap waterproof chest zipper + collar placket
  const chestPlacket = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.44, 0.014), corduraMat);
  chestPlacket.position.set(0, 0.53, -0.128);
  chestPlacket.rotation.x = -0.22;
  pilotGroup.add(chestPlacket);

  const chestZipper = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.43, 0.018), metalMat);
  chestZipper.position.set(0, 0.53, -0.132);
  chestZipper.rotation.x = -0.22;
  pilotGroup.add(chestZipper);

  [-1, 1].forEach((sSign) => {
    // Seamless deltoid shoulder transition matching upper chest yoke & sleeve cap
    const shoulderCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.064, hdHarness ? 22 : 14, hdHarness ? 16 : 10),
      jacketAccentMat
    );
    shoulderCap.scale.set(0.98, 0.92, 1.02);
    shoulderCap.position.set(sSign * 0.228, 0.705, -0.018);
    pilotGroup.add(shoulderCap);

    const shoulderPad = new THREE.Mesh(
      new THREE.BoxGeometry(0.064, 0.016, 0.082),
      corduraMat
    );
    shoulderPad.position.set(sSign * 0.20, 0.752, -0.008);
    shoulderPad.rotation.z = sSign * -0.26;
    pilotGroup.add(shoulderPad);
  });

  const collar = new THREE.Mesh(createCollarGeo(hdHarness), corduraMat);
  collar.position.set(0, 0.805, -0.022);
  pilotGroup.add(collar);

  // Left-Shoulder VHF Walkie-Talkie + Coiled Mic Cord + Whip Antenna + Active RX LED
  const radioGroup = new THREE.Group();
  radioGroup.position.set(-0.228, 0.70, -0.072);
  radioGroup.rotation.x = -0.18;
  radioGroup.rotation.z = 0.12;
  pilotGroup.add(radioGroup);

  const radioBody = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.122, 0.04), carbonMat);
  radioGroup.add(radioBody);

  const radioScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.038, 0.026),
    new THREE.MeshBasicMaterial({ color: 0x10b981 })
  );
  radioScreen.rotation.y = Math.PI;
  radioScreen.position.set(0, 0.022, -0.021);
  radioGroup.add(radioScreen);

  const radioLedMat = new THREE.MeshBasicMaterial({ color: 0x1e293b });
  const radioLed = new THREE.Mesh(new THREE.SphereGeometry(0.009, 8, 8), radioLedMat);
  radioLed.position.set(-0.015, 0.048, -0.021);
  radioGroup.add(radioLed);

  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.007, 0.21, 10), gloveGripMat);
  antenna.position.set(0.012, 0.155, 0);
  radioGroup.add(antenna);

  const micCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.02, 0.04, 0.01),
    new THREE.Vector3(0.06, 0.10, -0.03),
    new THREE.Vector3(0.11, 0.15, -0.04),
    new THREE.Vector3(0.14, 0.19, 0.01),
  ]);
  const micWire = new THREE.Mesh(
    new THREE.TubeGeometry(micCurve, 12, 0.0045, 6, false),
    gloveGripMat
  );
  radioGroup.add(micWire);

  // 3. Sculpted Full-Face Aero Helmet (Proportional Cranial Fit), Flush Recessed Iridium Visor & Action Cam
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.965, -0.045);
  pilotGroup.add(headGroup);

  const helmetShell = new THREE.Mesh(createAeroHelmetGeo(hdHarness), helmetMat);
  helmetShell.castShadow = true;
  headGroup.add(helmetShell);

  const faceBalaclavaMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.82,
    normalMap: suitTex?.normalMap ?? null,
    normalScale: new THREE.Vector2(0.4, 0.4),
  });
  const innerHead = new THREE.Mesh(new THREE.SphereGeometry(0.118, 18, 14), faceBalaclavaMat);
  innerHead.scale.set(0.88, 1.0, 0.96);
  innerHead.position.set(0, -0.006, -0.02);
  headGroup.add(innerHead);

  const helmetSpoiler = new THREE.Mesh(createHelmetSpoilerGeo(), carbonMat);
  helmetSpoiler.position.set(0, 0.078, 0.148);
  helmetSpoiler.rotation.x = 0.56;
  helmetSpoiler.scale.setScalar(0.88);
  headGroup.add(helmetSpoiler);

  // Flush Color-Matched Aero Chin-Bar & Slim Recessed Smoked Iridium Visor
  const chinGuard = new THREE.Mesh(
    new THREE.SphereGeometry(0.138, hdHarness ? 32 : 20, hdHarness ? 12 : 8, 0.44, Math.PI - 0.88, 1.66, 0.62),
    helmetMat
  );
  chinGuard.scale.set(0.95, 0.98, 1.18);
  chinGuard.rotation.y = Math.PI;
  chinGuard.position.set(0, 0.002, -0.006);
  headGroup.add(chinGuard);

  const chinVent = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.02, 0.014), carbonMat);
  chinVent.position.set(0, -0.054, -0.158);
  chinVent.rotation.x = 0.24;
  headGroup.add(chinVent);

  [-0.126, 0.126].forEach((vx) => {
    const sideVent = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.022, 0.072), carbonMat);
    sideVent.position.set(vx, 0.03, 0.012);
    sideVent.rotation.y = vx < 0 ? 0.18 : -0.18;
    headGroup.add(sideVent);
  });

  const visor = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 32, 20, 0.52, Math.PI - 1.04, 0.96, 0.68),
    visorMat
  );
  visor.scale.set(0.94, 1.0, 1.165);
  visor.rotation.y = Math.PI;
  visor.position.set(0, 0.002, -0.004);
  headGroup.add(visor);

  const visorBrowTrim = new THREE.Mesh(
    new THREE.SphereGeometry(0.1415, 32, 6, 0.49, Math.PI - 0.98, 0.89, 0.08),
    podMat
  );
  visorBrowTrim.scale.set(0.945, 1.005, 1.172);
  visorBrowTrim.rotation.y = Math.PI;
  visorBrowTrim.position.set(0, 0.002, -0.004);
  headGroup.add(visorBrowTrim);

  const gopro = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.036, 0.034), carbonMat);
  gopro.position.set(0, 0.156, -0.034);
  headGroup.add(gopro);

  const goproLens = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.013, 0.02, 16), metalMat);
  goproLens.rotation.x = Math.PI / 2;
  goproLens.position.set(0.008, 0.156, -0.056);
  headGroup.add(goproLens);

  const goproGlass = new THREE.Mesh(new THREE.CircleGeometry(0.009, 14), visorMat);
  goproGlass.rotation.y = Math.PI;
  goproGlass.position.set(0.008, 0.156, -0.067);
  headGroup.add(goproGlass);

  const goproLed = new THREE.Mesh(
    new THREE.SphereGeometry(0.0045, 6, 6),
    new THREE.MeshBasicMaterial({ color: 0xef4444 })
  );
  goproLed.position.set(-0.014, 0.163, -0.052);
  headGroup.add(goproLed);

  // 4. Pro Carbon Flight Deck (Cockpit) with HD XC-TRACK GPS, Variometer & Compass
  const flightDeck = new THREE.Group();
  flightDeck.position.set(0, 0.38, -0.35);
  flightDeck.rotation.x = -0.54;
  pilotGroup.add(flightDeck);

  const deckShell = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.054, 0.195), corduraMat);
  deckShell.castShadow = true;
  flightDeck.add(deckShell);

  const deckTopPlate = new THREE.Mesh(new THREE.BoxGeometry(0.295, 0.012, 0.18), carbonMat);
  deckTopPlate.position.set(0, 0.029, 0);
  flightDeck.add(deckTopPlate);

  [-0.145, 0.145].forEach((tx) => {
    const tether = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.018, 0.23), corduraMat);
    tether.position.set(tx, -0.005, 0.16);
    tether.rotation.y = tx < 0 ? -0.28 : 0.28;
    tether.rotation.x = 0.22;
    flightDeck.add(tether);
  });

  const gpsBezel = new THREE.Mesh(new THREE.BoxGeometry(0.174, 0.014, 0.124), metalMat);
  gpsBezel.position.set(-0.048, 0.036, 0.005);
  flightDeck.add(gpsBezel);

  const gpsScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.158, 0.106),
    new THREE.MeshBasicMaterial({
      map: isAI ? null : gpsTex,
      color: isAI ? 0x0ea5e9 : 0xffffff,
    })
  );
  gpsScreen.rotation.x = -Math.PI / 2;
  gpsScreen.position.set(-0.048, 0.044, 0.005);
  flightDeck.add(gpsScreen);

  const varioHousing = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.018, 0.118),
    new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.28, metalness: 0.08 })
  );
  varioHousing.position.set(0.094, 0.038, 0.01);
  flightDeck.add(varioHousing);

  const varioDisplay = new THREE.Mesh(
    new THREE.PlaneGeometry(0.058, 0.055),
    new THREE.MeshBasicMaterial({ color: 0x0f172a })
  );
  varioDisplay.rotation.x = -Math.PI / 2;
  varioDisplay.position.set(0.094, 0.048, -0.01);
  flightDeck.add(varioDisplay);

  const varioSpeaker = new THREE.Mesh(
    new THREE.CylinderGeometry(0.019, 0.019, 0.004, 16),
    gloveGripMat
  );
  varioSpeaker.position.set(0.094, 0.047, 0.044);
  flightDeck.add(varioSpeaker);

  const compassDial = new THREE.Mesh(
    new THREE.CylinderGeometry(0.021, 0.023, 0.012, 16),
    new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.18, metalness: 0.15 })
  );
  compassDial.position.set(0.094, 0.036, -0.068);
  flightDeck.add(compassDial);

  // 5. Seamless Contoured Aero Pod Cocoon with Waist Skirt, Carbon Nose Cone & Flush Zipper Track
  const podSock = new THREE.Group();
  const podBody = new THREE.Mesh(createPodCocoonGeo(hdHarness), podMat);
  podBody.rotation.x = -Math.PI / 2;
  podBody.position.set(0, 0.015, -0.62);
  podBody.scale.set(0.94, 1.0, 0.74);
  podBody.castShadow = true;
  podSock.add(podBody);

  // Neoprene hip/waist closure collar bridging seat pan & torso cleanly into pod
  const podWaistSkirt = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.24, 0.24, hdHarness ? 28 : 18),
    corduraMat
  );
  podWaistSkirt.rotation.x = Math.PI / 2 - 0.18;
  podWaistSkirt.scale.set(0.95, 1.0, 0.76);
  podWaistSkirt.position.set(0, 0.09, -0.06);
  podSock.add(podWaistSkirt);

  // Tapered aerodynamic carbon-fiber nose cone & rounded footplate fairing
  const podNoseCone = new THREE.Mesh(
    new THREE.CylinderGeometry(0.118, 0.088, 0.18, hdHarness ? 32 : 22),
    carbonMat
  );
  podNoseCone.rotation.x = Math.PI / 2;
  podNoseCone.position.set(0, 0.015, -1.28);
  podNoseCone.scale.set(0.94, 1.0, 0.74);
  podNoseCone.castShadow = true;
  podSock.add(podNoseCone);

  const podTipCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.088, hdHarness ? 24 : 16, hdHarness ? 16 : 12, 0, Math.PI * 2, 0, Math.PI * 0.5),
    carbonMat
  );
  podTipCap.rotation.x = -Math.PI / 2;
  podTipCap.position.set(0, 0.015, -1.36);
  podTipCap.scale.set(0.94, 0.74, 0.65);
  podSock.add(podTipCap);

  // Flush waterproof zipper seam track + brushed alloy slider puller along top of pod
  const podZipper = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.008, 1.08), corduraMat);
  podZipper.position.set(0, 0.168, -0.58);
  podZipper.rotation.x = -0.079;
  podSock.add(podZipper);

  const podZipSlider = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.012, 0.028), metalMat);
  podZipSlider.position.set(0, 0.20, -0.16);
  podZipSlider.rotation.x = -0.079;
  podSock.add(podZipSlider);

  [-0.2, 0.2].forEach((sx) => {
    const podStripe = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.036, 0.96), podTrimMat);
    podStripe.position.set(sx * 0.87, 0.015, -0.58);
    podStripe.rotation.y = sx < 0 ? -0.11 : 0.11;
    podSock.add(podStripe);
  });
  pilotGroup.add(podSock);

  // 6. Articulated Legs, Knee Pads & Contoured Anatomical Flying Boots
  const bootUpperGeo = createBootUpperGeo();

  function createLeg(xOff: number): LimbRig {
    const hip = new THREE.Group();
    hip.position.set(xOff, -0.02, -0.14);

    const thigh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.094, 0.074, 0.46, hdHarness ? 24 : 16),
      jacketMat
    );
    thigh.position.y = -0.23;
    thigh.castShadow = true;
    hip.add(thigh);

    // Padded harness leg-loop webbing + anodized quick-release leg buckle
    const legLoop = new THREE.Mesh(
      new THREE.TorusGeometry(0.095, 0.014, hdHarness ? 14 : 10, hdHarness ? 28 : 20),
      webbingMat
    );
    legLoop.rotation.x = Math.PI / 2 + 0.18;
    legLoop.position.set(0, -0.11, 0);
    hip.add(legLoop);

    const legBuckle = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.026, 0.02), metalMat);
    legBuckle.position.set(xOff < 0 ? -0.042 : 0.042, -0.125, -0.088);
    hip.add(legBuckle);

    // Contoured dark Cordura cargo thigh pocket + thin accent zipper trim
    const thighPocket = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.145, 0.028), corduraMat);
    thighPocket.position.set(xOff < 0 ? -0.058 : 0.058, -0.24, -0.045);
    hip.add(thighPocket);

    const pocketZip = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.115, 0.032), podTrimMat);
    pocketZip.position.set(xOff < 0 ? -0.068 : 0.068, -0.24, -0.048);
    hip.add(pocketZip);

    const knee = new THREE.Group();
    knee.position.y = -0.46;
    hip.add(knee);

    const kneePad = new THREE.Mesh(new THREE.SphereGeometry(0.076, 14, 10), corduraMat);
    kneePad.scale.set(0.95, 1.0, 1.15);
    knee.add(kneePad);

    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.058, 0.44, 14), podMat);
    shin.position.y = -0.22;
    shin.castShadow = true;
    knee.add(shin);

    // Contoured 3D flying/trekking boot + toe cap + padded cuff + Vibram sole + lace eyelets
    const bootUpper = new THREE.Mesh(bootUpperGeo, bootMat);
    bootUpper.position.set(0, -0.425, -0.048);
    bootUpper.castShadow = true;
    knee.add(bootUpper);

    const toeCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.058, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
      gloveGripMat
    );
    toeCap.rotation.x = -Math.PI / 2;
    toeCap.scale.set(0.98, 1.15, 0.72);
    toeCap.position.set(0, -0.462, -0.156);
    knee.add(toeCap);

    const ankleCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.064, 0.048, 14), corduraMat);
    ankleCuff.position.set(0, -0.352, -0.004);
    knee.add(ankleCuff);

    const bootStrap = new THREE.Mesh(new THREE.BoxGeometry(0.124, 0.024, 0.076), podTrimMat);
    bootStrap.position.set(0, -0.376, -0.012);
    knee.add(bootStrap);

    const bootSole = new THREE.Mesh(new THREE.BoxGeometry(0.124, 0.026, 0.256), bootSoleMat);
    bootSole.position.set(0, -0.494, -0.062);
    knee.add(bootSole);

    // Metallic speed-lace hooks along instep
    for (let li = 0; li < 2; li++) {
      const hookL = new THREE.Mesh(new THREE.SphereGeometry(0.008, 6, 6), metalMat);
      hookL.position.set(-0.036, -0.39 + li * 0.025, -0.065 + li * 0.022);
      knee.add(hookL);
      const hookR = hookL.clone();
      hookR.position.x = 0.036;
      knee.add(hookR);
    }

    pilotGroup.add(hip);
    return { hip, knee };
  }
  const legL = createLeg(-0.125);
  const legR = createLeg(0.125);

  // 7. Anatomical HD Gloved Hands, High-Poly 3-Phalanx Sculpted Fingers & D-Shaped Brake Toggles
  const palmGeo = createPalmGeo(hdPilotPbr);
  const knuckleArmorGeo = createKnuckleArmorGeo(hdPilotPbr);
  const upperSleeveGeo = createArmSleeveGeo(0.34, 0.068, 0.066, 0.055);
  const foreSleeveGeo = createArmSleeveGeo(0.3, 0.054, 0.056, 0.042);

  function createGlovedHand(xSign: number): HandRig {
    const wrist = new THREE.Group();
    const cuffSegs = hdPilotPbr ? 24 : 16;
    const fRadial = hdPilotPbr ? 14 : 8;
    const fRings = hdPilotPbr ? 12 : 8;

    // Neoprene gauntlet cuff + hook-and-loop cinch strap + pull-tab
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.040, 0.058, cuffSegs), gloveMat);
    cuff.position.y = -0.012;
    wrist.add(cuff);

    const wristStrap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0465, 0.0465, 0.017, cuffSegs),
      podTrimMat
    );
    wristStrap.position.y = -0.008;
    wrist.add(wristStrap);

    const wristBuckle = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.022, 0.012), metalMat);
    wristBuckle.position.set(xSign * 0.044, -0.008, 0);
    wrist.add(wristBuckle);

    const cuffPullTab = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.015, 0.01), gloveLeatherMat);
    cuffPullTab.position.set(xSign * 0.036, -0.008, 0.026);
    wrist.add(cuffPullTab);

    // Digital GPS altimeter watch with brushed alloy bezel on left wrist
    if (xSign < 0) {
      const watchBody = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.034, 0.016), carbonMat);
      watchBody.position.set(0, -0.005, -0.045);
      wrist.add(watchBody);
      const watchBezel = new THREE.Mesh(new THREE.TorusGeometry(0.016, 0.0025, 10, 22), metalMat);
      watchBezel.position.set(0, -0.005, -0.053);
      wrist.add(watchBezel);
      const watchFace = new THREE.Mesh(
        new THREE.PlaneGeometry(0.024, 0.02),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
      );
      watchFace.rotation.y = Math.PI;
      watchFace.position.set(0, -0.005, -0.0545);
      wrist.add(watchFace);
    }

    // Sculpted anatomical beveled palm + padded leather grip patch + 4 MCP callous pads + beveled carbon knuckles
    const palm = new THREE.Mesh(palmGeo, gloveMat);
    palm.position.set(0, -0.074, 0);
    palm.castShadow = true;
    wrist.add(palm);

    const palmPatch = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.058, 0.008), gloveLeatherMat);
    palmPatch.position.set(0, -0.076, -0.016);
    wrist.add(palmPatch);

    for (let pi = 0; pi < 4; pi++) {
      const px = -xSign * 0.022 + xSign * pi * 0.015;
      const mcpPalmPad = new THREE.Mesh(
        new THREE.SphereGeometry(0.0082, hdPilotPbr ? 12 : 8, hdPilotPbr ? 10 : 6),
        gloveGripMat
      );
      mcpPalmPad.scale.set(1.0, 1.15, 0.55);
      mcpPalmPad.position.set(px, -0.098, -0.018);
      wrist.add(mcpPalmPad);
    }

    const heelPad = new THREE.Mesh(new THREE.SphereGeometry(0.018, fRadial, fRings), gloveGripMat);
    heelPad.scale.set(1.2, 0.9, 0.65);
    heelPad.position.set(xSign * 0.016, -0.052, -0.016);
    wrist.add(heelPad);

    const knuckleBridge = new THREE.Mesh(knuckleArmorGeo, carbonMat);
    knuckleBridge.position.set(0, -0.104, 0.017);
    wrist.add(knuckleBridge);

    // 4 individual molded carbon knuckle domes across the dorsal hand
    for (let ki = 0; ki < 4; ki++) {
      const kx = -xSign * 0.026 + xSign * ki * 0.0175;
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.0105, fRadial, fRings), carbonMat);
      dome.scale.set(1, 0.9, 0.72);
      dome.position.set(kx, -0.106, 0.023);
      wrist.add(dome);
    }

    // Opposable 3-part thumb (thenar saddle + tapered proximal + joint + distal + conductive tip pad)
    const thenar = new THREE.Mesh(new THREE.SphereGeometry(0.017, fRadial, fRings), gloveLeatherMat);
    thenar.scale.set(0.95, 1.35, 0.95);
    thenar.position.set(-xSign * 0.032, -0.054, -0.008);
    wrist.add(thenar);

    const thumbProx = new THREE.Group();
    thumbProx.position.set(-xSign * 0.038, -0.058, -0.008);
    const tSeg1 = new THREE.Mesh(createPhalanxGeo(0.0115, 0.0102, 0.034, hdPilotPbr), gloveMat);
    thumbProx.add(tSeg1);
    const tJoint = new THREE.Mesh(new THREE.SphereGeometry(0.0105, fRadial, fRings), gloveLeatherMat);
    tJoint.position.y = -0.034;
    thumbProx.add(tJoint);

    const thumbDist = new THREE.Group();
    thumbDist.position.y = -0.034;
    const tSeg2 = new THREE.Mesh(createPhalanxGeo(0.0098, 0.008, 0.028, hdPilotPbr), gloveLeatherMat);
    thumbDist.add(tSeg2);
    const tTip = new THREE.Mesh(new THREE.SphereGeometry(0.0082, fRadial, fRings), gloveGripMat);
    tTip.position.y = -0.028;
    thumbDist.add(tTip);
    const tTouchPad = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.012, 0.005), podTrimMat);
    tTouchPad.position.set(0, -0.022, -0.0075);
    thumbDist.add(tTouchPad);
    thumbProx.add(thumbDist);
    wrist.add(thumbProx);

    // 4 articulated 3-phalanx fingers (index, middle, ring, pinky) with high-poly Lathe contours & dorsal armor
    const fingers: FingerRig[] = [];
    const totalLens = [0.078, 0.086, 0.079, 0.064];
    const radii = [0.0094, 0.0098, 0.0092, 0.0082];
    const spreadOffsets = [-0.072, -0.018, 0.024, 0.072];
    for (let fi = 0; fi < 4; fi++) {
      const fx = -xSign * 0.026 + xSign * fi * 0.0175;
      const r0 = radii[fi];
      const lenTotal = totalLens[fi];
      const pLen = lenTotal * 0.44;
      const mLen = lenTotal * 0.32;
      const dLen = lenTotal * 0.24;

      const prox = new THREE.Group();
      prox.position.set(fx, -0.112, 0.002);
      prox.rotation.z = -xSign * spreadOffsets[fi];

      const mcpJoint = new THREE.Mesh(new THREE.SphereGeometry(r0 * 1.02, fRadial, fRings), gloveMat);
      prox.add(mcpJoint);
      const pMesh = new THREE.Mesh(createPhalanxGeo(r0, r0 * 0.88, pLen, hdPilotPbr), gloveMat);
      prox.add(pMesh);

      const accordionRib = new THREE.Mesh(
        new THREE.BoxGeometry(r0 * 1.65, pLen * 0.36, r0 * 0.65),
        gloveLeatherMat
      );
      accordionRib.position.set(0, -pLen * 0.45, r0 * 0.72);
      prox.add(accordionRib);

      const middle = new THREE.Group();
      middle.position.y = -pLen;
      const pipJoint = new THREE.Mesh(
        new THREE.SphereGeometry(r0 * 0.92, fRadial, fRings),
        gloveLeatherMat
      );
      middle.add(pipJoint);
      const pipSeam = new THREE.Mesh(
        new THREE.CylinderGeometry(r0 * 0.94, r0 * 0.94, 0.004, hdPilotPbr ? 16 : 10),
        gloveGripMat
      );
      pipSeam.position.y = -0.002;
      middle.add(pipSeam);
      const mMesh = new THREE.Mesh(createPhalanxGeo(r0 * 0.88, r0 * 0.76, mLen, hdPilotPbr), gloveMat);
      middle.add(mMesh);

      const mArmor = new THREE.Mesh(
        new THREE.BoxGeometry(r0 * 1.48, mLen * 0.44, r0 * 0.55),
        carbonMat
      );
      mArmor.position.set(0, -mLen * 0.48, r0 * 0.65);
      middle.add(mArmor);

      const distal = new THREE.Group();
      distal.position.y = -mLen;
      const dipJoint = new THREE.Mesh(
        new THREE.SphereGeometry(r0 * 0.78, fRadial, fRings),
        gloveLeatherMat
      );
      distal.add(dipJoint);
      const dipSeam = new THREE.Mesh(
        new THREE.CylinderGeometry(r0 * 0.8, r0 * 0.8, 0.0035, hdPilotPbr ? 16 : 10),
        gloveGripMat
      );
      dipSeam.position.y = -0.0015;
      distal.add(dipSeam);
      const dMesh = new THREE.Mesh(
        createPhalanxGeo(r0 * 0.76, r0 * 0.62, dLen, hdPilotPbr),
        gloveGripMat
      );
      distal.add(dMesh);
      const dDorsalShield = new THREE.Mesh(
        new THREE.BoxGeometry(r0 * 1.15, dLen * 0.54, r0 * 0.34),
        gloveLeatherMat
      );
      dDorsalShield.position.set(0, -dLen * 0.55, r0 * 0.56);
      distal.add(dDorsalShield);
      const tipCap = new THREE.Mesh(new THREE.SphereGeometry(r0 * 0.64, fRadial, fRings), gloveGripMat);
      tipCap.position.y = -dLen;
      distal.add(tipCap);

      const fingerGripPad = new THREE.Mesh(
        new THREE.BoxGeometry(r0 * 1.05, dLen * 0.52, r0 * 0.36),
        fi === 0 ? podTrimMat : gloveLeatherMat
      );
      fingerGripPad.position.set(0, -dLen * 0.65, -r0 * 0.54);
      distal.add(fingerGripPad);

      middle.add(distal);
      prox.add(middle);
      wrist.add(prox);
      fingers.push({ proximal: prox, middle, distal });
    }

    return { wrist, thumbProx, thumbDist, fingers };
  }

  function createArm(xSign: number): ArmRig {
    const shoulder = new THREE.Group();
    shoulder.position.set(xSign * 0.242, 0.71, -0.02);

    const upper = new THREE.Mesh(upperSleeveGeo, upperSleeveMat);
    upper.position.y = -0.17;
    upper.castShadow = true;
    shoulder.add(upper);

    const elbow = new THREE.Group();
    elbow.position.y = -0.34;
    shoulder.add(elbow);

    const elbowJoint = new THREE.Mesh(new THREE.SphereGeometry(0.052, 16, 12), foreSleeveMat);
    elbowJoint.scale.set(0.96, 1.0, 1.04);
    elbow.add(elbowJoint);

    const fore = new THREE.Mesh(foreSleeveGeo, foreSleeveMat);
    fore.position.y = -0.15;
    fore.castShadow = true;
    elbow.add(fore);

    const forearmSeal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.044, 0.043, 0.024, 16),
      corduraMat
    );
    forearmSeal.position.y = -0.285;
    elbow.add(forearmSeal);

    const hand = createGlovedHand(xSign);
    hand.wrist.position.set(0, -0.3, 0);
    elbow.add(hand.wrist);

    // Ergonomic D-shaped yellow/black competition brake toggle nestled inside the curled hand
    const toggleGroup = new THREE.Group();
    toggleGroup.position.set(0, -0.422, -0.032);
    const gripBar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0125, 0.0125, 0.132, 12),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.32, metalness: 0.1 })
    );
    gripBar.rotation.z = Math.PI / 2;
    toggleGroup.add(gripBar);

    const foamPad = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0155, 0.0155, 0.084, 12),
      gloveGripMat
    );
    foamPad.rotation.z = Math.PI / 2;
    toggleGroup.add(foamPad);

    const webbingLoop = new THREE.Mesh(
      new THREE.TorusGeometry(0.036, 0.006, 8, 16, Math.PI),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.5 })
    );
    webbingLoop.position.set(0, 0.008, 0);
    toggleGroup.add(webbingLoop);

    const swivelRing = new THREE.Mesh(new THREE.TorusGeometry(0.011, 0.0035, 8, 12), metalMat);
    swivelRing.position.set(0, 0.046, 0);
    toggleGroup.add(swivelRing);

    elbow.add(toggleGroup);
    pilotGroup.add(shoulder);
    return { shoulder, elbow, hand, toggleGroup };
  }
  const armL = createArm(-1);
  const armR = createArm(1);

  const speedBarGroup = new THREE.Group();
  const speedBarLoop = new THREE.Mesh(
    new THREE.BoxGeometry(0.21, 0.014, 0.018),
    new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.36, metalness: 0.08 })
  );
  speedBarLoop.position.set(0, -0.075, -0.96);
  speedBarGroup.add(speedBarLoop);
  [-0.092, 0.092].forEach((cx) => {
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.0032, 0.0032, 0.058, 6), gloveGripMat);
    cord.position.set(cx, -0.048, -0.95);
    cord.rotation.x = 0.22;
    speedBarGroup.add(cord);
  });
  pilotGroup.add(speedBarGroup);

  // 8. Converged Multi-Webbing Risers (A/B/C), Collector Loops, Delta Maillons & Dynamic Links
  const riserPivot = new THREE.Group();
  riserPivot.position.set(0, 0.55, -0.02);
  riserPivot.rotation.order = 'YXZ';
  root.add(riserPivot);

  const aRiserMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    roughness: 0.52,
    normalMap: webbingTex?.normalMap ?? null,
    normalScale: new THREE.Vector2(0.6, 0.6),
    roughnessMap: webbingTex?.roughnessMap ?? null,
  });
  const bRiserMat = new THREE.MeshStandardMaterial({
    color: 0x0284c7,
    roughness: 0.54,
    normalMap: webbingTex?.normalMap ?? null,
    normalScale: new THREE.Vector2(0.6, 0.6),
    roughnessMap: webbingTex?.roughnessMap ?? null,
  });
  const cRiserMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.58,
    normalMap: webbingTex?.normalMap ?? null,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughnessMap: webbingTex?.roughnessMap ?? null,
  });

  [-0.247, 0.247].forEach((rx) => {
    // Common stitched lower riser eye clipped cleanly inside the D-carabiner
    const lowerCollector = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.11, 0.024), cRiserMat);
    lowerCollector.position.set(rx, 0.04, 0);
    riserPivot.add(lowerCollector);

    const speedPulley = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.022, 12), metalMat);
    speedPulley.rotation.z = Math.PI / 2;
    speedPulley.position.set(rx, 0.11, -0.016);
    riserPivot.add(speedPulley);

    // Converging A (crimson), B (sky-blue), and C (charcoal) riser branches from collector loop to top Maillons
    const aRiser = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.50, 0.012), aRiserMat);
    aRiser.position.set(rx, 0.32, -0.028);
    aRiser.rotation.x = -0.11;
    riserPivot.add(aRiser);

    // A-riser crimson finger grab loop for ground inflation kiting
    const aGrabLoop = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.0055, 8, 14), aRiserMat);
    aGrabLoop.position.set(rx, 0.31, -0.042);
    aGrabLoop.rotation.y = Math.PI / 2;
    riserPivot.add(aGrabLoop);

    const bRiser = new THREE.Mesh(new THREE.BoxGeometry(0.023, 0.50, 0.012), bRiserMat);
    bRiser.position.set(rx, 0.32, -0.002);
    bRiser.rotation.x = -0.008;
    riserPivot.add(bRiser);

    const cRiser = new THREE.Mesh(new THREE.BoxGeometry(0.027, 0.50, 0.015), cRiserMat);
    cRiser.position.set(rx, 0.32, 0.024);
    cRiser.rotation.x = 0.095;
    riserPivot.add(cRiser);

    // 3 individual brushed-stainless Delta Maillons linking A, B, and C risers to suspension cascades
    [-0.056, -0.004, 0.048].forEach((mz) => {
      const maillon = new THREE.Mesh(new THREE.TorusGeometry(0.014, 0.0038, 8, 14), metalMat);
      maillon.position.set(rx, 0.57, mz);
      maillon.rotation.y = Math.PI / 2;
      riserPivot.add(maillon);
    });

    const pulley = new THREE.Mesh(new THREE.TorusGeometry(0.02, 0.0055, 10, 16), metalMat);
    pulley.position.set(rx, 0.45, 0.056);
    pulley.rotation.y = Math.PI / 2;
    riserPivot.add(pulley);
  });

  // 3D red nylon webbing pull-straps from A-riser finger loops to pilot hands during ground kiting
  const aPullStrapGeo = new THREE.CylinderGeometry(0.0075, 0.0075, 1, 8);
  const aPullStrapL = new THREE.Mesh(aPullStrapGeo, aRiserMat);
  const aPullStrapR = new THREE.Mesh(aPullStrapGeo, aRiserMat);
  root.add(aPullStrapL, aPullStrapR);

  // Dynamic 3D yellow braided brake line leaders running from rear riser pulleys down to toggle swivels
  const brakeLeadGeo = new THREE.CylinderGeometry(0.0042, 0.0042, 1, 8);
  const brakeLeadMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    roughness: 0.42,
    metalness: 0.08,
  });
  const brakeLeadL = new THREE.Mesh(brakeLeadGeo, brakeLeadMat);
  const brakeLeadR = new THREE.Mesh(brakeLeadGeo, brakeLeadMat);
  riserPivot.add(brakeLeadL, brakeLeadR);

  // Reusable scratch math helpers for zero-GC link transforms
  const _linkOrigin = new THREE.Vector3();
  const _linkTarget = new THREE.Vector3();
  const _linkMid = new THREE.Vector3();
  const _linkDir = new THREE.Vector3();
  const _upY = new THREE.Vector3(0, 1, 0);
  const _riserEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  const _riserInvQuat = new THREE.Quaternion();

  function orientStrapMesh(mesh: THREE.Mesh, from: THREE.Vector3, to: THREE.Vector3): void {
    const len = from.distanceTo(to);
    if (len < 0.01) {
      mesh.visible = false;
      return;
    }
    _linkMid.addVectors(from, to).multiplyScalar(0.5);
    _linkDir.subVectors(to, from).divideScalar(len);
    mesh.position.copy(_linkMid);
    mesh.scale.set(1, len, 1);
    mesh.quaternion.setFromUnitVectors(_upY, _linkDir);
  }

  function computeElbowPointInRoot(
    xSign: number,
    sx: number,
    sz: number,
    ex: number,
    yLocal: number,
    zLocal: number,
    out: THREE.Vector3
  ): THREE.Vector3 {
    const yElbow = -0.34;
    const yInS = yElbow + yLocal * Math.cos(ex) - zLocal * Math.sin(ex);
    const zInS = yLocal * Math.sin(ex) + zLocal * Math.cos(ex);
    const xAfterZ = -yInS * Math.sin(sz);
    const yAfterZ = yInS * Math.cos(sz);
    const yFinal = yAfterZ * Math.cos(sx) - zInS * Math.sin(sx);
    const zFinal = yAfterZ * Math.sin(sx) + zInS * Math.cos(sx);
    return out.set(xSign * 0.245 + xAfterZ, 0.71 + yFinal, -0.02 + zFinal);
  }

  const fingerSpreadBase = [-0.072, -0.018, 0.024, 0.072];

  function poseHand(
    hand: HandRig,
    xSign: number,
    gripStrength: number,
    wristTilt: number,
    wristOutward = 0
  ) {
    // gripStrength: 0.15 (open Off-A-Riser release) -> 0.85 (A-riser pull) -> 0.96 (brake toggle grip)
    hand.wrist.rotation.x = wristTilt;
    hand.wrist.rotation.y = xSign * 0.18;
    hand.wrist.rotation.z = wristOutward;
    hand.thumbProx.rotation.z = xSign * (0.28 + gripStrength * 0.36);
    hand.thumbProx.rotation.x = 0.24 + gripStrength * 0.54;
    hand.thumbDist.rotation.x = 0.18 + gripStrength * 0.58;
    const splayBoost = 1 + Math.max(0, 1 - gripStrength) * 0.55;
    for (let i = 0; i < hand.fingers.length; i++) {
      const f = hand.fingers[i];
      const baseCurl = 0.2 + gripStrength * 0.78 + i * 0.03;
      f.proximal.rotation.x = baseCurl;
      f.proximal.rotation.z = -xSign * fingerSpreadBase[i] * splayBoost;
      f.middle.rotation.x = baseCurl * 0.94;
      f.distal.rotation.x = baseCurl * 0.8;
    }
  }

  function setArmPose(
    leftBrake: number,
    rightBrake: number,
    offARiserBlend: number,
    inflation = 1,
    bank = 0,
    isGround = false
  ) {
    const k = computeLaunchArmKinematics(leftBrake, rightBrake, offARiserBlend, inflation, isGround);
    const {
      b,
      infl,
      lSX,
      rSX,
      lEX,
      rEX,
      lSZ,
      rSZ,
      holdingToggles,
      gripL,
      gripR,
      wristTiltL,
      wristTiltR,
      releaseArc,
    } = k;

    armL.shoulder.rotation.x = lSX;
    armL.shoulder.rotation.z = lSZ;
    armL.elbow.rotation.x = lEX;

    armR.shoulder.rotation.x = rSX;
    armR.shoulder.rotation.z = rSZ;
    armR.elbow.rotation.x = rEX;

    armL.toggleGroup.visible = holdingToggles;
    armR.toggleGroup.visible = holdingToggles;

    poseHand(armL.hand, -1, gripL, wristTiltL, -releaseArc * 0.34);
    poseHand(armR.hand, 1, gripR, wristTiltR, releaseArc * 0.34);

    const rRotX = (1 - infl) * 1.25;
    const rRotZ = -bank * 0.18;
    _riserEuler.set(rRotX, 0, rRotZ, 'YXZ');
    _riserInvQuat.setFromEuler(_riserEuler).invert();

    // Update 3D red A-riser pull webbing straps during ground launch (hide cleanly once Off A-Riser)
    const showARiserPull = b < 0.72;
    aPullStrapL.visible = showARiserPull;
    aPullStrapR.visible = showARiserPull;
    if (showARiserPull) {
      // Transform local A-grab loop (-+0.247, 0.31, -0.042) into root coordinates
      _linkOrigin.set(-0.247, 0.31, -0.042).applyEuler(_riserEuler).add(riserPivot.position);
      computeElbowPointInRoot(-1, lSX, lSZ, lEX, -0.385, -0.022, _linkTarget);
      orientStrapMesh(aPullStrapL, _linkOrigin, _linkTarget);

      _linkOrigin.set(0.247, 0.31, -0.042).applyEuler(_riserEuler).add(riserPivot.position);
      computeElbowPointInRoot(1, rSX, rSZ, rEX, -0.385, -0.022, _linkTarget);
      orientStrapMesh(aPullStrapR, _linkOrigin, _linkTarget);
    }

    const pulleyOriginL = _linkOrigin.set(-0.247, 0.45, 0.056);
    if (holdingToggles) {
      // Exact swivel ring local offset in elbow: (0, -0.376, -0.032) -> transform into riserPivot local space
      computeElbowPointInRoot(-1, lSX, lSZ, lEX, -0.376, -0.032, _linkTarget)
        .sub(riserPivot.position)
        .applyQuaternion(_riserInvQuat);
      orientStrapMesh(brakeLeadL, pulleyOriginL, _linkTarget);

      pulleyOriginL.set(0.247, 0.45, 0.056);
      computeElbowPointInRoot(1, rSX, rSZ, rEX, -0.376, -0.032, _linkTarget)
        .sub(riserPivot.position)
        .applyQuaternion(_riserInvQuat);
      orientStrapMesh(brakeLeadR, pulleyOriginL, _linkTarget);
    } else {
      _linkTarget.set(-0.247, 0.30, 0.056);
      orientStrapMesh(brakeLeadL, pulleyOriginL, _linkTarget);

      pulleyOriginL.set(0.247, 0.45, 0.056);
      _linkTarget.set(0.247, 0.30, 0.056);
      orientStrapMesh(brakeLeadR, pulleyOriginL, _linkTarget);
    }
  }

  function setRadioActiveGlow(active: boolean) {
    radioLedMat.color.setHex(active ? 0x22c55e : 0x1e293b);
  }

  function setCrashWreckage(crashAmt: number, impactSide = 1) {
    const pose = computeCrashPilotPose(crashAmt, impactSide);
    const { c, s } = pose;
    if (c <= 0.001) {
      pilotGroup.position.set(0, 0, 0);
      pilotGroup.rotation.set(0, 0, 0);
      headGroup.rotation.set(0, 0, 0);
      return;
    }
    // Sprawl pilot visibly on the terrain beside/behind the collapsed wing with twisted limbs
    pilotGroup.position.set(s * 0.68 * c, pose.pilotPosY, 1.05 * c);
    pilotGroup.rotation.set(pose.pilotRotX, s * 0.42 * c, pose.pilotRotZ);
    headGroup.rotation.set(pose.headRotX, -s * 0.48 * c, -s * 0.38 * c);

    legL.hip.visible = true;
    legR.hip.visible = true;
    legL.hip.rotation.set(pose.legHipRotX, 0, -0.34 * c);
    legL.knee.rotation.set(0.85 * c, 0, 0);
    legR.hip.rotation.set(-0.78 * c, 0, 0.46 * c);
    legR.knee.rotation.set(0.55 * c, 0, 0);

    armL.toggleGroup.visible = false;
    armR.toggleGroup.visible = false;
    aPullStrapL.visible = false;
    aPullStrapR.visible = false;
    armL.shoulder.rotation.set(0.45 * c, 0, pose.armShoulderRotZ);
    armL.elbow.rotation.set(0.75 * c, 0, 0);
    armR.shoulder.rotation.set(-0.35 * c, 0, 1.18 * c);
    armR.elbow.rotation.set(0.48 * c, 0, 0);
    poseHand(armL.hand, -1, 0.25, -0.1, -0.15);
    poseHand(armR.hand, 1, 0.25, -0.1, 0.15);
  }

  // 9. Pro 42-Cell Shark-Nose Competition Canopy with Swept Stabilo Winglets, 3D Intakes & 3D Dyneema Cascades
  const numCells = 42;
  const subPerCell = 4;
  const spanSegs = numCells * subPerCell;
  const chordSegs = 16;
  const archRadius = 7.05;
  const wingHeight = 6.82;
  const centerChord = 2.66;

  const topVerts: number[] = [];
  const topUvs: number[] = [];
  const topIndices: number[] = [];
  const topBase: number[] = [];
  const botVerts: number[] = [];
  const botUvs: number[] = [];
  const botIndices: number[] = [];
  const botBase: number[] = [];

  for (let i = 0; i <= spanSegs; i++) {
    const frac = i / spanSegs;
    const u = frac * 2 - 1;
    const absU = Math.abs(u);
    const theta = u * 0.78;
    const x = Math.sin(theta) * archRadius;
    const stabiloDrop = absU > 0.92 ? Math.pow((absU - 0.92) / 0.08, 1.8) * 0.38 : 0;
    const archDrop = (1 - Math.cos(theta)) * archRadius * 0.85 + stabiloDrop;
    const chord = centerChord * Math.sqrt(Math.max(0.12, 1 - 0.75 * u * u));
    const cellIdx = Math.floor(i / subPerCell);
    const cellPhase = (i % subPerCell) / subPerCell;
    const billow = Math.sin(cellPhase * Math.PI) * 0.105 * (1 - 0.4 * absU);
    const sweep = absU * absU * 0.62;
    const isOpenIntakeCell = cellIdx >= 2 && cellIdx < numCells - 2 && i % subPerCell !== 0;

    for (let j = 0; j <= chordSegs; j++) {
      const v = j / chordSegs;
      const z = (v - 0.36) * chord + sweep;
      const thickness = 0.38 * Math.sin(Math.pow(v, 0.50) * Math.PI) * (1 - 0.50 * absU);
      const camber = 0.10 * Math.sin(v * Math.PI);
      const yTop = wingHeight - archDrop + camber + thickness + billow * Math.sin(v * Math.PI);

      // True 3D recessed Shark-Nose cell air scoop opening along front bottom lip (v < 0.15)
      let yBot =
        wingHeight - archDrop + camber - thickness * 0.28 - billow * 0.45 * Math.sin(v * Math.PI);
      let zBot = z;
      if (isOpenIntakeCell && v < 0.14) {
        const intakeFade = 1 - v / 0.14;
        const mouthWave = Math.sin(cellPhase * Math.PI);
        yBot += 0.082 * intakeFade * mouthWave;
        zBot += 0.135 * intakeFade * mouthWave;
      }

      topVerts.push(x, yTop, z);
      topBase.push(x, yTop, z);
      topUvs.push(frac, 1 - v);
      botVerts.push(x, yBot, zBot);
      botBase.push(x, yBot, zBot);
      botUvs.push(frac, 1 - v);
    }
  }

  const stride = chordSegs + 1;
  for (let i = 0; i < spanSegs; i++) {
    for (let j = 0; j < chordSegs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = a + 1;
      const d = b + 1;
      topIndices.push(a, c, b, b, c, d);
      botIndices.push(a, b, c, b, d, c);
    }
  }

  const topGeo = new THREE.BufferGeometry();
  topGeo.setAttribute('position', new THREE.Float32BufferAttribute(topVerts, 3));
  topGeo.setAttribute('uv', new THREE.Float32BufferAttribute(topUvs, 2));
  topGeo.setIndex(topIndices);
  topGeo.computeVertexNormals();

  const botGeo = new THREE.BufferGeometry();
  botGeo.setAttribute('position', new THREE.Float32BufferAttribute(botVerts, 3));
  botGeo.setAttribute('uv', new THREE.Float32BufferAttribute(botUvs, 2));
  botGeo.setIndex(botIndices);
  botGeo.computeVertexNormals();

  const topMat = new THREE.MeshPhysicalMaterial({
    map: createCanopyTexture(paletteKey, false, maxAnisotropy),
    normalMap: canopyMaps?.normalMap ?? null,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: canopyMaps?.roughnessMap ?? null,
    roughness: 0.56,
    metalness: 0.0,
    envMapIntensity: 0.05,
    sheen: 0.06,
    sheenRoughness: 0.68,
    sheenColor: new THREE.Color(pal.tip),
    clearcoat: 0.02,
    clearcoatRoughness: 0.6,
    emissive: new THREE.Color(pal.accent),
    emissiveIntensity: 0.002,
    side: THREE.DoubleSide,
  });

  const botUniforms = {
    uTranslucency: { value: 0.28 },
    uSunDir: { value: new THREE.Vector3(0.4, 0.6, -0.5).normalize() },
  };
  const botMat = new THREE.MeshPhysicalMaterial({
    map: createCanopyTexture(paletteKey, true, maxAnisotropy),
    normalMap: canopyMaps?.normalMap ?? null,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: canopyMaps?.roughnessMap ?? null,
    roughness: 0.64,
    metalness: 0.0,
    envMapIntensity: 0.03,
    sheen: 0.03,
    sheenRoughness: 0.76,
    sheenColor: new THREE.Color(pal.tip),
    emissive: new THREE.Color(pal.main),
    emissiveIntensity: 0.001,
    side: THREE.DoubleSide,
  });
  botMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTranslucency = botUniforms.uTranslucency;
    shader.uniforms.uSunDir = botUniforms.uSunDir;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vCanopyWorldPos;\nvarying vec3 vCanopyWorldNorm;\n'
      )
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvCanopyWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvCanopyWorldNorm = normalize(mat3(modelMatrix) * objectNormal);\n'
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform float uTranslucency;\nuniform vec3 uSunDir;\nvarying vec3 vCanopyWorldPos;\nvarying vec3 vCanopyWorldNorm;\n'
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        float sailLum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
        float ribMask = smoothstep(0.08, 0.52, sailLum);
        vec3 viewToCam = normalize(cameraPosition - vCanopyWorldPos);
        float sunBacklight = pow(max(dot(-viewToCam, normalize(uSunDir)), 0.0), 2.4);
        float skyTransmit = 0.45 + 0.55 * abs(vCanopyWorldNorm.y);
        float backlitBoost = (0.32 + 1.10 * sunBacklight) * skyTransmit;
        totalEmissiveRadiance += diffuseColor.rgb * (uTranslucency * 0.14 * ribMask * backlitBoost);
        `
      );
  };

  const topCanopy = new THREE.Mesh(topGeo, topMat);
  topCanopy.castShadow = true;
  topCanopy.receiveShadow = true;
  const botCanopy = new THREE.Mesh(botGeo, botMat);
  botCanopy.castShadow = true;
  riserPivot.add(topCanopy, botCanopy);

  // Real 3D Leading-Edge Shark-Nose Intake Cavities & Internal Vertical Cell Rib Baffles
  const intakeVerts: number[] = [];
  const intakeBase: number[] = [];
  const intakeMeta: Array<{ u: number; v: number; spanIdx: number }> = [];
  const intakeIndices: number[] = [];

  if (!isAI) {
    const sampleSurface = (i: number, j: number) => {
      const idx = (i * stride + j) * 3;
      return {
        tx: topBase[idx],
        ty: topBase[idx + 1],
        tz: topBase[idx + 2],
        bx: botBase[idx],
        by: botBase[idx + 1],
        bz: botBase[idx + 2],
      };
    };

    const pushIntakeVert = (x: number, y: number, z: number, u: number, v: number, spanIdx: number) => {
      const vi = intakeVerts.length / 3;
      intakeVerts.push(x, y, z);
      intakeBase.push(x, y, z);
      intakeMeta.push({ u, v, spanIdx });
      return vi;
    };

    for (let c = 2; c < numCells - 2; c++) {
      const iL = c * subPerCell;
      const iR = (c + 1) * subPerCell;
      const uL = (iL / spanSegs) * 2 - 1;
      const uR = (iR / spanSegs) * 2 - 1;

      // Internal vertical airfoil rib walls flanking each open intake cell (j = 0..3 => v = 0..0.1875)
      for (const [edgeI, edgeU] of [
        [iL, uL],
        [iR, uR],
      ] as const) {
        for (let j = 0; j < 3; j++) {
          const v0 = j / chordSegs;
          const v1 = (j + 1) / chordSegs;
          const s0 = sampleSurface(edgeI, j);
          const s1 = sampleSurface(edgeI, j + 1);
          const inset = 0.006;
          const leadPush = j === 0 ? 0.01 : 0.0;
          const a = pushIntakeVert(s0.tx, s0.ty - inset, s0.tz + leadPush, edgeU, v0, edgeI);
          const b = pushIntakeVert(s1.tx, s1.ty - inset, s1.tz, edgeU, v1, edgeI);
          const d = pushIntakeVert(s0.bx, s0.by + inset, s0.bz + leadPush, edgeU, v0, edgeI);
          const e = pushIntakeVert(s1.bx, s1.by + inset, s1.bz, edgeU, v1, edgeI);
          intakeIndices.push(a, b, d, b, e, d);
        }
      }

      // Dark curved internal cell back-baffle inside v = 0.1875 so intakes read as deep hollow pockets
      for (let sub = 0; sub < subPerCell; sub++) {
        const i0 = iL + sub;
        const i1 = i0 + 1;
        const u0 = (i0 / spanSegs) * 2 - 1;
        const u1 = (i1 / spanSegs) * 2 - 1;
        const s0Back = sampleSurface(i0, 3);
        const s1Back = sampleSurface(i1, 3);
        const pTop0 = pushIntakeVert(
          s0Back.tx,
          s0Back.ty - 0.012,
          s0Back.tz,
          u0,
          3 / chordSegs,
          i0
        );
        const pTop1 = pushIntakeVert(
          s1Back.tx,
          s1Back.ty - 0.012,
          s1Back.tz,
          u1,
          3 / chordSegs,
          i1
        );
        const pBot0 = pushIntakeVert(
          s0Back.bx,
          s0Back.by + 0.012,
          s0Back.bz,
          u0,
          3 / chordSegs,
          i0
        );
        const pBot1 = pushIntakeVert(
          s1Back.bx,
          s1Back.by + 0.012,
          s1Back.bz,
          u1,
          3 / chordSegs,
          i1
        );
        intakeIndices.push(pTop0, pTop1, pBot0, pTop1, pBot1, pBot0);
      }
    }
  }

  const intakeGeo = new THREE.BufferGeometry();
  const intakeMat = new THREE.MeshStandardMaterial({
    color: 0x0b1220,
    roughness: 0.88,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  let intakeMesh: THREE.Mesh | null = null;
  if (!isAI && intakeIndices.length > 0) {
    intakeGeo.setAttribute('position', new THREE.Float32BufferAttribute(intakeVerts, 3));
    intakeGeo.setIndex(intakeIndices);
    intakeGeo.computeVertexNormals();
    intakeMesh = new THREE.Mesh(intakeGeo, intakeMat);
    riserPivot.add(intakeMesh);
  }

  function getWingAttachPoint(cell: number, zFrac: number) {
    const u = (cell / numCells) * 2 - 1;
    const absU = Math.abs(u);
    const theta = u * 0.78;
    const x = Math.sin(theta) * archRadius;
    const stabiloDrop = absU > 0.92 ? Math.pow((absU - 0.92) / 0.08, 1.8) * 0.38 : 0;
    const y = wingHeight - (1 - Math.cos(theta)) * archRadius * 0.85 - stabiloDrop;
    const chord = centerChord * Math.sqrt(Math.max(0.12, 1 - 0.75 * u * u));
    const z = (zFrac - 0.36) * chord + u * u * 0.62;
    return { x, y, z, carabX: u < 0 ? -0.247 : 0.247 };
  }

  const cascadeGroup = new THREE.Group();
  riserPivot.add(cascadeGroup);

  interface LineSegDef {
    x1: number;
    y1: number;
    z1: number;
    x2: number;
    y2: number;
    z2: number;
    radius: number;
  }
  const lineCylGeo = new THREE.CylinderGeometry(1, 1, 1, isAI ? 5 : 7);
  const sleeveGeo = new THREE.CylinderGeometry(0.0072, 0.0072, 0.048, isAI ? 6 : 8);
  const lineSleeveMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.55 });
  const cascadeDisposables: Array<{ dispose: () => void }> = [
    lineCylGeo,
    sleeveGeo,
    lineSleeveMat,
    brakeLeadGeo,
    brakeLeadMat,
    topGeo,
    botGeo,
    intakeGeo,
    intakeMat,
  ];

  function buildCascadeLines(
    zFrac: number,
    colorHex: number,
    yForkFrac: number,
    maillonY: number,
    maillonZ: number
  ) {
    const segs: LineSegDef[] = [];
    const forks: Array<{ x: number; y: number; z: number; dx: number; dy: number; dz: number }> = [];
    for (let cell = 2; cell <= numCells - 2; cell += 2) {
      const topPt = getWingAttachPoint(cell, zFrac);
      const forkCell = Math.floor((cell - 2) / 4) * 4 + 2;
      const forkTop = getWingAttachPoint(forkCell, zFrac);
      const xFork = forkTop.carabX * 0.32 + forkTop.x * 0.68;
      const yFork = maillonY + (forkTop.y - maillonY) * yForkFrac;
      const zFork = maillonZ * (1 - yForkFrac) + forkTop.z * yForkFrac;
      if (cell === forkCell) {
        segs.push({
          x1: topPt.carabX,
          y1: maillonY,
          z1: maillonZ,
          x2: xFork,
          y2: yFork,
          z2: zFork,
          radius: 0.0068,
        });
        forks.push({
          x: xFork,
          y: yFork,
          z: zFork,
          dx: xFork - topPt.carabX,
          dy: yFork - maillonY,
          dz: zFork - maillonZ,
        });
      }
      segs.push({
        x1: xFork,
        y1: yFork,
        z1: zFork,
        x2: topPt.x,
        y2: topPt.y - 0.05,
        z2: topPt.z,
        radius: 0.0044,
      });
    }

    const lineMat = new THREE.MeshStandardMaterial({
      color: colorHex,
      roughness: 0.45,
      metalness: 0.1,
    });
    cascadeDisposables.push(lineMat);

    const instLines = new THREE.InstancedMesh(lineCylGeo, lineMat, segs.length);
    const vFrom = new THREE.Vector3();
    const vTo = new THREE.Vector3();
    const vMid = new THREE.Vector3();
    const vDir = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const sc = new THREE.Vector3();
    const m4 = new THREE.Matrix4();
    const up = new THREE.Vector3(0, 1, 0);

    for (let idx = 0; idx < segs.length; idx++) {
      const s = segs[idx];
      vFrom.set(s.x1, s.y1, s.z1);
      vTo.set(s.x2, s.y2, s.z2);
      const len = vFrom.distanceTo(vTo);
      vMid.addVectors(vFrom, vTo).multiplyScalar(0.5);
      vDir.subVectors(vTo, vFrom).divideScalar(Math.max(0.001, len));
      q.setFromUnitVectors(up, vDir);
      sc.set(s.radius, len, s.radius);
      m4.compose(vMid, q, sc);
      instLines.setMatrixAt(idx, m4);
    }
    instLines.instanceMatrix.needsUpdate = true;
    cascadeGroup.add(instLines);

    if (!isAI && forks.length > 0) {
      const instSleeves = new THREE.InstancedMesh(sleeveGeo, lineSleeveMat, forks.length);
      sc.set(1, 1, 1);
      for (let idx = 0; idx < forks.length; idx++) {
        const fk = forks[idx];
        vMid.set(fk.x, fk.y, fk.z);
        vDir.set(fk.dx, fk.dy, fk.dz).normalize();
        q.setFromUnitVectors(up, vDir);
        m4.compose(vMid, q, sc);
        instSleeves.setMatrixAt(idx, m4);
      }
      instSleeves.instanceMatrix.needsUpdate = true;
      cascadeGroup.add(instSleeves);
    }
  }

  buildCascadeLines(0.14, 0xdc2626, 0.56, 0.57, -0.056);
  buildCascadeLines(0.42, 0x0284c7, 0.58, 0.57, -0.004);
  buildCascadeLines(0.7, 0xdbeafe, 0.62, 0.57, 0.048);
  buildCascadeLines(0.95, 0xfacc15, 0.68, 0.45, 0.056);

  function updateCanopyDeform(
    leftBrake: number,
    rightBrake: number,
    collapseSide: number,
    collapseAmt: number,
    time: number,
    crashAmt = 0
  ) {
    const c = Math.max(0, Math.min(1, crashAmt));
    // Collapse & slacken suspension lines into the crumpled fabric during crash
    cascadeGroup.scale.set(1 - 0.58 * c, 1 - 0.84 * c, 1 - 0.42 * c);
    cascadeGroup.position.set(
      c > 0.001 ? (collapseSide >= 0 ? 1 : -1) * 0.55 * c : 0,
      0,
      c * 0.4
    );
    const pTop = topGeo.attributes.position as THREE.BufferAttribute;
    const pBot = botGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i <= spanSegs; i++) {
      const u = (i / spanSegs) * 2 - 1;
      const brakeInput = u < 0 ? leftBrake * Math.pow(-u, 0.45) : rightBrake * Math.pow(u, 0.45);
      let tuck = 0;
      if (collapseAmt > 0.01 && ((collapseSide < 0 && u < -0.3) || (collapseSide > 0 && u > 0.3))) {
        tuck = collapseAmt * Math.min(1, (Math.abs(u) - 0.3) / 0.7);
      }

      for (let j = 0; j <= chordSegs; j++) {
        const v = j / chordSegs;
        const idx = i * stride + j;
        let tx = topBase[idx * 3];
        let ty = topBase[idx * 3 + 1];
        let tz = topBase[idx * 3 + 2];
        let bx = botBase[idx * 3];
        let by = botBase[idx * 3 + 1];
        let bz = botBase[idx * 3 + 2];
        if (v > 0.55) {
          const te = (v - 0.55) / 0.45;
          const drop = brakeInput * 0.68 * te * te;
          const flutter =
            v > 0.78
              ? (1 - c) * Math.sin(time * 8.5 + i * 0.55) * 0.0085 * ((v - 0.78) / 0.22)
              : 0;
          ty -= drop - flutter;
          by -= drop - flutter;
          tz += brakeInput * 0.16 * te;
          bz += brakeInput * 0.16 * te;
        }
        if (tuck > 0) {
          const flap = Math.sin(time * 20 + i * 0.4) * 0.12 * tuck;
          tx *= 1 - tuck * 0.46;
          bx *= 1 - tuck * 0.46;
          ty -= tuck * 1.55 + flap;
          by -= tuck * 1.55 + flap;
          tz += tuck * 0.95;
          bz += tuck * 0.95;
        }
        if (c > 0.001) {
          [tx, ty, tz] = computeCrashCanopyOffset(tx, ty, tz, u, v, i, c, collapseSide);
          [bx, by, bz] = computeCrashCanopyOffset(bx, by, bz, u, v, i, c, collapseSide);
          by -= 0.05 * c;
        }
        pTop.setXYZ(idx, tx, ty, tz);
        pBot.setXYZ(idx, bx, by, bz);
      }
    }
    pTop.needsUpdate = true;
    pBot.needsUpdate = true;

    if (intakeMesh && intakeMeta.length > 0) {
      const pIntake = intakeGeo.attributes.position as THREE.BufferAttribute;
      for (let k = 0; k < intakeMeta.length; k++) {
        const meta = intakeMeta[k];
        let ix = intakeBase[k * 3];
        let iy = intakeBase[k * 3 + 1];
        let iz = intakeBase[k * 3 + 2];
        let tuck = 0;
        if (
          collapseAmt > 0.01 &&
          ((collapseSide < 0 && meta.u < -0.3) || (collapseSide > 0 && meta.u > 0.3))
        ) {
          tuck = collapseAmt * Math.min(1, (Math.abs(meta.u) - 0.3) / 0.7);
        }
        if (tuck > 0) {
          const flap = Math.sin(time * 20 + meta.spanIdx * 0.4) * 0.12 * tuck;
          ix *= 1 - tuck * 0.46;
          iy -= tuck * 1.55 + flap;
          iz += tuck * 0.95;
        }
        if (c > 0.001) {
          [ix, iy, iz] = computeCrashCanopyOffset(
            ix,
            iy,
            iz,
            meta.u,
            meta.v,
            meta.spanIdx,
            c,
            collapseSide
          );
        }
        pIntake.setXYZ(k, ix, iy, iz);
      }
      pIntake.needsUpdate = true;
    }

    if (c > 0.05 || collapseAmt > 0.05) {
      topGeo.computeVertexNormals();
      botGeo.computeVertexNormals();
    }
  }

  return {
    root,
    pilotGroup,
    riserPivot,
    podSock,
    legL,
    legR,
    armL,
    armR,
    speedBarLoop: speedBarGroup,
    setArmPose,
    setRadioActiveGlow,
    setCrashWreckage,
    updateCanopyDeform,
    setPalette: (newKey: WingPaletteKey) => {
      const np = WING_PALETTES[newKey] || WING_PALETTES.sunset;
      if (topMat.map) topMat.map.dispose();
      if (botMat.map) botMat.map.dispose();
      topMat.map = createCanopyTexture(newKey, false, maxAnisotropy);
      topMat.emissive.set(np.accent);
      topMat.sheenColor.set(np.tip);
      topMat.needsUpdate = true;
      botMat.map = createCanopyTexture(newKey, true, maxAnisotropy);
      botMat.emissive.set(np.main);
      botMat.sheenColor.set(np.tip);
      botMat.needsUpdate = true;
      helmetMat.color.set(np.accent);
      podTrimMat.color.set(np.accent);
      jacketAccentMat.color.set(np.main);
      if (!isAI) {
        torsoJacketMat.map?.dispose();
        torsoJacketMat.map = createSuitJacketTexture(np.main, np.accent, maxAnisotropy);
        torsoJacketMat.needsUpdate = true;
        upperSleeveMat.map?.dispose();
        upperSleeveMat.map = createArmSleeveTexture(np.main, np.accent, true, maxAnisotropy);
        upperSleeveMat.needsUpdate = true;
        foreSleeveMat.map?.dispose();
        foreSleeveMat.map = createArmSleeveTexture(np.main, np.accent, false, maxAnisotropy);
        foreSleeveMat.needsUpdate = true;
      }
    },
    setCanopyTranslucency: (amount: number) => {
      botUniforms.uTranslucency.value = Math.max(0.1, Math.min(0.85, amount));
      botMat.emissiveIntensity = 0.002 + amount * 0.01;
    },
    setSunDirection: (dir: THREE.Vector3) => {
      botUniforms.uSunDir.value.copy(dir).normalize();
    },
    dispose: () => {
      topMat.map?.dispose();
      botMat.map?.dispose();
      torsoJacketMat.map?.dispose();
      upperSleeveMat.map?.dispose();
      foreSleeveMat.map?.dispose();
      topMat.dispose();
      botMat.dispose();
      torsoJacketMat.dispose();
      upperSleeveMat.dispose();
      foreSleeveMat.dispose();
      chinGuard.geometry.dispose();
      visorBrowTrim.geometry.dispose();
      for (const d of cascadeDisposables) d.dispose();
      for (const ts of ownedTextureSets) {
        ts.map?.dispose();
        ts.normalMap.dispose();
        ts.roughnessMap.dispose();
      }
    },
  };
}
