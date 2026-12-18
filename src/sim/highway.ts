export const HIGHWAY_MIN_X = -4200;
export const HIGHWAY_MAX_X = 4200;
export const HIGHWAY_SPAN_X = HIGHWAY_MAX_X - HIGHWAY_MIN_X;

export type VehicleKind = 'sedan' | 'suv' | 'pickup' | 'truck' | 'bus';

export interface HighwayTrafficState {
  t: number; // normalized [0, 1) along HIGHWAY_MIN_X -> HIGHWAY_MAX_X
  dir: 1 | -1; // +1 = Eastbound (Kermanshah), -1 = Westbound (Ravansar)
  laneIndex: 0 | 1; // 0 = inner fast lane, 1 = outer heavy/slow lane
  laneOffset: number; // signed perpendicular offset from road centerline in meters
  speed: number; // normalized t units per second
  kind: VehicleKind;
}

export interface HighwayPose {
  x: number;
  z: number;
  yaw: number;
  tangentX: number;
  tangentZ: number;
  normalX: number;
  normalZ: number;
}

const LANE_OFFSETS = {
  inner: 5.2,
  outer: 9.6,
} as const;

const MIN_HEADWAY_T = 0.017; // ~143m minimum spacing in normalized [0..1] along 8.4km corridor

export function getHighwayZ(x: number): number {
  return 2180 + x * 0.16;
}

export function getHighwayTangentAndNormal(x: number): {
  tangentX: number;
  tangentZ: number;
  normalX: number;
  normalZ: number;
} {
  void x;
  const invLen = 1 / Math.hypot(1, 0.16);
  const tangentX = invLen;
  const tangentZ = 0.16 * invLen;
  // Right-hand perpendicular vector when facing +East (tangent): points +South (+Z)
  const normalX = -tangentZ;
  const normalZ = tangentX;
  return { tangentX, tangentZ, normalX, normalZ };
}

export function sampleHighwayPose(t: number, dir: 1 | -1, laneOffset: number): HighwayPose {
  const clampedT = ((t % 1) + 1) % 1;
  const cx = HIGHWAY_MIN_X + clampedT * HIGHWAY_SPAN_X;
  const cz = getHighwayZ(cx);
  const { tangentX, tangentZ, normalX, normalZ } = getHighwayTangentAndNormal(cx);

  const x = cx + normalX * laneOffset;
  const z = cz + normalZ * laneOffset;
  const yaw = Math.atan2(dir * tangentX, dir * tangentZ);
  return { x, z, yaw, tangentX, tangentZ, normalX, normalZ };
}

export function createHighwayTrafficSchedule(vehiclesPerLane = 22): HighwayTrafficState[] {
  const schedule: HighwayTrafficState[] = [];
  let seed = 90421;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  const directions: ReadonlyArray<1 | -1> = [1, -1];
  const lanes: ReadonlyArray<0 | 1> = [0, 1];

  for (const dir of directions) {
    for (const laneIndex of lanes) {
      const baseMag = laneIndex === 0 ? LANE_OFFSETS.inner : LANE_OFFSETS.outer;
      const laneOffset = dir * baseMag;
      // Inner lanes carry passenger cars/SUVs faster; outer lanes mix trucks, buses, pickups, and sedans
      // Real speed ~ 95 km/h (26.4 m/s -> 0.00314 t/s) fast lane, ~ 70 km/h (19.4 m/s -> 0.00231 t/s) slow lane
      // Slightly lively visual flow across the 8.4km plain:
      const baseSpeed = laneIndex === 0 ? 0.0046 : 0.0032;

      for (let i = 0; i < vehiclesPerLane; i++) {
        const slot = (i + 0.18 + rand() * 0.56) / vehiclesPerLane;
        const r = rand();
        let kind: VehicleKind;
        if (laneIndex === 0) {
          kind = r < 0.66 ? 'sedan' : r < 0.88 ? 'suv' : 'pickup';
        } else {
          kind = r < 0.34 ? 'truck' : r < 0.52 ? 'bus' : r < 0.74 ? 'pickup' : 'sedan';
        }
        const speedJitter = (rand() - 0.5) * 0.0005;
        schedule.push({
          t: slot % 1,
          dir,
          laneIndex,
          laneOffset,
          speed: Math.max(0.0022, baseSpeed + speedJitter),
          kind,
        });
      }
    }
  }

  return schedule;
}

export function stepHighwayTraffic(vehicles: HighwayTrafficState[], dt: number): void {
  const safeDt = Math.max(0, Math.min(0.1, dt));
  if (safeDt <= 0 || vehicles.length === 0) return;

  // Group indices by (dir, laneIndex) without heap allocation by updating per bucket
  for (let i = 0; i < vehicles.length; i++) {
    const v = vehicles[i];
    let nextT = v.t + v.dir * v.speed * safeDt;
    if (nextT >= 1) nextT -= 1;
    if (nextT < 0) nextT += 1;

    // Simple car-following headway guard against nearest vehicle ahead in same lane & direction
    let blocked = false;
    for (let j = 0; j < vehicles.length; j++) {
      if (i === j) continue;
      const other = vehicles[j];
      if (other.dir !== v.dir || other.laneIndex !== v.laneIndex) continue;
      let aheadDist = v.dir === 1 ? other.t - nextT : nextT - other.t;
      if (aheadDist < 0) aheadDist += 1;
      if (aheadDist > 0 && aheadDist < MIN_HEADWAY_T) {
        blocked = true;
        break;
      }
    }

    if (!blocked) {
      v.t = nextT;
    } else {
      // Creep at reduced pace while maintaining safe gap
      let slowT = v.t + v.dir * v.speed * 0.25 * safeDt;
      if (slowT >= 1) slowT -= 1;
      if (slowT < 0) slowT += 1;
      v.t = slowT;
    }
  }
}
