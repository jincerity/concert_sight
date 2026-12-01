import type { ArcBlock, Est, GridBlock, Seat, SeatBlock, StandingZone, Vec3 } from './types'
import type { Rng } from './rng'

const DEG = Math.PI / 180

function seatNumber(i: number, n: number, numbering: SeatBlock['numbering']) {
  return numbering.seatStart + (numbering.dir === 'L2R' ? i : n - 1 - i)
}

function gridSeats(b: GridBlock): Seat[] {
  const out: Seat[] = []
  const rot = b.rotationDeg.v * DEG
  const cos = Math.cos(rot)
  const sin = Math.sin(rot)
  const n = b.seatsPerRow
  for (let r = 0; r < b.rows; r++) {
    const shift = b.stagger && r % 2 === 1 ? b.seatPitch.v / 2 : 0
    for (let i = 0; i < n; i++) {
      // 블록 지역 좌표: 무대를 바라볼 때 왼쪽→오른쪽이 +x, 뒤로 갈수록 +z
      const lx = (i - (n - 1) / 2) * b.seatPitch.v + shift
      const lz = r * b.rowPitch.v
      const x = b.origin.x.v + lx * cos + lz * sin
      const z = b.origin.z.v - lx * sin + lz * cos
      out.push({
        blockId: b.id,
        label: b.label,
        row: b.numbering.rowStart + r,
        rowIndex: r,
        number: seatNumber(i, n, b.numbering),
        pos: { x, y: b.floorY.v + r * b.riser.v, z },
        seatHeight: b.seatHeight.v,
      })
    }
  }
  return out
}

/** 원호 블록: 각 열의 반지름에 맞춰 좌석 수를 정한다 */
function arcSeats(b: ArcBlock): Seat[] {
  const out: Seat[] = []
  const span = (b.endDeg.v - b.startDeg.v) * DEG
  for (let r = 0; r < b.rows; r++) {
    const radius = b.radius.v + r * b.rowPitch.v
    const n = Math.max(1, Math.floor((Math.abs(span) * radius) / b.seatPitch.v))
    for (let i = 0; i < n; i++) {
      const a = b.startDeg.v * DEG + span * ((i + 0.5) / n)
      out.push({
        blockId: b.id,
        label: b.label,
        row: b.numbering.rowStart + r,
        rowIndex: r,
        number: seatNumber(i, n, b.numbering),
        pos: { x: b.center.x.v + radius * Math.sin(a), y: b.floorY.v + r * b.riser.v, z: b.center.z.v + radius * Math.cos(a) },
        seatHeight: b.seatHeight.v,
      })
    }
  }
  return out
}

export function blockSeats(b: SeatBlock): Seat[] {
  return b.kind === 'grid' ? gridSeats(b) : arcSeats(b)
}

export function allSeats(blocks: SeatBlock[]): Seat[] {
  return blocks.flatMap(blockSeats)
}

export function findSeat(seats: Seat[], blockId: string, row: number, number: number): Seat | undefined {
  return seats.find((s) => s.blockId === blockId && s.row === row && s.number === number)
}

export const seatKey = (s: Pick<Seat, 'blockId' | 'row' | 'number'>) => `${s.blockId}:${s.row}:${s.number}`

/** 블록의 열·번호 범위 (입력 안내용) */
export function blockRange(b: SeatBlock) {
  const seats = blockSeats(b)
  const rows = seats.map((s) => s.row)
  const nums = seats.map((s) => s.number)
  return { rowMin: Math.min(...rows), rowMax: Math.max(...rows), numMin: Math.min(...nums), numMax: Math.max(...nums) }
}

/**
 * 몬테카를로 한 회차의 블록 기하 오차(명목값과의 차이).
 * 반영: 위치(x·z), 바닥 높이, 열 단차, 열 간격, 좌면 높이, 회전(격자 회전·원호 시작/끝 각도), 원호 반지름, 격자 좌석 간격.
 * 반영하지 않음: 원호 블록의 좌석 간격 오차(좌석 수 자체가 바뀌어 같은 좌석을 대응시킬 수 없음).
 */
export interface BlockDelta {
  dx: number
  dz: number
  dy: number
  dRiser: number
  dRowPitch: number
  dSeatHeight: number
  dRotDeg: number
  dRadius: number
  seatPitchScale: number
}

const ZERO_DELTA: BlockDelta = { dx: 0, dz: 0, dy: 0, dRiser: 0, dRowPitch: 0, dSeatHeight: 0, dRotDeg: 0, dRadius: 0, seatPitchScale: 1 }

const pickDelta = (e: Est, rng: Rng) => rng.within(0, e.err)

/** 블록마다 기하 오차를 한 번 뽑는다. 블록 순서대로 난수를 소비한다 */
export function sampleBlockDeltas(blocks: SeatBlock[], rng: Rng): Map<string, BlockDelta> {
  const out = new Map<string, BlockDelta>()
  for (const b of blocks) {
    const common = {
      dy: pickDelta(b.floorY, rng),
      dRiser: pickDelta(b.riser, rng),
      dRowPitch: pickDelta(b.rowPitch, rng),
      dSeatHeight: pickDelta(b.seatHeight, rng),
    }
    if (b.kind === 'grid') {
      const dPitch = pickDelta(b.seatPitch, rng)
      out.set(b.id, {
        ...common,
        dx: pickDelta(b.origin.x, rng),
        dz: pickDelta(b.origin.z, rng),
        dRotDeg: pickDelta(b.rotationDeg, rng),
        dRadius: 0,
        seatPitchScale: b.seatPitch.v > 0 ? (b.seatPitch.v + dPitch) / b.seatPitch.v : 1,
      })
    } else {
      // 시작·끝 각도 오차는 블록 전체가 원 중심을 따라 도는 것으로 본다
      const dStart = pickDelta(b.startDeg, rng)
      const dEnd = pickDelta(b.endDeg, rng)
      out.set(b.id, {
        ...common,
        dx: pickDelta(b.center.x, rng),
        dz: pickDelta(b.center.z, rng),
        dRotDeg: (dStart + dEnd) / 2,
        dRadius: pickDelta(b.radius, rng),
        seatPitchScale: 1,
      })
    }
  }
  return out
}

/** 명목 좌석에 블록 오차를 적용한 바닥 위치·좌면 높이 */
export function perturbSeat(seat: Seat, block: SeatBlock | undefined, d: BlockDelta | undefined): { pos: Vec3; seatHeight: number } {
  if (!block || !d) return { pos: seat.pos, seatHeight: seat.seatHeight }
  const y = seat.pos.y + d.dy + seat.rowIndex * d.dRiser
  const seatHeight = seat.seatHeight + d.dSeatHeight
  if (block.kind === 'grid') {
    const rot = block.rotationDeg.v * DEG
    const vx = seat.pos.x - block.origin.x.v
    const vz = seat.pos.z - block.origin.z.v
    // 명목 회전을 되돌려 지역 좌표를 구한다
    const lx = vx * Math.cos(rot) - vz * Math.sin(rot)
    const lz = vx * Math.sin(rot) + vz * Math.cos(rot)
    const lx2 = lx * d.seatPitchScale
    const lz2 = lz + seat.rowIndex * d.dRowPitch
    const r2 = (block.rotationDeg.v + d.dRotDeg) * DEG
    return {
      pos: {
        x: block.origin.x.v + d.dx + lx2 * Math.cos(r2) + lz2 * Math.sin(r2),
        y,
        z: block.origin.z.v + d.dz - lx2 * Math.sin(r2) + lz2 * Math.cos(r2),
      },
      seatHeight,
    }
  }
  const vx = seat.pos.x - block.center.x.v
  const vz = seat.pos.z - block.center.z.v
  const a = Math.atan2(vx, vz) + d.dRotDeg * DEG
  const r = Math.hypot(vx, vz) + d.dRadius + seat.rowIndex * d.dRowPitch
  return {
    pos: { x: block.center.x.v + d.dx + r * Math.sin(a), y, z: block.center.z.v + d.dz + r * Math.cos(a) },
    seatHeight,
  }
}

export { ZERO_DELTA }

/** 몬테카를로 한 회차에서 확정된 스탠딩 구역 기하 */
export interface ZoneGeom {
  id: string
  x: number
  z: number
  w: number
  d: number
  floorY: number
}

export const nominalZone = (z: StandingZone): ZoneGeom => ({ id: z.id, x: z.x.v, z: z.z.v, w: z.w.v, d: z.d.v, floorY: z.floorY.v })

export function sampleZone(z: StandingZone, rng: Rng): ZoneGeom {
  return {
    id: z.id,
    x: rng.within(z.x.v, z.x.err),
    z: rng.within(z.z.v, z.z.err),
    w: Math.max(0, rng.within(z.w.v, z.w.err)),
    d: Math.max(0, rng.within(z.d.v, z.d.err)),
    floorY: rng.within(z.floorY.v, z.floorY.err),
  }
}

/** 스탠딩 구역 안 위치: depthFraction 0 = 무대 쪽 끝, 1 = 뒤쪽 끝. sideFraction -1..1 */
export function standingPoint(z: StandingZone | ZoneGeom, depthFraction: number, sideFraction = 0): Vec3 {
  const g = 'density' in z ? nominalZone(z) : z
  return {
    x: g.x + (sideFraction * g.w) / 2,
    y: g.floorY,
    z: g.z - g.d / 2 + depthFraction * g.d,
  }
}

/** 스탠딩 관객 위치를 밀도에 맞춰 흔들린 격자로 배치한다. 밀도 0 이하면 빈 구역 */
export function standingPositions(z: ZoneGeom, density: number, rng: Rng): Vec3[] {
  if (!Number.isFinite(density)) throw new Error(`스탠딩 밀도가 유한한 수가 아닙니다: ${z.id}`)
  if (density <= 0) return []
  const spacing = 1 / Math.sqrt(density)
  const out: Vec3[] = []
  for (let zz = z.z - z.d / 2 + spacing / 2; zz < z.z + z.d / 2; zz += spacing) {
    for (let xx = z.x - z.w / 2 + spacing / 2; xx < z.x + z.w / 2; xx += spacing) {
      out.push({ x: xx + (rng.next() - 0.5) * spacing * 0.6, y: z.floorY, z: zz + (rng.next() - 0.5) * spacing * 0.6 })
    }
  }
  return out
}
