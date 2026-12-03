import { describe, expect, it } from 'vitest'
import { BODY, crownY, eyeY } from './body'
import { clearanceOverCrown, segmentHitsBox, segmentHitsCylinder, segmentHitsEllipsoid, segmentSegmentDistance } from './geometry'
import { allSeats, blockSeats, findSeat, nominalZone, standingPoint, standingPositions } from './layout'
import { createRng } from './rng'
import { computeView, crowdForSample, evaluate, phonePose, relevantCrowdInput, sampleCrowd, sampleShow, type CrowdInput, type Person } from './visibility'
import type { Box, GridBlock, Screen, ShowConfig } from './types'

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
  structures: [{ id: 'main', kind: 'stage', x: E(0), z: E(-5), w: E(18), d: E(10), h: E(1.5) }],
  screens: [{ id: 'main', x: E(0), y: E(6.5), z: E(-9.9), w: E(12), h: E(6.75), yawDeg: E(0) }],
  floorBlocks: [],
  standingZones: [],
  crowd: { standingProbability: E(people), femaleRatio: E(0.5), phoneProbability: E(0) },
  dataGrade: 'B',
})

describe('가시율 계산', () => {
  const eye = { x: 0, y: 1.15, z: 15 }
  it('관객이 없으면 무대 바닥이 보이지 않는다(눈이 무대 높이보다 낮음), 아티스트·스크린은 100%', () => {
    const sh = sampleShow(flatShow(), null)
    const m = evaluate(sh, eye, [])
    expect(m.stage).toBe(0)
    expect(m.artist).toBeCloseTo(1, 5)
    expect(m.screens.main).toBeCloseTo(1, 5)
  })
  it('눈이 무대보다 높으면 무대 바닥이 보인다', () => {
    const sh = sampleShow(flatShow(), null)
    const m = evaluate(sh, { x: 0, y: 4, z: 15 }, [])
    expect(m.stage).toBeGreaterThan(0.95)
  })
  it('바로 앞에 170cm 착석 관객이 있으면 아티스트 일부가 가려지고 머리 위 여유가 음수', () => {
    const sh = sampleShow(flatShow(), null)
    const front: Person = { x: 0, z: 14.05, floorY: 0, crown: 1.32, posture: 'sit', phone: null }
    const m = evaluate(sh, eye, [front])
    expect(m.artist).toBeLessThan(1)
    expect(m.headroom).not.toBeNull()
    expect(m.headroom!).toBeCloseTo(1.172 - 1.32, 2)
  })
})

const grid: GridBlock = {
  kind: 'grid',
  id: 'F1',
  label: 'F1',
  origin: { x: E(0), z: E(10) },
  rotationDeg: E(0),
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
    const zone = { id: 'A', label: 'A', x: E(0), z: E(10), w: E(10), d: E(8), floorY: E(0), density: E(2) }
    expect(standingPoint(zone, 0).z).toBeCloseTo(6, 5)
    expect(standingPoint(zone, 1).z).toBeCloseTo(14, 5)
  })
})

describe('몬테카를로', () => {
  const show = { ...flatShow(0), floorBlocks: [grid] }
  const seats = allSeats(show.floorBlocks)
  const mine = findSeat(seats, 'F1', 8, 5)!
  const viewer = { floor: mine.pos, seatHeight: mine.seatHeight, height: 1.6, posture: 'sit' as const, seat: mine }
  const crowd: CrowdInput = { seats, standingZones: [], blocks: [grid] }
  it('같은 seed면 결과가 같다', () => {
    const a = computeView(show, crowd, viewer, { samples: 12, seed: 7 })
    const b = computeView(show, crowd, viewer, { samples: 12, seed: 7 })
    expect(a.artist).toEqual(b.artist)
  })
  it('P10 ≤ P50 ≤ P90, 앞 열일수록 아티스트 가시율이 높다', () => {
    const r = computeView(show, crowd, viewer, { samples: 24 })
    expect(r.artist.p10).toBeLessThanOrEqual(r.artist.p50)
    expect(r.artist.p50).toBeLessThanOrEqual(r.artist.p90)
    const front = findSeat(seats, 'F1', 1, 5)!
    const rf = computeView(show, crowd, { ...viewer, floor: front.pos }, { samples: 24 })
    expect(rf.artist.p50).toBeGreaterThan(r.artist.p50)
  })
  it('모두 기립하면 착석보다 덜 보인다', () => {
    const sit = computeView(show, crowd, viewer, { samples: 24, scenario: { standingProbability: 0 } })
    const stand = computeView(show, crowd, viewer, { samples: 24, scenario: { standingProbability: 1 } })
    expect(stand.artist.p50).toBeLessThan(sit.artist.p50)
  })
  it('대표 샘플을 같은 seed로 다시 만들 수 있다(화면과 숫자가 같은 기하)', () => {
    const r = computeView(show, crowd, viewer, { samples: 12, seed: 99 })
    const near = relevantCrowdInput(show, crowd, viewer.floor)
    expect(near.seats.length).toBeLessThan(seats.length)
    // 감사 r1 지적 3: 대표 샘플의 눈·무대·관객으로 다시 계산하면 반환한 대표 지표와 완전히 같다
    for (const which of ['typical', 'worst', 'best'] as const) {
      const rep = r.representative[which]
      const again = crowdForSample(show, crowd, viewer, 99, rep.k)
      expect(again.people.length).toBe(near.seats.length - 1) // 내 자리는 비움
      expect(again.eye).toEqual(rep.eye)
      expect(evaluate(again.show, again.eye, again.people)).toEqual(rep.metrics)
    }
    // 샘플 눈높이는 오차를 반영해 명목값과 다르다
    expect(r.representative.typical.eye.y).not.toBe(r.eye.y)
    void createRng
  })
})

// ---- Codex 감사 T-005 r1 회귀 테스트 ----

const box = (id: string, kind: Box['kind'], x: number, z: number, w: number, d: number, h: number): Box => ({
  id, kind, x: E(x), z: E(z), w: E(w), d: E(d), h: E(h),
})
const showWith = (structures: Box[], screens: Screen[] = []): ShowConfig => ({ ...flatShow(0), structures, screens })

describe('감사 r1 지적 1: 무대 가중치에 샘플 면적을 곱한다', () => {
  it('큰 본무대가 가려지고 작은 돌출무대만 보이면 무대 가시율은 작다(부품 샘플 밀도에 끌려가지 않음)', () => {
    const sh = sampleShow(
      showWith([box('main', 'stage', 0, -15, 60, 30, 1), box('runway', 'runway', 0, 4, 2, 8, 1), box('wall', 'wall', 0, 0, 60, 0.1, 10)]),
      null,
    )
    const m = evaluate(sh, { x: 0, y: 20, z: 50 }, [])
    expect(m.stage).toBeGreaterThan(0)
    expect(m.stage).toBeLessThan(0.05) // 감사 기대값 약 2.24%, 면적 누락 시 27.9%
  })
  it('같은 무대를 둘로 나눠 적어도 가시율이 거의 같다', () => {
    const eye = { x: 0, y: 6, z: 30 }
    const wall = box('wall', 'wall', -6, 0, 12, 0.1, 10) // 왼쪽 절반만 가림
    const one = evaluate(sampleShow(showWith([box('main', 'stage', 0, -5, 24, 10, 1.5), wall]), null), eye, [])
    const two = evaluate(
      sampleShow(showWith([box('main', 'stage', -6, -5, 12, 10, 1.5), box('main2', 'runway', 6, -5, 12, 10, 1.5), wall]), null),
      eye,
      [],
    )
    expect(Math.abs(one.stage - two.stage)).toBeLessThan(0.03)
    expect(Math.abs(one.artist - two.artist)).toBeLessThan(0.03)
  })
})

describe('감사 r1 지적 2: 관객 후보는 대상별 시선 영역으로 고른다', () => {
  it('측면 스크린을 옆 사람이 가리면 0%', () => {
    const side: Screen = { id: 'side', x: E(5), y: E(1.15), z: E(15), w: E(0.1), h: E(0.1), yawDeg: E(-90) }
    const sh = sampleShow(showWith([box('main', 'stage', 0, -5, 18, 10, 1.5)], [side]), null)
    const neighbor: Person = { x: 1, z: 15, floorY: 0, crown: 1.32, posture: 'sit', phone: null }
    expect(evaluate(sh, { x: 0, y: 1.15, z: 15 }, [neighbor]).screens.side).toBe(0)
  })
  it('사전 필터로 버린 좌석은 가장 크게 서서 응원봉을 들어도 어떤 대상도 가리지 않는다', () => {
    const show = showWith(
      [box('main', 'stage', 0, -5, 18, 10, 1.5), box('runway', 'runway', 0, 6, 3, 10, 1.5)],
      [
        { id: 'l', x: E(-14), y: E(6), z: E(-2), w: E(6), h: E(8), yawDeg: E(20) },
        { id: 'r', x: E(14), y: E(6), z: E(-2), w: E(6), h: E(8), yawDeg: E(-20) },
      ],
    )
    const wide: GridBlock = { ...grid, id: 'W', origin: { x: E(0), z: E(4) }, rows: 30, seatsPerRow: 60 }
    const all = blockSeats(wide)
    const me = findSeat(all, 'W', 20, 10)!
    const kept = new Set(relevantCrowdInput(show, { seats: all, standingZones: [], blocks: [wide] }, me.pos).seats)
    const dropped = all.filter((s) => !kept.has(s))
    expect(dropped.length).toBeGreaterThan(0)
    const giants: Person[] = dropped.map((s) => ({ x: s.pos.x, z: s.pos.z, floorY: 0, crown: 2.3, posture: 'stand', phone: phonePose(s.pos.x, s.pos.z, 2.3, { x: 0, z: -5 }, 1, 0.25) }))
    const sh = sampleShow(show, null)
    const eye = { x: me.pos.x, y: 1.15, z: me.pos.z }
    expect(evaluate(sh, eye, giants)).toEqual(evaluate(sh, eye, []))
  })
})

describe('감사 r1 지적 4: 기하 오차가 몬테카를로에 전달된다', () => {
  const run = (riserErr: number, stageErr: number) => {
    const g: GridBlock = { ...grid, riser: E(0.2, riserErr) }
    const show: ShowConfig = { ...flatShow(0), structures: [{ ...flatShow(0).structures[0], w: E(18, stageErr) }], floorBlocks: [g] }
    const seats = allSeats([g])
    const me = findSeat(seats, 'F1', 8, 5)!
    return computeView(
      show,
      { seats, standingZones: [], blocks: [g] },
      { floor: me.pos, seatHeight: me.seatHeight, height: 1.6, posture: 'sit', seat: me },
      { samples: 12, seed: 99 },
    )
  }
  it('단차 오차를 키우면 결과 분포가 달라진다', () => {
    expect(run(0.1, 0)).not.toEqual(run(0, 0))
    expect(run(0.1, 0).headroom).not.toEqual(run(0, 0).headroom)
  })
  it('무대 폭 오차도 반영된다', () => {
    expect(run(0, 3).artist).not.toEqual(run(0, 0).artist)
  })
  it('같은 블록의 내 자리와 앞사람은 같은 오차로 함께 움직인다', () => {
    const g: GridBlock = { ...grid, origin: { x: E(0, 2), z: E(10, 2) }, riser: E(0.2, 0.1) }
    const show: ShowConfig = { ...flatShow(0), floorBlocks: [g] }
    const seats = allSeats([g])
    const me = findSeat(seats, 'F1', 8, 5)!
    const crowd = { seats, standingZones: [], blocks: [g] }
    const v = { floor: me.pos, seatHeight: me.seatHeight, height: 1.6, posture: 'sit' as const, seat: me }
    const d = crowdForSample(show, crowd, v, 5, 3)
    const front = findSeat(seats, 'F1', 7, 5)!
    // 바로 앞 열 사람의 바닥은 내 바닥보다 (단차 샘플값)만큼 낮고, 수평 거리는 열 간격 근처
    const p = d.people.find((q) => Math.abs(q.x - d.eye.x) < 0.01 && q.z < d.eye.z && d.eye.z - q.z < 1.2)!
    expect(p).toBeDefined()
    const delta = d.blockDeltas.get('F1')!
    expect(p.floorY).toBeCloseTo(front.pos.y + delta.dy + front.rowIndex * delta.dRiser, 9)
  })
})

describe('감사 r1 지적 5: 밀도 0이면 빈 구역', () => {
  const zone = { id: 'Z', label: 'Z', x: E(0), z: E(10), w: E(4), d: E(4), floorY: E(0), density: E(0) }
  it('밀도 0 → 0명, 양수 → 대략 면적×밀도', () => {
    expect(standingPositions(nominalZone(zone), 0, createRng(1))).toHaveLength(0)
    expect(standingPositions(nominalZone(zone), 2, createRng(1)).length).toBeGreaterThanOrEqual(25)
    expect(() => standingPositions(nominalZone(zone), Number.NaN, createRng(1))).toThrow()
  })
})

describe('감사 r1 지적 6: 무대 정면 기준 각도 0–180°', () => {
  const show = flatShow(0)
  const view = (x: number, z: number) =>
    computeView(show, { seats: [], standingZones: [], blocks: [] }, { floor: { x, y: 0, z }, seatHeight: 0.44, height: 1.6, posture: 'sit' }, { samples: 1 })
      .viewAngleDeg
  it('정면 0°, 옆 90°, 뒤 180°', () => {
    expect(view(0, 20)).toBeCloseTo(0, 5)
    expect(view(20, 0)).toBeCloseTo(90, 5)
    expect(view(0, -20)).toBeCloseTo(180, 5)
  })
})

// ---- 관객 두 자세: 직접 보기 / 휴대폰 촬영 (설계 2026-12-01 5절) ----

describe('선분 사이 거리', () => {
  it('교차하면 0, 평행이면 간격, 끝점 밖이면 끝점까지', () => {
    expect(segmentSegmentDistance({ x: -1, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, { x: 0, y: -1, z: 0 }, { x: 0, y: 1, z: 0 })).toBeCloseTo(0, 9)
    expect(segmentSegmentDistance({ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, { x: 0, y: 0.5, z: 0 }, { x: 1, y: 0.5, z: 0 })).toBeCloseTo(0.5, 9)
    expect(segmentSegmentDistance({ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, { x: 3, y: 0, z: 0 }, { x: 3, y: 1, z: 0 })).toBeCloseTo(2, 9)
  })
})

describe('휴대폰 든 관객', () => {
  const eye = { x: 0, y: 1.505, z: 15 } // 160cm 기립
  const stage = { x: 0, z: -5 }
  it('손은 무대 쪽 앞으로 0.30m, 옆으로 0.15m, 정수리 + 들어 올린 높이에 있다', () => {
    const pose = phonePose(0, 14, 1.75, stage, 1, 0.1)
    expect(pose.hand.z).toBeCloseTo(14 - BODY.phone.forward, 9)
    expect(pose.hand.x).toBeCloseTo(BODY.phone.side, 9) // 무대를 보는 사람의 오른쪽 = +X
    expect(pose.hand.y).toBeCloseTo(1.85, 9)
    expect(pose.shoulder.y).toBeCloseTo(1.75 - BODY.crownToShoulder, 9)
  })
  it('앞사람이 휴대폰을 들면 직접 볼 때보다 아티스트가 더 가려진다', () => {
    const sh = sampleShow(flatShow(), null)
    const base = { x: 0.12, z: 13.6, floorY: 0, crown: 1.62, posture: 'stand' as const }
    const watch = evaluate(sh, eye, [{ ...base, phone: null }])
    const film = evaluate(sh, eye, [{ ...base, phone: phonePose(base.x, base.z, base.crown, stage, -1, 0.1) }])
    expect(film.artist).toBeLessThan(watch.artist)
  })
  it('휴대폰은 판정 후보 범위 안에 있다(멀리 뻗은 손도 누락되지 않음)', () => {
    const pose = phonePose(0, 0, 1.7, { x: 0, z: -10 }, 1, 0)
    const reach = Math.hypot(pose.hand.x, pose.hand.z) + BODY.phone.armRadius
    expect(reach).toBeLessThan(0.45)
  })
  it('휴대폰 확률을 바꿔도 다른 관객의 키·자세는 그대로다(난수 소비 고정)', () => {
    const show = { ...flatShow(0), floorBlocks: [grid] }
    const seats = allSeats([grid]).map((s) => ({ key: `${s.row}:${s.number}`, pos: s.pos, seatHeight: s.seatHeight }))
    const a = sampleCrowd(show, seats, [], { floor: { x: 99, y: 0, z: 99 } }, { phoneProbability: 0 }, createRng(3))
    const b = sampleCrowd(show, seats, [], { floor: { x: 99, y: 0, z: 99 } }, { phoneProbability: 1 }, createRng(3))
    expect(b.map((p) => p.crown)).toEqual(a.map((p) => p.crown))
    expect(a.every((p) => p.phone === null)).toBe(true)
    expect(b.every((p) => p.phone !== null)).toBe(true)
  })
})

it('어깨와 머리 사이에서 목을 통과하는 시선만 가린다', () => {
  const crown = 1.70
  const y = crown - .25
  const sh = sampleShow(showWith([], [{ id: 'probe', x: E(0), y: E(y), z: E(0), w: E(.002), h: E(.002), yawDeg: E(0) }]), null)
  const person: Person = { x: 0, z: 1, floorY: 0, crown, posture: 'stand', phone: null }
  const eye = { x: 0, y, z: 2 }
  expect(evaluate(sh, eye, [person]).screens.probe).toBe(0)
  expect(evaluate(sh, eye, [{ ...person, x: BODY.neckRadius + .005 }]).screens.probe).toBe(1)
})

it('시야 밖 스탠딩 구역 다음에 생성한 관객도 전체 3D 재현과 같은 결과를 낸다', () => {
  const makeZone = (id: string, x: number) => ({ id, label: id, x: E(x), z: E(3), w: E(6), d: E(5), floorY: E(0), density: E(2.7) })
  const show = flatShow(0)
  const crowd: CrowdInput = { seats: [], blocks: [], standingZones: [makeZone('far', 300), makeZone('near', 0)] }
  const viewer = { floor: { x: 0, y: 0, z: 6 }, seatHeight: 0, height: 1.6, posture: 'stand' as const }
  const result = computeView(show, crowd, viewer, { samples: 12 })
  for (const rep of Object.values(result.representative)) {
    const full = crowdForSample(show, crowd, viewer, result.seed, rep.k)
    expect(full.people.some(p => p.x > 290)).toBe(true)
    expect(evaluate(full.show, full.eye, full.people)).toEqual(rep.metrics)
  }
})

it('같은 지붕에 속한 막 패널은 샘플에서 이음매 높이를 공유한다', () => {
  const panels: Box[] = [-5, 5].map((z) => ({
    ...box('roof' + z, 'set', -80, z, 20, 10, 6), y: E(24, 1), h: E(6, .5),
    look: 'membrane', canopy: { side: 'west', skew: .1 },
  }))
  const [first, next] = sampleShow(showWith(panels, []), createRng(22)).structures
  expect(first.yv).not.toBe(24)
  expect(next.yv).toBe(first.yv)
  expect(next.hv).toBe(first.hv)
})

it('스탠딩 가장자리를 선택하면 표본의 존 경계, 1인칭 눈 위치와 대표 가시율이 일치한다', () => {
  const zone = { id: 'A', label: '스탠딩 A', x: E(2, 1), z: E(10, 1), w: E(8, 2), d: E(10, 3), floorY: E(0), density: E(1.3) }
  const show = flatShow(0)
  const crowd = { seats: [], blocks: [], standingZones: [zone] }
  for (const [depth, side] of [[0, -1], [1, 1], [.75, .35]]) {
    const viewer = { floor: standingPoint(zone, depth, side), zoneId: zone.id, seatHeight: 0, height: 1.6, posture: 'stand' as const }
    const result = computeView(show, crowd, viewer, { samples: 6, seed: 19 })
    for (const rep of Object.values(result.representative)) {
      const draw = crowdForSample(show, crowd, viewer, result.seed, rep.k)
      const mark = standingPoint(draw.zones[0].geom, depth, side)
      expect(draw.eye.x).toBeCloseTo(mark.x, 10)
      expect(draw.eye.z).toBeCloseTo(mark.z, 10)
      expect(evaluate(draw.show, draw.eye, draw.people)).toEqual(rep.metrics)
    }
  }
})
