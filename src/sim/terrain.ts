import { LZ_POS, SHRINE_POS, TAKEOFF_POS } from './constants';

export function hash2(ix: number, iz: number): number {
  const n = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

export function valueNoise(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

export function fbm(x: number, z: number, octaves = 5): number {
  let val = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    val += amp * valueNoise(x * freq, z * freq);
    freq *= 2.04;
    amp *= 0.5;
  }
  return val;
}

export function ridgeNoise(x: number, z: number, octaves = 4): number {
  let val = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    const n = 1 - Math.abs(valueNoise(x * freq, z * freq) * 2 - 1);
    val += amp * n * n;
    freq *= 2.08;
    amp *= 0.5;
  }
  return val;
}

export function smoothstep(e0: number, e1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

export function getTerrainHeight(x: number, z: number): number {
  let h = 25 + fbm(x * 0.0005 + 3.1, z * 0.0005 - 1.7, 3) * 14;
  const ridgeZ = -190 + x * 0.14 + Math.sin(x * 0.00075) * 150;
  const distFromRidge = z - ridgeZ;
  const southWidth = 650 + fbm(x * 0.0012, 2.3, 2) * 180;
  const sigma = distFromRidge > 0 ? southWidth : 980;
  const ridgeEnv = Math.exp(-(distFromRidge * distFromRidge) / (2 * sigma * sigma * 0.34));
  const latFade = 1 - smoothstep(3200, 5600, Math.abs(x));
  const ridgeKarst = 0.72 + 0.45 * ridgeNoise(x * 0.0014 + 5.2, z * 0.0014 + 1.1, 4);
  h += 395 * ridgeEnv * latFade * ridgeKarst;

  const spur1 = Math.exp(-Math.pow((x + 950) / 520, 2) - Math.pow((z - 110) / 360, 2));
  const spur2 = Math.exp(-Math.pow((x - 1150) / 580, 2) - Math.pow((z - 180) / 380, 2));
  h += (spur1 * 185 + spur2 * 165) * (0.75 + 0.35 * ridgeNoise(x * 0.002, z * 0.002, 3));

  if (z < -1500) {
    const shahuMask = smoothstep(-1500, -3400, z) * smoothstep(2600, -800, x);
    h += shahuMask * (360 + ridgeNoise(x * 0.0007 + 8.1, z * 0.0007 + 4.4, 5) * 680);
  }
  if (x > 2000) {
    const parawMask = smoothstep(2000, 4400, x) * smoothstep(-3200, 2500, z);
    h += parawMask * (280 + ridgeNoise(x * 0.00075 - 2.2, z * 0.00075 + 6.7, 4) * 540);
  }
  if (z > 3300) {
    h += smoothstep(3300, 5600, z) * (140 + ridgeNoise(x * 0.0009, z * 0.0009, 4) * 320);
  }

  const dxT = x - TAKEOFF_POS.x;
  const dzT = z - TAKEOFF_POS.z;
  const distT = Math.hypot(dxT, dzT);
  if (distT < 240) {
    const blendT = 1 - smoothstep(45, 240, distT);
    const alongSlope = -dxT * 0.27 + dzT * 0.96;
    const targetTakeoffH =
      376 - Math.max(-18, alongSlope) * 0.24 - Math.max(0, alongSlope - 45) * 0.12;
    h = h * (1 - blendT) + targetTakeoffH * blendT;
  }

  const distS = Math.hypot(x - SHRINE_POS.x, z - SHRINE_POS.z);
  if (distS < 135) {
    const blendS = 1 - smoothstep(38, 135, distS);
    h = h * (1 - blendS) + 415 * blendS;
  }

  const distL = Math.hypot(x - LZ_POS.x, z - LZ_POS.z);
  if (distL < 220) {
    const blendL = 1 - smoothstep(95, 220, distL);
    h = h * (1 - blendL) + 30 * blendL;
  }

  const hwyZ = 2180 + x * 0.16;
  const distHwy = Math.abs(z - hwyZ);
  if (distHwy < 85 && Math.abs(x) < 5500) {
    const blendH = 1 - smoothstep(14, 85, distHwy);
    h = h * (1 - blendH) + 29 * blendH;
  }
  return h;
}

export function getTerrainNormalTuple(x: number, z: number): [number, number, number] {
  const eps = 4.0;
  const nx = getTerrainHeight(x - eps, z) - getTerrainHeight(x + eps, z);
  const ny = 2 * eps;
  const nz = getTerrainHeight(x, z - eps) - getTerrainHeight(x, z + eps);
  const len = Math.hypot(nx, ny, nz) || 1;
  return [nx / len, ny / len, nz / len];
}

export const ROAD_CONTROL_POINTS: ReadonlyArray<[number, number]> = [
  [-450, 2108],
  [-320, 1520],
  [-140, 1080],
  [95, 810],
  [360, 620],
  [520, 440],
  [240, 290],
  [-120, 185],
  [-180, 45],
  [-45, -60],
  [105, -105],
  [235, -148],
];
