// 공연장·공연 설정 형식. 단위는 m, 각도는 도(°).
// 좌표계: 원점 = 메인 무대 앞 가장자리 중앙의 바닥, +X = 객석에서 무대를 볼 때 오른쪽, +Y = 위, +Z = 객석 방향.

export type Provenance = 'measured' | 'official' | 'derived' | 'estimated' | 'community'

/** 출처 태그와 ± 오차가 붙은 수치 (AGENTS.md 7절). */
export interface Est {
  v: number
  err: number
  prov: Provenance
}

export interface Vec3 {
  x: number
  y: number
  z: number
}

export type VenueType = 'stadium' | 'arena' | 'hall'

/** 격자형 좌석 블록 (플로어 가변석, 전시장 지정석 등). */
export interface GridBlock {
  kind: 'grid'
  id: string
  label: string
  /** 1열 중앙 좌석의 바닥 위치 */
  origin: { x: Est; z: Est }
  /** 블록 회전(도). 0이면 열이 +Z 방향(무대에서 멀어지는 쪽)으로 늘어남 */
  rotationDeg: Est
  rows: number
  seatsPerRow: number
  seatPitch: Est
  rowPitch: Est
  floorY: Est
  /** 열마다 높아지는 단차(평지 0) */
  riser: Est
  seatHeight: Est
  /** 앞뒤 열 좌석이 반 칸 엇갈리는지 */
  stagger: boolean
  numbering: { rowStart: number; seatStart: number; dir: 'L2R' | 'R2L' }
}

/** 원호형 좌석 블록 (경기장·아레나 고정 스탠드). */
export interface ArcBlock {
  kind: 'arc'
  id: string
  label: string
  center: { x: Est; z: Est }
  /** 1열 반지름 */
  radius: Est
  /** 시작·끝 각도(도). 0° = +Z 방향, 시계 방향(+X 쪽)으로 증가 */
  startDeg: Est
  endDeg: Est
  rows: number
  seatPitch: Est
  rowPitch: Est
  floorY: Est
  riser: Est
  seatHeight: Est
  numbering: { rowStart: number; seatStart: number; dir: 'L2R' | 'R2L' }
}

export type SeatBlock = GridBlock | ArcBlock

/** 스탠딩 구역(직사각형). 관객은 밀도에 맞춰 무작위로 배치한다. */
export interface StandingZone {
  id: string
  label: string
  /** 중심과 크기 */
  x: Est
  z: Est
  w: Est
  d: Est
  floorY: Est
  /** 1m²당 인원 */
  density: Est
}

export interface Box {
  id: string
  kind: 'stage' | 'runway' | 'console' | 'delay' | 'wall' | 'speaker'
  /** 바닥 중심 위치 */
  x: Est
  z: Est
  w: Est
  d: Est
  h: Est
  /** 바닥 높이(기본 0) */
  y?: Est
}

export interface Screen {
  id: string
  /** 화면 중심 */
  x: Est
  y: Est
  z: Est
  w: Est
  h: Est
  /** 화면이 바라보는 방향(도). 0 = +Z(객석 정면) */
  yawDeg: Est
}

export interface VenueConfig {
  id: string
  name: string
  type: VenueType
  /** 시각 표현용 외곽 크기 */
  shell: { width: number; depth: number; height: number; centerZ: number }
  /** 공연과 무관한 고정석 */
  fixedBlocks: SeatBlock[]
}

export interface ShowConfig {
  schema: 'show-config/0.1'
  id: string
  title: string
  venueId: string
  dates: string[]
  /** 무대·돌출 무대·구조물. 모두 가림체이며 무대·돌출 무대 윗면은 시야 대상 */
  structures: Box[]
  screens: Screen[]
  /** 공연별 플로어 좌석(고정석은 VenueConfig) */
  floorBlocks: SeatBlock[]
  standingZones: StandingZone[]
  crowd: {
    /** 착석 관객이 일어날 확률 */
    standingProbability: Est
    /** 여성 비율 */
    femaleRatio: Est
    /** 휴대폰으로 찍는(팔을 든) 관객 비율 */
    phoneProbability: Est
  }
  dataGrade: 'S' | 'A' | 'B' | 'C' | 'D'
  notes?: string[]
}

export interface Seat {
  blockId: string
  label: string
  row: number
  /** 블록 안에서 앞에서부터 센 열 순서(0부터). 단차 오차를 전파할 때 쓴다 */
  rowIndex: number
  number: number
  /** 좌석 바닥 위치 */
  pos: Vec3
  seatHeight: number
}
