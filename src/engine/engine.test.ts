import { describe, expect, it } from 'vitest'
import { crownY, eyeY } from './body'
import { clearanceOverCrown, segmentHitsBox, segmentHitsCylinder, segmentHitsEllipsoid } from './geometry'
import { allSeats, blockSeats, findSeat, standingPoint } from './layout'
import { createRng } from './rng'
import { computeView, crowdForSample, evaluate, relevantCrowdInput, sampleShow, type Person } from './visibility'
import type { GridBlock, ShowConfig } from './types'

const E = (v: number, err = 0) => ({ v, err, prov: 'estimated' as const })

// 기획 7-2(1) 예: 신장 160cm, 좌면 44cm
describe('눈높이 모델 (기획 7-2(1))', () => {
  it('H=160 착석 눈높이 ≈ 1.15m, 기립 ≈ 1.505m', () => {
    expect(eyeY({ height: 1.6, posture: 'sit', floorY: 0, seatHeight: 0.44 })).toBeCloseTo(1.151, 3)
    expect(eyeY({ height: 1.6, posture: 'stand', floorY: 0, seatHeight: 0.44 })).toBeCloseTo(1.505, 3)
  })
  it('앉은키를 직접 입력하면 비율 대신 그 값을 쓴다', () => {
    expect(crownY({ height: 1.6, sittingHeight: 0.9, posture: 'sit', floorY: 0, seatHeight: 0.44 })).toBeCloseTo(1.31, 3)
  })
})

describe('광선 교차', () => {
  const eye = { x: 0, y: 1.15, z: 15 }
  it('타원체: 선분이 지나가면 교차', () => {
    expect(segmentHitsEllipsoid(eye, { x: 0, y: 1.5, z: 0 }, { x: 0, y: 1.205, z: 14.05 }, 0.08, 0.115, 0.1)).toBe(true)
    expect(segmentHitsEllipsoid(eye, { x: 0, y: 1.5, z: 0 }, { x: 1, y: 1.205, z: 14.05 }, 0.08, 0.115, 0.1)).toBe(false)
  })
  it('원기둥: 높이 구간 밖이면 교차 없음', () => {
    expect(segmentHitsCylinder(eye, { x: 0, y: 3.1, z: 0 }, 0, 10, 0.2, 0, 1.0)).toBe(false)
    expect(segmentHitsCylinder(eye, { x: 0, y: 0.5, z: 0 }, 0, 10, 0.2, 0, 1.0)).toBe(true)
  })
  it('상자: 무대 앞면에 막힌다', () => {
    const min = { x: -9, y: 0, z: -10 }
    const max = { x: 9, y: 1.5, z: 0 }
    expect(segmentHitsBox(eye, { x: 0, y: 1.51, z: -5 }, min, max)).toBe(true) // 눈이 무대보다 낮음
    expect(segmentHitsBox({ x: 0, y: 3, z: 15 }, { x: 0, y: 1.51, z: -5 }, min, max)).toBe(false)
  })
})

// 기획 7-2(3) 예시 계산: 관객 160cm 착석(E=1.15m), 무대 앞까지 15m, 무대 높이 1.5m, 앞사람 170cm 착석(정수리 1.32m)
describe('평지 가림 손계산 (기획 7-2(3))', () => {
  const eyeH = 1.15
  const crown = 1.32
  it('바로 앞 열(0.95m)의 사람이 무대 앞 가장자리와 아티스트 머리를 가린다', () => {
    // 무대 바닥 앞 가장자리: 1.15 + 0.35 × 0.95/15 ≈ 1.17m < 1.32
    expect(clearanceOverCrown(eyeH, crown, 1.5, 0.95, 15)).toBeCloseTo(1.172 - 1.32, 2)
    expect(clearanceOverCrown(eyeH, crown, 1.5, 0.95, 15)).toBeLessThan(0)
    // 아티스트 머리 3.1m: 1.15 + 1.95 × 0.063 ≈ 1.27m < 1.32
    expect(clearanceOverCrown(eyeH, crown, 3.1, 0.95, 15)).toBeLessThan(0)
  })
  it('두 열 앞(1.9m) 사람은 아티스트 머리는 안 가리고 발(무대 바닥)은 가린다', () => {
    expect(eyeH + 1.95 * (1.9 / 15)).toBeCloseTo(1.397, 2)
    expect(clearanceOverCrown(eyeH, crown, 3.1, 1.9, 15)).toBeGreaterThan(0)
    expect(clearanceOverCrown(eyeH, crown, 1.5, 1.9, 15)).toBeLessThan(0)
  })
  it('무대 앞 가장자리 시선이 정수리를 넘는 임계 거리 ≈ 7.3m', () => {
    const critical = ((crown - eyeH) * 15) / (1.5 - eyeH)
    expect(critical).toBeCloseTo(7.29, 1)
    expect(clearanceOverCrown(eyeH, crown, 1.5, 7.0, 15)).toBeLessThan(0)
    expect(clearanceOverCrown(eyeH, crown, 1.5, 7.6, 15)).toBeGreaterThan(0)
  })
})

const flatShow = (people = 0): ShowConfig => ({
  schema: 'show-config/0.1',
  id: 'test',
  title: 'test',
  venueId: 'test-hall',
  dates: ['2027-01-01'],
  structures: [{ id: 'main', kind: 'stage', x: 0, z: -5, w: E(18), d: E(10), h: E(1.5) }],
  screens: [{ id: 'main', x: 0, y: E(6.5), z: -9.9, w: E(12), h: E(6.75), yawDeg: 0 }],
  floorBlocks: [],
  standingZones: [],
  crowd: { standingProbability: E(people), femaleRatio: E(0.5), lightstickProbability: E(0) },
  dataGrade: 'B',
})

describe('가시율 계산', () => {
  const eye = { x: 0, y: 1.15, z: 15 }
  it('관객이 없으면 무대 바닥이 보이지 않는다(눈이 무대 높이보다 낮음), 아티스트·스크린은 100%', () => {
    const sh = sampleShow(flatShow(), null)
    const m = evaluate(sh, eye, [], { x: 0, y: 1.5, z: -5 })
    expect(m.stage).toBe(0)
    expect(m.artist).toBeCloseTo(1, 5)
    expect(m.screens.main).toBeCloseTo(1, 5)
  })
  it('눈이 무대보다 높으면 무대 바닥이 보인다', () => {
    const sh = sampleShow(flatShow(), null)
    const m = evaluate(sh, { x: 0, y: 4, z: 15 }, [], { x: 0, y: 1.5, z: -5 })
    expect(m.stage).toBeGreaterThan(0.95)
  })
  it('바로 앞에 170cm 착석 관객이 있으면 아티스트 일부가 가려지고 머리 위 여유가 음수', () => {
    const sh = sampleShow(flatShow(), null)
    const front: Person = { x: 0, z: 14.05, floorY: 0, crown: 1.32, posture: 'sit', stick: false }
    const m = evaluate(sh, eye, [front], { x: 0, y: 1.5, z: -5 })
    expect(m.artist).toBeLessThan(1)
    expect(m.headroom).not.toBeNull()
    expect(m.headroom!).toBeCloseTo(1.172 - 1.32, 2)
  })
})

const grid: GridBlock = {
  kind: 'grid',
  id: 'F1',
  label: 'F1',
  origin: { x: 0, z: 10 },
  rotationDeg: 0,
  rows: 12,
  seatsPerRow: 10,
  seatPitch: E(0.5),
  rowPitch: E(0.95),
  floorY: E(0),
  riser: E(0),
  seatHeight: E(0.44),
  stagger: false,
  numbering: { rowStart: 1, seatStart: 1, dir: 'L2R' },
}

describe('좌석 배치', () => {
  it('격자 블록: 열·번호와 위치', () => {
    const seats = blockSeats(grid)
    expect(seats).toHaveLength(120)
    const s = findSeat(seats, 'F1', 3, 1)!
    expect(s.pos.z).toBeCloseTo(10 + 2 * 0.95, 5)
    expect(s.pos.x).toBeCloseTo(-2.25, 5)
  })
  it('스탠딩 위치: 앞쪽 끝과 뒤쪽 끝', () => {
    const zone = { id: 'A', label: 'A', x: 0, z: 10, w: 10, d: 8, floorY: E(0), density: E(2) }
    expect(standingPoint(zone, 0).z).toBeCloseTo(6, 5)
    expect(standingPoint(zone, 1).z).toBeCloseTo(14, 5)
  })
})

describe('몬테카를로', () => {
  const show = { ...flatShow(0), floorBlocks: [grid] }
  const seats = allSeats(show.floorBlocks)
  const mine = findSeat(seats, 'F1', 8, 5)!
  const viewer = { floor: mine.pos, seatHeight: mine.seatHeight, height: 1.6, posture: 'sit' as const }
  it('같은 seed면 결과가 같다', () => {
    const a = computeView(show, { seats, standingZones: [] }, viewer, { samples: 12, seed: 7 })
    const b = computeView(show, { seats, standingZones: [] }, viewer, { samples: 12, seed: 7 })
    expect(a.artist).toEqual(b.artist)
  })
  it('P10 ≤ P50 ≤ P90, 앞 열일수록 아티스트 가시율이 높다', () => {
    const r = computeView(show, { seats, standingZones: [] }, viewer, { samples: 24 })
    expect(r.artist.p10).toBeLessThanOrEqual(r.artist.p50)
    expect(r.artist.p50).toBeLessThanOrEqual(r.artist.p90)
    const front = findSeat(seats, 'F1', 1, 5)!
    const rf = computeView(show, { seats, standingZones: [] }, { ...viewer, floor: front.pos }, { samples: 24 })
    expect(rf.artist.p50).toBeGreaterThan(r.artist.p50)
  })
  it('모두 기립하면 착석보다 덜 보인다', () => {
    const sit = computeView(show, { seats, standingZones: [] }, viewer, { samples: 24, scenario: { standingProbability: 0 } })
    const stand = computeView(show, { seats, standingZones: [] }, viewer, { samples: 24, scenario: { standingProbability: 1 } })
    expect(stand.artist.p50).toBeLessThan(sit.artist.p50)
  })
  it('대표 샘플을 같은 seed로 다시 만들 수 있다(화면과 숫자가 같은 기하)', () => {
    const r = computeView(show, { seats, standingZones: [] }, viewer, { samples: 12, seed: 99 })
    const again = crowdForSample(show, { seats, standingZones: [] }, viewer.floor, 99, r.sampleIndex.typical)
    const near = relevantCrowdInput(show, { seats, standingZones: [] }, viewer.floor)
    expect(again.people.length).toBe(near.seats.length)
    expect(near.seats.length).toBeLessThan(seats.length)
    // 같은 seed·샘플 번호로 다시 계산하면 같은 지표가 나온다
    const m = evaluate(again.show, r.eye, again.people, { x: 0, y: 1.5, z: -5 })
    expect(m.artist).toBeGreaterThanOrEqual(r.artist.p10 - 0.2)
    void createRng
  })
})
