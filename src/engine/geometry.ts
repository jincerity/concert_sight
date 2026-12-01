import type { Vec3 } from './types'

export const v3 = (x: number, y: number, z: number): Vec3 => ({ x, y, z })

/** 선분 P0→P1 (t∈[0,1])과 축 정렬 타원체의 교차 여부. 끝점 근처(t>tMax)는 무시한다. */
export function segmentHitsEllipsoid(
  p0: Vec3,
  p1: Vec3,
  c: Vec3,
  rx: number,
  ry: number,
  rz: number,
  tMax = 0.999,
): boolean {
  const ox = (p0.x - c.x) / rx
  const oy = (p0.y - c.y) / ry
  const oz = (p0.z - c.z) / rz
  const dx = (p1.x - p0.x) / rx
  const dy = (p1.y - p0.y) / ry
  const dz = (p1.z - p0.z) / rz
  const a = dx * dx + dy * dy + dz * dz
  const b = 2 * (ox * dx + oy * dy + oz * dz)
  const cc = ox * ox + oy * oy + oz * oz - 1
  const disc = b * b - 4 * a * cc
  if (disc < 0) return false
  const s = Math.sqrt(disc)
  const t1 = (-b - s) / (2 * a)
  const t2 = (-b + s) / (2 * a)
  return t2 > 1e-6 && t1 < tMax
}

/** 선분과 수직 원기둥(중심 x,z, 반지름 r, 높이 y0..y1)의 교차 여부 */
export function segmentHitsCylinder(
  p0: Vec3,
  p1: Vec3,
  cx: number,
  cz: number,
  r: number,
  y0: number,
  y1: number,
  tMax = 0.999,
): boolean {
  const ox = p0.x - cx
  const oz = p0.z - cz
  const dx = p1.x - p0.x
  const dz = p1.z - p0.z
  const a = dx * dx + dz * dz
  const dy = p1.y - p0.y
  if (a < 1e-12) {
    // 수직 선분: 원 안에 있으면 높이 구간 겹침 검사
    if (ox * ox + oz * oz > r * r) return false
    const lo = Math.min(p0.y, p0.y + dy * tMax)
    const hi = Math.max(p0.y, p0.y + dy * tMax)
    return hi >= y0 && lo <= y1
  }
  const b = 2 * (ox * dx + oz * dz)
  const c = ox * ox + oz * oz - r * r
  const disc = b * b - 4 * a * c
  if (disc < 0) return false
  const s = Math.sqrt(disc)
  const tIn = Math.max((-b - s) / (2 * a), 1e-6)
  const tOut = Math.min((-b + s) / (2 * a), tMax)
  if (tIn > tOut) return false
  // 원기둥 안에 머무는 구간 [tIn,tOut]에서 높이가 y0..y1과 겹치는지
  const yA = p0.y + dy * tIn
  const yB = p0.y + dy * tOut
  return Math.max(yA, yB) >= y0 && Math.min(yA, yB) <= y1
}

/** 선분과 축 정렬 상자의 교차 여부(슬랩 방식) */
export function segmentHitsBox(p0: Vec3, p1: Vec3, min: Vec3, max: Vec3, tMax = 0.999): boolean {
  let t0 = 1e-6
  let t1 = tMax
  const axes: Array<'x' | 'y' | 'z'> = ['x', 'y', 'z']
  for (const k of axes) {
    const d = p1[k] - p0[k]
    if (Math.abs(d) < 1e-12) {
      if (p0[k] < min[k] || p0[k] > max[k]) return false
      continue
    }
    let ta = (min[k] - p0[k]) / d
    let tb = (max[k] - p0[k]) / d
    if (ta > tb) [ta, tb] = [tb, ta]
    t0 = Math.max(t0, ta)
    t1 = Math.min(t1, tb)
    if (t0 > t1) return false
  }
  return true
}

/** 시선이 앞사람 정수리 위를 지나는 여유(m). 기획 8-4 Q5 식. 양수면 정수리 위로 지나감 */
export function clearanceOverCrown(
  eyeY: number,
  frontCrownY: number,
  targetY: number,
  frontDistance: number,
  targetDistance: number,
): number {
  return eyeY - frontCrownY + (targetY - eyeY) * (frontDistance / targetDistance)
}
