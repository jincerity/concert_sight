import { allSeats } from '../engine/layout'
import type { ArcBlock, Box, Est, GridBlock, SeatBlock, Screen, ShowConfig, StandingZone } from '../engine/types'
import type { ComposedShow, Layout, Production, ShowMeta, Venue } from './types'

const DEG = Math.PI / 180

/**
 * 공연장 좌표 → 무대 좌표. P = 본무대 앞 가장자리 중앙(공연장 좌표), φ = 객석 방향.
 * 무대 좌표 (sx, sz) = R(−φ)(v − P): sx = rx·cosφ − rz·sinφ, sz = rx·sinφ + rz·cosφ
 */
export function venueToStage(stage: Layout['stage']) {
  const c = Math.cos(stage.facingDeg * DEG)
  const s = Math.sin(stage.facingDeg * DEG)
  const round = (v: number) => Math.round(v * 1e9) / 1e9
  const point = (x: number, z: number) => {
    const rx = x - stage.x
    const rz = z - stage.z
    return { x: round(rx * c - rz * s), z: round(rx * s + rz * c) }
  }
  /** 위치 Est 두 개를 함께 옮긴다. 오차는 축 성분 크기로 섞는다(90° 단위면 그대로 맞바뀜) */
  const estPoint = (x: Est, z: Est) => {
    const p = point(x.v, z.v)
    const ac = Math.abs(c) < 1e-9 ? 0 : Math.abs(c)
    const as = Math.abs(s) < 1e-9 ? 0 : Math.abs(s)
    return {
      x: { ...x, v: p.x, err: ac * x.err + as * z.err },
      z: { ...z, v: p.z, err: as * x.err + ac * z.err },
    }
  }
  const quarter = stage.facingDeg % 180 !== 0
  return { point, estPoint, angleDeg: (a: number) => a - stage.facingDeg, quarter }
}

function moveBlock(b: SeatBlock, t: ReturnType<typeof venueToStage>): SeatBlock {
  if (b.kind === 'grid') {
    const o = t.estPoint(b.origin.x, b.origin.z)
    const g: GridBlock = { ...b, origin: o, rotationDeg: { ...b.rotationDeg, v: t.angleDeg(b.rotationDeg.v) } }
    return g
  }
  const c = t.estPoint(b.center.x, b.center.z)
  const a: ArcBlock = {
    ...b,
    center: c,
    extension: b.extension && t.quarter ? { ...b.extension, axis: b.extension.axis === 'z' ? 'x' : 'z' } : b.extension,
    startDeg: { ...b.startDeg, v: t.angleDeg(b.startDeg.v) },
    endDeg: { ...b.endDeg, v: t.angleDeg(b.endDeg.v) },
  }
  return a
}

function moveBox(b: Box, t: ReturnType<typeof venueToStage>): Box {
  const p = t.estPoint(b.x, b.z)
  return { ...b, x: p.x, z: p.z, w: t.quarter ? b.d : b.w, d: t.quarter ? b.w : b.d }
}

export function moveScreen(sc: Screen, t: ReturnType<typeof venueToStage>): Screen {
  const p = t.estPoint(sc.x, sc.z)
  return { ...sc, x: p.x, z: p.z, yawDeg: { ...sc.yawDeg, v: t.angleDeg(sc.yawDeg.v) } }
}

/** 스탠딩 밀도 상한(1m²당 인원). 이보다 빽빽하면 위험 수준이라 넘기지 않는다 [가설] */
export const MAX_STANDING_DENSITY = 4.7

/**
 * 관객 수로 스탠딩 밀도를 정한다: 그라운드 인원 = 관객 수 − 열린 좌석 수.
 * 배치에 적힌 밀도는 구역끼리의 상대 비율로 쓰고, 합이 그라운드 인원이 되도록 같은 배율을 곱한다(출처 derived).
 * 상한을 넘는 구역은 상한으로 자르고, 못 채운 인원(shortfall)을 돌려준다 — 공연장 모델의 그라운드 면적이 작다는 신호.
 * 오차 = 관객 수 상대 오차 + 구역 비율 불확실성 15% [가설]
 */
export function fillZonesByAttendance(zones: StandingZone[], attendance: Est, openSeats: number): { zones: StandingZone[]; shortfall: number } {
  const ground = attendance.v - openSeats
  if (ground <= 0 || zones.length === 0) return { zones, shortfall: 0 }
  const weighted = zones.reduce((a, z) => a + z.w.v * z.d.v * z.density.v, 0)
  if (weighted <= 0) return { zones, shortfall: 0 }
  const k = ground / weighted
  const rel = attendance.err / attendance.v + 0.15
  let placed = 0
  const out = zones.map((z) => {
    const v = Math.min(MAX_STANDING_DENSITY, z.density.v * k)
    placed += v * z.w.v * z.d.v
    return { ...z, density: { v, err: v * rel, prov: 'derived' as const } }
  })
  return { zones: out, shortfall: Math.max(0, Math.round(ground - placed)) }
}

/** 네 겹을 합쳐 엔진 입력과 화면용 데이터를 만든다 */
export function composeShow(
  meta: ShowMeta,
  layouts: Record<string, Layout>,
  venues: Record<string, Venue>,
  productions: Record<string, Production>,
): ComposedShow {
  const layout = layouts[meta.layoutId]
  if (!layout) throw new Error(`배치가 없습니다: ${meta.layoutId}`)
  const venue = venues[layout.venueId]
  if (!venue) throw new Error(`공연장이 없습니다: ${layout.venueId}`)
  const production = productions[layout.productionId]
  if (!production) throw new Error(`무대 디자인이 없습니다: ${layout.productionId}`)
  if (layout.stage.facingDeg % 90 !== 0) throw new Error('무대 방향은 90° 단위만 지원합니다')
  const ids = new Set(venue.sections.map((s) => s.id))
  for (const id of layout.closedSections) if (!ids.has(id)) throw new Error(`닫는 구역이 공연장에 없습니다: ${id}`)

  const t = venueToStage(layout.stage)
  const closed = new Set(layout.closedSections)
  const sections = venue.sections.filter((s) => !closed.has(s.id)).map((s) => moveBlock(s, t))
  const closedSections = venue.sections.filter((s) => closed.has(s.id)).map((s) => moveBlock(s, t))
  const origin = t.point(0, 0)
  const seatCount = allSeats([...sections, ...layout.floorBlocks]).length
  const filled = meta.attendance ? fillZonesByAttendance(layout.standingZones, meta.attendance, seatCount) : { zones: layout.standingZones, shortfall: 0 }
  const zones = filled.zones
  const standing = Math.round(zones.reduce((a, z) => a + z.w.v * z.d.v * z.density.v, 0))
  const attendanceNote = meta.attendance && zones !== layout.standingZones ? ['그라운드 스탠딩 인원 = 관객 수(기사) − 열린 좌석 수로 추정'] : []
  if (filled.shortfall > 0) {
    attendanceNote.push(`관객 수에 비해 공연장 모델의 그라운드가 좁아 약 ${filled.shortfall.toLocaleString()}명을 배치하지 못함(밀도 상한 ${MAX_STANDING_DENSITY}명/m²). 그라운드 치수 확인 필요`)
  }

  const config: ShowConfig = {
    schema: 'show-config/0.1',
    id: meta.id,
    title: meta.title,
    venueId: venue.id,
    dates: meta.dates,
    structures: [...production.structures, ...venue.occluders.map((b) => moveBox(b, t))],
    screens: production.screens,
    floorBlocks: layout.floorBlocks,
    standingZones: zones,
    crowd: meta.crowd,
    dataGrade: meta.dataGrade,
    notes: [...meta.notes, ...attendanceNote, ...layout.notes, ...production.notes],
  }
  return {
    meta,
    venue,
    layout,
    production,
    config,
    sections,
    closedSections,
    headcount: { seats: seatCount, standing, shortfall: filled.shortfall },
    venueTransform: { x: origin.x, z: origin.z, rotationYDeg: -layout.stage.facingDeg },
  }
}
