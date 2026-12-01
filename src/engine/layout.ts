import type { ArcBlock, GridBlock, Seat, SeatBlock, StandingZone, Vec3 } from './types'
import type { Rng } from './rng'

const DEG = Math.PI / 180

function seatNumber(i: number, n: number, numbering: SeatBlock['numbering']) {
  return numbering.seatStart + (numbering.dir === 'L2R' ? i : n - 1 - i)
}

function gridSeats(b: GridBlock): Seat[] {
  const out: Seat[] = []
  const rot = b.rotationDeg * DEG
  const cos = Math.cos(rot)
  const sin = Math.sin(rot)
  const n = b.seatsPerRow
  for (let r = 0; r < b.rows; r++) {
    const shift = b.stagger && r % 2 === 1 ? b.seatPitch.v / 2 : 0
    for (let i = 0; i < n; i++) {
      // 블록 지역 좌표: 무대를 바라볼 때 왼쪽→오른쪽이 +x, 뒤로 갈수록 +z
      const lx = (i - (n - 1) / 2) * b.seatPitch.v + shift
      const lz = r * b.rowPitch.v
      const x = b.origin.x + lx * cos + lz * sin
      const z = b.origin.z - lx * sin + lz * cos
      out.push({
        blockId: b.id,
        label: b.label,
        row: b.numbering.rowStart + r,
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
  const span = (b.endDeg - b.startDeg) * DEG
  for (let r = 0; r < b.rows; r++) {
    const radius = b.radius + r * b.rowPitch.v
    const n = Math.max(1, Math.floor((Math.abs(span) * radius) / b.seatPitch.v))
    for (let i = 0; i < n; i++) {
      const a = b.startDeg * DEG + span * ((i + 0.5) / n)
      out.push({
        blockId: b.id,
        label: b.label,
        row: b.numbering.rowStart + r,
        number: seatNumber(i, n, b.numbering),
        pos: { x: b.center.x + radius * Math.sin(a), y: b.floorY.v + r * b.riser.v, z: b.center.z + radius * Math.cos(a) },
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

/** 블록의 열·번호 범위 (입력 안내용) */
export function blockRange(b: SeatBlock) {
  const seats = blockSeats(b)
  const rows = seats.map((s) => s.row)
  const nums = seats.map((s) => s.number)
  return { rowMin: Math.min(...rows), rowMax: Math.max(...rows), numMin: Math.min(...nums), numMax: Math.max(...nums) }
}

/** 스탠딩 구역 안 위치: depthFraction 0 = 무대 쪽 끝, 1 = 뒤쪽 끝. sideFraction -1..1 */
export function standingPoint(z: StandingZone, depthFraction: number, sideFraction = 0): Vec3 {
  return {
    x: z.x + (sideFraction * z.w) / 2,
    y: z.floorY.v,
    z: z.z - z.d / 2 + depthFraction * z.d,
  }
}

/** 스탠딩 관객 위치를 밀도에 맞춰 흔들린 격자로 배치한다 */
export function standingPositions(z: StandingZone, density: number, rng: Rng): Vec3[] {
  const spacing = 1 / Math.sqrt(Math.max(density, 0.1))
  const out: Vec3[] = []
  for (let zz = z.z - z.d / 2 + spacing / 2; zz < z.z + z.d / 2; zz += spacing) {
    for (let xx = z.x - z.w / 2 + spacing / 2; xx < z.x + z.w / 2; xx += spacing) {
      out.push({ x: xx + (rng.next() - 0.5) * spacing * 0.6, y: z.floorY.v, z: zz + (rng.next() - 0.5) * spacing * 0.6 })
    }
  }
  return out
}
