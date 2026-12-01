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
export function arcAxes(b: ArcBlock, radius: number, extensionDelta = 0) {
  const e = b.extension
  const extra = e ? e.length.v + extensionDelta : 0
  return { x: radius + (e?.axis === 'x' ? extra : 0), z: radius + (e?.axis === 'z' ? extra : 0) }
}

function arcSeats(b: ArcBlock): Seat[] {
  const out: Seat[] = []
  const span = (b.endDeg.v - b.startDeg.v) * DEG
  for (let r = 0; r < b.rows; r++) {
    const radius = b.radius.v + r * b.rowPitch.v
    const axes = arcAxes(b, radius)
    const steps = 64
    const cumulative = [0]
    for (let j = 0; j < steps; j++) {
      const angle = b.startDeg.v * DEG + span * (j + .5) / steps
      cumulative.push(cumulative[j] + Math.abs(span) / steps * Math.hypot(axes.x * Math.cos(angle), axes.z * Math.sin(angle)))
    }
    const length = b.extension ? cumulative[steps] : Math.abs(span) * radius
    const n = Math.max(1, Math.floor(length / b.seatPitch.v))
    let segment = 0
    for (let i = 0; i < n; i++) {
      const distance = (i + .5) * length / n
      while (segment < steps - 1 && cumulative[segment + 1] < distance) segment++
      const fraction = b.extension ? (segment + (distance - cumulative[segment]) / (cumulative[segment + 1] - cumulative[segment])) / steps : (i + .5) / n
      const a = b.startDeg.v * DEG + span * fraction
      out.push({
        blockId: b.id,
        label: b.label,
        row: b.numbering.rowStart + r,
        rowIndex: r,
        number: seatNumber(i, n, b.numbering),
        pos: { x: b.center.x.v + axes.x * Math.sin(a), y: b.floorY.v + r * b.riser.v, z: b.center.z.v + axes.z * Math.cos(a) },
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
  dExtension?: number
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
        dExtension: b.extension ? pickDelta(b.extension.length, rng) : 0,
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
  const radius = block.radius.v + seat.rowIndex * block.rowPitch.v
  const nominal = arcAxes(block, radius)
  const a = Math.atan2(vx / nominal.x, vz / nominal.z) + d.dRotDeg * DEG
  const axes = arcAxes(block, radius + d.dRadius + seat.rowIndex * d.dRowPitch, d.dExtension)
  return {
    pos: { x: block.center.x.v + d.dx + axes.x * Math.sin(a), y, z: block.center.z.v + d.dz + axes.z * Math.cos(a) },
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
  const points: Vec3[] = []
  visitStandingPositions(z, density, rng, (x, y, z) => points.push({ x, y, z }))
  return points
}

/** 위치 흔들림의 난수 구간을 먼저 예약한다. 콜백이 자세·키 난수를 써도 기존의 2단계 추첨 순서와 같다. */
export function visitStandingPositions(z: ZoneGeom, density: number, rng: Rng, visit: (x: number, y: number, z: number) => void) {
  if (!Number.isFinite(density)) throw new Error(`스탠딩 밀도가 유한한 수가 아닙니다: ${z.id}`)
  if (density <= 0) return
  const spacing = 1 / Math.sqrt(density)
  const axis = (center: number, length: number) => {
    const values: number[] = []
    for (let v = center - length / 2 + spacing / 2; v < center + length / 2; v += spacing) values.push(v)
    return values
  }
  const xs = axis(z.x, z.w), zs = axis(z.z, z.d)
  const jitter = rng.uniformCopy()
  rng.skip(2 * xs.length * zs.length)
  for (const zz of zs) for (const xx of xs) {
    visit(xx + (jitter.next() - .5) * spacing * .6, z.floorY, zz + (jitter.next() - .5) * spacing * .6)
  }
}
