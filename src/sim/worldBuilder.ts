import * as THREE from 'three';
import {
  LZ_POS,
  SHRINE_POS,
  TAKEOFF_POS,
  VILLAGE_POS,
  WEATHER_PRESETS,
  WeatherKey,
  WingPaletteKey,
  WORLD_HALF,
  WORLD_SIZE,
} from './constants';
import { ThermalData } from './physics';
import { createParagliderModel, ParagliderModel } from './paragliderModel';
import {
  createHighwayTrafficSchedule,
  getHighwayTangentAndNormal,
  getHighwayZ,
  HIGHWAY_MAX_X,
  HIGHWAY_MIN_X,
  HighwayTrafficState,
  sampleHighwayPose,
} from './highway';
import { getTerrainHeight, getTerrainNormalTuple, ROAD_CONTROL_POINTS, smoothstep } from './terrain';
import {
  createAsphaltTexture,
  createBrickTexture,
  createCanopyTexture,
  createGravelApronTexture,
  createHighwayAsphaltTexture,
  createHighwayGantrySignTexture,
  createLimestoneRockTextures,
  createPilotSuitTextures,
  createTakeoffMatTexture,
  createTakeoffSignTexture,
  createTerrainBumpTexture,
  createTurquoiseTileTexture,
  generateSatelliteTexture,
} from './textures';

export interface HighwayCar extends HighwayTrafficState {
  mesh: THREE.Group;
}

export interface HawkActor {
  mesh: THREE.Mesh;
  cx: number;
  cz: number;
  r: number;
  y: number;
  ang: number;
  speed: number;
}

export interface AIGliderActor {
  model: ParagliderModel;
  cx: number;
  cz: number;
  rx: number;
  rz: number;
  baseY: number;
  phase: number;
  speed: number;
}

export interface WorldHandles {
  skyUniforms: {
    topColor: { value: THREE.Color };
    horizonColor: { value: THREE.Color };
    sunDir: { value: THREE.Vector3 };
    sunColor: { value: THREE.Color };
    uTime: { value: number };
    uCirrusOpacity: { value: number };
  };
  terrainUniforms: {
    uRockWarmth: { value: number };
    uMeadowSat: { value: number };
  };
  mistUniforms: {
    uTime: { value: number };
    uOpacity: { value: number };
    uColor: { value: THREE.Color };
  };
  hemiLight: THREE.HemisphereLight;
  skyDome: THREE.Mesh;
  sunLight: THREE.DirectionalLight;
  windsocks: THREE.Group[];
  anemometerHead: THREE.Group | null;
  highwayCars: HighwayCar[];
  highwayPoints: THREE.Vector3[];
  hawks: HawkActor[];
  aiGliders: AIGliderActor[];
  thermalGroup: THREE.Group;
  missionGroup: THREE.Group;
  checkpointMeshes: THREE.Mesh[];
  moteGeo: THREE.BufferGeometry;
  moteOffsets: THREE.Vector3[];
  rebuildCloudsAndThermals: (
    weatherKey: WeatherKey,
    thermals: ReadonlyArray<ThermalData>,
    showThermals: boolean,
    cloudDensity?: number
  ) => void;
  rebuildMissionGates: (checkpoints: ReadonlyArray<{ x: number; y: number; z: number; r: number }>) => void;
  updateAtmosphere: (simTime: number) => void;
}

function getTerrainNormalVec(x: number, z: number): THREE.Vector3 {
  const [nx, ny, nz] = getTerrainNormalTuple(x, z);
  return new THREE.Vector3(nx, ny, nz);
}

function sampleSwitchbackRoad(steps = 200): THREE.Vector3[] {
  const spline = new THREE.SplineCurve(ROAD_CONTROL_POINTS.map((p) => new THREE.Vector2(p[0], p[1])));
  return spline.getPoints(steps).map((p) => new THREE.Vector3(p.x, getTerrainHeight(p.x, p.y) + 0.42, p.y));
}

function createSculptedCragGeo(radius: number, seed: number): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(radius, 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ang = Math.atan2(z, x);
    // Angular stratified limestone bedding ledges + chiseled ridge facets
    const stepLedge = Math.round((y / (radius || 1)) * 3.5) / 3.5;
    const strata = Math.sin(stepLedge * 5.2 + seed * 1.7 + Math.sin(ang * 2) * 0.55) * 0.19;
    const ridge = (1.0 - Math.abs(Math.cos(ang * 2.5 + seed))) * 0.24;
    const crag = Math.sin(x * 1.65 + z * 1.4 + seed * 3.1) * 0.14;
    const scale = 0.84 + strata + ridge + crag;
    const flatBottom = y < -radius * 0.22 ? 0.68 : 1.0;
    pos.setXYZ(i, x * scale, y * (0.82 + strata * 0.45) * flatBottom, z * scale);
  }
  geo.computeVertexNormals();
  return geo;
}

function createOrganicFoliageGeo(radius: number, seed: number): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(radius, 1);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const puff =
      1.0 +
      Math.sin(x * 1.8 + seed) * 0.18 +
      Math.cos(z * 2.1 - seed * 0.7) * 0.16 +
      Math.sin(y * 2.4) * 0.1;
    pos.setXYZ(i, x * puff, y * (0.88 + (puff - 1) * 0.4), z * puff);
  }
  geo.computeVertexNormals();
  return geo;
}

function createCumulusPuffGeo(radius: number, seed: number): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(radius, 14, 10);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const nx = x / (radius || 1);
    const ny = y / (radius || 1);
    const nz = z / (radius || 1);
    const disp =
      1.0 +
      Math.sin(nx * 3.7 + seed) * 0.14 +
      Math.cos(nz * 4.1 - seed * 1.3) * 0.13 +
      Math.sin((nx + ny) * 5.2) * 0.08;
    const flatBase = ny < -0.15 ? 0.62 : 1.0;
    pos.setXYZ(i, x * disp, y * disp * flatBase, z * disp);
  }
  geo.computeVertexNormals();
  return geo;
}

function createPointedArchGeo(width: number, height: number, depth: number): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  const hw = width * 0.5;
  const springY = height * 0.52;
  // Outer arch surround with recessed inner pointed Persian arch cutout
  s.moveTo(-hw - 0.65, 0);
  s.lineTo(hw + 0.65, 0);
  s.lineTo(hw + 0.65, height + 0.65);
  s.lineTo(-hw - 0.65, height + 0.65);
  s.closePath();

  const hole = new THREE.Path();
  hole.moveTo(-hw, 0);
  hole.lineTo(-hw, springY);
  hole.quadraticCurveTo(-hw * 0.72, height * 0.88, 0, height);
  hole.quadraticCurveTo(hw * 0.72, height * 0.88, hw, springY);
  hole.lineTo(hw, 0);
  hole.closePath();
  s.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.12,
    bevelSegments: 2,
    curveSegments: 12,
  });
  geo.translate(0, 0, -depth * 0.5);
  geo.computeVertexNormals();
  return geo;
}

function createSeljukGunbadGeo(radius: number, height: number): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [];
  const steps = 22;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const y = t * height;
    // Classic Iranian Seljuk ogival bulbous-to-conical cupola curve
    const r =
      t === 1
        ? 0
        : radius * (1 - Math.pow(t, 1.55)) * (1 + Math.sin(t * Math.PI * 0.85) * 0.18);
    pts.push(new THREE.Vector2(Math.max(0, r), y));
  }
  const geo = new THREE.LatheGeometry(pts, 24);
  geo.computeVertexNormals();
  return geo;
}

function createDetailedSUV(colorHex: number): THREE.Group {
  const suv = new THREE.Group();
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: colorHex,
    roughness: 0.24,
    metalness: 0.42,
    clearcoat: 0.78,
    clearcoatRoughness: 0.14,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b1526,
    roughness: 0.06,
    metalness: 0.85,
    clearcoat: 1.0,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.78 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.92 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xdbeafe, metalness: 0.88, roughness: 0.2 });

  // Sculpted side-profile SUV chassis extruded across width for curved hood & roofline
  const profile = new THREE.Shape();
  profile.moveTo(-2.35, 0.34);
  profile.lineTo(2.32, 0.34);
  profile.lineTo(2.38, 0.72);
  profile.lineTo(2.26, 1.08);
  profile.quadraticCurveTo(1.65, 1.18, 1.15, 1.24);
  profile.lineTo(0.68, 1.88);
  profile.quadraticCurveTo(0.54, 1.96, -1.78, 1.94);
  profile.quadraticCurveTo(-2.16, 1.88, -2.28, 1.22);
  profile.lineTo(-2.38, 0.72);
  profile.closePath();

  const chassisGeo = new THREE.ExtrudeGeometry(profile, {
    depth: 1.98,
    bevelEnabled: true,
    bevelThickness: 0.1,
    bevelSize: 0.07,
    bevelSegments: 2,
    curveSegments: 8,
  });
  chassisGeo.center();
  chassisGeo.rotateY(Math.PI / 2);
  chassisGeo.computeVertexNormals();
  const chassis = new THREE.Mesh(chassisGeo, bodyMat);
  chassis.position.y = 1.12;
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  suv.add(chassis);

  // Dark tinted greenhouse glass wrap + sloped windshield
  const glass = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.56, 2.55), glassMat);
  glass.position.set(0, 1.56, -0.34);
  suv.add(glass);

  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.28, 0.26), trimMat);
  frontBumper.position.set(0, 0.48, 2.34);
  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.28, 0.24), trimMat);
  rearBumper.position.set(0, 0.48, -2.32);
  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.28, 0.08), trimMat);
  grille.position.set(0, 0.86, 2.38);
  suv.add(frontBumper, rearBumper, grille);

  // Headlights & red taillights
  const headMat = new THREE.MeshBasicMaterial({ color: 0xfef3c7 });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  [-0.78, 0.78].forEach((lx) => {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, 0.06), headMat);
    hl.position.set(lx, 0.92, 2.38);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.06), tailMat);
    tl.position.set(lx, 1.02, -2.36);
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.13, 0.16), trimMat);
    mirror.position.set(lx * 1.42, 1.32, 0.62);
    suv.add(hl, tl, mirror);
  });

  // Roof rack + strapped expedition paraglider concertina packs
  const rack = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.07, 1.95), trimMat);
  rack.position.set(0, 1.96, -0.35);
  suv.add(rack);
  const packColors = [0xea580c, 0x0284c7];
  [-0.36, 0.36].forEach((px, idx) => {
    const pack = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.24, 1.05, 6, 12),
      new THREE.MeshStandardMaterial({ color: packColors[idx], roughness: 0.72 })
    );
    pack.rotation.x = Math.PI / 2;
    pack.position.set(px, 2.18, -0.38);
    pack.castShadow = true;
    suv.add(pack);
  });

  const wGeo = new THREE.CylinderGeometry(0.43, 0.43, 0.3, 18);
  const rGeo = new THREE.CylinderGeometry(0.26, 0.26, 0.32, 12);
  const archGeo = new THREE.TorusGeometry(0.49, 0.06, 6, 14, Math.PI);
  const wheelOffsets: Array<[number, number, number]> = [
    [-1.02, 0.43, 1.44],
    [1.02, 0.43, 1.44],
    [-1.02, 0.43, -1.46],
    [1.02, 0.43, -1.46],
  ];
  for (const o of wheelOffsets) {
    const t = new THREE.Mesh(wGeo, tireMat);
    t.rotation.z = Math.PI / 2;
    t.position.set(o[0], o[1], o[2]);
    t.castShadow = true;
    const r = new THREE.Mesh(rGeo, rimMat);
    r.rotation.z = Math.PI / 2;
    r.position.set(o[0], o[1], o[2]);
    const arch = new THREE.Mesh(archGeo, trimMat);
    arch.rotation.y = Math.PI / 2;
    arch.position.set(o[0] * 1.01, o[1] + 0.05, o[2]);
    suv.add(t, r, arch);
  }
  return suv;
}

export function buildVeysWorld(scene: THREE.Scene, maxAnisotropy: number): WorldHandles {
  const skyUniforms = {
    topColor: { value: new THREE.Color(0x114780) },
    horizonColor: { value: new THREE.Color(0xc2e2f7) },
    sunDir: { value: new THREE.Vector3(0.4, 0.6, -0.5).normalize() },
    sunColor: { value: new THREE.Color(0xfff5dc) },
    uTime: { value: 0 },
    uCirrusOpacity: { value: 0.34 },
  };

  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: skyUniforms,
    vertexShader: `varying vec3 vWorldDir;
void main() {
  vWorldDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`,
    fragmentShader: `uniform vec3 topColor;
uniform vec3 horizonColor;
uniform vec3 sunDir;
uniform vec3 sunColor;
uniform float uTime;
uniform float uCirrusOpacity;
varying vec3 vWorldDir;

float skyHash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}
float skyNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(skyHash(i), skyHash(i + vec2(1.0, 0.0)), u.x),
    mix(skyHash(i + vec2(0.0, 1.0)), skyHash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}
float cirrusFbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * skyNoise(p);
    p = p * 2.08 + vec2(13.4, -7.1);
    a *= 0.5;
  }
  return v;
}

void main() {
  vec3 d = normalize(vWorldDir);
  float h = clamp(d.y, 0.0, 1.0);
  float rayleighCurve = pow(h, 0.52);
  vec3 col = mix(horizonColor, topColor, rayleighCurve);

  // Directional atmospheric scatter near horizon & Zagros ground bounce below horizon
  vec3 sDir = normalize(sunDir);
  float s = max(dot(d, sDir), 0.0);
  float horizonBand = exp(-abs(d.y) * 10.5);
  float sunHorizonWarmth = pow(max(dot(normalize(vec3(d.x, 0.0, d.z)), normalize(vec3(sDir.x, 0.0, sDir.z))), 0.0), 3.0);
  vec3 warmScatter = mix(horizonColor * 1.06, sunColor * 0.92 + horizonColor * 0.28, sunHorizonWarmth * 0.65);
  col = mix(col, warmScatter, horizonBand * 0.42);
  if (d.y < 0.0) {
    col = mix(col, horizonColor * 0.52, clamp(-d.y * 3.0, 0.0, 1.0));
  }

  // Henyey-Greenstein Mie solar aureole & crisp sun disc
  float mieGlow = pow(s, 5.0) * 0.24 + pow(s, 36.0) * 0.52 + pow(s, 180.0) * 0.45;
  col += sunColor * mieGlow;
  col += sunColor * smoothstep(0.99915, 0.99988, s) * 2.25;

  // High-altitude animated wispy cirrus clouds over Zagros sky
  if (d.y > 0.03) {
    vec2 cloudUv = d.xz / (d.y + 0.16) * 1.35 + vec2(uTime * 0.008, uTime * 0.004);
    float wisp = cirrusFbm(cloudUv * vec2(1.0, 2.2));
    float streak = cirrusFbm(cloudUv * 2.6 + vec2(wisp * 1.4, -uTime * 0.003));
    float cloudMask = smoothstep(0.48, 0.84, wisp * 0.62 + streak * 0.38);
    float fadeHoriz = smoothstep(0.03, 0.24, d.y);
    vec3 cloudCol = mix(vec3(0.96, 0.98, 1.0), sunColor * 1.12, pow(s, 3.0) * 0.65);
    col = mix(col, cloudCol, cloudMask * fadeHoriz * uCirrusOpacity);
  }

  gl_FragColor = vec4(col, 1.0);
}`,
  });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(16500, 40, 24), skyMat);
  scene.add(skyDome);

  const hemiLight = new THREE.HemisphereLight(0xd4ecff, 0x705d44, 0.84);
  scene.add(hemiLight);

  const bounceLight = new THREE.DirectionalLight(0xfde6c4, 0.38);
  bounceLight.position.set(-400, -180, 600);
  scene.add(bounceLight);

  const sunLight = new THREE.DirectionalLight(0xfff5dc, 1.78);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.width = 2048;
  sunLight.shadow.mapSize.height = 2048;
  sunLight.shadow.camera.near = 15;
  sunLight.shadow.camera.far = 3400;
  const dShadow = 650;
  sunLight.shadow.camera.left = -dShadow;
  sunLight.shadow.camera.right = dShadow;
  sunLight.shadow.camera.top = dShadow;
  sunLight.shadow.camera.bottom = -dShadow;
  sunLight.shadow.bias = -0.00045;
  sunLight.shadow.normalBias = 0.025;
  scene.add(sunLight, sunLight.target);

  // Terrain (high-resolution concentric grid with world-space multi-scale Zagros PBR shader)
  const segs = 260;
  const geo = new THREE.BufferGeometry();
  const positions = new Float32Array((segs + 1) * (segs + 1) * 3);
  const colors = new Float32Array((segs + 1) * (segs + 1) * 3);
  const uvs = new Float32Array((segs + 1) * (segs + 1) * 2);
  const indices: number[] = [];
  const mapCoord = (t: number) =>
    (t < 0 ? -1 : 1) * WORLD_HALF * (0.30 * Math.abs(t) + 0.70 * Math.pow(Math.abs(t), 3));

  const cGrass = new THREE.Color(0x3b4d22);
  const cRock = new THREE.Color(0x5c4f41);
  const cValley = new THREE.Color(0x454a28);
  const cAlpine = new THREE.Color(0x9ca8b4);
  const cTmp = new THREE.Color();

  let pIdx = 0;
  let uvIdx = 0;
  for (let iz = 0; iz <= segs; iz++) {
    const z = mapCoord((iz / segs) * 2 - 1);
    for (let ix = 0; ix <= segs; ix++) {
      const x = mapCoord((ix / segs) * 2 - 1);
      const y = getTerrainHeight(x, z);
      positions[pIdx] = x;
      positions[pIdx + 1] = y;
      positions[pIdx + 2] = z;
      uvs[uvIdx] = (x + WORLD_HALF) / WORLD_SIZE;
      uvs[uvIdx + 1] = 1 - (z + WORLD_HALF) / WORLD_SIZE;

      const hDiff =
        Math.abs(getTerrainHeight(x + 8, z) - y) + Math.abs(getTerrainHeight(x, z + 8) - y);
      const slopeFactor = smoothstep(1.8, 5.6, hDiff);
      const valleyFactor = smoothstep(105, 38, y);
      cTmp.copy(cGrass).lerp(cValley, valleyFactor).lerp(cRock, slopeFactor * 0.92);
      if (y > 860) cTmp.lerp(cAlpine, smoothstep(860, 1180, y) * 0.72);
      colors[pIdx] = cTmp.r;
      colors[pIdx + 1] = cTmp.g;
      colors[pIdx + 2] = cTmp.b;
      pIdx += 3;
      uvIdx += 2;
    }
  }
  for (let iz = 0; iz < segs; iz++) {
    for (let ix = 0; ix < segs; ix++) {
      const a = iz * (segs + 1) + ix;
      const b = a + 1;
      const c = a + (segs + 1);
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const terrainUniforms = {
    uRockWarmth: { value: 1.05 },
    uMeadowSat: { value: 1.12 },
  };

  const terrainMat = new THREE.MeshStandardMaterial({
    map: generateSatelliteTexture(maxAnisotropy),
    bumpMap: createTerrainBumpTexture(maxAnisotropy),
    bumpScale: 2.35,
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.0,
    envMapIntensity: 0.18,
  });

  terrainMat.onBeforeCompile = (shader) => {
    shader.uniforms.uRockWarmth = terrainUniforms.uRockWarmth;
    shader.uniforms.uMeadowSat = terrainUniforms.uMeadowSat;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTWorldPos;\nvarying vec3 vTWorldNorm;\n')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvTWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvTWorldNorm = normalize(mat3(modelMatrix) * objectNormal);\n'
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uRockWarmth;
uniform float uMeadowSat;
varying vec3 vTWorldPos;
varying vec3 vTWorldNorm;
float tHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float tNoise(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); vec2 u = f*f*(3.0-2.0*f); return mix(mix(tHash(i), tHash(i+vec2(1.0,0.0)), u.x), mix(tHash(i+vec2(0.0,1.0)), tHash(i+vec2(1.0,1.0)), u.x), u.y); }
float terrainDetailH(vec2 p, float yPos, float rockAmt) {
  float h1 = tNoise(p * 0.24);
  float h2 = tNoise(p * 0.95);
  float h3 = tNoise(p * 3.6);
  float ridge = 1.0 - abs(h2 * 2.0 - 1.0);
  float strata = sin(yPos * 1.15 + h1 * 5.2) * 0.5 + 0.5;
  return mix(h1 * 0.32 + h2 * 0.42 + h3 * 0.26, ridge * 0.45 + strata * 0.35 + h3 * 0.2, rockAmt);
}
`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
float nMacro = tNoise(vTWorldPos.xz * 0.025);
float nField = tNoise(vTWorldPos.xz * 0.11);
float nFine = tNoise(vTWorldPos.xz * 0.82);
float nMicro = tNoise(vTWorldPos.xz * 4.2);
float nUltra = tNoise(vTWorldPos.xz * 15.0);
float strata = sin(vTWorldPos.y * 0.92 + nFine * 5.6 + nMacro * 3.1) * 0.5 + 0.5;
float creviceAO = smoothstep(0.16, 0.86, nFine * 0.55 + strata * 0.45);
float rockMask = smoothstep(0.84, 0.46, vTWorldNorm.y);
vec3 limestoneDark = vec3(0.068, 0.056, 0.044) * uRockWarmth;
vec3 limestoneLight = vec3(0.31, 0.265, 0.205) * uRockWarmth;
vec3 rockCol = mix(limestoneDark, limestoneLight, strata * 0.58 + nMicro * 0.28 + nUltra * 0.14) * (0.62 + 0.38 * creviceAO);

// Crisp world-space dry scrub, green meadow tufts & Bireymond agricultural furrows
float furrow = sin((vTWorldPos.x * 0.22 + vTWorldPos.z * 0.95) * 0.75 + nMacro * 3.5) * 0.5 + 0.5;
float valleyMask = smoothstep(140.0, 48.0, vTWorldPos.y);
float turfVar = (nField * 0.36 + nFine * 0.36 + nMicro * 0.18 + nUltra * 0.10) * 0.62 - 0.28;
vec3 dryGrass = vec3(0.145, 0.118, 0.052);
vec3 greenMeadow = vec3(0.046, 0.105, 0.028);
vec3 gravelScree = vec3(0.165, 0.145, 0.118);
vec3 turfRaw = mix(diffuseColor.rgb * 0.76, mix(dryGrass, greenMeadow, nMacro), 0.58) * (1.0 + turfVar);
float screeScatter = smoothstep(0.62, 0.92, nFine * 0.65 + nMicro * 0.35) * smoothstep(95.0, 260.0, vTWorldPos.y);
turfRaw = mix(turfRaw, gravelScree, screeScatter * 0.52);
turfRaw = mix(turfRaw, turfRaw * (0.80 + 0.24 * furrow), valleyMask * 0.78);
float luma = dot(turfRaw, vec3(0.299, 0.587, 0.114));
vec3 turfTinted = mix(vec3(luma), turfRaw, uMeadowSat);

// Alpine scree & subtle Shahu/Paraw high-ridge snow dusting
float snowMask = smoothstep(880.0, 1170.0, vTWorldPos.y) * smoothstep(0.60, 0.88, vTWorldNorm.y + nFine * 0.18);
vec3 blendedGround = mix(turfTinted, rockCol, rockMask * 0.94);
diffuseColor.rgb = mix(blendedGround, vec3(0.74, 0.80, 0.88), snowMask * 0.74);
`
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
float rockAmtN = smoothstep(0.84, 0.46, vTWorldNorm.y);
float eps = 0.28;
float hC = terrainDetailH(vTWorldPos.xz, vTWorldPos.y, rockAmtN);
float hX = terrainDetailH(vTWorldPos.xz + vec2(eps, 0.0), vTWorldPos.y, rockAmtN);
float hZ = terrainDetailH(vTWorldPos.xz + vec2(0.0, eps), vTWorldPos.y, rockAmtN);
vec3 worldPerturb = normalize(vec3((hC - hX) * (1.15 + rockAmtN * 1.45), 1.0, (hC - hZ) * (1.15 + rockAmtN * 1.45)));
vec3 viewPerturb = normalize((viewMatrix * vec4(worldPerturb, 0.0)).xyz);
normal = normalize(mix(normal, viewPerturb, 0.38 + rockAmtN * 0.28));
`
      );
  };

  const terrainMesh = new THREE.Mesh(geo, terrainMat);
  terrainMesh.receiveShadow = true;
  scene.add(terrainMesh);

  // Low-altitude translucent valley mist layer over Bireymond plain
  const mistUniforms = {
    uTime: { value: 0 },
    uOpacity: { value: 0.12 },
    uColor: { value: new THREE.Color(0xcce2f4) },
  };
  const mistMat = new THREE.ShaderMaterial({
    uniforms: mistUniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: `varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`,
    fragmentShader: `uniform float uTime;
uniform float uOpacity;
uniform vec3 uColor;
varying vec2 vUv;
float mHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float mNoise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); vec2 u = f*f*(3.0-2.0*f);
  return mix(mix(mHash(i), mHash(i+vec2(1.0,0.0)), u.x), mix(mHash(i+vec2(0.0,1.0)), mHash(i+vec2(1.0,1.0)), u.x), u.y);
}
void main() {
  vec2 p = vUv * 8.0 + vec2(uTime * 0.025, uTime * 0.012);
  float n = mNoise(p) * 0.6 + mNoise(p * 2.2 - vec2(uTime * 0.015, 0.0)) * 0.4;
  float edge = smoothstep(0.0, 0.22, vUv.x) * smoothstep(1.0, 0.78, vUv.x) *
               smoothstep(0.0, 0.22, vUv.y) * smoothstep(1.0, 0.78, vUv.y);
  float alpha = smoothstep(0.32, 0.78, n) * edge * uOpacity;
  gl_FragColor = vec4(uColor, alpha);
}`,
  });
  const valleyMistPlane = new THREE.Mesh(new THREE.PlaneGeometry(7600, 4800), mistMat);
  valleyMistPlane.rotation.x = -Math.PI / 2;
  valleyMistPlane.position.set(0, 26, 2350);
  scene.add(valleyMistPlane);

  // Roads & Kermanshah-Ravansar Divided Highway + Busy Multi-Lane Traffic
  const highwayCars: HighwayCar[] = [];
  const highwayPoints: THREE.Vector3[] = [];
  const asphaltTex = createAsphaltTexture(maxAnisotropy);
  const highwayAsphaltTex = createHighwayAsphaltTexture(maxAnisotropy);

  function buildRibbonRoad(
    points: THREE.Vector3[],
    width: number,
    tex: THREE.Texture,
    uvScale: number
  ) {
    const rPos: number[] = [];
    const rUvs: number[] = [];
    const rIndices: number[] = [];
    const up = new THREE.Vector3(0, 1, 0);
    let distAcc = 0;

    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      if (i > 0) distAcc += p.distanceTo(points[i - 1]);
      const prev = points[Math.max(0, i - 1)];
      const next = points[Math.min(points.length - 1, i + 1)];
      const tan = new THREE.Vector3().subVectors(next, prev).normalize();
      const side = new THREE.Vector3().crossVectors(tan, up).normalize().multiplyScalar(width * 0.5);
      rPos.push(p.x - side.x, p.y, p.z - side.z, p.x + side.x, p.y, p.z + side.z);
      rUvs.push(0, distAcc * uvScale, 1, distAcc * uvScale);
      if (i < points.length - 1) {
        const b = i * 2;
        rIndices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
      }
    }
    const rGeo = new THREE.BufferGeometry();
    rGeo.setAttribute('position', new THREE.Float32BufferAttribute(rPos, 3));
    rGeo.setAttribute('uv', new THREE.Float32BufferAttribute(rUvs, 2));
    rGeo.setIndex(rIndices);
    rGeo.computeVertexNormals();
    const rMat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.84,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    });
    const rMesh = new THREE.Mesh(rGeo, rMat);
    rMesh.receiveShadow = true;
    scene.add(rMesh);
  }

  const veysRoadPts = sampleSwitchbackRoad(200);
  buildRibbonRoad(veysRoadPts, 8.8, asphaltTex, 0.04);

  const postGeo = new THREE.BoxGeometry(0.22, 0.9, 0.22);
  const postMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.5, roughness: 0.4 });
  const posts = new THREE.InstancedMesh(postGeo, postMat, 90);
  const dummy = new THREE.Object3D();
  let postIdx = 0;
  for (let i = 10; i < veysRoadPts.length - 5 && postIdx < 90; i += 2) {
    const p = veysRoadPts[i];
    const n = veysRoadPts[i + 1];
    const tan = new THREE.Vector3().subVectors(n, p).normalize();
    const side = new THREE.Vector3().crossVectors(tan, new THREE.Vector3(0, 1, 0)).normalize();
    dummy.position.set(p.x + side.x * 4.5, p.y + 0.35, p.z + side.z * 4.5);
    dummy.rotation.y = Math.atan2(tan.x, tan.z);
    dummy.updateMatrix();
    posts.setMatrixAt(postIdx++, dummy.matrix);
  }
  posts.count = postIdx;
  posts.instanceMatrix.needsUpdate = true;
  posts.computeBoundingSphere();
  scene.add(posts);

  // Kermanshah-Ravansar 4-Lane Divided Expressway (8.4km traffic loop + 10.8km terrain ribbon)
  for (let x = -5400; x <= 5400; x += 90) {
    const z = getHighwayZ(x);
    highwayPoints.push(new THREE.Vector3(x, getTerrainHeight(x, z) + 0.68, z));
  }
  buildRibbonRoad(highwayPoints, 28, highwayAsphaltTex, 0.05);

  // Veys Turnoff Junction Apron & Deceleration Flare at (-450, 2108)
  const juncX = -450;
  const juncZ = getHighwayZ(juncX);
  const { tangentX: jTanX, tangentZ: jTanZ, normalX: jNormX, normalZ: jNormZ } =
    getHighwayTangentAndNormal(juncX);
  const juncYaw = Math.atan2(jTanX, jTanZ);
  const juncApronGeo = new THREE.PlaneGeometry(18, 36);
  juncApronGeo.rotateX(-Math.PI / 2);
  const juncApron = new THREE.Mesh(
    juncApronGeo,
    new THREE.MeshStandardMaterial({
      color: 0x262b33,
      roughness: 0.86,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    })
  );
  juncApron.rotation.y = juncYaw;
  juncApron.position.set(
    juncX - jNormX * 15,
    getTerrainHeight(juncX, juncZ) + 0.62,
    juncZ - jNormZ * 15
  );
  juncApron.receiveShadow = true;
  scene.add(juncApron);

  // Concrete New Jersey Median Barrier along the center of Kermanshah-Ravansar Expressway
  const barrierPositions: number[] = [];
  const barrierNormals: number[] = [];
  const barrierIndices: number[] = [];
  for (let i = 0; i < highwayPoints.length; i++) {
    const p = highwayPoints[i];
    const { normalX, normalZ } = getHighwayTangentAndNormal(p.x);
    const hw = 0.58;
    const hTop = 1.05;
    barrierPositions.push(
      p.x - normalX * hw, p.y, p.z - normalZ * hw,
      p.x - normalX * 0.24, p.y + hTop, p.z - normalZ * 0.24,
      p.x + normalX * 0.24, p.y + hTop, p.z + normalZ * 0.24,
      p.x + normalX * hw, p.y, p.z + normalZ * hw
    );
    barrierNormals.push(
      -normalX, 0.35, -normalZ,
      0, 1, 0,
      0, 1, 0,
      normalX, 0.35, normalZ
    );
    if (i < highwayPoints.length - 1) {
      const b = i * 4;
      const nb = (i + 1) * 4;
      for (let s = 0; s < 3; s++) {
        barrierIndices.push(b + s, nb + s, b + s + 1, b + s + 1, nb + s, nb + s + 1);
      }
    }
  }
  const barrierGeo = new THREE.BufferGeometry();
  barrierGeo.setAttribute('position', new THREE.Float32BufferAttribute(barrierPositions, 3));
  barrierGeo.setAttribute('normal', new THREE.Float32BufferAttribute(barrierNormals, 3));
  barrierGeo.setIndex(barrierIndices);
  const barrierMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.85 });
  const barrierMesh = new THREE.Mesh(barrierGeo, barrierMat);
  barrierMesh.castShadow = true;
  barrierMesh.receiveShadow = true;
  scene.add(barrierMesh);

  // Twin-Arm Median Streetlight Poles along central Bireymond stretch
  const lightPoleCount = 44;
  const lightPoleMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.72, roughness: 0.35 });
  const lightGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.9,
    roughness: 0.25,
  });
  const poleInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.11, 0.16, 10.5, 6), lightPoleMat, lightPoleCount);
  const armInst = new THREE.InstancedMesh(new THREE.BoxGeometry(5.6, 0.14, 0.16), lightPoleMat, lightPoleCount);
  const lampInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.75, 0.22, 0.42), lightGlowMat, lightPoleCount * 2);

  for (let i = 0; i < lightPoleCount; i++) {
    const lx = -2800 + i * 130;
    const lz = getHighwayZ(lx);
    const ly = getTerrainHeight(lx, lz) + 0.52;
    const { tangentX, tangentZ, normalX, normalZ } = getHighwayTangentAndNormal(lx);
    const yaw = Math.atan2(tangentX, tangentZ);

    dummy.position.set(lx, ly + 5.25, lz);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    poleInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(lx, ly + 10.3, lz);
    dummy.rotation.set(0, yaw - Math.PI / 2, 0);
    dummy.updateMatrix();
    armInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(lx + normalX * 2.55, ly + 10.22, lz + normalZ * 2.55);
    dummy.rotation.set(0, yaw, 0);
    dummy.updateMatrix();
    lampInst.setMatrixAt(i * 2, dummy.matrix);

    dummy.position.set(lx - normalX * 2.55, ly + 10.22, lz - normalZ * 2.55);
    dummy.updateMatrix();
    lampInst.setMatrixAt(i * 2 + 1, dummy.matrix);
  }
  poleInst.computeBoundingSphere();
  armInst.computeBoundingSphere();
  lampInst.computeBoundingSphere();
  scene.add(poleInst, armInst, lampInst);

  // Two Iranian Emerald-Green Overhead Highway Gantry Signs ("کرمانشاه <-> روانسر")
  const gantrySteelMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.72, roughness: 0.35 });
  const buildHighwayGantry = (gx: number, variant: 'route' | 'junction') => {
    const gz = getHighwayZ(gx);
    const gy = getTerrainHeight(gx, gz) + 0.52;
    const { tangentX, tangentZ } = getHighwayTangentAndNormal(gx);
    const gantry = new THREE.Group();
    gantry.position.set(gx, gy, gz);
    gantry.rotation.y = Math.atan2(tangentX, tangentZ) - Math.PI / 2;

    const legGeo = new THREE.CylinderGeometry(0.24, 0.32, 9.6, 8);
    for (const sideZ of [-14.2, 14.2]) {
      const leg = new THREE.Mesh(legGeo, gantrySteelMat);
      leg.position.set(0, 4.8, sideZ);
      leg.castShadow = true;
      gantry.add(leg);
    }
    const truss = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.9, 29.2), gantrySteelMat);
    truss.position.set(0, 9.2, 0);
    truss.castShadow = true;
    gantry.add(truss);

    const signTex = createHighwayGantrySignTexture(maxAnisotropy, variant);
    const signMat = new THREE.MeshStandardMaterial({
      map: signTex,
      roughness: 0.38,
      metalness: 0.05,
    });
    const signBoard = new THREE.Mesh(new THREE.BoxGeometry(0.35, 3.6, 13.5), [
      signMat,
      signMat,
      gantrySteelMat,
      gantrySteelMat,
      gantrySteelMat,
      gantrySteelMat,
    ]);
    signBoard.position.set(0, 9.1, 0);
    gantry.add(signBoard);
    scene.add(gantry);
  };
  buildHighwayGantry(-465, 'junction');
  buildHighwayGantry(-75, 'route');
  buildHighwayGantry(480, 'route');

  // Shared Geometries & Materials for 64 Multi-Part Vehicles (Cars, SUVs, Pickups, Trucks, Buses)
  const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.32, 10);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.9 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.12, metalness: 0.45 });
  const bumperMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfef9c3,
    emissiveIntensity: 1.5,
  });
  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 1.4,
  });
  const carShadowGeo = new THREE.PlaneGeometry(3.2, 6.2);
  carShadowGeo.rotateX(-Math.PI / 2);
  const carShadowMat = new THREE.MeshBasicMaterial({
    color: 0x000000,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });

  const sedanGeo = new THREE.BoxGeometry(2.05, 0.86, 4.75);
  const sedanCabGeo = new THREE.BoxGeometry(1.78, 0.66, 2.35);
  const suvGeo = new THREE.BoxGeometry(2.18, 1.04, 5.15);
  const suvCabGeo = new THREE.BoxGeometry(1.94, 0.78, 3.05);
  const pickupCabGeo = new THREE.BoxGeometry(2.08, 1.38, 2.15);
  const pickupBedGeo = new THREE.BoxGeometry(2.12, 0.84, 2.75);
  const truckCabGeo = new THREE.BoxGeometry(2.55, 2.5, 2.7);
  const truckTrailerGeo = new THREE.BoxGeometry(2.72, 2.95, 9.6);
  const busBodyGeo = new THREE.BoxGeometry(2.68, 2.75, 11.8);
  const busGlassGeo = new THREE.BoxGeometry(2.72, 0.96, 10.6);
  const lampGeo = new THREE.BoxGeometry(0.42, 0.24, 0.14);

  const sedanPalette = [0xf8fafc, 0x94a3b8, 0xfbbf24, 0xdc2626, 0x1e293b, 0x2563eb, 0x475569];
  const suvPalette = [0xf8fafc, 0x1e293b, 0x64748b, 0x7c2d12, 0x334155];
  const truckPalette = [0xf8fafc, 0xe2e8f0, 0x0284c7, 0xdc2626, 0xca8a04];
  const busPalette = [0x0ea5e9, 0xf8fafc, 0x1d4ed8, 0xd97706];

  const paintMats = new Map<number, THREE.MeshStandardMaterial>();
  const getPaintMat = (hex: number, roughness = 0.28) => {
    let m = paintMats.get(hex);
    if (!m) {
      m = new THREE.MeshStandardMaterial({ color: hex, roughness, metalness: 0.22 });
      paintMats.set(hex, m);
    }
    return m;
  };

  const trafficSchedule = createHighwayTrafficSchedule(22);
  trafficSchedule.forEach((sched, idx) => {
    const g = new THREE.Group();
    const shadow = new THREE.Mesh(carShadowGeo, carShadowMat);
    shadow.position.y = 0.04;

    const addWheels = (zOffsets: number[], xOff: number) => {
      for (const wz of zOffsets) {
        for (const wx of [-xOff, xOff]) {
          const w = new THREE.Mesh(wheelGeo, wheelMat);
          w.position.set(wx, 0.42, wz);
          g.add(w);
        }
      }
    };
    const addLights = (frontZ: number, rearZ: number, xOff: number, yPos: number) => {
      for (const lx of [-xOff, xOff]) {
        const hl = new THREE.Mesh(lampGeo, headlightMat);
        hl.position.set(lx, yPos, frontZ);
        const tl = new THREE.Mesh(lampGeo, taillightMat);
        tl.position.set(lx, yPos, rearZ);
        g.add(hl, tl);
      }
    };

    if (sched.kind === 'truck') {
      const cabMat = getPaintMat(truckPalette[idx % truckPalette.length], 0.35);
      const trailerMat = getPaintMat(idx % 3 === 0 ? 0xcbd5e1 : 0xf1f5f9, 0.6);
      const cab = new THREE.Mesh(truckCabGeo, cabMat);
      cab.position.set(0, 1.85, 4.6);
      cab.castShadow = true;
      const windshield = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.9, 0.14), glassMat);
      windshield.position.set(0, 2.2, 5.95);
      const trailer = new THREE.Mesh(truckTrailerGeo, trailerMat);
      trailer.position.set(0, 2.2, -1.75);
      trailer.castShadow = true;
      shadow.scale.set(1.15, 1, 2.15);
      g.add(shadow, cab, windshield, trailer);
      addWheels([4.5, 0.4, -4.8], 1.25);
      addLights(6.0, -6.58, 0.95, 0.92);
    } else if (sched.kind === 'bus') {
      const busMat = getPaintMat(busPalette[idx % busPalette.length], 0.28);
      const body = new THREE.Mesh(busBodyGeo, busMat);
      body.position.set(0, 1.88, 0);
      body.castShadow = true;
      const windows = new THREE.Mesh(busGlassGeo, glassMat);
      windows.position.set(0, 2.28, 0.2);
      shadow.scale.set(1.1, 1, 2.05);
      g.add(shadow, body, windows);
      addWheels([3.9, -3.7], 1.24);
      addLights(5.94, -5.94, 0.95, 0.95);
    } else if (sched.kind === 'pickup') {
      const isNissanBlue = idx % 2 === 0;
      const bodyMat = getPaintMat(isNissanBlue ? 0x1d4ed8 : 0xf8fafc, 0.34);
      const cab = new THREE.Mesh(pickupCabGeo, bodyMat);
      cab.position.set(0, 1.18, 0.95);
      cab.castShadow = true;
      const bed = new THREE.Mesh(pickupBedGeo, bodyMat);
      bed.position.set(0, 0.92, -1.45);
      bed.castShadow = true;
      const glass = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.58, 1.45), glassMat);
      glass.position.set(0, 1.48, 0.98);
      shadow.scale.set(0.95, 1, 0.9);
      g.add(shadow, cab, bed, glass);
      addWheels([1.52, -1.55], 0.98);
      addLights(2.06, -2.84, 0.72, 0.86);
    } else if (sched.kind === 'suv') {
      const bodyMat = getPaintMat(suvPalette[idx % suvPalette.length], 0.25);
      const body = new THREE.Mesh(suvGeo, bodyMat);
      body.position.set(0, 0.98, 0);
      body.castShadow = true;
      const cab = new THREE.Mesh(suvCabGeo, glassMat);
      cab.position.set(0, 1.76, -0.35);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.14, 2.8), bodyMat);
      roof.position.set(0, 2.18, -0.35);
      g.add(shadow, body, cab, roof);
      addWheels([1.62, -1.62], 1.02);
      addLights(2.6, -2.6, 0.76, 0.96);
    } else {
      const bodyMat = getPaintMat(sedanPalette[idx % sedanPalette.length], 0.26);
      const body = new THREE.Mesh(sedanGeo, bodyMat);
      body.position.set(0, 0.86, 0);
      body.castShadow = true;
      const cab = new THREE.Mesh(sedanCabGeo, glassMat);
      cab.position.set(0, 1.54, -0.2);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.1, 1.85), bodyMat);
      roof.position.set(0, 1.88, -0.25);
      const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.24, 4.86), bumperMat);
      bumper.position.set(0, 0.52, 0);
      g.add(shadow, body, cab, roof, bumper);
      addWheels([1.45, -1.45], 0.96);
      addLights(2.42, -2.42, 0.72, 0.82);
    }

    const pose = sampleHighwayPose(sched.t, sched.dir, sched.laneOffset);
    g.position.set(pose.x, getTerrainHeight(pose.x, pose.z) + 0.7, pose.z);
    g.rotation.y = pose.yaw;
    scene.add(g);
    highwayCars.push({
      ...sched,
      mesh: g,
    });
  });
  void HIGHWAY_MIN_X;
  void HIGHWAY_MAX_X;

  // Landmarks
  const windsocks: THREE.Group[] = [];
  function createWindsock(x: number, z: number, scale = 1.0) {
    const y = getTerrainHeight(x, z);
    const group = new THREE.Group();
    group.position.set(x, y, z);
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08 * scale, 0.13 * scale, 5.8 * scale, 8),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.6 })
    );
    pole.position.y = 2.9 * scale;
    pole.castShadow = true;
    group.add(pole);

    const sockPivot = new THREE.Group();
    sockPivot.position.y = 5.6 * scale;
    group.add(sockPivot);
    const ringColors = [0xf97316, 0xffffff, 0xf97316, 0xffffff, 0xf97316];
    for (let i = 0; i < 5; i++) {
      const seg = new THREE.Mesh(
        new THREE.CylinderGeometry(
          (0.36 - i * 0.05) * scale,
          (0.42 - i * 0.05) * scale,
          0.56 * scale,
          12,
          1,
          true
        ),
        new THREE.MeshStandardMaterial({ color: ringColors[i], side: THREE.DoubleSide, roughness: 0.55 })
      );
      seg.rotation.x = Math.PI / 2;
      seg.position.z = (0.35 + i * 0.55) * scale;
      sockPivot.add(seg);
    }
    scene.add(group);
    windsocks.push(sockPivot);
  }

  const brickTex = createBrickTexture(maxAnisotropy);
  const turquoiseTex = createTurquoiseTileTexture(maxAnisotropy);
  const rockTex = createLimestoneRockTextures(maxAnisotropy, 4, 4);
  const suitTex = createPilotSuitTextures(maxAnisotropy, 4, 4);

  const brickMat = new THREE.MeshStandardMaterial({ map: brickTex, roughness: 0.86 });
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0xa8a29e,
    map: rockTex.map ?? null,
    normalMap: rockTex.normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: rockTex.roughnessMap,
    roughness: 0.9,
  });
  const archDarkMat = new THREE.MeshStandardMaterial({ color: 0x2a1b12, roughness: 0.9 });
  const domeMat = new THREE.MeshStandardMaterial({ map: brickTex, color: 0xd9ad74, roughness: 0.68 });
  const tileDomeMat = new THREE.MeshPhysicalMaterial({
    map: turquoiseTex,
    roughness: 0.18,
    metalness: 0.12,
    clearcoat: 0.82,
    clearcoatRoughness: 0.12,
  });

  // Authentic Seljuk Veys Nazr Shrine (آرامگاه تاریخی ویس نازار)
  const sy = getTerrainHeight(SHRINE_POS.x, SHRINE_POS.z);
  const shrine = new THREE.Group();
  shrine.position.set(SHRINE_POS.x, sy, SHRINE_POS.z);

  const terrace = new THREE.Mesh(new THREE.BoxGeometry(66, 5.2, 56), stoneMat);
  terrace.position.y = 2.0;
  terrace.receiveShadow = true;
  terrace.castShadow = true;
  shrine.add(terrace);

  // Carved stone cornice molding around terrace rim
  const terraceRim = new THREE.Mesh(new THREE.BoxGeometry(67.4, 0.7, 57.4), stoneMat);
  terraceRim.position.y = 4.4;
  shrine.add(terraceRim);

  for (let st = 0; st < 8; st++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.65, 10), stoneMat);
    step.position.set(-33 - st * 1.15, 4.0 - st * 0.52, 6);
    step.receiveShadow = true;
    shrine.add(step);
  }

  // Chamfered Seljuk brick chamber with corner buttress pilasters
  const chamber = new THREE.Mesh(new THREE.BoxGeometry(15.5, 11.0, 15.5), brickMat);
  chamber.position.set(0, 9.8, 0);
  chamber.castShadow = true;
  chamber.receiveShadow = true;
  shrine.add(chamber);

  [-7.75, 7.75].forEach((px) => {
    [-7.75, 7.75].forEach((pz) => {
      const pilaster = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.7, 11.2, 10), brickMat);
      pilaster.position.set(px, 9.8, pz);
      pilaster.castShadow = true;
      shrine.add(pilaster);
    });
  });

  const iwanFrameGeo = createPointedArchGeo(5.0, 7.6, 1.15);
  const iwanOffsets: Array<[number, number, number]> = [
    [0, 7.9, 0],
    [0, -7.9, Math.PI],
    [7.9, 0, Math.PI / 2],
    [-7.9, 0, -Math.PI / 2],
  ];
  for (const o of iwanOffsets) {
    const archFrame = new THREE.Mesh(iwanFrameGeo, brickMat);
    archFrame.position.set(o[0], 4.6, o[1]);
    archFrame.rotation.y = o[2];
    archFrame.castShadow = true;
    const recess = new THREE.Mesh(new THREE.BoxGeometry(4.8, 7.2, 0.5), archDarkMat);
    recess.position.set(o[0] * 0.96, 8.2, o[1] * 0.96);
    recess.rotation.y = o[2];
    shrine.add(archFrame, recess);
  }

  // 16-sided ornamental Seljuk drum + decorative turquoise tile frieze collar
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(5.9, 6.4, 3.8, 16), brickMat);
  drum.position.set(0, 17.0, 0);
  drum.castShadow = true;
  shrine.add(drum);

  const friezeBand = new THREE.Mesh(new THREE.CylinderGeometry(6.15, 6.15, 0.85, 16), tileDomeMat);
  friezeBand.position.set(0, 18.6, 0);
  shrine.add(friezeBand);

  // Authentic Seljuk ogival/conical Gunbad dome
  const dome = new THREE.Mesh(createSeljukGunbadGeo(5.85, 9.2), domeMat);
  dome.position.set(0, 18.9, 0);
  dome.castShadow = true;
  shrine.add(dome);

  const spire = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.28, 3.0, 10),
    new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.84, roughness: 0.2 })
  );
  spire.position.set(0, 29.2, 0);
  shrine.add(spire);

  // Adjacent Mosque with Pointed Arcade & Glazed Turquoise Tile Dome
  const mosque = new THREE.Mesh(
    new THREE.BoxGeometry(25, 8.6, 17),
    new THREE.MeshStandardMaterial({ color: 0xe6dac6, roughness: 0.84 })
  );
  mosque.position.set(21, 8.6, -2);
  mosque.castShadow = true;
  mosque.receiveShadow = true;
  shrine.add(mosque);

  const smallDome = new THREE.Mesh(createSeljukGunbadGeo(3.6, 4.8), tileDomeMat);
  smallDome.position.set(21, 12.9, -2);
  smallDome.castShadow = true;
  shrine.add(smallDome);

  const porchArchGeo = createPointedArchGeo(3.4, 5.2, 0.7);
  for (let p = 0; p < 5; p++) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 6.2, 12), stoneMat);
    col.position.set(10 + p * 5, 7.3, 7.6);
    col.castShadow = true;
    shrine.add(col);
    if (p < 4) {
      const arch = new THREE.Mesh(porchArchGeo, stoneMat);
      arch.position.set(12.5 + p * 5, 4.6, 7.6);
      shrine.add(arch);
    }
  }

  // Perimeter shrine boundary walls & entrance stone pillars
  const wallE = new THREE.Mesh(new THREE.BoxGeometry(1.0, 2.1, 56), stoneMat);
  wallE.position.set(32.5, 5.2, 0);
  const wallN = new THREE.Mesh(new THREE.BoxGeometry(66, 2.1, 1.0), stoneMat);
  wallN.position.set(0, 5.2, -27.5);
  const parapet = new THREE.Mesh(new THREE.BoxGeometry(66, 1.6, 1.0), stoneMat);
  parapet.position.set(0, 5.2, 27.5);
  parapet.castShadow = true;
  shrine.add(wallE, wallN, parapet);

  // Extended hillside pilgrim steps descending west toward road
  for (let st = 8; st < 20; st++) {
    const wx = SHRINE_POS.x - 33 - st * 1.15;
    const wz = SHRINE_POS.z + 6;
    const wy = getTerrainHeight(wx, wz);
    const step = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.75, 8.6), stoneMat);
    step.position.set(-33 - st * 1.15, wy - sy + 0.18, 6);
    step.receiveShadow = true;
    shrine.add(step);
  }

  for (let g = 0; g < 16; g++) {
    const hs = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.35, 0.34), stoneMat);
    hs.position.set(-24 + (g % 8) * 3.4, 5.0, 16 + Math.floor(g / 8) * 4.5);
    shrine.add(hs);
  }

  // Sculpted Zagros Cypress trees around Shrine
  const cypPts = [
    new THREE.Vector2(0.0, 0),
    new THREE.Vector2(1.9, 1.4),
    new THREE.Vector2(2.1, 4.2),
    new THREE.Vector2(1.5, 8.2),
    new THREE.Vector2(0.65, 11.4),
    new THREE.Vector2(0.0, 13.0),
  ];
  const cypGeo = new THREE.LatheGeometry(cypPts, 14);
  cypGeo.computeVertexNormals();
  const cypMat = new THREE.MeshStandardMaterial({ color: 0x1b3c1f, roughness: 0.9 });
  [
    [-23, -17],
    [35, 11],
    [-21, 19],
    [34, -15],
    [-29, -3],
    [36, -3],
  ].forEach((cp, idx) => {
    const cyp = new THREE.Mesh(cypGeo, cypMat);
    cyp.position.set(cp[0], 4.2, cp[1]);
    cyp.scale.setScalar(0.85 + (idx % 2) * 0.25);
    cyp.castShadow = true;
    shrine.add(cyp);
  });
  scene.add(shrine);

  // Compacted Zagros gravel parking turnout + stone curb behind Takeoff under expedition SUVs
  const gravelMat = new THREE.MeshStandardMaterial({
    map: createGravelApronTexture(maxAnisotropy),
    roughness: 0.94,
  });
  const padTurnoutX = -11;
  const padTurnoutZ = -43;
  const turnoutN = getTerrainNormalVec(padTurnoutX, padTurnoutZ);
  const turnoutGroup = new THREE.Group();
  turnoutGroup.position.set(padTurnoutX, getTerrainHeight(padTurnoutX, padTurnoutZ) + 0.06, padTurnoutZ);
  turnoutGroup.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), turnoutN);
  const gravelPad = new THREE.Mesh(new THREE.BoxGeometry(36, 2.8, 16), gravelMat);
  gravelPad.position.set(0, -1.32, 0);
  gravelPad.receiveShadow = true;
  turnoutGroup.add(gravelPad);
  const curbFront = new THREE.Mesh(new THREE.BoxGeometry(36.4, 1.65, 0.72), stoneMat);
  curbFront.position.set(0, -0.52, 8.15);
  curbFront.castShadow = true;
  curbFront.receiveShadow = true;
  turnoutGroup.add(curbFront);
  scene.add(turnoutGroup);

  // Parked pilot 4x4 expedition SUVs behind Takeoff
  const suvColors = [0xf8fafc, 0x334155, 0xb91c1c];
  for (let i = 0; i < 3; i++) {
    const sx = -24 + i * 13;
    const sz = -45 + (i % 2) * 4.5;
    const suv = createDetailedSUV(suvColors[i]);
    suv.position.set(sx, getTerrainHeight(sx, sz) + 0.16, sz);
    suv.rotation.y = 0.25 + i * 0.35;
    scene.add(suv);
  }

  // Terraced Bishkeh Kuh Launch Deck + Deep Dry-Stone Retaining Wall + Turf Mat
  const cX = TAKEOFF_POS.x - 1.5;
  const cZ = TAKEOFF_POS.z + 5;
  const cY = getTerrainHeight(cX, cZ);
  const nTakeoff = getTerrainNormalVec(cX, cZ);

  const launchPadDeck = new THREE.Group();
  launchPadDeck.position.set(cX, cY, cZ);
  launchPadDeck.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), nTakeoff);

  const stoneRetainer = new THREE.Mesh(new THREE.BoxGeometry(18.2, 1.35, 24.2), stoneMat);
  stoneRetainer.position.set(0, -0.62, 0);
  stoneRetainer.receiveShadow = true;
  stoneRetainer.castShadow = true;
  launchPadDeck.add(stoneRetainer);

  const stoneBorder = new THREE.Mesh(new THREE.BoxGeometry(18.5, 0.26, 24.5), stoneMat);
  stoneBorder.position.set(0, -0.02, 0);
  launchPadDeck.add(stoneBorder);

  const carpet = new THREE.Mesh(
    new THREE.BoxGeometry(16.2, 0.1, 22.2),
    new THREE.MeshStandardMaterial({
      map: createTakeoffMatTexture(maxAnisotropy),
      roughness: 0.9,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  carpet.position.set(0, 0.07, 0);
  carpet.receiveShadow = true;
  launchPadDeck.add(carpet);
  scene.add(launchPadDeck);

  // Wooden pilot briefing bench + club shade pergola on upper-left side of takeoff
  const benchX = TAKEOFF_POS.x - 13.5;
  const benchZ = TAKEOFF_POS.z - 12.5;
  const benchY = getTerrainHeight(benchX, benchZ);
  const bench = new THREE.Group();
  bench.position.set(benchX, benchY, benchZ);
  bench.rotation.y = 0.35;
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x6f4a2d, roughness: 0.86 });
  const benchPlank = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.14, 0.72), woodMat);
  benchPlank.position.y = 0.56;
  benchPlank.castShadow = true;
  bench.add(benchPlank);
  [-1.2, 1.2].forEach((bx) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.56, 0.62), stoneMat);
    leg.position.set(bx, 0.28, 0);
    leg.castShadow = true;
    bench.add(leg);
  });
  [
    [-1.7, -0.75],
    [1.7, -0.75],
    [-1.7, 0.75],
    [1.7, 0.75],
  ].forEach(([px, pz]) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 2.75, 8), woodMat);
    post.position.set(px, 1.35, pz);
    post.castShadow = true;
    bench.add(post);
  });
  const shelterRoof = new THREE.Mesh(
    new THREE.BoxGeometry(4.1, 0.12, 2.2),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.68, metalness: 0.25 })
  );
  shelterRoof.position.set(0, 2.76, 0);
  shelterRoof.rotation.x = 0.12;
  shelterRoof.castShadow = true;
  bench.add(shelterRoof);
  scene.add(bench);

  // Safety border cones along takeoff edges
  const coneMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.55 });
  for (let side = -1; side <= 1; side += 2) {
    for (let row = -1; row <= 1; row++) {
      const mx = cX + side * 8.6;
      const mz = cZ + row * 8.4;
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.6, 12), coneMat);
      cone.position.set(mx, getTerrainHeight(mx, mz) + 0.3, mz);
      cone.castShadow = true;
      scene.add(cone);
    }
  }

  // Spread-out 3D curved multi-cell rigged spare paraglider wing beside takeoff
  const spareX = TAKEOFF_POS.x + 12.8;
  const spareZ = TAKEOFF_POS.z + 4.8;
  const spareY = getTerrainHeight(spareX, spareZ);
  const spareNormal = getTerrainNormalVec(spareX, spareZ);
  const spareGroup = new THREE.Group();
  spareGroup.position.set(spareX, spareY + 0.16, spareZ);
  spareGroup.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), spareNormal);
  spareGroup.rotateY(-0.35);
  const spareGeo = new THREE.PlaneGeometry(5.8, 2.45, 28, 8);
  const spPos = spareGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < spPos.count; i++) {
    const sx = spPos.getX(i);
    const sy = spPos.getY(i);
    const u = sx / 2.9;
    const v = (sy + 1.225) / 2.45;
    const cellRipple = Math.sin(u * Math.PI * 22) * 0.048 * Math.sin(v * Math.PI);
    const chordSweep = u * u * 0.36;
    const leadingCurl = v > 0.78 ? (v - 0.78) * 0.24 : 0;
    spPos.setY(i, sy + chordSweep);
    spPos.setZ(i, (1 - u * u * 0.7) * 0.14 + cellRipple + leadingCurl);
  }
  spareGeo.computeVertexNormals();
  const spareArc = new THREE.Mesh(
    spareGeo,
    new THREE.MeshPhysicalMaterial({
      map: createCanopyTexture('zagros', false, maxAnisotropy),
      roughness: 0.44,
      sheen: 0.18,
      side: THREE.DoubleSide,
    })
  );
  spareArc.rotation.x = -Math.PI / 2;
  spareArc.castShadow = true;
  spareGroup.add(spareArc);

  const spareHarness = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.24, 0.56, 6, 12),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.75 })
  );
  spareHarness.rotation.z = Math.PI / 2;
  spareHarness.position.set(0.2, 0.16, 1.55);
  spareHarness.castShadow = true;
  spareGroup.add(spareHarness);
  scene.add(spareGroup);

  // Articulated fellow takeoff pilots ("اطرافیان") with technical flight jackets, packs & visors
  function createTakeoffSpectator(
    sx: number,
    sz: number,
    yaw: number,
    jacketHex: number,
    helmetHex: number,
    holdingRadio: boolean
  ) {
    const sy = getTerrainHeight(sx, sz);
    const pGroup = new THREE.Group();
    pGroup.position.set(sx, sy, sz);
    pGroup.rotation.y = yaw;

    const pJacket = new THREE.MeshStandardMaterial({
      color: jacketHex,
      roughness: 0.56,
      normalMap: suitTex.normalMap,
      normalScale: new THREE.Vector2(0.5, 0.5),
    });
    const pPants = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.78,
      normalMap: suitTex.normalMap,
    });
    const pBoot = new THREE.MeshStandardMaterial({ color: 0x292524, roughness: 0.85 });
    const pHelmet = new THREE.MeshPhysicalMaterial({
      color: helmetHex,
      roughness: 0.18,
      metalness: 0.35,
      clearcoat: 1.0,
    });
    const pVisor = new THREE.MeshPhysicalMaterial({
      color: 0x082f49,
      metalness: 0.9,
      roughness: 0.06,
      clearcoat: 1.0,
    });

    [-0.12, 0.12].forEach((lx) => {
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.72, 6, 12), pPants);
      leg.position.set(lx, 0.44, 0);
      leg.castShadow = true;
      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.11, 0.25), pBoot);
      boot.position.set(lx, 0.055, 0.04);
      pGroup.add(leg, boot);
    });

    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.185, 0.64, 16), pJacket);
    torso.position.set(0, 1.18, 0);
    torso.scale.set(1.18, 1, 0.78);
    torso.castShadow = true;
    pGroup.add(torso);

    const pack = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.18, 0.32, 6, 12),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.75 })
    );
    pack.position.set(0, 1.16, -0.2);
    pack.castShadow = true;
    pGroup.add(pack);

    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.16, 18, 14), pHelmet);
    helmet.position.set(0, 1.66, 0);
    helmet.scale.set(0.95, 1.06, 1.14);
    helmet.castShadow = true;
    pGroup.add(helmet);

    const visor = new THREE.Mesh(
      new THREE.SphereGeometry(0.162, 16, 12, 0.4, Math.PI - 0.8, 0.9, 0.8),
      pVisor
    );
    visor.position.set(0, 1.66, 0);
    visor.scale.set(0.95, 1.06, 1.14);
    visor.rotation.y = Math.PI;
    pGroup.add(visor);

    const armL = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.48, 6, 10), pJacket);
    armL.position.set(-0.25, 1.16, 0.04);
    armL.rotation.z = 0.16;
    pGroup.add(armL);

    const armR = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.48, 6, 10), pJacket);
    if (holdingRadio) {
      armR.position.set(0.22, 1.32, 0.16);
      armR.rotation.x = -0.95;
      armR.rotation.z = -0.25;
      const vhf = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 0.14, 0.045),
        new THREE.MeshStandardMaterial({ color: 0x111827 })
      );
      vhf.position.set(0.16, 1.5, 0.34);
      const vhfAnt = new THREE.Mesh(
        new THREE.CylinderGeometry(0.006, 0.008, 0.22, 6),
        new THREE.MeshStandardMaterial({ color: 0x090d16 })
      );
      vhfAnt.position.set(0.16, 1.66, 0.34);
      const vhfLed = new THREE.Mesh(
        new THREE.SphereGeometry(0.015, 6, 6),
        new THREE.MeshBasicMaterial({ color: 0x22c55e })
      );
      vhfLed.position.set(0.16, 1.55, 0.365);
      pGroup.add(vhf, vhfAnt, vhfLed);
    } else {
      armR.position.set(0.25, 1.16, 0.04);
      armR.rotation.z = -0.16;
    }
    pGroup.add(armR);

    scene.add(pGroup);
  }

  // Captain Bahram on left edge with VHF radio & Sara near right edge watching the slope
  createTakeoffSpectator(TAKEOFF_POS.x - 10.5, TAKEOFF_POS.z + 2.5, -0.35, 0xdc2626, 0xfacc15, true);
  createTakeoffSpectator(TAKEOFF_POS.x + 8.6, TAKEOFF_POS.z - 2.0, -0.65, 0x0284c7, 0xf8fafc, false);

  const bag = new THREE.Mesh(
    new THREE.BoxGeometry(0.65, 0.45, 0.9),
    new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.8 })
  );
  bag.position.set(
    TAKEOFF_POS.x - 11,
    getTerrainHeight(TAKEOFF_POS.x - 11, TAKEOFF_POS.z - 8) + 0.25,
    TAKEOFF_POS.z - 8
  );
  bag.castShadow = true;
  scene.add(bag);

  const signX = TAKEOFF_POS.x + 19.5;
  const signZ = TAKEOFF_POS.z - 9.5;
  const signY = getTerrainHeight(signX, signZ);
  const signPole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.4, 8), stoneMat);
  signPole.position.set(signX, signY + 1.2, signZ);
  scene.add(signPole);

  const signBoard = new THREE.Mesh(
    new THREE.BoxGeometry(2.2, 1.1, 0.1),
    new THREE.MeshStandardMaterial({ map: createTakeoffSignTexture(maxAnisotropy) })
  );
  signBoard.position.set(signX, signY + 2.2, signZ);
  signBoard.rotation.y = -0.45;
  signBoard.castShadow = true;
  scene.add(signBoard);

  const anemoX = TAKEOFF_POS.x - 16;
  const anemoZ = TAKEOFF_POS.z + 15;
  const anemoY = getTerrainHeight(anemoX, anemoZ);
  const aPole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 4.5, 8), stoneMat);
  aPole.position.set(anemoX, anemoY + 2.25, anemoZ);
  scene.add(aPole);

  const anemometerHead = new THREE.Group();
  anemometerHead.position.set(anemoX, anemoY + 4.5, anemoZ);
  for (let c = 0; c < 3; c++) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.05, 0.05), stoneMat);
    arm.rotation.y = (c * Math.PI * 2) / 3;
    const cup = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0xf97316 })
    );
    cup.position.x = 0.32;
    arm.add(cup);
    anemometerHead.add(arm);
  }
  scene.add(anemometerHead);

  createWindsock(TAKEOFF_POS.x + 18, TAKEOFF_POS.z + 18, 1.2);

  // LZ Target & Windsock
  const ly = getTerrainHeight(LZ_POS.x, LZ_POS.z);
  const lzGroup = new THREE.Group();
  lzGroup.position.set(LZ_POS.x, ly + 0.15, LZ_POS.z);
  const outerRing = new THREE.Mesh(
    new THREE.RingGeometry(24, 28, 48),
    new THREE.MeshBasicMaterial({ color: 0xf97316, side: THREE.DoubleSide })
  );
  outerRing.rotation.x = -Math.PI / 2;
  lzGroup.add(outerRing);

  const innerRing = new THREE.Mesh(
    new THREE.RingGeometry(8, 11, 36),
    new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide })
  );
  innerRing.rotation.x = -Math.PI / 2;
  innerRing.position.y = 0.04;
  lzGroup.add(innerRing);

  const bullseye = new THREE.Mesh(
    new THREE.CircleGeometry(2.8, 24),
    new THREE.MeshBasicMaterial({ color: 0x22c55e, side: THREE.DoubleSide })
  );
  bullseye.rotation.x = -Math.PI / 2;
  bullseye.position.y = 0.06;
  lzGroup.add(bullseye);

  const beacon = new THREE.Mesh(
    new THREE.CylinderGeometry(24, 27, 4.5, 36, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.07,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  beacon.position.y = 2.25;
  lzGroup.add(beacon);
  scene.add(lzGroup);

  createWindsock(LZ_POS.x + 34, LZ_POS.z - 12, 1.5);

  const lzTruck = createDetailedSUV(0xf8fafc);
  lzTruck.position.set(LZ_POS.x + 42, getTerrainHeight(LZ_POS.x + 42, LZ_POS.z + 10), LZ_POS.z + 10);
  scene.add(lzTruck);

  // Multi-part Village houses + Walled Courtyards + Village Mosque + Orchards
  const houseCount = 110;
  const houseMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(10.5, 5.2, 9.2),
    new THREE.MeshStandardMaterial({ color: 0xded0ba, roughness: 0.88 }),
    houseCount
  );
  const roofParapetMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(11.0, 0.9, 9.7),
    new THREE.MeshStandardMaterial({ color: 0xc2aa8e, roughness: 0.92 }),
    houseCount
  );
  const courtyardWallMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(16.5, 2.2, 14.5),
    new THREE.MeshStandardMaterial({ color: 0xb89f7e, roughness: 0.94 }),
    houseCount
  );
  houseMesh.castShadow = true;
  houseMesh.receiveShadow = true;
  courtyardWallMesh.receiveShadow = true;
  const clusters = [
    { cx: VILLAGE_POS.x, cz: VILLAGE_POS.z, r: 300, n: 52 },
    { cx: -1650, cz: 2600, r: 310, n: 32 },
    { cx: 2400, cz: 2900, r: 270, n: 26 },
  ];
  let hIdx = 0;
  const hCol = new THREE.Color();
  for (const cl of clusters) {
    for (let i = 0; i < cl.n && hIdx < houseCount; i++) {
      const ang = i * 2.3999 + cl.cx;
      const rad = Math.sqrt((i + 1) / cl.n) * cl.r;
      const hx = cl.cx + Math.cos(ang) * rad;
      const hz = cl.cz + Math.sin(ang) * rad;
      const hy = getTerrainHeight(hx, hz);
      const s = 0.8 + (i % 5) * 0.14;
      const syScale = 0.85 + (i % 3) * 0.22;
      const yaw = (i * 0.7) % Math.PI;
      dummy.position.set(hx, hy + 2.2 * syScale, hz);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(s, syScale, s);
      dummy.updateMatrix();
      houseMesh.setMatrixAt(hIdx, dummy.matrix);

      dummy.position.set(hx, hy + 4.9 * syScale, hz);
      dummy.scale.set(s, 1.0, s);
      dummy.updateMatrix();
      roofParapetMesh.setMatrixAt(hIdx, dummy.matrix);

      dummy.position.set(hx + Math.cos(yaw) * 2.2, hy + 0.9, hz + Math.sin(yaw) * 2.2);
      dummy.scale.set(s, 1.0, s);
      dummy.updateMatrix();
      courtyardWallMesh.setMatrixAt(hIdx, dummy.matrix);

      hCol.setHSL(0.09 + (i % 4) * 0.012, 0.24, 0.72 + (i % 3) * 0.06);
      houseMesh.setColorAt(hIdx, hCol);
      hIdx++;
    }
  }
  houseMesh.instanceMatrix.needsUpdate = true;
  roofParapetMesh.instanceMatrix.needsUpdate = true;
  courtyardWallMesh.instanceMatrix.needsUpdate = true;
  if (houseMesh.instanceColor) houseMesh.instanceColor.needsUpdate = true;
  houseMesh.computeBoundingSphere();
  roofParapetMesh.computeBoundingSphere();
  courtyardWallMesh.computeBoundingSphere();
  scene.add(houseMesh, roofParapetMesh, courtyardWallMesh);

  const vy = getTerrainHeight(VILLAGE_POS.x, VILLAGE_POS.z);
  const vDome = new THREE.Mesh(createSeljukGunbadGeo(5.2, 6.8), tileDomeMat);
  vDome.position.set(VILLAGE_POS.x, vy + 7.5, VILLAGE_POS.z);
  scene.add(vDome);
  const vMinaret = new THREE.Mesh(
    new THREE.CylinderGeometry(1.0, 1.35, 25, 12),
    brickMat
  );
  vMinaret.position.set(VILLAGE_POS.x + 8.5, vy + 12.5, VILLAGE_POS.z);
  const vBalcony = new THREE.Mesh(new THREE.CylinderGeometry(1.85, 1.4, 1.6, 12), tileDomeMat);
  vBalcony.position.set(VILLAGE_POS.x + 8.5, vy + 21.5, VILLAGE_POS.z);
  const vSpire = new THREE.Mesh(new THREE.ConeGeometry(1.1, 4.0, 12), tileDomeMat);
  vSpire.position.set(VILLAGE_POS.x + 8.5, vy + 26.8, VILLAGE_POS.z);
  scene.add(vMinaret, vBalcony, vSpire);

  // Sculpted Zagros Oak Woodlands (clustered into organic groves along foothill gullies & village orchards)
  const treeCount = 1800;
  const trunks = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.34, 0.74, 4.4, 8),
    new THREE.MeshStandardMaterial({ color: 0x3b2919, roughness: 0.95, envMapIntensity: 0.22 }),
    treeCount
  );
  const crownGeoA = createOrganicFoliageGeo(3.4, 1.1);
  const crownGeoB = createOrganicFoliageGeo(2.8, 3.7);
  const crownMat = new THREE.MeshStandardMaterial({
    color: 0x3b5723,
    roughness: 0.92,
    envMapIntensity: 0.18,
  });
  const crownsA = new THREE.InstancedMesh(crownGeoA, crownMat, treeCount);
  const crownsB = new THREE.InstancedMesh(crownGeoB, crownMat, treeCount);
  const crownsC = new THREE.InstancedMesh(crownGeoA, crownMat, treeCount);
  crownsA.castShadow = true;
  crownsB.castShadow = true;

  const bushCount = 920;
  const bushes = new THREE.InstancedMesh(
    createOrganicFoliageGeo(1.4, 5.4),
    new THREE.MeshStandardMaterial({ color: 0x4a5e29, roughness: 0.94, envMapIntensity: 0.18 }),
    bushCount
  );

  // Build ~125 natural foothill oak grove & orchard anchors so trees cluster realistically
  const groveCenters: Array<{ x: number; z: number; r: number }> = [];
  for (let g = 0; g < 125; g++) {
    const gx = Math.sin(g * 19.37 + 0.7) * 3200;
    const isFoothillGrove = g % 3 !== 0;
    const gz = isFoothillGrove
      ? 240 + ((Math.cos(g * 31.71) * 0.5 + 0.5) * 1200) + gx * 0.05
      : 1450 + ((Math.cos(g * 11.13) * 0.5 + 0.5) * 1900);
    groveCenters.push({ x: gx, z: gz, r: 95 + (g % 5) * 42 });
  }

  const col = new THREE.Color();
  let placed = 0;
  let attempts = 0;
  while (placed < treeCount && attempts < 11000) {
    attempts++;
    const rx = (Math.sin(attempts * 12.9898) * 43758.5453) % 1;
    const rz = (Math.sin(attempts * 78.233) * 23421.631) % 1;
    let x: number;
    let z: number;
    if (attempts % 10 < 8) {
      const gr = groveCenters[attempts % groveCenters.length];
      const ang = Math.abs(rx) * Math.PI * 2;
      const dist = Math.sqrt(Math.abs(rz)) * gr.r;
      x = gr.x + Math.cos(ang) * dist;
      z = gr.z + Math.sin(ang) * dist;
    } else {
      x = (Math.abs(rx) * 2 - 1) * 3400;
      z = (Math.abs(rz) * 2 - 1) * 2900 + 420;
    }
    if (Math.hypot(x - TAKEOFF_POS.x, z - TAKEOFF_POS.z) < 115) continue;
    if (Math.hypot(x - LZ_POS.x, z - LZ_POS.z) < 165) continue;
    if (Math.hypot(x - SHRINE_POS.x, z - SHRINE_POS.z) < 68) continue;
    if (Math.abs(z - getHighwayZ(x)) < 32) continue;
    const y = getTerrainHeight(x, z);
    if (
      Math.abs(getTerrainHeight(x + 6, z) - y) + Math.abs(getTerrainHeight(x, z + 6) - y) > 5.8 ||
      y > 580
    ) {
      continue;
    }
    const sc = 1.25 + (placed % 7) * 0.26;
    const yaw = attempts * 0.5;
    dummy.position.set(x, y + 1.35 * sc, z);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    trunks.setMatrixAt(placed, dummy.matrix);

    dummy.position.set(x, y + 4.4 * sc, z);
    dummy.scale.set(sc * 1.26, sc * 0.84, sc * 1.26);
    dummy.updateMatrix();
    crownsA.setMatrixAt(placed, dummy.matrix);

    dummy.position.set(x + Math.cos(yaw) * 1.7 * sc, y + 3.6 * sc, z + Math.sin(yaw) * 1.7 * sc);
    dummy.scale.set(sc * 0.98, sc * 0.74, sc * 0.98);
    dummy.updateMatrix();
    crownsB.setMatrixAt(placed, dummy.matrix);

    dummy.position.set(x - Math.cos(yaw + 0.8) * 1.5 * sc, y + 3.7 * sc, z - Math.sin(yaw + 0.8) * 1.5 * sc);
    dummy.scale.set(sc * 0.90, sc * 0.70, sc * 0.90);
    dummy.updateMatrix();
    crownsC.setMatrixAt(placed, dummy.matrix);

    col.setHSL(0.24 + (placed % 5) * 0.014, 0.42, 0.14 + (placed % 4) * 0.032);
    crownsA.setColorAt(placed, col);
    col.offsetHSL(0.012, -0.04, 0.03);
    crownsB.setColorAt(placed, col);
    col.offsetHSL(-0.015, 0.02, -0.025);
    crownsC.setColorAt(placed, col);
    placed++;
  }
  trunks.count = placed;
  crownsA.count = placed;
  crownsB.count = placed;
  crownsC.count = placed;
  trunks.instanceMatrix.needsUpdate = true;
  crownsA.instanceMatrix.needsUpdate = true;
  crownsB.instanceMatrix.needsUpdate = true;
  crownsC.instanceMatrix.needsUpdate = true;
  if (crownsA.instanceColor) crownsA.instanceColor.needsUpdate = true;
  if (crownsB.instanceColor) crownsB.instanceColor.needsUpdate = true;
  if (crownsC.instanceColor) crownsC.instanceColor.needsUpdate = true;
  trunks.computeBoundingSphere();
  crownsA.computeBoundingSphere();
  crownsB.computeBoundingSphere();
  crownsC.computeBoundingSphere();
  scene.add(trunks, crownsA, crownsB, crownsC);

  // Tall Zagros Cypress windbreak rows along Bireymond orchards & Kermanshah-Ravansar highway shoulders
  const cypressCount = 150;
  const valleyCypress = new THREE.InstancedMesh(cypGeo, cypMat, cypressCount);
  valleyCypress.castShadow = true;
  let cyIdx = 0;
  for (let i = 0; i < cypressCount; i++) {
    const lane = i % 3;
    const tx =
      lane === 0
        ? VILLAGE_POS.x - 240 + i * 11
        : lane === 1
          ? -1550 + i * 26
          : LZ_POS.x + 210 + ((i % 25) - 12) * 28;
    const tz =
      lane === 0
        ? VILLAGE_POS.z - 140 + (i % 6) * 24
        : lane === 1
          ? getHighwayZ(tx) + ((i % 2) === 0 ? -27 : 27)
          : LZ_POS.z + 180 + Math.floor(i / 25) * 40;
    const ty = getTerrainHeight(tx, tz);
    const cSc = 1.05 + (i % 4) * 0.22;
    dummy.position.set(tx, ty - 0.3, tz);
    dummy.rotation.set(0, i * 0.4, 0);
    dummy.scale.set(cSc, cSc * 1.15, cSc);
    dummy.updateMatrix();
    valleyCypress.setMatrixAt(cyIdx++, dummy.matrix);
  }
  valleyCypress.count = cyIdx;
  valleyCypress.instanceMatrix.needsUpdate = true;
  valleyCypress.computeBoundingSphere();
  scene.add(valleyCypress);

  let bPlaced = 0;
  for (let i = 0; i < 2800 && bPlaced < bushCount; i++) {
    const x = Math.sin(i * 6.13 + 1.2) * 2900;
    const z = Math.cos(i * 9.47 + 0.4) * 1800 + 480;
    if (Math.hypot(x - TAKEOFF_POS.x, z - TAKEOFF_POS.z) < 35) continue;
    if (Math.hypot(x - LZ_POS.x, z - LZ_POS.z) < 75) continue;
    if (Math.abs(z - getHighwayZ(x)) < 26) continue;
    const y = getTerrainHeight(x, z);
    if (y > 680) continue;
    const sc = 0.72 + (i % 5) * 0.26;
    dummy.position.set(x, y + 0.42 * sc, z);
    dummy.rotation.set(0, i * 1.1, 0);
    dummy.scale.set(sc * 1.35, sc * 0.74, sc * 1.25);
    dummy.updateMatrix();
    bushes.setMatrixAt(bPlaced, dummy.matrix);
    col.setHSL(0.22 + (i % 4) * 0.018, 0.38, 0.21 + (i % 4) * 0.035);
    bushes.setColorAt(bPlaced, col);
    bPlaced++;
  }
  bushes.count = bPlaced;
  bushes.instanceMatrix.needsUpdate = true;
  if (bushes.instanceColor) bushes.instanceColor.needsUpdate = true;
  bushes.computeBoundingSphere();
  scene.add(bushes);

  // Stratified Jagged Zagros Limestone Cliff Ledges & Talus Scree Boulders
  const cliffMat = new THREE.MeshStandardMaterial({
    color: 0x827564,
    map: rockTex.map ?? null,
    normalMap: rockTex.normalMap,
    normalScale: new THREE.Vector2(1.25, 1.25),
    roughnessMap: rockTex.roughnessMap,
    roughness: 0.94,
    metalness: 0.02,
    envMapIntensity: 0.18,
  });

  const cliffCount = 260;
  const cliffs = new THREE.InstancedMesh(createSculptedCragGeo(6.8, 2.3), cliffMat, cliffCount);
  cliffs.castShadow = true;
  cliffs.receiveShadow = true;
  const screeGeo = createSculptedCragGeo(1.15, 4.1);
  const screeCount = 680;
  const scree = new THREE.InstancedMesh(screeGeo, cliffMat, screeCount);
  scree.receiveShadow = true;
  let cPlaced = 0;
  let sPlaced = 0;
  for (let i = 0; i < 1900 && cPlaced < cliffCount; i++) {
    const x = Math.sin(i * 3.19) * 2900;
    const z = -260 + Math.cos(i * 5.71) * 340 + x * 0.12;
    if (Math.hypot(x - TAKEOFF_POS.x, z - TAKEOFF_POS.z) < 70) continue;
    if (Math.hypot(x - SHRINE_POS.x, z - SHRINE_POS.z) < 62) continue;
    const y = getTerrainHeight(x, z);
    if (y < 210) continue;
    const sc = 0.8 + (i % 5) * 0.48;
    dummy.position.set(x, y - 0.72 * sc, z);
    dummy.rotation.set((i % 3) * 0.1, i * 0.65, ((i + 1) % 3) * 0.08);
    dummy.scale.set(sc * 1.85, sc * 1.15, sc * 1.25);
    dummy.updateMatrix();
    cliffs.setMatrixAt(cPlaced, dummy.matrix);
    col.setHSL(0.09 + (i % 4) * 0.01, 0.14, 0.56 + (i % 5) * 0.05);
    cliffs.setColorAt(cPlaced, col);

    // Anchor cliff with 2-3 surrounding limestone scree talus boulders
    for (let k = 0; k < 2 && sPlaced < screeCount; k++) {
      const ang = i * 1.7 + k * 2.4;
      const rad = 5.5 * sc + k * 3.8;
      const sx = x + Math.cos(ang) * rad;
      const sz = z + Math.sin(ang) * rad;
      const sy = getTerrainHeight(sx, sz);
      const sSc = 0.7 + ((i + k) % 4) * 0.35;
      dummy.position.set(sx, sy - 0.28 * sSc, sz);
      dummy.rotation.set(k * 0.4, ang, i * 0.25);
      dummy.scale.set(sSc * 1.4, sSc * 0.75, sSc * 1.2);
      dummy.updateMatrix();
      scree.setMatrixAt(sPlaced, dummy.matrix);
      col.setHSL(0.09, 0.12, 0.52 + ((i + k) % 4) * 0.05);
      scree.setColorAt(sPlaced, col);
      sPlaced++;
    }
    cPlaced++;
  }
  cliffs.count = cPlaced;
  cliffs.instanceMatrix.needsUpdate = true;
  if (cliffs.instanceColor) cliffs.instanceColor.needsUpdate = true;
  cliffs.computeBoundingSphere();

  const rockCount = 460;
  const rocks = new THREE.InstancedMesh(createSculptedCragGeo(2.3, 7.9), cliffMat, rockCount);
  rocks.castShadow = true;
  rocks.receiveShadow = true;
  let rPlaced = 0;
  for (let i = 0; i < 2400 && rPlaced < rockCount; i++) {
    const x = Math.sin(i * 4.17) * 2700;
    const z = Math.cos(i * 7.31) * 950 - 150;
    if (Math.hypot(x - TAKEOFF_POS.x, z - TAKEOFF_POS.z) < 90) continue;
    const y = getTerrainHeight(x, z);
    if (y < 92) continue;
    const sc = 0.62 + (i % 6) * 0.42;
    dummy.position.set(x, y - 0.55 * sc, z);
    dummy.rotation.set(i * 0.2, i * 0.9, i * 0.14);
    dummy.scale.set(sc * 1.4, sc * 0.98, sc * 1.2);
    dummy.updateMatrix();
    rocks.setMatrixAt(rPlaced, dummy.matrix);
    col.setHSL(0.09, 0.12, 0.54 + (i % 5) * 0.05);
    rocks.setColorAt(rPlaced, col);

    if (i % 3 === 0 && sPlaced < screeCount) {
      const sx = x + Math.cos(i * 2.1) * 3.4 * sc;
      const sz = z + Math.sin(i * 2.1) * 3.4 * sc;
      dummy.position.set(sx, getTerrainHeight(sx, sz) - 0.25, sz);
      dummy.rotation.set(0.3, i * 1.2, 0.2);
      dummy.scale.set(0.95, 0.65, 0.85);
      dummy.updateMatrix();
      scree.setMatrixAt(sPlaced, dummy.matrix);
      scree.setColorAt(sPlaced, col);
      sPlaced++;
    }
    rPlaced++;
  }
  rocks.count = rPlaced;
  rocks.instanceMatrix.needsUpdate = true;
  if (rocks.instanceColor) rocks.instanceColor.needsUpdate = true;
  rocks.computeBoundingSphere();

  scree.count = sPlaced;
  scree.instanceMatrix.needsUpdate = true;
  if (scree.instanceColor) scree.instanceColor.needsUpdate = true;
  scree.computeBoundingSphere();
  scene.add(cliffs, rocks, scree);

  // Thermals, organic cumulus clouds, sculpted hawks
  const thermalGroup = new THREE.Group();
  scene.add(thermalGroup);
  const hawkGroup = new THREE.Group();
  scene.add(hawkGroup);
  const hawks: HawkActor[] = [];

  const cloudTopMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.94,
    emissive: 0xfff8eb,
    emissiveIntensity: 0.16,
    transparent: true,
    opacity: 0.94,
  });
  const cloudBaseMat = new THREE.MeshStandardMaterial({
    color: 0xd8e4f0,
    roughness: 0.96,
    emissive: 0xa2b8ce,
    emissiveIntensity: 0.24,
    transparent: true,
    opacity: 0.86,
  });

  const hawkShape = new THREE.Shape();
  hawkShape.moveTo(0, 0.7);
  hawkShape.quadraticCurveTo(0.28, 0.35, 1.85, 0.08);
  hawkShape.lineTo(1.55, -0.34);
  hawkShape.quadraticCurveTo(0.45, -0.18, 0.18, -0.42);
  hawkShape.lineTo(0.32, -0.92);
  hawkShape.lineTo(-0.32, -0.92);
  hawkShape.lineTo(-0.18, -0.42);
  hawkShape.quadraticCurveTo(-0.45, -0.18, -1.55, -0.34);
  hawkShape.lineTo(-1.85, 0.08);
  hawkShape.quadraticCurveTo(-0.28, 0.35, 0, 0.7);
  const hawkGeo = new THREE.ExtrudeGeometry(hawkShape, {
    depth: 0.08,
    bevelEnabled: false,
  });
  hawkGeo.rotateX(Math.PI / 2);

  const thermalRingMat = new THREE.MeshBasicMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.1 });
  const hawkMat = new THREE.MeshStandardMaterial({ color: 0x262626, roughness: 0.8 });

  function rebuildCloudsAndThermals(
    weatherKey: WeatherKey,
    thermals: ReadonlyArray<ThermalData>,
    showThermals: boolean,
    cloudDensity = 1.0
  ) {
    thermalGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.geometry) {
        obj.geometry.dispose();
      }
    });
    while (thermalGroup.children.length > 0) thermalGroup.remove(thermalGroup.children[0]);
    while (hawkGroup.children.length > 0) hawkGroup.remove(hawkGroup.children[0]);
    hawks.length = 0;

    const preset = WEATHER_PRESETS[weatherKey];
    const density = Math.max(0.35, Math.min(1.0, cloudDensity));
    const scenicCount = Math.max(6, Math.round(20 * density));
    const basePuffs = density < 0.6 ? 2 : 4;
    const topPuffs = density < 0.6 ? 4 : density < 0.85 ? 6 : 8;

    // Scenic Zagros cumulus cloud deck framing the valley & ridge horizon at visible mid-sky altitudes
    for (let sc = 0; sc < scenicCount; sc++) {
      const ang = (sc / scenicCount) * Math.PI * 1.65 - 0.45;
      const dist = 2100 + (sc % 4) * 1150;
      const cx = Math.sin(ang) * dist;
      const cz = 1400 + Math.cos(ang) * dist * 0.65;
      const cy = 780 + (sc % 5) * 85;
      const scaleRad = 120 + (sc % 3) * 45;
      const scenicCloud = new THREE.Group();
      scenicCloud.position.set(cx, cy, cz);
      for (let b = 0; b < basePuffs; b++) {
        const bp = new THREE.Mesh(
          createCumulusPuffGeo(scaleRad * (0.52 + (b % 2) * 0.12), sc * 5 + b),
          cloudBaseMat
        );
        bp.position.set((b - 1.5) * scaleRad * 0.42, -14, (((b * 3) % 3) - 1) * 32);
        bp.scale.set(1.42, 0.42, 1.22);
        scenicCloud.add(bp);
      }
      for (let p = 0; p < topPuffs; p++) {
        const tp = new THREE.Mesh(
          createCumulusPuffGeo(scaleRad * (0.4 + (p % 3) * 0.14), sc * 9 + p),
          cloudTopMat
        );
        tp.position.set(
          (p - 3.5) * scaleRad * 0.28,
          16 + (p % 4) * 22,
          (((p * 5) % 3) - 1) * scaleRad * 0.24
        );
        tp.scale.set(1.22, 0.92, 1.15);
        scenicCloud.add(tp);
      }
      thermalGroup.add(scenicCloud);
    }

    for (let i = 0; i < Math.min(preset.thermalCount, thermals.length); i++) {
      const th = thermals[i];
      const cloud = new THREE.Group();
      cloud.position.set(th.x, th.topY + 38, th.z);
      // Cool shaded cloud base puffs
      for (let b = 0; b < basePuffs; b++) {
        const basePuff = new THREE.Mesh(
          createCumulusPuffGeo(th.radius * (0.46 + (b % 2) * 0.14), i * 3 + b),
          cloudBaseMat
        );
        basePuff.position.set(
          (b - 1.5) * th.radius * 0.38,
          -14,
          (((b * 5) % 3) - 1) * th.radius * 0.25
        );
        basePuff.scale.set(1.5, 0.3, 1.28);
        cloud.add(basePuff);
      }
      // Sunlit organic cumulus towers above
      for (let p = 0; p < topPuffs; p++) {
        const puff = new THREE.Mesh(
          createCumulusPuffGeo(th.radius * (0.38 + (p % 3) * 0.14), i * 7 + p),
          cloudTopMat
        );
        puff.position.set(
          (p - 3.5) * th.radius * 0.24,
          14 + (p % 3) * 22,
          (((p * 7) % 3) - 1) * th.radius * 0.22
        );
        puff.scale.set(1.24, 0.72, 1.15);
        cloud.add(puff);
      }
      thermalGroup.add(cloud);

      // Subtle atmospheric rising thermal shimmer arcs (clean, non-arcade)
      const ringGroup = new THREE.Group();
      ringGroup.name = 'thermalHelper';
      ringGroup.visible = showThermals;
      for (let h = th.groundY + 110; h < th.topY - 90; h += 210) {
        const arc = new THREE.Mesh(
          new THREE.TorusGeometry(th.radius * 0.5, 0.75, 6, 28, Math.PI * 1.35),
          thermalRingMat
        );
        arc.rotation.x = Math.PI / 2;
        arc.rotation.z = h * 0.03 + i;
        arc.position.set(th.x, h, th.z);
        ringGroup.add(arc);
      }
      thermalGroup.add(ringGroup);

      if (i < 8) {
        for (let b = 0; b < 2; b++) {
          const bird = new THREE.Mesh(hawkGeo, hawkMat);
          bird.scale.set(2.2, 1.0, 2.2);
          hawkGroup.add(bird);
          hawks.push({
            mesh: bird,
            cx: th.x,
            cz: th.z,
            r: th.radius * (0.35 + b * 0.2),
            y: th.groundY + 140 + (i % 5) * 90,
            ang: b * Math.PI + i,
            speed: 0.55 + b * 0.15,
          });
        }
      }
    }
  }

  // Dust motes (soft radial particle sprite)
  const moteCanvas = document.createElement('canvas');
  moteCanvas.width = 32;
  moteCanvas.height = 32;
  const mCtx = moteCanvas.getContext('2d')!;
  const mGrad = mCtx.createRadialGradient(16, 16, 1, 16, 16, 15);
  mGrad.addColorStop(0, 'rgba(254, 249, 195, 1)');
  mGrad.addColorStop(1, 'rgba(254, 249, 195, 0)');
  mCtx.fillStyle = mGrad;
  mCtx.fillRect(0, 0, 32, 32);
  const moteTex = new THREE.CanvasTexture(moteCanvas);
  moteTex.colorSpace = THREE.SRGBColorSpace;

  const moteCount = 180;
  const motePositions = new Float32Array(moteCount * 3);
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
  const motePoints = new THREE.Points(
    moteGeo,
    new THREE.PointsMaterial({
      map: moteTex,
      size: 0.55,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    })
  );
  motePoints.frustumCulled = false;
  scene.add(motePoints);
  const moteOffsets: THREE.Vector3[] = [];
  for (let i = 0; i < moteCount; i++) {
    moteOffsets.push(
      new THREE.Vector3((Math.random() - 0.5) * 70, (Math.random() - 0.5) * 36, (Math.random() - 0.5) * 70)
    );
  }

  // Mission gates
  const missionGroup = new THREE.Group();
  scene.add(missionGroup);
  const checkpointMeshes: THREE.Mesh[] = [];

  function rebuildMissionGates(checkpoints: ReadonlyArray<{ x: number; y: number; z: number; r: number }>) {
    while (missionGroup.children.length > 0) missionGroup.remove(missionGroup.children[0]);
    checkpointMeshes.length = 0;
    checkpoints.forEach((cp, idx) => {
      const gate = new THREE.Mesh(
        new THREE.TorusGeometry(cp.r, 2.8, 12, 36),
        new THREE.MeshBasicMaterial({
          color: idx === 0 ? 0x22c55e : 0xfacc15,
          transparent: true,
          opacity: 0.72,
        })
      );
      gate.position.set(cp.x, cp.y, cp.z);
      gate.lookAt(
        idx < checkpoints.length - 1 ? checkpoints[idx + 1].x : LZ_POS.x,
        cp.y,
        idx < checkpoints.length - 1 ? checkpoints[idx + 1].z : LZ_POS.z
      );
      missionGroup.add(gate);
      checkpointMeshes.push(gate);
    });
  }

  // AI Gliders
  const aiGliders: AIGliderActor[] = [];
  const aiPalettes: WingPaletteKey[] = ['zagros', 'neon', 'persian'];
  for (let i = 0; i < 3; i++) {
    const g = createParagliderModel(aiPalettes[i], true, null, maxAnisotropy);
    scene.add(g.root);
    aiGliders.push({
      model: g,
      cx: -360 + i * 420,
      cz: 150 + i * 110,
      rx: 280 + i * 90,
      rz: 120,
      baseY: 440 + i * 55,
      phase: i * 2.1,
      speed: 0.18 + i * 0.03,
    });
  }

  function updateAtmosphere(simTime: number) {
    skyUniforms.uTime.value = simTime;
    mistUniforms.uTime.value = simTime;
  }

  return {
    skyUniforms,
    terrainUniforms,
    mistUniforms,
    hemiLight,
    skyDome,
    sunLight,
    windsocks,
    anemometerHead,
    highwayCars,
    highwayPoints,
    hawks,
    aiGliders,
    thermalGroup,
    missionGroup,
    checkpointMeshes,
    moteGeo,
    moteOffsets,
    rebuildCloudsAndThermals,
    rebuildMissionGates,
    updateAtmosphere,
  };
}
