import type { ArcBlock, Box, Est, GridBlock, Provenance, StandingZone } from '../src/engine/types'

export const est = (v: number, err: number, prov: Provenance = 'estimated'): Est => ({ v, err, prov })

/** 플로어 지정석 블록(평지) */
export function floorBlock(
  id: string,
  x: number,
  z: number,
  opts: { rows?: number; seats?: number; dir?: 'L2R' | 'R2L' } = {},
): GridBlock {
  return {
    kind: 'grid',
    id,
    label: id,
    // 블록 위치는 좌석 안내 문구로 자체 재작도한 추정값
    origin: { x: est(x, 0.5), z: est(z, 0.5) },
    rotationDeg: est(0, 1),
    rows: opts.rows ?? 10,
    seatsPerRow: opts.seats ?? 9,
    seatPitch: est(0.5, 0.03),
    rowPitch: est(0.95, 0.05),
    floorY: est(0, 0.02, 'derived'),
    riser: est(0, 0, 'official'),
    seatHeight: est(0.44, 0.02),
    stagger: false,
    numbering: { rowStart: 1, seatStart: 1, dir: opts.dir ?? 'L2R' },
  }
}

/** 경기장 고정 스탠드(원호) */
export function standBlock(
  id: string,
  label: string,
  startDeg: number,
  endDeg: number,
  opts: { center: { x: number; z: number }; radius: number; rows: number; floorY: number; riser: number },
): ArcBlock {
  return {
    kind: 'arc',
    id,
    label,
    center: { x: est(opts.center.x, 1), z: est(opts.center.z, 1) },
    radius: est(opts.radius, 1),
    startDeg: est(startDeg, 1),
    endDeg: est(endDeg, 1),
    rows: opts.rows,
    seatPitch: est(0.5, 0.03),
    rowPitch: est(0.85, 0.05),
    floorY: est(opts.floorY, 0.5),
    riser: est(opts.riser, 0.05),
    seatHeight: est(0.42, 0.03),
    numbering: { rowStart: 1, seatStart: 1, dir: 'L2R' },
  }
}

/** 상자형 구조물(무대·돌출·세트·콘솔·타워). 위치·크기 모두 Est */
export function box(id: string, kind: Box['kind'], x: Est, z: Est, w: Est, d: Est, h: Est): Box {
  return { id, kind, x, z, w, d, h }
}

/** 스탠딩 구역(직사각형, 무대 좌표). 밀도는 1m²당 인원 */
export function standZone(id: string, label: string, x: number, z: number, w: number, d: number, density: Est): StandingZone {
  return { id, label, x: est(x, 1), z: est(z, 1), w: est(w, 1), d: est(d, 1), floorY: est(0, 0.02, 'derived'), density }
}
