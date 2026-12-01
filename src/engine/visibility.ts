// 가시성 계산 (기획 7-2(3)·(4)). 화면(3D)과 같은 설정값을 쓴다.
import { BODY, HEIGHT_DIST, crownY, eyeY, type Posture } from './body'
import { segmentHitsBox, segmentHitsCylinder, segmentHitsEllipsoid } from './geometry'
import { standingPositions } from './layout'
import { createRng, type Rng } from './rng'
import type { Box, Seat, ShowConfig, StandingZone, Vec3 } from './types'

export interface Person {
  x: number
  z: number
  floorY: number
  crown: number
  posture: Posture
  stick: boolean
}

export interface ViewerInput {
  /** 내 바닥 위치 */
  floor: Vec3
  seatHeight: number
  height: number
  sittingHeight?: number
  posture: Posture
}

export interface CrowdScenario {
  /** 착석 관객이 일어날 확률(덮어쓰기). 없으면 공연 설정값 */
  standingProbability?: number
  /** 응원봉을 드는 확률(덮어쓰기) */
  lightstickProbability?: number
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

export interface SampledShow {
  structures: Array<Box & { hv: number; wv: number; dv: number }>
  screens: Array<{ id: string; x: number; y: number; z: number; w: number; h: number; yawDeg: number }>
}

/** 오차 범위 안에서 공연 기하를 한 번 뽑는다 */
export function sampleShow(show: ShowConfig, rng: Rng | null): SampledShow {
  const pick = (e: { v: number; err: number }) => (rng ? rng.within(e.v, e.err) : e.v)
  return {
    structures: show.structures.map((s) => ({ ...s, hv: pick(s.h), wv: s.w.v, dv: s.d.v })),
    screens: show.screens.map((s) => ({ id: s.id, x: s.x, y: pick(s.y), z: s.z, w: s.w.v, h: s.h.v, yawDeg: s.yawDeg })),
  }
}

function boxBounds(s: SampledShow['structures'][number]) {
  const y0 = s.y ?? 0
  return {
    min: { x: s.x - s.wv / 2, y: y0, z: s.z - s.dv / 2 },
    max: { x: s.x + s.wv / 2, y: y0 + s.hv, z: s.z + s.dv / 2 },
  }
}

const isPerformArea = (s: Box) => s.kind === 'stage' || s.kind === 'runway'

/** 시야 대상 샘플(무대 윗면, 아티스트 영역, 스크린) */
export function buildTargets(sh: SampledShow, eye: Vec3, res = { floor: 10, screen: 6 }) {
  const stage: Target[] = []
  const artist: Target[] = []
  const screens: Record<string, Target[]> = {}
  for (const s of sh.structures.filter(isPerformArea)) {
    const { min, max } = boxBounds(s)
    const nx = Math.max(2, Math.round(res.floor * Math.min(2, s.wv / 6)))
    const nz = Math.max(2, Math.round(res.floor * Math.min(1, s.dv / 8)))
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
        // 입체각 가중: 면적 × cos / 거리² (기획 7-2(3) 원근 가중)
        stage.push({ p: { x, y: top, z }, w: Math.abs(dy / d) / d2 })
        for (const hy of [0.25, 0.9, 1.55]) {
          const py = max.y + hy
          const ddy = eye.y - py
          artist.push({ p: { x, y: py, z }, w: 1 / (dx * dx + ddy * ddy + dz * dz) })
        }
      }
    }
  }
  for (const sc of sh.screens) {
    const yaw = (sc.yawDeg * Math.PI) / 180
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

function blocked(eye: Vec3, p: Vec3, people: Person[], boxes: ReturnType<typeof boxBounds>[]): boolean {
  const minX = Math.min(eye.x, p.x) - 0.3
  const maxX = Math.max(eye.x, p.x) + 0.3
  const minZ = Math.min(eye.z, p.z) - 0.3
  const maxZ = Math.max(eye.z, p.z) + 0.3
  for (const b of boxes) if (segmentHitsBox(eye, p, b.min, b.max)) return true
  for (const q of people) {
    if (q.x < minX || q.x > maxX || q.z < minZ || q.z > maxZ) continue
    const hc = { x: q.x, y: q.crown - BODY.head.ry, z: q.z }
    if (segmentHitsEllipsoid(eye, p, hc, BODY.head.rx, BODY.head.ry, BODY.head.rz)) return true
    const shoulder = q.crown - BODY.crownToShoulder
    if (segmentHitsCylinder(eye, p, q.x, q.z, BODY.torsoRadius, q.floorY, shoulder)) return true
    if (q.stick && segmentHitsCylinder(eye, p, q.x + 0.15, q.z, 0.03, q.crown - 0.1, q.crown + BODY.lightstick)) return true
  }
  return false
}

function ratio(eye: Vec3, targets: Target[], people: Person[], boxes: ReturnType<typeof boxBounds>[]) {
  let vis = 0
  let tot = 0
  for (const t of targets) {
    if (t.w < 0) {
      tot += 1e-9
      continue
    }
    tot += t.w
    if (!blocked(eye, t.p, people, boxes)) vis += t.w
  }
  return tot > 0 ? vis / tot : 0
}

/** 시야에 영향을 줄 수 있는 관객만 남긴다(나와 무대 사이, 40m 이내) */
export function relevantCrowd(eye: Vec3, stageCenter: Vec3, people: Person[]): Person[] {
  const ax = stageCenter.x - eye.x
  const az = stageCenter.z - eye.z
  const len = Math.hypot(ax, az) || 1
  const ux = ax / len
  const uz = az / len
  return people.filter((q) => {
    const dx = q.x - eye.x
    const dz = q.z - eye.z
    const along = dx * ux + dz * uz
    if (along <= 0.2 || along > Math.min(40, len + 25)) return false
    const lateral = Math.abs(dx * uz - dz * ux)
    return lateral < 2 + along * 0.9
  })
}

export interface CrowdInput {
  seats: Seat[]
  standingZones: StandingZone[]
}

/** 한 시나리오의 관객 배치를 뽑는다 */
export function sampleCrowd(
  show: ShowConfig,
  crowd: CrowdInput,
  viewerFloor: Vec3,
  scenario: CrowdScenario,
  rng: Rng,
): Person[] {
  const pStand = scenario.standingProbability ?? show.crowd.standingProbability.v
  const pStick = scenario.lightstickProbability ?? show.crowd.lightstickProbability.v
  const female = show.crowd.femaleRatio.v
  const heightOf = () => {
    const d = rng.next() < female ? HEIGHT_DIST.female : HEIGHT_DIST.male
    return rng.normal(d.mean, d.sd)
  }
  const people: Person[] = []
  for (const s of crowd.seats) {
    if (Math.abs(s.pos.x - viewerFloor.x) < 0.05 && Math.abs(s.pos.z - viewerFloor.z) < 0.05) continue
    const posture: Posture = rng.next() < pStand ? 'stand' : 'sit'
    const crown = crownY({ height: heightOf(), posture, floorY: s.pos.y, seatHeight: s.seatHeight })
    people.push({ x: s.pos.x, z: s.pos.z, floorY: s.pos.y, crown, posture, stick: rng.next() < pStick })
  }
  for (const z of crowd.standingZones) {
    for (const p of standingPositions(z, rng.within(z.density.v, z.density.err), rng)) {
      if (Math.hypot(p.x - viewerFloor.x, p.z - viewerFloor.z) < 0.35) continue
      const crown = crownY({ height: heightOf(), posture: 'stand', floorY: p.y, seatHeight: 0 })
      people.push({ x: p.x, z: p.z, floorY: p.y, crown, posture: 'stand', stick: rng.next() < pStick })
    }
  }
  return people
}

/**
 * 좌석 중 내 시야에 영향을 줄 수 있는 곳만 남긴다(나와 무대 사이, 40m 이내).
 * 계산(computeView)과 3D 재현(crowdForSample)이 같은 목록을 써야 같은 관객 배치가 나온다.
 */
export function relevantCrowdInput(show: ShowConfig, crowd: CrowdInput, viewerFloor: Vec3): CrowdInput {
  const c = stageCenterOf(show)
  const ax = c.x - viewerFloor.x
  const az = c.z - viewerFloor.z
  const len = Math.hypot(ax, az) || 1
  const ux = ax / len
  const uz = az / len
  const keep = (x: number, z: number) => {
    const dx = x - viewerFloor.x
    const dz = z - viewerFloor.z
    const along = dx * ux + dz * uz
    if (along <= 0.2 || along > Math.min(40, len + 25)) return false
    return Math.abs(dx * uz - dz * ux) < 2.5 + along * 0.9
  }
  return {
    seats: crowd.seats.filter((s) => keep(s.pos.x, s.pos.z)),
    standingZones: crowd.standingZones,
  }
}

export function stageCenterOf(show: ShowConfig): Vec3 {
  const main = show.structures.find((s) => s.kind === 'stage')
  return main ? { x: main.x, y: main.h.v, z: main.z } : { x: 0, y: 1.5, z: -5 }
}

/** 한 번의 관객 배치에 대한 지표 */
export function evaluate(sh: SampledShow, eye: Vec3, people: Person[], stageCenter: Vec3): Metrics {
  const boxes = sh.structures.map(boxBounds)
  const near = relevantCrowd(eye, stageCenter, people)
  const t = buildTargets(sh, eye)
  const screens: Record<string, number> = {}
  for (const [id, list] of Object.entries(t.screens)) screens[id] = ratio(eye, list, near, boxes)

  // 바로 앞사람: 무대 방향 0.5–2.2m 안에서 시선에 가장 가까운 사람
  const front = sh.structures.find((s) => s.kind === 'stage')
  let headroom: number | null = null
  if (front) {
    // 무대 앞 가장자리 중앙
    const target = { x: front.x, y: (front.y ?? 0) + front.hv, z: front.z + front.dv / 2 }
    const tdx = target.x - eye.x
    const tdz = target.z - eye.z
    const td = Math.hypot(tdx, tdz)
    let best: { q: Person; along: number; lat: number } | null = null
    for (const q of near) {
      const along = ((q.x - eye.x) * tdx + (q.z - eye.z) * tdz) / td
      const lat = Math.abs((q.x - eye.x) * tdz - (q.z - eye.z) * tdx) / td
      if (along > 0.5 && along < 2.2 && lat < 0.3 && (!best || along < best.along)) best = { q, along, lat }
    }
    if (best) headroom = eye.y - best.q.crown + (target.y - eye.y) * (best.along / td)
  }
  return {
    stage: ratio(eye, t.stage, near, boxes),
    artist: ratio(eye, t.artist, near, boxes),
    screens,
    headroom,
  }
}

export interface Percentiles {
  p10: number
  p50: number
  p90: number
}

export interface ViewResult {
  eye: Vec3
  stage: Percentiles
  artist: Percentiles
  screens: Record<string, Percentiles>
  headroom: Percentiles | null
  /** 무대 앞 가장자리 중앙까지 수평 거리 */
  distance: number
  /** 170cm 사람이 보이는 각도 크기(°) */
  artistAngularDeg: number
  /** 무대 정면 법선과 이루는 각(°) */
  viewAngleDeg: number
  /** 시나리오 대표 샘플 번호(3D 화면 재현용): 보통 = P50, 최악 = P10 */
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

/** 몬테카를로 시야 계산. 같은 seed면 같은 결과 */
export function computeView(
  show: ShowConfig,
  crowd: CrowdInput,
  viewer: ViewerInput,
  opts: { samples?: number; seed?: number; scenario?: CrowdScenario } = {},
): ViewResult {
  const K = opts.samples ?? 48
  const seed = opts.seed ?? 20261201
  const stageCenter = stageCenterOf(show)
  const near = relevantCrowdInput(show, crowd, viewer.floor)
  const stageRows: Metrics[] = []
  let eye: Vec3 = { x: viewer.floor.x, y: 0, z: viewer.floor.z }
  for (let k = 0; k < K; k++) {
    const rng = createRng(seed + k * 7919)
    const sh = sampleShow(show, rng)
    // 내 앉은키·자세 오차도 샘플에 넣는다(기획 7-2(1) 분포)
    const sitRatio = rng.within(BODY.sitRatio, 0.015)
    const slouch = rng.within(0.025, 0.025)
    const ey = eyeY({
      height: viewer.height,
      sittingHeight: viewer.sittingHeight,
      posture: viewer.posture,
      floorY: viewer.floor.y,
      seatHeight: viewer.seatHeight,
      sitRatio,
      slouch,
    })
    eye = { x: viewer.floor.x, y: ey, z: viewer.floor.z }
    const people = sampleCrowd(show, near, viewer.floor, opts.scenario ?? {}, rng)
    stageRows.push(evaluate(sh, eye, people, stageCenter))
  }
  const stageVals = stageRows.map((m) => m.stage)
  const artistVals = stageRows.map((m) => m.artist)
  const sp = pct(stageVals)
  const screenIds = Object.keys(stageRows[0]?.screens ?? {})
  const screens: Record<string, Percentiles> = {}
  for (const id of screenIds) screens[id] = pct(stageRows.map((m) => m.screens[id]))
  const heads = stageRows.map((m) => m.headroom).filter((h): h is number => h !== null)
  const main = show.structures.find((s) => s.kind === 'stage')
  const frontZ = main ? main.z + main.d.v / 2 : 0
  const dx = viewer.floor.x - (main?.x ?? 0)
  const dz = viewer.floor.z - frontZ
  const distance = Math.hypot(dx, dz)
  const eyeTypical = eyeY({ ...viewer, floorY: viewer.floor.y })
  // 시나리오 대표 샘플은 무대+아티스트 합산 점수로 고른다
  const score = stageRows.map((m) => m.artist * 0.6 + m.stage * 0.4)
  const sc = pct(score)
  return {
    eye: { x: viewer.floor.x, y: eyeTypical, z: viewer.floor.z },
    stage: sp,
    artist: pct(artistVals),
    screens,
    headroom: heads.length >= K / 2 ? pct(heads) : null,
    distance,
    artistAngularDeg: (2 * Math.atan(0.85 / Math.max(distance, 0.5)) * 180) / Math.PI,
    viewAngleDeg: (Math.atan2(Math.abs(dx), Math.max(dz, 0.01)) * 180) / Math.PI,
    sampleIndex: { typical: nearestIndex(score, sc.p50), worst: nearestIndex(score, sc.p10), best: nearestIndex(score, sc.p90) },
    samples: K,
    seed,
  }
}

/** 3D 화면에서 대표 시나리오의 관객을 그대로 다시 만든다(같은 기하 원칙) */
export function crowdForSample(
  show: ShowConfig,
  crowd: CrowdInput,
  viewerFloor: Vec3,
  seed: number,
  k: number,
  scenario: CrowdScenario = {},
): { show: SampledShow; people: Person[] } {
  const rng = createRng(seed + k * 7919)
  const sh = sampleShow(show, rng)
  // computeView와 같은 순서로 난수를 소비한다
  rng.within(BODY.sitRatio, 0.015)
  rng.within(0.025, 0.025)
  return { show: sh, people: sampleCrowd(show, relevantCrowdInput(show, crowd, viewerFloor), viewerFloor, scenario, rng) }
}
