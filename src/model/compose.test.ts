import { describe, expect, it } from 'vitest'
import { allSeats, blockSeats } from '../engine/layout'
import type { ArcBlock, Box, GridBlock } from '../engine/types'
import { composeShow, venueToStage } from './compose'
import type { Facing, Layout, Production, ShowMeta, Venue } from './types'

const E = (v: number, err = 0) => ({ v, err, prov: 'estimated' as const })

const arc: ArcBlock = {
  kind: 'arc', extension: { axis: 'z', length: E(32, 3) }, id: 'N', label: 'N', center: { x: E(0, 1), z: E(0, 2) }, radius: E(50), startDeg: E(-40), endDeg: E(40), rows: 3,
  seatPitch: E(0.5), rowPitch: E(0.85), floorY: E(1.2), riser: E(0.4), seatHeight: E(0.42), numbering: { rowStart: 1, seatStart: 1, dir: 'L2R' },
}
const grid: GridBlock = {
  kind: 'grid', id: 'G', label: 'G', origin: { x: E(10), z: E(-20) }, rotationDeg: E(30), rows: 4, seatsPerRow: 5,
  seatPitch: E(0.5), rowPitch: E(0.95), floorY: E(0), riser: E(0.1), seatHeight: E(0.44), stagger: false,
  numbering: { rowStart: 1, seatStart: 1, dir: 'L2R' },
}
const pillar: Box = { id: 'p', kind: 'wall', x: E(5, 0.2), z: E(-30, 0.5), w: E(1), d: E(3), h: E(8) }
const venue: Venue = { id: 'v', name: 'v', city: 'c', kind: 'stadium', tier: 2, ground: { width: 100, depth: 100 }, sections: [arc, grid], occluders: [pillar], notes: [] }
const production: Production = { id: 'p', title: 'p', structures: [], screens: [], notes: [] }
const meta = (layoutId: string): ShowMeta => ({
  id: 's', title: 's', artist: 'a', dates: [], status: 'past', layoutId, summary: '', notes: [], references: [], dataGrade: 'D',
  crowd: { standingProbability: E(0.5), femaleRatio: E(0.5), phoneProbability: E(0) },
})
const layout = (facingDeg: Facing, closed: string[] = []): Layout => ({
  id: `l${facingDeg}`, venueId: 'v', productionId: 'p', stage: { x: 3, z: -40, facingDeg }, floorBlocks: [], standingZones: [], closedSections: closed, notes: [],
})
const compose = (facing: Facing, closed: string[] = []) => {
  const l = layout(facing, closed)
  return composeShow(meta(l.id), { [l.id]: l }, { v: venue }, { p: production })
}

describe('공연장 좌표 → 무대 좌표', () => {
  it('객석 방향 0°: 평행 이동만', () => {
    expect(venueToStage({ x: 0, z: -46, facingDeg: 0 }).point(0, 0)).toEqual({ x: 0, z: 46 })
  })
  it('객석 방향 180°(무대가 반대쪽 끝): 좌우가 뒤집히고 공연장 중심은 여전히 객석 쪽', () => {
    const t = venueToStage({ x: 0, z: 46, facingDeg: 180 })
    expect(t.point(0, 0)).toEqual({ x: 0, z: 46 })
    expect(t.point(10, 0)).toEqual({ x: -10, z: 46 })
  })
  it('객석 방향 90°: 공연장 +X가 객석 쪽', () => {
    expect(venueToStage({ x: -46, z: 0, facingDeg: 90 }).point(0, 0)).toEqual({ x: 0, z: 46 })
  })
})

describe('조합', () => {
  for (const f of [0, 90, 180, 270] as const) {
    it(`객석 방향 ${f}°: 옮긴 블록의 좌석 = 원래 좌석을 하나씩 옮긴 위치`, () => {
      const c = compose(f)
      const t = venueToStage(layout(f).stage)
      const before = allSeats(venue.sections)
      const after = allSeats(c.sections)
      expect(after).toHaveLength(before.length)
      after.forEach((s, i) => {
        const p = t.point(before[i].pos.x, before[i].pos.z)
        expect(s.pos.x).toBeCloseTo(p.x, 6)
        expect(s.pos.z).toBeCloseTo(p.z, 6)
        expect(s.pos.y).toBeCloseTo(before[i].pos.y, 9)
        expect(s.row).toBe(before[i].row)
        expect(s.number).toBe(before[i].number)
      })
    })
  }
  it('90° 배치에서 가림 상자는 폭·깊이와 위치 오차가 맞바뀐다', () => {
    const c = compose(90)
    const p = c.config.structures.find((b) => b.id === 'p')!
    expect(p.w.v).toBe(3)
    expect(p.d.v).toBe(1)
    expect(p.x.err).toBeCloseTo(0.5, 9)
    expect(p.z.err).toBeCloseTo(0.2, 9)
  })
  it('닫은 구역은 객석에서 빠지고 시각 표현용으로만 남는다', () => {
    const c = compose(0, ['N'])
    expect(c.sections.map((s) => s.id)).toEqual(['G'])
    expect(c.closedSections.map((s) => s.id)).toEqual(['N'])
    expect(blockSeats(c.closedSections[0]).length).toBeGreaterThan(0)
  })
  it('없는 구역을 닫으면 오류', () => {
    expect(() => compose(0, ['X'])).toThrow()
  })
})

describe('관객 수로 스탠딩 인원 정하기', () => {
  const zone = (id: string, w: number, d: number, rel: number) => ({
    id, label: id, x: E(0), z: E(10), w: E(w), d: E(d), floorY: E(0), density: E(rel),
  })
  it('그라운드 인원 = 관객 수 − 열린 좌석 수, 상대 밀도 비율 유지', async () => {
    const { fillZonesByAttendance } = await import('./compose')
    const r = fillZonesByAttendance([zone('A', 10, 10, 1.2), zone('B', 10, 10, 0.8)], { v: 1300, err: 65, prov: 'community' }, 1000)
    expect(r.shortfall).toBe(0)
    const [a, b] = r.zones
    expect(a.density.v * 100 + b.density.v * 100).toBeCloseTo(300, 6)
    expect(a.density.v / b.density.v).toBeCloseTo(1.5, 6)
    expect(a.density.prov).toBe('derived')
    expect(a.density.err).toBeCloseTo(a.density.v * (0.05 + 0.15), 6)
  })
  it('밀도 상한을 넘으면 자르고 못 채운 인원을 알려 준다', async () => {
    const { fillZonesByAttendance, MAX_STANDING_DENSITY } = await import('./compose')
    const r = fillZonesByAttendance([zone('A', 10, 10, 1)], { v: 2000, err: 0, prov: 'community' }, 1000)
    expect(r.zones[0].density.v).toBe(MAX_STANDING_DENSITY)
    expect(r.shortfall).toBe(1000 - MAX_STANDING_DENSITY * 100)
  })
})
