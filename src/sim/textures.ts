import * as THREE from 'three';
import { WING_PALETTES, WingPaletteKey, WORLD_HALF, WORLD_SIZE } from './constants';

export function createBrickTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#9c7c57';
  ctx.fillRect(0, 0, 512, 512);

  let seed = 77;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  for (let row = 0; row < 32; row++) {
    const y = row * 16;
    const off = (row % 2) * 20;
    for (let col = -1; col < 14; col++) {
      const x = col * 40 + off;
      const shade = Math.round((rand() - 0.5) * 34);
      const warm = Math.round((rand() - 0.5) * 14);
      ctx.fillStyle = `rgb(${194 + shade + warm}, ${152 + shade}, ${104 + shade - warm})`;
      ctx.fillRect(x + 2, y + 2, 37, 13);
      ctx.fillStyle = 'rgba(65, 42, 24, 0.22)';
      ctx.fillRect(x + 2, y + 13, 37, 2);
    }
  }

  // Subtle historical Seljuk weathering patina
  for (let i = 0; i < 1800; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(60, 42, 25, 0.08)' : 'rgba(235, 215, 185, 0.08)';
    ctx.fillRect(rand() * 512, rand() * 512, 3 + rand() * 6, 2 + rand() * 4);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createTurquoiseTileTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0369a1';
  ctx.fillRect(0, 0, 256, 256);

  const cols = 16;
  const rows = 16;
  const cw = 256 / cols;
  const ch = 256 / rows;
  for (let r = 0; r < rows; r++) {
    for (let cl = 0; cl < cols; cl++) {
      const alt = (r + cl) % 3;
      ctx.fillStyle = alt === 0 ? '#0284c7' : alt === 1 ? '#0ea5e9' : '#0d9488';
      ctx.fillRect(cl * cw + 1, r * ch + 1, cw - 2, ch - 2);
      if ((r + cl) % 4 === 0) {
        ctx.fillStyle = 'rgba(250, 204, 21, 0.55)';
        ctx.fillRect(cl * cw + cw * 0.35, r * ch + ch * 0.35, cw * 0.3, ch * 0.3);
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createAsphaltTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#383d45';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 4000; i++) {
    const v = 45 + ((i * 19) % 35);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    ctx.fillRect((i * 73) % 256, (i * 137) % 256, 2, 2);
  }
  ctx.fillStyle = 'rgba(241, 245, 249, 0.65)';
  ctx.fillRect(10, 0, 6, 256);
  ctx.fillRect(240, 0, 6, 256);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 45);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createTerrainBumpTexture(maxAnisotropy = 8): THREE.CanvasTexture {
  const size = 512;
  const cvs = document.createElement('canvas');
  cvs.width = size;
  cvs.height = size;
  const ctx = cvs.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const d = img.data;

  const hash2 = (ix: number, iy: number, period: number) => {
    const wx = ((ix % period) + period) % period;
    const wy = ((iy % period) + period) % period;
    const n = Math.sin(wx * 127.1 + wy * 311.7) * 43758.5453123;
    return n - Math.floor(n);
  };

  const smoothTileNoise = (u: number, v: number, period: number) => {
    const x = u * period;
    const y = v * period;
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    const a = hash2(ix, iy, period);
    const b = hash2(ix + 1, iy, period);
    const c = hash2(ix, iy + 1, period);
    const e = hash2(ix + 1, iy + 1, period);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + e) * ux * uy;
  };

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = (y * size + x) * 4;
      const n1 = smoothTileNoise(u, v, 10);
      const n2 = smoothTileNoise(u, v, 28);
      const n3 = smoothTileNoise(u, v, 72);
      const n4 = smoothTileNoise(u, v, 144);
      const ridge = 1.0 - Math.abs(n2 * 2 - 1);
      const pebble = n4 > 0.68 ? 0.16 : n4 < 0.25 ? -0.1 : 0;
      const val = Math.max(0, Math.min(1, n1 * 0.34 + ridge * 0.28 + n3 * 0.24 + n4 * 0.14 + pebble));
      const byte = Math.max(0, Math.min(255, Math.round(val * 255)));
      d[idx] = byte;
      d[idx + 1] = byte;
      d[idx + 2] = byte;
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(cvs);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(160, 160);
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createGravelApronTexture(maxAnisotropy = 8): THREE.CanvasTexture {
  const size = 512;
  const cvs = document.createElement('canvas');
  cvs.width = size;
  cvs.height = size;
  const ctx = cvs.getContext('2d')!;
  ctx.fillStyle = '#5c5547';
  ctx.fillRect(0, 0, size, size);

  let seed = 313;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  for (let i = 0; i < 16000; i++) {
    const px = rand() * size;
    const py = rand() * size;
    const sz = 1.2 + rand() * 3.0;
    const v = Math.round(70 + rand() * 54);
    ctx.fillStyle = `rgb(${v + 10}, ${v + 4}, ${v - 8})`;
    ctx.fillRect(px, py, sz, sz * (0.7 + rand() * 0.5));
  }
  ctx.fillStyle = 'rgba(48, 42, 34, 0.25)';
  ctx.fillRect(size * 0.18, 0, size * 0.12, size);
  ctx.fillRect(size * 0.68, 0, size * 0.12, size);

  const tex = new THREE.CanvasTexture(cvs);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createTakeoffMatTexture(maxAnisotropy = 8): THREE.CanvasTexture {
  const w = 512;
  const h = 512;
  const cvs = document.createElement('canvas');
  cvs.width = w;
  cvs.height = h;
  const ctx = cvs.getContext('2d')!;

  // Woven outdoor turf base
  ctx.fillStyle = '#365e2d';
  ctx.fillRect(0, 0, w, h);

  let seed = 109;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  for (let i = 0; i < 16000; i++) {
    const px = rand() * w;
    const py = rand() * h;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(92, 145, 70, 0.35)' : 'rgba(26, 48, 22, 0.35)';
    ctx.fillRect(px, py, 2, 4);
  }

  // Worn dusty center launch runway tracks
  const gradCenter = ctx.createLinearGradient(0, 0, w, 0);
  gradCenter.addColorStop(0, 'rgba(120, 102, 72, 0.35)');
  gradCenter.addColorStop(0.14, 'rgba(120, 102, 72, 0)');
  gradCenter.addColorStop(0.35, 'rgba(138, 118, 86, 0.08)');
  gradCenter.addColorStop(0.5, 'rgba(148, 125, 88, 0.28)');
  gradCenter.addColorStop(0.65, 'rgba(138, 118, 86, 0.08)');
  gradCenter.addColorStop(0.86, 'rgba(120, 102, 72, 0)');
  gradCenter.addColorStop(1, 'rgba(120, 102, 72, 0.35)');
  ctx.fillStyle = gradCenter;
  ctx.fillRect(0, 0, w, h);

  // Stitched safety border
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.45)';
  ctx.lineWidth = 6;
  ctx.setLineDash([16, 10]);
  ctx.strokeRect(14, 14, w - 28, h - 28);
  ctx.setLineDash([]);

  // Takeoff launch directional chevrons pointing forward (+Z / bottom of UV)
  ctx.strokeStyle = 'rgba(250, 204, 21, 0.72)';
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let row = 0; row < 3; row++) {
    const cy = 145 + row * 115;
    ctx.beginPath();
    ctx.moveTo(w * 0.36, cy - 28);
    ctx.lineTo(w * 0.5, cy + 16);
    ctx.lineTo(w * 0.64, cy - 28);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(cvs);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function generateSatelliteTexture(maxAnisotropy = 8): THREE.CanvasTexture {
  const size = 2048;
  const cvs = document.createElement('canvas');
  cvs.width = size;
  cvs.height = size;
  const ctx = cvs.getContext('2d')!;

  // Rich natural Zagros earth gradient (limestone massif north -> Bireymond agricultural basin south)
  const bg = ctx.createLinearGradient(0, 0, 0, size);
  bg.addColorStop(0, '#6b5f4b');
  bg.addColorStop(0.38, '#5f6142');
  bg.addColorStop(0.65, '#666b3c');
  bg.addColorStop(1, '#6f663e');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  const toPx = (wx: number, wz: number): [number, number] => [
    ((wx + WORLD_HALF) / WORLD_SIZE) * size,
    ((wz + WORLD_HALF) / WORLD_SIZE) * size,
  ];
  const fieldPalette = [
    '#7d713e',
    '#435828',
    '#51662e',
    '#917740',
    '#55422c',
    '#685437',
    '#384922',
    '#85733f',
    '#9a8448',
  ];

  let seed = 42;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  // Bireymond valley cultivated plots with softer blurred edges & subtle hedgerows
  for (let z = 420; z < 5300; z += 175) {
    for (let x = -4900; x < 4900; x += 200) {
      const jx = x + (rand() - 0.5) * 85;
      const jz = z + (rand() - 0.5) * 85;
      const w = ((155 + rand() * 145) / WORLD_SIZE) * size;
      const h = ((125 + rand() * 120) / WORLD_SIZE) * size;
      const [px, py] = toPx(jx, jz);

      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(0.14 + (rand() - 0.5) * 0.28);
      ctx.beginPath();
      const hw = w * 0.5;
      const hh = h * 0.5;
      ctx.moveTo(-hw * (0.85 + rand() * 0.3), -hh * (0.82 + rand() * 0.3));
      ctx.lineTo(hw * (0.85 + rand() * 0.3), -hh * (0.8 + rand() * 0.3));
      ctx.lineTo(hw * (0.82 + rand() * 0.3), hh * (0.84 + rand() * 0.3));
      ctx.lineTo(-hw * (0.8 + rand() * 0.3), hh * (0.85 + rand() * 0.3));
      ctx.closePath();

      ctx.fillStyle = fieldPalette[Math.floor(rand() * fieldPalette.length)];
      ctx.globalAlpha = 0.55;
      ctx.fill();
      ctx.strokeStyle = 'rgba(58, 66, 36, 0.25)';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Subtle plow furrows clipped inside the field
      ctx.clip();
      ctx.strokeStyle = 'rgba(62, 52, 34, 0.16)';
      ctx.lineWidth = 0.9;
      for (let fy = -hh; fy <= hh; fy += 3.0) {
        ctx.beginPath();
        ctx.moveTo(-hw * 1.2, fy);
        ctx.lineTo(hw * 1.2, fy);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  // Dry seasonal Zagros streambed + riverside greenery
  ctx.save();
  ctx.strokeStyle = 'rgba(82, 100, 56, 0.32)';
  ctx.lineWidth = 13;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i <= 40; i++) {
    const wx = -5200 + i * 260;
    const wz = 1480 + Math.sin(i * 0.42) * 190 + wx * 0.08;
    const [sx, sy] = toPx(wx, wz);
    if (i === 0) ctx.moveTo(sx, sy);
    else ctx.lineTo(sx, sy);
  }
  ctx.stroke();
  ctx.strokeStyle = 'rgba(182, 168, 140, 0.6)';
  ctx.lineWidth = 4.5;
  ctx.stroke();
  ctx.restore();

  // Mountain scree, limestone ledges, and Zagros scrub mottling
  for (let i = 0; i < 28000; i++) {
    const rx = rand() * size;
    const ry = rand() * size;
    const r = 0.6 + rand() * 3.8;
    const p = rand();
    if (p > 0.64) ctx.fillStyle = 'rgba(216, 206, 184, 0.16)';
    else if (p > 0.25) ctx.fillStyle = 'rgba(58, 74, 38, 0.17)';
    else ctx.fillStyle = 'rgba(94, 80, 58, 0.15)';
    ctx.beginPath();
    ctx.arc(rx, ry, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(cvs);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export interface PbrTextureSet {
  map?: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

function heightGridToNormalMap(
  heights: Float32Array,
  size: number,
  strength: number,
  repeatX: number,
  repeatY: number,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const cvs = document.createElement('canvas');
  cvs.width = size;
  cvs.height = size;
  const ctx = cvs.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const d = img.data;

  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const dx = (heights[y * size + xp] - heights[y * size + xm]) * strength;
      const dy = (heights[yp * size + x] - heights[ym * size + x]) * strength;
      const invLen = 1 / Math.hypot(dx, dy, 1);
      const nx = -dx * invLen;
      const ny = -dy * invLen;
      const nz = invLen;
      const idx = (y * size + x) * 4;
      d[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      d[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      d[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(cvs);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createCarbonWeaveTextures(
  maxAnisotropy = 4,
  repeatX = 6,
  repeatY = 6
): PbrTextureSet {
  const size = 128;
  const colCvs = document.createElement('canvas');
  colCvs.width = size;
  colCvs.height = size;
  const colCtx = colCvs.getContext('2d')!;
  const colImg = colCtx.createImageData(size, size);

  const roughCvs = document.createElement('canvas');
  roughCvs.width = size;
  roughCvs.height = size;
  const roughCtx = roughCvs.getContext('2d')!;
  const roughImg = roughCtx.createImageData(size, size);

  const heights = new Float32Array(size * size);
  const cell = 8;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const gx = Math.floor(x / cell);
      const gy = Math.floor(y / cell);
      const lx = (x % cell) / cell;
      const ly = (y % cell) / cell;
      // 2x2 twill diagonal carbon pattern
      const twillPhase = (gx + gy) % 4;
      const isWarp = twillPhase < 2;
      const arch = isWarp ? Math.sin(lx * Math.PI) : Math.sin(ly * Math.PI);
      const fiberMicro = isWarp
        ? Math.sin(ly * Math.PI * 5) * 0.08
        : Math.sin(lx * Math.PI * 5) * 0.08;
      const h = 0.25 + arch * 0.65 + fiberMicro;
      heights[y * size + x] = h;

      const idx = (y * size + x) * 4;
      const shade = isWarp ? 26 + Math.round(arch * 34) : 14 + Math.round(arch * 22);
      colImg.data[idx] = shade;
      colImg.data[idx + 1] = shade + 3;
      colImg.data[idx + 2] = shade + 8;
      colImg.data[idx + 3] = 255;

      const roughByte = Math.max(28, Math.min(220, Math.round((isWarp ? 75 : 125) - arch * 35)));
      roughImg.data[idx] = roughByte;
      roughImg.data[idx + 1] = roughByte;
      roughImg.data[idx + 2] = roughByte;
      roughImg.data[idx + 3] = 255;
    }
  }
  colCtx.putImageData(colImg, 0, 0);
  roughCtx.putImageData(roughImg, 0, 0);

  const map = new THREE.CanvasTexture(colCvs);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeatX, repeatY);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughCvs);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(repeatX, repeatY);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.anisotropy = maxAnisotropy;

  const normalMap = heightGridToNormalMap(heights, size, 2.8, repeatX, repeatY, maxAnisotropy);
  return { map, normalMap, roughnessMap };
}

export function createCorduraFabricTextures(
  maxAnisotropy = 4,
  repeatX = 10,
  repeatY = 10
): PbrTextureSet {
  const size = 128;
  const roughCvs = document.createElement('canvas');
  roughCvs.width = size;
  roughCvs.height = size;
  const roughCtx = roughCvs.getContext('2d')!;
  const roughImg = roughCtx.createImageData(size, size);
  const heights = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tx = (x % 6) / 6;
      const ty = (y % 6) / 6;
      const checker = (Math.floor(x / 6) + Math.floor(y / 6)) & 1;
      const weave = checker ? Math.sin(tx * Math.PI) : Math.sin(ty * Math.PI);
      // Ripstop reinforcement grid every 32px
      const rip = x % 32 < 2 || y % 32 < 2 ? 0.25 : 0;
      const h = weave * 0.65 + rip;
      heights[y * size + x] = h;

      const idx = (y * size + x) * 4;
      const rVal = Math.max(90, Math.min(235, Math.round(185 - weave * 40 - rip * 70)));
      roughImg.data[idx] = rVal;
      roughImg.data[idx + 1] = rVal;
      roughImg.data[idx + 2] = rVal;
      roughImg.data[idx + 3] = 255;
    }
  }
  roughCtx.putImageData(roughImg, 0, 0);

  const roughnessMap = new THREE.CanvasTexture(roughCvs);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(repeatX, repeatY);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.anisotropy = maxAnisotropy;

  const normalMap = heightGridToNormalMap(heights, size, 2.9, repeatX, repeatY, maxAnisotropy);
  return { normalMap, roughnessMap };
}

export function createLeatherTextures(
  maxAnisotropy = 4,
  repeatX = 4,
  repeatY = 4
): PbrTextureSet {
  const size = 128;
  const roughCvs = document.createElement('canvas');
  roughCvs.width = size;
  roughCvs.height = size;
  const roughCtx = roughCvs.getContext('2d')!;
  const roughImg = roughCtx.createImageData(size, size);
  const heights = new Float32Array(size * size);

  const hash = (ix: number, iy: number) => {
    const n = Math.sin(ix * 91.7 + iy * 243.1) * 19453.17;
    return n - Math.floor(n);
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Pebble leather grain + subtle micro-perforation dots
      const cellX = Math.floor(x / 6);
      const cellY = Math.floor(y / 6);
      const jitterX = (hash(cellX, cellY) - 0.5) * 0.25;
      const jitterY = (hash(cellY + 7, cellX + 3) - 0.5) * 0.25;
      const lx = (x % 6) / 6 - 0.5 + jitterX;
      const ly = (y % 6) / 6 - 0.5 + jitterY;
      const dist = Math.hypot(lx, ly);
      const pebble = Math.max(0, 1 - dist * 1.9);
      const isPore = x % 16 >= 7 && x % 16 <= 9 && y % 16 >= 7 && y % 16 <= 9;
      const h = isPore ? 0.04 : 0.34 + pebble * 0.6;
      heights[y * size + x] = h;

      const idx = (y * size + x) * 4;
      const rVal = isPore ? 232 : Math.round(108 + (1 - pebble) * 72);
      roughImg.data[idx] = rVal;
      roughImg.data[idx + 1] = rVal;
      roughImg.data[idx + 2] = rVal;
      roughImg.data[idx + 3] = 255;
    }
  }
  roughCtx.putImageData(roughImg, 0, 0);

  const roughnessMap = new THREE.CanvasTexture(roughCvs);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(repeatX, repeatY);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.anisotropy = maxAnisotropy;

  const normalMap = heightGridToNormalMap(heights, size, 3.0, repeatX, repeatY, maxAnisotropy);
  return { normalMap, roughnessMap };
}

export function createWebbingTextures(
  maxAnisotropy = 4,
  repeatX = 1,
  repeatY = 5
): PbrTextureSet {
  const size = 256;
  const colCvs = document.createElement('canvas');
  colCvs.width = size;
  colCvs.height = size;
  const colCtx = colCvs.getContext('2d')!;
  const colImg = colCtx.createImageData(size, size);

  const roughCvs = document.createElement('canvas');
  roughCvs.width = size;
  roughCvs.height = size;
  const roughCtx = roughCvs.getContext('2d')!;
  const roughImg = roughCtx.createImageData(size, size);

  const heights = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Heavy 25mm harness tubular nylon herringbone + edge selvedge ridges
      const edgeDist = Math.min(x, size - 1 - x);
      const isSelvedge = edgeDist < 16;
      const diag = ((y + (x < size * 0.5 ? x : size - x)) % 18) / 18;
      const rib = Math.sin(diag * Math.PI * 2) * 0.5 + 0.5;
      const cross = Math.sin((x / 6) * Math.PI) * 0.25;

      // Crisp twin bar-tack reinforcement seam every 128px along Y
      const seamBand =
        (Math.abs((y % 128) - 64) < 3 || Math.abs((y % 128) - 54) < 3) &&
        Math.abs(x - 128) < 76 &&
        x % 8 < 5;
      const h = (isSelvedge ? 0.85 : 0.4 + rib * 0.45 + cross * 0.15) + (seamBand ? 0.35 : 0);
      heights[y * size + x] = h;

      const idx = (y * size + x) * 4;
      const base = seamBand ? 156 : isSelvedge ? 48 : 34 + Math.round(rib * 20);
      colImg.data[idx] = base;
      colImg.data[idx + 1] = seamBand ? 166 : base + 4;
      colImg.data[idx + 2] = seamBand ? 182 : base + 9;
      colImg.data[idx + 3] = 255;

      const rVal = seamBand ? 112 : Math.max(95, Math.min(220, Math.round(175 - rib * 42)));
      roughImg.data[idx] = rVal;
      roughImg.data[idx + 1] = rVal;
      roughImg.data[idx + 2] = rVal;
      roughImg.data[idx + 3] = 255;
    }
  }
  colCtx.putImageData(colImg, 0, 0);
  roughCtx.putImageData(roughImg, 0, 0);

  const map = new THREE.CanvasTexture(colCvs);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeatX, repeatY);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughCvs);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(repeatX, repeatY);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.anisotropy = maxAnisotropy;

  const normalMap = heightGridToNormalMap(heights, size, 2.8, repeatX, repeatY, maxAnisotropy);
  return { map, normalMap, roughnessMap };
}

export function createBrushedMetalTextures(
  maxAnisotropy = 4,
  repeatX = 2,
  repeatY = 2
): PbrTextureSet {
  const size = 128;
  const roughCvs = document.createElement('canvas');
  roughCvs.width = size;
  roughCvs.height = size;
  const roughCtx = roughCvs.getContext('2d')!;
  const roughImg = roughCtx.createImageData(size, size);
  const heights = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const streak =
      Math.sin(y * 1.37) * 0.35 + Math.sin(y * 3.91) * 0.25 + Math.cos(y * 7.13) * 0.15;
    for (let x = 0; x < size; x++) {
      const micro = Math.sin(x * 0.15 + y * 0.8) * 0.1;
      const h = 0.5 + streak * 0.25 + micro;
      heights[y * size + x] = h;

      const idx = (y * size + x) * 4;
      const rVal = Math.max(24, Math.min(130, Math.round(56 + streak * 32)));
      roughImg.data[idx] = rVal;
      roughImg.data[idx + 1] = rVal;
      roughImg.data[idx + 2] = rVal;
      roughImg.data[idx + 3] = 255;
    }
  }
  roughCtx.putImageData(roughImg, 0, 0);

  const roughnessMap = new THREE.CanvasTexture(roughCvs);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(repeatX, repeatY);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.anisotropy = maxAnisotropy;

  const normalMap = heightGridToNormalMap(heights, size, 1.6, repeatX, repeatY, maxAnisotropy);
  return { normalMap, roughnessMap };
}

export function createGloveFingerTextures(
  maxAnisotropy = 4,
  repeatX = 2,
  repeatY = 2
): PbrTextureSet {
  const size = 256;
  const colCvs = document.createElement('canvas');
  colCvs.width = size;
  colCvs.height = size;
  const colCtx = colCvs.getContext('2d')!;
  const colImg = colCtx.createImageData(size, size);

  const roughCvs = document.createElement('canvas');
  roughCvs.width = size;
  roughCvs.height = size;
  const roughCtx = roughCvs.getContext('2d')!;
  const roughImg = roughCtx.createImageData(size, size);

  const heights = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    // Articulated knuckle accordion flex grooves + fine dermal phalanx creases
    const ribZone = v > 0.22 && v < 0.78;
    const accordion = ribZone ? Math.sin(v * Math.PI * 22) * 0.32 : 0;
    const microCrease = Math.sin(v * Math.PI * 56) * 0.08;
    for (let x = 0; x < size; x++) {
      // Fine 2x2 stretch-aramid ripstop weave + staggered silicone honeycomb grip dots
      const weaveX = Math.sin((x / 5) * Math.PI);
      const weaveY = Math.sin((y / 5) * Math.PI);
      const weave = weaveX * weaveY * 0.18;
      const hx = ((x % 16) - 8) / 8;
      const hy = (((y + (Math.floor(x / 16) % 2) * 8) % 16) - 8) / 8;
      const hexDist = Math.hypot(hx, hy);
      const hexGrip = !ribZone && hexDist < 0.56 ? (0.56 - hexDist) * 0.55 : 0;

      // Twin-needle contrast saddle stitching along finger flanks and joint collar bands
      const sideTrack =
        Math.abs(x - 24) < 3 ||
        Math.abs(x - 34) < 2 ||
        Math.abs(x - (size - 24)) < 3 ||
        Math.abs(x - (size - 34)) < 2;
      const cuffTrack = Math.abs(y - 30) < 3 || Math.abs(y - (size - 30)) < 3;
      const isStitch = (sideTrack || cuffTrack) && (x + y) % 12 < 6;

      const h = 0.45 + weave + accordion + microCrease + hexGrip + (isStitch ? 0.38 : 0);
      heights[y * size + x] = h;

      const idx = (y * size + x) * 4;
      const tone = isStitch
        ? 224
        : Math.max(
            48,
            Math.min(138, Math.round(76 + accordion * 46 + hexGrip * 56 + weave * 28))
          );
      colImg.data[idx] = tone;
      colImg.data[idx + 1] = isStitch ? 232 : tone + 7;
      colImg.data[idx + 2] = isStitch ? 245 : tone + 18;
      colImg.data[idx + 3] = 255;

      const rVal =
        hexGrip > 0 ? 204 : Math.max(58, Math.min(224, Math.round(134 - accordion * 64)));
      roughImg.data[idx] = rVal;
      roughImg.data[idx + 1] = rVal;
      roughImg.data[idx + 2] = rVal;
      roughImg.data[idx + 3] = 255;
    }
  }
  colCtx.putImageData(colImg, 0, 0);
  roughCtx.putImageData(roughImg, 0, 0);

  const map = new THREE.CanvasTexture(colCvs);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeatX, repeatY);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughCvs);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(repeatX, repeatY);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.anisotropy = maxAnisotropy;

  const normalMap = heightGridToNormalMap(heights, size, 3.6, repeatX, repeatY, maxAnisotropy);
  return { map, normalMap, roughnessMap };
}

export function createLimestoneRockTextures(
  maxAnisotropy = 4,
  repeatX = 2,
  repeatY = 2
): PbrTextureSet {
  const size = 256;
  const colCvs = document.createElement('canvas');
  colCvs.width = size;
  colCvs.height = size;
  const colCtx = colCvs.getContext('2d')!;
  const colImg = colCtx.createImageData(size, size);

  const roughCvs = document.createElement('canvas');
  roughCvs.width = size;
  roughCvs.height = size;
  const roughCtx = roughCvs.getContext('2d')!;
  const roughImg = roughCtx.createImageData(size, size);
  const heights = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = (y / size) * Math.PI * 2;
    for (let x = 0; x < size; x++) {
      const u = (x / size) * Math.PI * 2;
      const strata =
        Math.sin(v * 5 + Math.sin(u * 2) * 0.9) * 0.35 +
        Math.sin(v * 14 + Math.cos(u * 4) * 0.7) * 0.18;
      const grain =
        Math.sin(u * 19 + v * 11) * 0.12 +
        Math.cos(u * 31 - v * 23) * 0.08 +
        Math.sin(u * 47 + v * 37) * 0.05;
      const crack = Math.abs(Math.sin(u * 3 + Math.sin(v * 3) * 1.4)) < 0.08 ? -0.3 : 0;
      const h = 0.52 + strata + grain + crack;
      heights[y * size + x] = h;

      const idx = (y * size + x) * 4;
      const shade = Math.max(92, Math.min(228, Math.round(168 + strata * 58 + grain * 44 + crack * 95)));
      colImg.data[idx] = shade;
      colImg.data[idx + 1] = Math.round(shade * 0.95);
      colImg.data[idx + 2] = Math.round(shade * 0.87);
      colImg.data[idx + 3] = 255;

      const rVal = Math.max(155, Math.min(248, Math.round(215 - strata * 26 - crack * 40)));
      roughImg.data[idx] = rVal;
      roughImg.data[idx + 1] = rVal;
      roughImg.data[idx + 2] = rVal;
      roughImg.data[idx + 3] = 255;
    }
  }
  colCtx.putImageData(colImg, 0, 0);
  roughCtx.putImageData(roughImg, 0, 0);

  const map = new THREE.CanvasTexture(colCvs);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeatX, repeatY);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughCvs);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(repeatX, repeatY);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.anisotropy = maxAnisotropy;

  const normalMap = heightGridToNormalMap(heights, size, 3.4, repeatX, repeatY, maxAnisotropy);
  return { map, normalMap, roughnessMap };
}

export function createPilotSuitTextures(
  maxAnisotropy = 4,
  repeatX = 6,
  repeatY = 6
): PbrTextureSet {
  const size = 256;
  const roughCvs = document.createElement('canvas');
  roughCvs.width = size;
  roughCvs.height = size;
  const roughCtx = roughCvs.getContext('2d')!;
  const roughImg = roughCtx.createImageData(size, size);
  const heights = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const twill = Math.sin(((x + y) / 5) * Math.PI) * 0.26;
      const rip = x % 24 < 2 || y % 24 < 2 ? 0.24 : 0;
      const seam = Math.abs(x - 128) < 2 && y % 10 < 6 ? 0.32 : 0;
      const h = 0.45 + twill + rip + seam;
      heights[y * size + x] = h;
      const idx = (y * size + x) * 4;
      const rVal = Math.max(85, Math.min(225, Math.round(158 - twill * 45 - rip * 35)));
      roughImg.data[idx] = rVal;
      roughImg.data[idx + 1] = rVal;
      roughImg.data[idx + 2] = rVal;
      roughImg.data[idx + 3] = 255;
    }
  }
  roughCtx.putImageData(roughImg, 0, 0);

  const roughnessMap = new THREE.CanvasTexture(roughCvs);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(repeatX, repeatY);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.anisotropy = maxAnisotropy;

  const normalMap = heightGridToNormalMap(heights, size, 2.7, repeatX, repeatY, maxAnisotropy);
  return { normalMap, roughnessMap };
}

export function createSuitJacketTexture(
  mainColor: string,
  accentColor: string,
  maxAnisotropy = 4
): THREE.CanvasTexture {
  const w = 512;
  const h = 512;
  const cvs = document.createElement('canvas');
  cvs.width = w;
  cvs.height = h;
  const ctx = cvs.getContext('2d')!;

  // Base deep slate technical ripstop body
  ctx.fillStyle = '#172133';
  ctx.fillRect(0, 0, w, h);

  // UV mapping on createAnatomicalTorsoGeo:
  // u = 0.75 is front chest (-Z), u = 0.25 is back (+Z), v = 0..1 bottom..top
  // Upper collar/yoke transition + broad chest athletic color-block matching raglan shoulders
  ctx.fillStyle = mainColor;
  ctx.beginPath();
  ctx.moveTo(0, h * 0.08);
  ctx.lineTo(w, h * 0.08);
  ctx.lineTo(w, h * 0.58);
  ctx.lineTo(w * 0.75, h * 0.43);
  ctx.lineTo(w * 0.5, h * 0.58);
  ctx.lineTo(w * 0.25, h * 0.46);
  ctx.lineTo(0, h * 0.58);
  ctx.closePath();
  ctx.fill();

  // Sharp contrast racing chevron + silver reflective piping
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 12;
  ctx.beginPath();
  ctx.moveTo(0, h * 0.58);
  ctx.lineTo(w * 0.25, h * 0.46);
  ctx.lineTo(w * 0.5, h * 0.58);
  ctx.lineTo(w * 0.75, h * 0.43);
  ctx.lineTo(w, h * 0.58);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(241, 245, 249, 0.78)';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(0, h * 0.555);
  ctx.lineTo(w * 0.25, h * 0.435);
  ctx.lineTo(w * 0.5, h * 0.555);
  ctx.lineTo(w * 0.75, h * 0.405);
  ctx.lineTo(w, h * 0.555);
  ctx.stroke();

  // Dark Cordura flank panels for tailored athletic waist silhouette
  ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
  ctx.fillRect(0, 0, w * 0.12, h);
  ctx.fillRect(w * 0.88, 0, w * 0.12, h);
  ctx.fillRect(w * 0.39, 0, w * 0.22, h);

  // Welted chest pockets & matte storm-flap center track
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.82)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(w * 0.64, h * 0.31);
  ctx.lineTo(w * 0.68, h * 0.47);
  ctx.moveTo(w * 0.86, h * 0.31);
  ctx.lineTo(w * 0.82, h * 0.47);
  ctx.stroke();

  ctx.fillStyle = 'rgba(15, 23, 42, 0.62)';
  ctx.fillRect(w * 0.75 - 6, 0, 12, h);

  // Subtle woven ripstop texture noise over entire suit
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
  ctx.lineWidth = 1;
  for (let i = 0; i < w; i += 10) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, h);
    ctx.moveTo(0, i);
    ctx.lineTo(w, i);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(cvs);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createArmSleeveTexture(
  mainColor: string,
  accentColor: string,
  isUpper: boolean,
  maxAnisotropy = 4
): THREE.CanvasTexture {
  const w = 256;
  const h = 256;
  const cvs = document.createElement('canvas');
  cvs.width = w;
  cvs.height = h;
  const ctx = cvs.getContext('2d')!;

  // Base matte slate softshell sleeve
  ctx.fillStyle = '#1b2638';
  ctx.fillRect(0, 0, w, h);

  if (isUpper) {
    // Upper sleeve: top raglan shoulder panel in mainColor blending smoothly into matte forearm
    ctx.fillStyle = mainColor;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(w, 0);
    ctx.lineTo(w, h * 0.42);
    ctx.lineTo(w * 0.5, h * 0.66);
    ctx.lineTo(0, h * 0.42);
    ctx.closePath();
    ctx.fill();

    // Seam piping between shoulder yoke and bicep
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.42);
    ctx.lineTo(w * 0.5, h * 0.66);
    ctx.lineTo(w, h * 0.42);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(241, 245, 249, 0.72)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.39);
    ctx.lineTo(w * 0.5, h * 0.63);
    ctx.lineTo(w, h * 0.39);
    ctx.stroke();
  } else {
    // Forearm sleeve: Cordura reinforced outer elbow abrasion panel + crisp cuff accent band
    ctx.fillStyle = '#111827';
    ctx.fillRect(w * 0.28, 0, w * 0.44, h * 0.52);

    ctx.fillStyle = accentColor;
    ctx.fillRect(0, h * 0.84, w, h * 0.075);

    ctx.fillStyle = 'rgba(241, 245, 249, 0.65)';
    ctx.fillRect(0, h * 0.82, w, h * 0.02);
  }

  // Subtle vertical outer-arm seam stitch & ripstop weave
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(w * 0.5, 0);
  ctx.lineTo(w * 0.5, h);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.035)';
  ctx.lineWidth = 1;
  for (let i = 0; i < w; i += 8) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, h);
    ctx.moveTo(0, i);
    ctx.lineTo(w, i);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(cvs);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createCanopyNylonMaps(maxAnisotropy = 4): PbrTextureSet {
  const size = 512;
  const roughCvs = document.createElement('canvas');
  roughCvs.width = size;
  roughCvs.height = size;
  const roughCtx = roughCvs.getContext('2d')!;
  const roughImg = roughCtx.createImageData(size, size);
  const heights = new Float32Array(size * size);

  const cells = 42;
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const cellPhase = (u * cells) % 1;
      const cellPillow = Math.sin(cellPhase * Math.PI);
      const seamDip = cellPhase < 0.055 || cellPhase > 0.945 ? -0.42 : 0;
      const miniRib =
        v > 0.76 && Math.abs(cellPhase - 0.5) < 0.045 ? -0.26 * ((v - 0.76) / 0.24) : 0;
      const diagonalTension = Math.sin((cellPhase - 0.5) * Math.PI * 2 + v * 12) * 0.04 * (1 - v);
      const ripstop = x % 6 === 0 || y % 6 === 0 ? 0.14 : 0;
      const h = 0.5 + cellPillow * 0.46 + seamDip + miniRib + diagonalTension + ripstop;
      heights[y * size + x] = h;

      const idx = (y * size + x) * 4;
      const rVal = Math.max(46, Math.min(218, Math.round(98 + (seamDip < 0 ? 82 : 0) + (1 - cellPillow) * 34)));
      roughImg.data[idx] = rVal;
      roughImg.data[idx + 1] = rVal;
      roughImg.data[idx + 2] = rVal;
      roughImg.data[idx + 3] = 255;
    }
  }
  roughCtx.putImageData(roughImg, 0, 0);

  const roughnessMap = new THREE.CanvasTexture(roughCvs);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.anisotropy = maxAnisotropy;

  const normalMap = heightGridToNormalMap(heights, size, 2.8, 1, 1, maxAnisotropy);
  return { normalMap, roughnessMap };
}

export function createCanopyTexture(
  palKey: WingPaletteKey,
  isBottom = false,
  maxAnisotropy = 4
): THREE.CanvasTexture {
  const pal = WING_PALETTES[palKey] || WING_PALETTES.sunset;
  const w = 1024;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  const baseUnder = pal.under === '#f8fafc' ? '#141e2e' : pal.under;
  ctx.fillStyle = isBottom ? baseUnder : pal.main;
  ctx.fillRect(0, 0, w, h);

  if (!isBottom) {
    // Swept competition dagger / wing-chevron graphic
    ctx.fillStyle = pal.accent;
    ctx.beginPath();
    ctx.moveTo(0, 95);
    ctx.lineTo(310, 0);
    ctx.lineTo(430, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(w, 95);
    ctx.lineTo(w - 310, 0);
    ctx.lineTo(w - 430, h);
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();

    // Inner razor pinstripe accent
    ctx.fillStyle = '#ffffff';
    ctx.globalAlpha = 0.94;
    ctx.beginPath();
    ctx.moveTo(310, 0);
    ctx.lineTo(328, 0);
    ctx.lineTo(450, h);
    ctx.lineTo(430, h);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(w - 310, 0);
    ctx.lineTo(w - 328, 0);
    ctx.lineTo(w - 450, h);
    ctx.lineTo(w - 430, h);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;

    // Wingtip high-visibility flash
    ctx.fillStyle = pal.tip;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(148, 0);
    ctx.lineTo(116, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(w, 0);
    ctx.lineTo(w - 148, 0);
    ctx.lineTo(w - 116, h);
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();

    // Dark carbon-look leading-edge Shark-Nose band + trailing trim
    ctx.fillStyle = pal.stripe;
    ctx.fillRect(0, 0, w, 62);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.84)';
    ctx.fillRect(0, h - 28, w, 28);

    // Center competition crest bar + wing emblem
    ctx.fillStyle = pal.stripe;
    ctx.beginPath();
    ctx.moveTo(462, 62);
    ctx.lineTo(562, 62);
    ctx.lineTo(532, 276);
    ctx.lineTo(492, 276);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = pal.tip;
    ctx.font = '900 22px Tahoma';
    ctx.textAlign = 'center';
    ctx.fillText('VEYS', 512, 166);
    ctx.font = 'bold 14px Tahoma';
    ctx.fillText('42-CCC', 512, 189);
  } else {
    // Bold deep-saturated competition underside graphics
    ctx.fillStyle = pal.main;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(368, 0);
    ctx.lineTo(286, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(w, 0);
    ctx.lineTo(w - 368, 0);
    ctx.lineTo(w - 286, h);
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();

    // Swept mid-span dagger stripes in accent color
    ctx.fillStyle = pal.accent;
    ctx.beginPath();
    ctx.moveTo(368, 0);
    ctx.lineTo(462, 0);
    ctx.lineTo(382, h);
    ctx.lineTo(286, h);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(w - 368, 0);
    ctx.lineTo(w - 462, 0);
    ctx.lineTo(w - 382, h);
    ctx.lineTo(w - 286, h);
    ctx.closePath();
    ctx.fill();

    // Deep leading-edge Shark-Nose band & crisp carbon trailing edge
    ctx.fillStyle = '#0b111c';
    ctx.fillRect(0, 0, w, 92);
    ctx.fillStyle = pal.stripe;
    ctx.fillRect(0, 82, w, 16);
    ctx.fillStyle = '#0b111c';
    ctx.fillRect(0, h - 68, w, 68);

    // Focused outer tip accent (outer 9% stabilo so middle wing stays bold)
    ctx.fillStyle = pal.tip;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(96, 0);
    ctx.lineTo(72, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(w, 0);
    ctx.lineTo(w - 96, 0);
    ctx.lineTo(w - 72, h);
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();

    // Crisp pinstripe separators
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(368, 0);
    ctx.lineTo(286, h);
    ctx.moveTo(w - 368, 0);
    ctx.lineTo(w - 286, h);
    ctx.stroke();

    // Internal diagonal V-rib tension lines & load-bearing reinforcement tabs visible through lower sail
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 2.0;
    for (let i = 4; i < 38; i += 2) {
      const rx = (i / 42) * w;
      ctx.beginPath();
      ctx.moveTo(rx, 96);
      ctx.lineTo(rx - 22, h - 68);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(rx, 96);
      ctx.lineTo(rx + 22, h - 68);
      ctx.stroke();
    }

    // Load-bearing line attachment patches along A/B/C chord stations
    ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
    [0.18, 0.45, 0.72].forEach((zv) => {
      const py = zv * h;
      for (let i = 2; i <= 40; i += 2) {
        const px = (i / 42) * w;
        ctx.fillRect(px - 3.5, py - 5.5, 7, 11);
      }
    });

    // Center competition crest framing the underside stencil
    ctx.fillStyle = pal.main;
    ctx.beginPath();
    ctx.moveTo(418, 98);
    ctx.lineTo(606, 98);
    ctx.lineTo(568, 206);
    ctx.lineTo(456, 206);
    ctx.closePath();
    ctx.fill();

    ctx.save();
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#020617';
    ctx.lineWidth = 6;
    ctx.font = '900 38px Tahoma';
    ctx.textAlign = 'center';
    ctx.strokeText('VEYS • KERMANSHAH', 512, 274);
    ctx.fillText('VEYS • KERMANSHAH', 512, 274);
    ctx.fillStyle = pal.tip;
    ctx.font = '900 22px Tahoma';
    ctx.fillText(`${pal.name} CCC-PRO`, 512, 316);
    ctx.restore();

    // Recessed Shark-Nose cell air intakes along the front underside
    const numCells = 42;
    const cellW = w / numCells;
    for (let i = 2; i < numCells - 2; i++) {
      const cx = i * cellW + cellW * 0.1;
      const cw = cellW * 0.8;
      const grad = ctx.createLinearGradient(0, 8, 0, 92);
      grad.addColorStop(0, '#020617');
      grad.addColorStop(0.68, '#090d16');
      grad.addColorStop(1, 'rgba(9,13,22,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(cx, 8, cw, 84);

      ctx.strokeStyle = 'rgba(248, 250, 252, 0.58)';
      ctx.lineWidth = 1.3;
      ctx.strokeRect(cx + 1, 8, cw - 2, 11);
    }
  }

  // Deep 42-cell inflatable pillow shading + rib seam occlusion + trailing mini-ribs
  const cells = 42;
  const cellW = w / cells;
  for (let i = 0; i < cells; i++) {
    const x0 = i * cellW;
    const cellGrad = ctx.createLinearGradient(x0, 0, x0 + cellW, 0);
    cellGrad.addColorStop(0, 'rgba(0,0,0,0.42)');
    cellGrad.addColorStop(0.22, 'rgba(255,255,255,0.06)');
    cellGrad.addColorStop(0.5, 'rgba(255,255,255,0.14)');
    cellGrad.addColorStop(0.78, 'rgba(255,255,255,0.06)');
    cellGrad.addColorStop(1, 'rgba(0,0,0,0.42)');
    ctx.fillStyle = cellGrad;
    ctx.fillRect(x0, 0, cellW, h);

    // Mini-rib pleat shadow at trailing edge
    ctx.strokeStyle = 'rgba(0,0,0,0.34)';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(x0 + cellW * 0.5, h * 0.78);
    ctx.lineTo(x0 + cellW * 0.5, h);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(0, 0, 0, 0.42)';
  ctx.lineWidth = 3.4;
  for (let i = 0; i <= cells; i++) {
    const x = (i / cells) * w;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }

  // Fine Ripstop grid weave (Porcher Skytex 32g)
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 1.4;
  for (let y = 0; y < h; y += 20) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  for (let x = 0; x < w; x += 20) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createTakeoffSignTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const signCanvas = document.createElement('canvas');
  signCanvas.width = 256;
  signCanvas.height = 128;
  const sCtx = signCanvas.getContext('2d')!;
  sCtx.fillStyle = '#0f172a';
  sCtx.fillRect(0, 0, 256, 128);
  sCtx.strokeStyle = '#38bdf8';
  sCtx.lineWidth = 6;
  sCtx.strokeRect(4, 4, 248, 120);
  sCtx.fillStyle = '#f8fafc';
  sCtx.font = 'bold 26px Tahoma';
  sCtx.textAlign = 'center';
  sCtx.fillText('سایت پرواز ویس', 128, 52);
  sCtx.fillStyle = '#fde047';
  sCtx.font = 'bold 20px Tahoma';
  sCtx.fillText('ALT 1675m MSL', 128, 92);

  const tex = new THREE.CanvasTexture(signCanvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export class LiveGpsDisplay {
  public readonly texture: THREE.CanvasTexture;
  private readonly ctx: CanvasRenderingContext2D;
  private lastSignature = '';

  constructor(maxAnisotropy = 4) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 320;
    this.ctx = canvas.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = maxAnisotropy;
    this.update(1675, 0, 0, 196);
  }

  public update(altMSL: number, vario: number, airSpdKmh: number, headingDeg: number): void {
    const vText = (vario >= 0 ? '+' : '') + vario.toFixed(1);
    const sig = `${altMSL}|${vText}|${airSpdKmh}|${headingDeg}`;
    if (sig === this.lastSignature) return;
    this.lastSignature = sig;

    const ctx = this.ctx;
    ctx.fillStyle = '#050e19';
    ctx.fillRect(0, 0, 512, 320);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, 504, 312);

    ctx.fillStyle = '#0284c7';
    ctx.fillRect(8, 8, 496, 48);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 26px monospace';
    ctx.textAlign = 'left';
    ctx.fillText('XC-TRACK • VEYS', 22, 40);
    ctx.textAlign = 'right';
    ctx.fillText(`HDG ${headingDeg}°`, 488, 40);

    // Subtle map crosshairs & thermal grid
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
    ctx.lineWidth = 2;
    ctx.strokeRect(20, 72, 472, 224);
    ctx.beginPath();
    ctx.moveTo(256, 72);
    ctx.lineTo(256, 296);
    ctx.stroke();

    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 22px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('ALT MSL', 30, 106);
    ctx.fillText('VARIO (m/s)', 276, 106);

    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 58px monospace';
    ctx.fillText(`${altMSL}m`, 30, 166);
    ctx.fillStyle = vario >= 0 ? '#22c55e' : '#ef4444';
    ctx.fillText(vText, 276, 166);

    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText('AIRSPEED', 30, 218);
    ctx.fillText('WIND / THERMAL', 276, 218);

    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 48px monospace';
    ctx.fillText(`${airSpdKmh} km/h`, 30, 274);

    // Live vertical climb bar indicator
    const barFrac = Math.max(-1, Math.min(1, vario / 4));
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(276, 240, 200, 32);
    ctx.fillStyle = vario >= 0 ? '#22c55e' : '#ef4444';
    if (barFrac >= 0) {
      ctx.fillRect(376, 244, barFrac * 96, 24);
    } else {
      ctx.fillRect(376 + barFrac * 96, 244, -barFrac * 96, 24);
    }
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(374, 238, 4, 36);

    this.texture.needsUpdate = true;
  }

  public dispose(): void {
    this.texture.dispose();
  }
}

export function createHighwayAsphaltTexture(maxAnisotropy = 8): THREE.CanvasTexture {
  const w = 512;
  const h = 512;
  const cvs = document.createElement('canvas');
  cvs.width = w;
  cvs.height = h;
  const ctx = cvs.getContext('2d')!;

  // Gravel shoulder edges -> dark fresh asphalt carriageway
  ctx.fillStyle = '#6f6552';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#262b33';
  ctx.fillRect(16, 0, w - 32, h);

  let seed = 517;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  for (let i = 0; i < 16000; i++) {
    const px = 16 + rand() * (w - 32);
    const py = rand() * h;
    const v = 30 + Math.round(rand() * 28);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    ctx.fillRect(px, py, 2, 2);
  }

  // Subtle tire wear ruts in all 4 traffic lanes (u ~ 0.17, 0.34, 0.66, 0.83)
  const laneCenters = [w * 0.18, w * 0.34, w * 0.66, w * 0.82];
  for (const cx of laneCenters) {
    const g = ctx.createLinearGradient(cx - 28, 0, cx + 28, 0);
    g.addColorStop(0, 'rgba(15, 18, 24, 0)');
    g.addColorStop(0.3, 'rgba(15, 18, 24, 0.24)');
    g.addColorStop(0.5, 'rgba(15, 18, 24, 0.08)');
    g.addColorStop(0.7, 'rgba(15, 18, 24, 0.24)');
    g.addColorStop(1, 'rgba(15, 18, 24, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(cx - 28, 0, 56, h);
  }

  // Crisp outer solid white shoulder lines
  ctx.fillStyle = 'rgba(248, 250, 252, 0.9)';
  ctx.fillRect(32, 0, 9, h);
  ctx.fillRect(w - 41, 0, 9, h);

  // Central median strip (dark concrete apron + double bright yellow edge lines)
  ctx.fillStyle = '#3f454e';
  ctx.fillRect(w * 0.44, 0, w * 0.12, h);
  ctx.fillStyle = '#facc15';
  ctx.fillRect(w * 0.435, 0, 8, h);
  ctx.fillRect(w * 0.565 - 8, 0, 8, h);

  // Dashed white lane dividers separating fast/slow lanes in both carriageways (2 dashes per 20m tile)
  ctx.fillStyle = 'rgba(248, 250, 252, 0.88)';
  const divLeft = w * 0.265;
  const divRight = w * 0.735;
  for (const dy of [28, 284]) {
    ctx.fillRect(divLeft - 4, dy, 8, 136);
    ctx.fillRect(divRight - 4, dy, 8, 136);
  }

  const tex = new THREE.CanvasTexture(cvs);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createHighwayGantrySignTexture(
  maxAnisotropy = 4,
  variant: 'route' | 'junction' = 'route'
): THREE.CanvasTexture {
  const w = 1024;
  const h = 320;
  const cvs = document.createElement('canvas');
  cvs.width = w;
  cvs.height = h;
  const ctx = cvs.getContext('2d')!;

  // Classic Iranian highway emerald-green overhead sign
  ctx.fillStyle = '#065f46';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 10;
  ctx.strokeRect(14, 14, w - 28, h - 28);

  ctx.fillStyle = '#047857';
  ctx.fillRect(28, 28, w - 56, 76);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (variant === 'junction') {
    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 42px Vazirmatn, Tahoma, sans-serif';
    ctx.fillText('خروجی سایت پرواز ویس و دشت بریموند  ↗', w * 0.5, 68);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 48px Vazirmatn, Tahoma, sans-serif';
    ctx.fillText('کرمانشاه  ⬅     |     ➡  روانسر', w * 0.5, 194);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = 'bold 26px monospace';
    ctx.fillText('KERMANSHAH 40 KM   •   VEYS SITE   •   RAVANSAR 25 KM', w * 0.5, 268);
  } else {
    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 42px Vazirmatn, Tahoma, sans-serif';
    ctx.fillText('بزرگراه کرمانشاه — روانسر', w * 0.5, 68);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 50px Vazirmatn, Tahoma, sans-serif';
    ctx.fillText('⬅  کرمانشاه ۴۰ km     |     روانسر ۲۵ km  ➡', w * 0.5, 194);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = 'bold 26px monospace';
    ctx.fillText('KERMANSHAH 40 KM     |     RAVANSAR 25 KM', w * 0.5, 268);
  }

  const tex = new THREE.CanvasTexture(cvs);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

