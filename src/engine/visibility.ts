// 가시성 계산 (기획 7-2(3)·(4)). 화면(3D)과 같은 설정값을 쓴다.
import { BODY, HEIGHT_DIST, crownY, eyeY, type Posture } from './body'
import { segmentHitsBox, segmentHitsCylinder, segmentHitsEllipsoid, segmentSegmentDistance } from './geometry'
import { nominalZone, perturbSeat, sampleBlockDeltas, sampleZone, seatKey, visitStandingPositions, type BlockDelta, type ZoneGeom } from './layout'
import { createRng, type Rng } from './rng'
import type { Box, Seat, SeatBlock, ShowConfig, StandingZone, Vec3 } from './types'

const DEG = Math.PI / 180

export interface Person {
  x: number
  z: number
  floorY: number
  crown: number
  posture: Posture
  /** 휴대폰으로 찍는 사람이면 든 팔(어깨→손). 직접 보는 사람은 null */
  phone: { shoulder: Vec3; hand: Vec3 } | null
}

/**
 * 휴대폰 든 자세의 어깨·손 위치. facing = 바라보는 점(무대 중심), side = 1 오른손, -1 왼손, raise = 정수리 위 손 높이.
 * 엔진 가림 판정과 3D 화면이 이 함수 하나로 같은 위치를 쓴다.
 */
export function phonePose(x: number, z: number, crown: number, facing: { x: number; z: number }, side: 1 | -1, raise: number) {
  const fx0 = facing.x - x
  const fz0 = facing.z - z
  const len = Math.hypot(fx0, fz0) || 1
  const fx = fx0 / len
  const fz = fz0 / len
  // 무대를 보는 사람의 오른쪽(+Y 위 기준)
  const rx = -fz
  const rz = fx
  const P = BODY.phone
  return {
    shoulder: { x: x + rx * side * P.shoulderSide, y: crown - BODY.crownToShoulder, z: z + rz * side * P.shoulderSide },
    hand: { x: x + rx * side * P.side + fx * P.forward, y: crown + raise, z: z + rz * side * P.side + fz * P.forward },
  }
}

export interface ViewerInput {
  /** 내 바닥 위치(명목값) */
  floor: Vec3
  seatHeight: number
  height: number
  sittingHeight?: number
  posture: Posture
  /** 좌석에 앉은 경우: 블록 기하 오차를 내 위치에도 같이 적용한다 */
  seat?: Seat
  /** 스탠딩 구역 안에 있는 경우: 구역 위치·바닥 오차를 내 위치에도 같이 적용한다 */
  zoneId?: string
}

export interface CrowdScenario {
  /** 착석 관객이 일어날 확률(덮어쓰기). 없으면 공연 설정값 */
  standingProbability?: number
  /** 휴대폰으로 찍는 관객 비율(덮어쓰기) */
  phoneProbability?: number
}

interface Target {
  p: Vec3
  w: number
}

export interface Metrics {
  stage: number
  artist: number
  screens: Record<string, number>
  /** 시선이 바로 앞 관객 정수리 위를 지나는 여유(m), 무대 앞 가장자리 기준. 앞사람이 없으면 null */
  headroom: number | null
}

export interface SampledStructure extends Box {
  xv: number
  zv: number
  yv: number
  hv: number
  wv: number
  dv: number
}

export interface SampledShow {
  structures: SampledStructure[]
  screens: Array<{ id: string; x: number; y: number; z: number; w: number; h: number; yawDeg: number }>
}

/** 오차 범위 안에서 공연 기하(위치·크기·높이·각도)를 한 번 뽑는다. rng가 없으면 명목값 */
export function sampleShow(show: ShowConfig, rng: Rng | null): SampledShow {
  const pick = (e: { v: number; err: number }) => (rng ? rng.within(e.v, e.err) : e.v)
  const pos = (e: { v: number; err: number }) => Math.max(0, pick(e))
  const structures = show.structures.map((s) => ({
    ...s, xv: pick(s.x), zv: pick(s.z), yv: s.y ? pick(s.y) : 0,
    wv: pos(s.w), dv: pos(s.d), hv: pos(s.h),
  }))
  // 한 장의 지붕을 가림 상자로 나눴으므로 인접한 패널은 같은 처마·마루 높이 오차를 공유한다.
  const roofs = new Map<string, SampledStructure>()
  for (const panel of structures) {
    if (!panel.canopy) continue
    const first = roofs.get(panel.canopy.side)
    if (first) {
      panel.yv = first.yv
      panel.hv = first.hv
    } else {
      roofs.set(panel.canopy.side, panel)
    }
  }
  return {
    structures,
    screens: show.screens.map((s) => ({
      id: s.id,
      x: pick(s.x),
      y: pick(s.y),
      z: pick(s.z),
      w: pos(s.w),
      h: pos(s.h),
      yawDeg: pick(s.yawDeg),
    })),
  }
}

function boxBounds(s: SampledStructure) {
  return {
    min: { x: s.xv - s.wv / 2, y: s.yv, z: s.zv - s.dv / 2 },
    max: { x: s.xv + s.wv / 2, y: s.yv + s.hv, z: s.zv + s.dv / 2 },
  }
}

const isPerformArea = (s: Box) => s.kind === 'stage' || s.kind === 'runway'

/**
 * 시야 대상 샘플(무대 윗면, 아티스트 영역, 스크린).
 * 가중치 = 샘플이 대표하는 면적 × cos / 거리² (입체각, 기획 7-2(3)).
 * 부품마다 샘플 밀도가 달라도 면적을 곱하므로 결과가 부품 분할 방식에 의존하지 않는다.
 */
export function buildTargets(sh: SampledShow, eye: Vec3, res = { floor: 10, screen: 6 }) {
  const stage: Target[] = []
  const artist: Target[] = []
  const screens: Record<string, Target[]> = {}
  for (const s of sh.structures.filter(isPerformArea)) {
    const { min, max } = boxBounds(s)
    const nx = Math.max(2, Math.round(res.floor * Math.min(2, s.wv / 6)))
    const nz = Math.max(2, Math.round(res.floor * Math.min(1, s.dv / 8)))
    const cell = (s.wv / nx) * (s.dv / nz)
    for (let i = 0; i < nx; i++) {
      for (let j = 0; j < nz; j++) {
        const x = min.x + ((i + 0.5) / nx) * (max.x - min.x)
        const z = min.z + ((j + 0.5) / nz) * (max.z - min.z)
        const top = max.y + 0.01
        const dx = eye.x - x
        const dy = eye.y - top
        const dz = eye.z - z
        const d2 = dx * dx + dy * dy + dz * dz
        const d = Math.sqrt(d2)
        stage.push({ p: { x, y: top, z }, w: (cell * Math.abs(dy / d)) / d2 })
        // 아티스트는 공연 영역 어디에나 같은 확률로 있다고 보고, 서 있는 사람의 겉보기 크기(1/거리²)로 가중한다
        for (const hy of [0.25, 0.9, 1.55]) {
          const py = max.y + hy
          const ddy = eye.y - py
          artist.push({ p: { x, y: py, z }, w: cell / (dx * dx + ddy * ddy + dz * dz) })
        }
      }
    }
  }
  for (const sc of sh.screens) {
    const yaw = sc.yawDeg * DEG
    const nx = Math.sin(yaw)
    const nz = Math.cos(yaw)
    const list: Target[] = []
    for (let i = 0; i < res.screen; i++) {
      for (let j = 0; j < res.screen; j++) {
        const u = ((i + 0.5) / res.screen - 0.5) * sc.w
        const vy = ((j + 0.5) / res.screen - 0.5) * sc.h
        // 화면 가로 방향 = 법선을 Y축으로 90° 돌린 방향
        const p = { x: sc.x + u * nz + nx * 0.02, y: sc.y + vy, z: sc.z - u * nx + nz * 0.02 }
        const dx = eye.x - p.x
        const dy = eye.y - p.y
        const dz = eye.z - p.z
        const d2 = dx * dx + dy * dy + dz * dz
        const cos = (dx * nx + dz * nz) / Math.sqrt(d2)
        list.push({ p, w: cos > 0 ? cos / d2 : -1 })
      }
    }
    screens[sc.id] = list
  }
  return { stage, artist, screens }
}

/** 사람을 1m 칸으로 나눠 두고, 선분이 지나는 칸의 사람만 꺼낸다(결과는 전수 검사와 같고 속도만 다르다) */
class PeopleGrid {
  private x0 = 0
  private z0 = 0
  private nx = 0
  private nz = 0
  /** 칸별 사람 목록(CSR): start[c]..start[c+1] */
  private start = new Int32Array(1)
  private items = new Int32Array(0)
  /** 칸 안 가림체의 가장 높은 점(응원봉 끝 포함) */
  private tops = new Float64Array(0)
  private stamp: Int32Array
  private tick = 0
  constructor(readonly people: Person[]) {
    this.stamp = new Int32Array(people.length)
    if (people.length === 0) return
    let minX = Infinity
    let minZ = Infinity
    let maxX = -Infinity
    let maxZ = -Infinity
    for (const q of people) {
      minX = Math.min(minX, q.x)
      maxX = Math.max(maxX, q.x)
      minZ = Math.min(minZ, q.z)
      maxZ = Math.max(maxZ, q.z)
    }
    this.x0 = Math.floor(minX)
    this.z0 = Math.floor(minZ)
    this.nx = Math.floor(maxX) - this.x0 + 1
    this.nz = Math.floor(maxZ) - this.z0 + 1
    const n = this.nx * this.nz
    const count = new Int32Array(n + 1)
    const cellOf = new Int32Array(people.length)
    this.tops = new Float64Array(n).fill(-Infinity)
    people.forEach((q, i) => {
      const c = (Math.floor(q.x) - this.x0) * this.nz + (Math.floor(q.z) - this.z0)
      cellOf[i] = c
      count[c + 1]++
      const top = q.phone ? Math.max(q.crown, q.phone.hand.y + BODY.phone.height / 2) : q.crown
      if (top > this.tops[c]) this.tops[c] = top
    })
    for (let c = 0; c < n; c++) count[c + 1] += count[c]
    this.start = count.slice()
    this.items = new Int32Array(people.length)
    const fill = count.slice(0, n)
    for (let i = 0; i < people.length; i++) this.items[fill[cellOf[i]]++] = i
  }
  /** 선분의 수평 투영에서 pad 이내에 중심이 있을 수 있는 사람 번호 */
  blocksRay(a: Vec3, b: Vec3, pad: number) {
    if (this.people.length === 0) return false
    this.tick++
    const len = Math.hypot(b.x - a.x, b.z - a.z)
    const steps = Math.max(1, Math.ceil(len / 0.5))
    // 한 걸음(0.5m)의 절반 + pad 범위의 칸을 모두 본다
    const r = pad + 0.25
    // 실제로 가릴 수 있는 선분 지점은 걸음 지점에서 수평 0.25m 안에 있으므로 높이 차는 이 값 이하
    const slack = len > 0 ? (Math.abs(b.y - a.y) / len) * 0.5 + 0.05 : Infinity
    for (let s = 0; s <= steps; s++) {
      const t = s / steps
      const x = a.x + (b.x - a.x) * t
      const z = a.z + (b.z - a.z) * t
      const y = a.y + (b.y - a.y) * t
      const ix0 = Math.max(0, Math.floor(x - r) - this.x0)
      const ix1 = Math.min(this.nx - 1, Math.floor(x + r) - this.x0)
      const iz0 = Math.max(0, Math.floor(z - r) - this.z0)
      const iz1 = Math.min(this.nz - 1, Math.floor(z + r) - this.z0)
      for (let ix = ix0; ix <= ix1; ix++) {
        for (let iz = iz0; iz <= iz1; iz++) {
          const c = ix * this.nz + iz
          // 시선이 이 칸의 가장 높은 가림체보다 확실히 위를 지나면 건너뛴다
          if (y - slack > this.tops[c]) continue
          for (let j = this.start[c]; j < this.start[c + 1]; j++) {
            const i = this.items[j]
            if (this.stamp[i] === this.tick) continue
            this.stamp[i] = this.tick
            if (personBlocks(a, b, this.people[i])) return true
          }
        }
      }
    }
    return false
  }
}

function personBlocks(eye: Vec3, p: Vec3, q: Person) {
  const hc = { x: q.x, y: q.crown - BODY.head.ry, z: q.z }
  if (segmentHitsEllipsoid(eye, p, hc, BODY.head.rx, BODY.head.ry, BODY.head.rz)) return true
  const shoulder = q.crown - BODY.crownToShoulder
  if (segmentHitsCylinder(eye, p, q.x, q.z, BODY.neckRadius, shoulder, hc.y)) return true
  if (segmentHitsCylinder(eye, p, q.x, q.z, BODY.torsoRadius, q.floorY, shoulder)) return true
  if (q.phone) {
    const P = BODY.phone
    const h = q.phone.hand
    if (segmentHitsCylinder(eye, p, h.x, h.z, P.radius, h.y - P.height / 2, h.y + P.height / 2)) return true
    if (segmentSegmentDistance(eye, p, q.phone.shoulder, h) < P.armRadius) return true
  }
  return false
}

function ratio(eye: Vec3, targets: Target[], grid: PeopleGrid, boxes: ReturnType<typeof boxBounds>[]) {
  // 눈과 대상 묶음 전체보다 위·아래에 있는 지붕과 장비는 어느 광선과도 만나지 않는다.
  let low = eye.y, high = eye.y
  for (const t of targets) { low = Math.min(low, t.p.y); high = Math.max(high, t.p.y) }
  const candidates = boxes.filter(box => box.min.y <= high && box.max.y >= low)
  let vis = 0
  let tot = 0
  for (const t of targets) {
    if (t.w < 0) {
      tot += 1e-9
      continue
    }
    tot += t.w
    if (candidates.some((box) => segmentHitsBox(eye, t.p, box.min, box.max))) continue
    if (!grid.blocksRay(eye, t.p, PERSON_PAD)) vis += t.w
  }
  return tot > 0 ? vis / tot : 0
}

/** 사람 한 명이 가림체로서 중심에서 수평으로 뻗을 수 있는 최대 거리(몸통 0.2m, 휴대폰 든 손 0.335m + 팔 반지름 0.045m)에 여유를 더한 값 */
export const PERSON_PAD = 0.45

/** 시야 대상의 수평 발자국(원) */
export interface Disc {
  x: number
  z: number
  r: number
}

const angDiff = (a: number, b: number) => {
  let d = a - b
  while (d > Math.PI) d -= 2 * Math.PI
  while (d < -Math.PI) d += 2 * Math.PI
  return Math.abs(d)
}

/**
 * 보수적 후보 선별: 눈에서 원(대상) 안의 어느 점으로 가는 선분이든 그 수평 투영에서 pad 이내에 있을 수 있는 사람만 남긴다.
 * 원 안의 점은 눈에서 볼 때 asin(r/D) 안쪽 방향에 있고, 선분 위 점에서 pad 이내인 사람은 asin(pad/거리) 안쪽 방향에 있다.
 * 따라서 이 조건으로 버린 사람은 어떤 대상 선분과도 교차할 수 없다.
 */
export function cullToDiscs<T extends { x: number; z: number }>(eye: { x: number; z: number }, discs: Disc[], items: T[], pad = PERSON_PAD): T[] {
  const ds = discs.map((c) => {
    const D = Math.hypot(c.x - eye.x, c.z - eye.z)
    return { a: Math.atan2(c.x - eye.x, c.z - eye.z), D, r: c.r, inside: D <= c.r + pad, half: D > 0 ? Math.asin(Math.min(1, c.r / D)) : Math.PI }
  })
  return items.filter((q) => {
    const dx = q.x - eye.x
    const dz = q.z - eye.z
    const r = Math.hypot(dx, dz)
    if (r <= pad) return true
    const a = Math.atan2(dx, dz)
    const m = Math.asin(Math.min(1, pad / r))
    for (const c of ds) {
      if (r > c.D + c.r + pad) continue
      if (c.inside || angDiff(a, c.a) <= c.half + m) return true
    }
    return false
  })
}

const performDiscs = (sh: SampledShow): Disc[] =>
  sh.structures.filter(isPerformArea).map((s) => ({ x: s.xv, z: s.zv, r: Math.hypot(s.wv / 2, s.dv / 2) }))

const screenDisc = (sc: SampledShow['screens'][number]): Disc => ({ x: sc.x, z: sc.z, r: sc.w / 2 + 0.05 })

export interface CrowdInput {
  seats: Seat[]
  standingZones: StandingZone[]
  /** 좌석이 속한 블록 전체. 블록 기하 오차를 샘플마다 뽑는 데 쓴다 */
  blocks: SeatBlock[]
}

/** 좌석 하나의 위치가 블록 오차로 움직일 수 있는 최대 수평 거리 */
function maxSeatShift(b: SeatBlock): number {
  const pos = b.kind === 'grid' ? Math.hypot(b.origin.x.err, b.origin.z.err) : Math.hypot(b.center.x.err, b.center.z.err)
  const rows = b.rows * b.rowPitch.err
  if (b.kind === 'grid') {
    const extent = Math.hypot(b.rows * (b.rowPitch.v + b.rowPitch.err), (b.seatsPerRow / 2 + 1) * (b.seatPitch.v + b.seatPitch.err))
    const pitch = (b.seatsPerRow / 2 + 1) * b.seatPitch.err
    return pos + rows + pitch + b.rotationDeg.err * DEG * extent
  }
  const extra = b.extension?.length
  const extent = (extra ? extra.v + extra.err : 0) + b.radius.v + b.radius.err + b.rows * (b.rowPitch.v + b.rowPitch.err)
  return pos + rows + (extra?.err ?? 0) + b.radius.err + Math.max(b.startDeg.err, b.endDeg.err) * DEG * extent
}

/**
 * 좌석 중 내 시야에 영향을 줄 수 있는 곳만 남긴다(모든 시야 대상의 시선 영역 합집합, 기하 오차 최대치만큼 여유).
 * 계산(computeView)과 3D 재현(crowdForSample)이 같은 목록을 써서 같은 관객 배치가 나온다.
 */
export function relevantCrowdInput(show: ShowConfig, crowd: CrowdInput, viewerFloor: Vec3): CrowdInput {
  const seatShift = Math.max(0, ...crowd.blocks.map(maxSeatShift))
  const zoneShifts = crowd.standingZones.map(zone => Math.hypot(zone.x.err + zone.w.err / 2, zone.z.err + zone.d.err / 2))
  const pad = PERSON_PAD + seatShift + Math.max(seatShift, ...zoneShifts)
  const discs: Disc[] = [
    ...show.structures.filter(isPerformArea).map((s) => ({
      x: s.x.v,
      z: s.z.v,
      r: Math.hypot((s.w.v + s.w.err) / 2, (s.d.v + s.d.err) / 2) + Math.hypot(s.x.err, s.z.err),
    })),
    ...show.screens.map((s) => ({ x: s.x.v, z: s.z.v, r: (s.w.v + s.w.err) / 2 + Math.hypot(s.x.err, s.z.err) + 0.05 })),
  ]
  const kept = cullToDiscs(
    viewerFloor,
    discs,
    crowd.seats.map((s) => ({ x: s.pos.x, z: s.pos.z, s })),
    pad,
  )
  return { seats: kept.map((k) => k.s), standingZones: crowd.standingZones, blocks: crowd.blocks }
}

export interface CrowdSeat {
  key: string
  pos: Vec3
  seatHeight: number
}

/** 한 시나리오의 관객 배치를 뽑는다. 내 자리(seatKey 또는 바닥 위치)는 비운다 */
export function sampleCrowd(
  show: ShowConfig,
  seats: CrowdSeat[],
  zones: Array<{ geom: ZoneGeom; density: number }>,
  me: { floor: Vec3; seatKey?: string },
  scenario: CrowdScenario,
  rng: Rng,
  bounds?: { minX: number; maxX: number; minZ: number; maxZ: number },
): Person[] {
  const pStand = scenario.standingProbability ?? show.crowd.standingProbability.v
  const pPhone = scenario.phoneProbability ?? show.crowd.phoneProbability.v
  const facing = stageCenterOf(show)
  // 자세와 관계없이 사람마다 난수를 같은 개수만큼 쓴다(휴대폰 비율을 바꿔도 키·기립이 그대로)
  const phoneOf = (x: number, z: number, crown: number) => {
    const on = rng.next() < pPhone
    const side: 1 | -1 = rng.next() < 0.5 ? 1 : -1
    const raise = rng.within(BODY.phone.raise.v, BODY.phone.raise.err)
    return on ? phonePose(x, z, crown, facing, side, raise) : null
  }
  const female = show.crowd.femaleRatio.v
  const heightOf = () => {
    const d = rng.next() < female ? HEIGHT_DIST.female : HEIGHT_DIST.male
    return rng.normal(d.mean, d.sd)
  }
  const isMe = (s: CrowdSeat) =>
    me.seatKey !== undefined ? s.key === me.seatKey : Math.abs(s.pos.x - me.floor.x) < 0.05 && Math.abs(s.pos.z - me.floor.z) < 0.05
  const people: Person[] = []
  for (const s of seats) {
    if (isMe(s)) continue
    const posture: Posture = rng.next() < pStand ? 'stand' : 'sit'
    const crown = crownY({ height: heightOf(), posture, floorY: s.pos.y, seatHeight: s.seatHeight })
    people.push({ x: s.pos.x, z: s.pos.z, floorY: s.pos.y, crown, posture, phone: phoneOf(s.pos.x, s.pos.z, crown) })
  }
  for (const z of zones) {
    visitStandingPositions(z.geom, z.density, rng, (x, y, z) => {
      if ((x - me.floor.x) ** 2 + (z - me.floor.z) ** 2 < .35 ** 2) return
      const height = heightOf()
      if (bounds && (x < bounds.minX || x > bounds.maxX || z < bounds.minZ || z > bounds.maxZ)) {
        rng.skip(3)
        return
      }
      const crown = crownY({ height, posture: 'stand', floorY: y, seatHeight: 0 })
      people.push({ x, z, floorY: y, crown, posture: 'stand', phone: phoneOf(x, z, crown) })
    })
  }
  return people
}

export function stageCenterOf(show: ShowConfig): Vec3 {
  const main = show.structures.find((s) => s.kind === 'stage')
  return main ? { x: main.x.v, y: main.h.v, z: main.z.v } : { x: 0, y: 1.5, z: -5 }
}

/** 한 번의 관객 배치에 대한 지표. 대상 묶음마다 그 시선 영역 안의 관객만 검사한다 */
export function evaluate(sh: SampledShow, eye: Vec3, people: Person[]): Metrics {
  const boxes = sh.structures.map(boxBounds)
  const t = buildTargets(sh, eye)
  const grid = new PeopleGrid(people)
  const screens: Record<string, number> = {}
  for (const sc of sh.screens) screens[sc.id] = ratio(eye, t.screens[sc.id], grid, boxes)

  // 바로 앞사람: 무대 방향 0.5–2.2m 안에서 시선에 가장 가까운 사람
  const front = sh.structures.find((s) => s.kind === 'stage')
  let headroom: number | null = null
  if (front) {
    // 무대 앞 가장자리 중앙
    const target = { x: front.xv, y: front.yv + front.hv, z: front.zv + front.dv / 2 }
    const tdx = target.x - eye.x
    const tdz = target.z - eye.z
    const td = Math.hypot(tdx, tdz)
    let best: { q: Person; along: number } | null = null
    const nearby = people.filter((q) => Math.abs(q.x - eye.x) <= 2.23 && Math.abs(q.z - eye.z) <= 2.23)
    for (const q of cullToDiscs(eye, performDiscs(sh), nearby)) {
      const along = ((q.x - eye.x) * tdx + (q.z - eye.z) * tdz) / td
      const lat = Math.abs((q.x - eye.x) * tdz - (q.z - eye.z) * tdx) / td
      if (along > 0.5 && along < 2.2 && lat < 0.3 && (!best || along < best.along)) best = { q, along }
    }
    if (best) headroom = eye.y - best.q.crown + (target.y - eye.y) * (best.along / td)
  }
  return {
    stage: ratio(eye, t.stage, grid, boxes),
    artist: ratio(eye, t.artist, grid, boxes),
    screens,
    headroom,
  }
}

export interface Percentiles {
  p10: number
  p50: number
  p90: number
}

/** 몬테카를로 한 회차의 전체 기하(무대·내 눈·관객) */
export interface SampleDraw {
  zones: { geom: ZoneGeom; zone: StandingZone }[]

  show: SampledShow
  eye: Vec3
  people: Person[]
  /** 이 샘플의 좌석 블록 오차(3D 스탠드·배경 관객도 같은 값으로 그린다) */
  blockDeltas: Map<string, BlockDelta>
}

export interface Representative {
  k: number
  eye: Vec3
  metrics: Metrics
}

export interface ViewResult {
  /** 명목 눈 위치(오차 없음). 3D 화면은 representative의 eye를 쓴다 */
  eye: Vec3
  /** 분포의 분위값(P10/P50/P90). 지표마다 따로 정렬한 값이라 한 샘플의 값이 아니다 */
  stage: Percentiles
  artist: Percentiles
  screens: Record<string, Percentiles>
  headroom: Percentiles | null
  /** 무대 앞 가장자리 중앙까지 수평 거리 */
  distance: number
  /** 170cm 사람이 보이는 각도 크기(°) */
  artistAngularDeg: number
  /** 무대 정면 법선과 이루는 각(°, 0 = 정면, 90 = 옆, 180 = 뒤) */
  viewAngleDeg: number
  /** 시나리오 대표 샘플(3D 화면 재현용): 보통 = 합산 점수 P50, 최악 = P10, 최선 = P90. 그 샘플의 실제 눈·지표 */
  representative: { typical: Representative; worst: Representative; best: Representative }
  /** representative의 샘플 번호(이전 호환) */
  sampleIndex: { typical: number; worst: number; best: number }
  samples: number
  seed: number
}

function pct(values: number[]): Percentiles {
  const s = [...values].sort((a, b) => a - b)
  const at = (q: number) => s[Math.min(s.length - 1, Math.max(0, Math.round(q * (s.length - 1))))]
  return { p10: at(0.1), p50: at(0.5), p90: at(0.9) }
}

function nearestIndex(values: number[], target: number) {
  let best = 0
  for (let i = 1; i < values.length; i++) if (Math.abs(values[i] - target) < Math.abs(values[best] - target)) best = i
  return best
}

/**
 * k번째 샘플을 뽑는다. computeView와 crowdForSample이 이 함수 하나를 공유해 같은 기하가 나온다.
 * 난수 소비 순서: 공연 기하 → 좌석 블록 오차 → 스탠딩 구역 기하·밀도 → 내 앉은키·자세 → 관객.
 */
function drawSample(show: ShowConfig, crowd: CrowdInput, viewer: ViewerInput, seed: number, k: number, scenario: CrowdScenario, raysOnly = false): SampleDraw {
  const rng = createRng(seed + k * 7919)
  const sh = sampleShow(show, rng)
  const deltas = sampleBlockDeltas(crowd.blocks, rng)
  const zones = crowd.standingZones.map((z) => ({ zone: z, geom: sampleZone(z, rng), density: rng.within(z.density.v, z.density.err) }))
  // 내 앉은키·자세 오차(기획 7-2(1) 분포)
  const sitRatio = rng.within(BODY.sitRatio, 0.015)
  const slouch = rng.within(0.025, 0.025)

  const blockById = new Map(crowd.blocks.map((b) => [b.id, b]))
  let floor = viewer.floor
  let seatHeight = viewer.seatHeight
  if (viewer.seat) {
    const p = perturbSeat(viewer.seat, blockById.get(viewer.seat.blockId), deltas.get(viewer.seat.blockId))
    floor = p.pos
    seatHeight = p.seatHeight
  } else if (viewer.zoneId) {
    const z = zones.find((q) => q.zone.id === viewer.zoneId)
    if (z) {
      const n = nominalZone(z.zone)
      // 가장자리에서 골랐을 때도 표본의 폭·깊이에 대해 같은 상대 위치를 유지한다.
      floor = {
        x: z.geom.x + (n.w ? (floor.x - n.x) * z.geom.w / n.w : 0),
        y: floor.y + (z.geom.floorY - n.floorY),
        z: z.geom.z + (n.d ? (floor.z - n.z) * z.geom.d / n.d : 0),
      }
    }
  }
  const eye = {
    x: floor.x,
    y: eyeY({ height: viewer.height, sittingHeight: viewer.sittingHeight, posture: viewer.posture, floorY: floor.y, seatHeight, sitRatio, slouch }),
    z: floor.z,
  }
  const seats: CrowdSeat[] = crowd.seats.map((s) => {
    const p = perturbSeat(s, blockById.get(s.blockId), deltas.get(s.blockId))
    return { key: seatKey(s), pos: p.pos, seatHeight: p.seatHeight }
  })
  // 모든 대상과 눈을 포함하는 직사각형 밖에서는 어떤 광선도 관객에게 닿지 않는다.
  // 머리 여유를 재는 바로 앞 2.2m도 포함한다. 재현 때는 전체 구역을 생성한다.
  const discs = [...performDiscs(sh), ...sh.screens.map(screenDisc), { x: eye.x, z: eye.z, r: 2.3 }]
  const bounds = raysOnly ? {
    minX: Math.min(...discs.map((d) => d.x - d.r)) - PERSON_PAD,
    maxX: Math.max(...discs.map((d) => d.x + d.r)) + PERSON_PAD,
    minZ: Math.min(...discs.map((d) => d.z - d.r)) - PERSON_PAD,
    maxZ: Math.max(...discs.map((d) => d.z + d.r)) + PERSON_PAD,
  } : undefined
  const people = sampleCrowd(show, seats, zones, { floor, seatKey: viewer.seat ? seatKey(viewer.seat) : undefined }, scenario, rng, bounds)
  return { show: sh, eye, people, zones, blockDeltas: deltas }
}

/** 몬테카를로 시야 계산. 같은 seed면 같은 결과 */
export function computeView(
  show: ShowConfig,
  crowd: CrowdInput,
  viewer: ViewerInput,
  opts: { samples?: number; seed?: number; scenario?: CrowdScenario } = {},
): ViewResult {
  const K = opts.samples ?? 48
  const seed = opts.seed ?? 20261201
  const near = relevantCrowdInput(show, crowd, viewer.floor)
  const rows: Metrics[] = []
  const eyes: Vec3[] = []
  for (let k = 0; k < K; k++) {
    const d = drawSample(show, near, viewer, seed, k, opts.scenario ?? {}, true)
    eyes.push(d.eye)
    rows.push(evaluate(d.show, d.eye, d.people))
  }
  const screenIds = Object.keys(rows[0]?.screens ?? {})
  const screens: Record<string, Percentiles> = {}
  for (const id of screenIds) screens[id] = pct(rows.map((m) => m.screens[id]))
  const heads = rows.map((m) => m.headroom).filter((h): h is number => h !== null)
  const main = show.structures.find((s) => s.kind === 'stage')
  const frontZ = main ? main.z.v + main.d.v / 2 : 0
  const dx = viewer.floor.x - (main?.x.v ?? 0)
  const dz = viewer.floor.z - frontZ
  const distance = Math.hypot(dx, dz)
  // 시나리오 대표 샘플은 무대+아티스트 합산 점수로 고른다
  const score = rows.map((m) => m.artist * 0.6 + m.stage * 0.4)
  const sc = pct(score)
  const rep = (target: number): Representative => {
    const k = nearestIndex(score, target)
    return { k, eye: eyes[k], metrics: rows[k] }
  }
  const representative = { typical: rep(sc.p50), worst: rep(sc.p10), best: rep(sc.p90) }
  return {
    eye: {
      x: viewer.floor.x,
      y: eyeY({ ...viewer, floorY: viewer.floor.y }),
      z: viewer.floor.z,
    },
    stage: pct(rows.map((m) => m.stage)),
    artist: pct(rows.map((m) => m.artist)),
    screens,
    headroom: heads.length >= K / 2 ? pct(heads) : null,
    distance,
    artistAngularDeg: (2 * Math.atan(0.85 / Math.max(distance, 0.5)) * 180) / Math.PI,
    viewAngleDeg: (Math.atan2(Math.abs(dx), dz) * 180) / Math.PI,
    representative,
    sampleIndex: { typical: representative.typical.k, worst: representative.worst.k, best: representative.best.k },
    samples: K,
    seed,
  }
}

/** 3D 화면에서 대표 시나리오를 그대로 다시 만든다(같은 기하 원칙): 무대·내 눈·관객 모두 그 샘플의 값 */
export function crowdForSample(
  show: ShowConfig,
  crowd: CrowdInput,
  viewer: ViewerInput,
  seed: number,
  k: number,
  scenario: CrowdScenario = {},
): SampleDraw {
  return drawSample(show, relevantCrowdInput(show, crowd, viewer.floor), viewer, seed, k, scenario)
}
