// 네 겹 설정(설계 2026-12-01 multi-venue 2절): 공연장 · 무대 디자인 · 배치 · 공연.
// 조합(compose.ts)이 이 넷을 합쳐 엔진이 받는 ShowConfig(무대 좌표)로 바꾼다. 엔진은 이 파일을 모른다.
import type { Box, Est, SeatBlock, Screen, ShowConfig, StandingZone } from '../engine/types'
import type { SaleNotice } from './saleNotice'

export type VenueKind = 'stadium' | 'dome' | 'arena' | 'hall' | 'theater' | 'club' | 'outdoor'

/** 공연장(영구 시설). 좌표 = 공연장 좌표(그라운드 중심 바닥 원점). 방향 기준은 notes에 적는다 */
export interface Venue {
  id: string
  name: string
  city: string
  kind: VenueKind
  /** 외형 제작 단계: 1 대표 공연장(Blender 특징 모델), 2 형태 생성기, 3 방+무대 단+기둥 */
  tier: 1 | 2 | 3
  /** 시각 표현용 바닥(그라운드)과 트랙 */
  ground: { width: number; depth: number; track?: { inner: number; outer: number; straightHalf?: Est } }
  /** 고정 객석 구역 */
  sections: SeatBlock[]
  /** 지붕 기둥·소극장 기둥처럼 공연과 무관한 영구 가림체 */
  occluders: Box[]
  notes: string[]
}

/** 무대 디자인(투어 단위). 좌표 = 무대 좌표(본무대 앞 가장자리 중앙 바닥 원점, +Z = 객석) */
export interface Production {
  /** 자체 제작 LED 그래픽의 두 바탕색 */
  screenArt?: 'ribbons' | 'hills' | 'city'
  screenColors?: [string, string]
  id: string
  title: string
  structures: Box[]
  screens: Screen[]
  notes: string[]
}

export type Facing = 0 | 90 | 180 | 270

/** 배치(공연장 × 무대 디자인). 그라운드 객석은 무대 좌표로 적는다 */
export interface Layout {
  id: string
  venueId: string
  productionId: string
  /** 본무대 앞 가장자리 중앙의 공연장 좌표와 객석 방향(도, 0 = 공연장 +Z, +X 쪽으로 증가). 엔진 가림 상자가 축 정렬이라 90° 단위만 */
  stage: { x: number; z: number; facingDeg: Facing }
  floorBlocks: SeatBlock[]
  standingZones: StandingZone[]
  /** 이 공연에서 쓰지 않는 고정 구역(무대 뒤 등) */
  closedSections: string[]
  notes: string[]
}

export interface Reference {
  label: string
  url: string
}

/** 공연(회차) */
export interface ShowMeta {
  id: string
  title: string
  artist: string
  dates: string[]
  status: 'upcoming' | 'past'
  layoutId: string
  saleNotices?: SaleNotice[]
  crowd: ShowConfig['crowd']
  dataGrade: ShowConfig['dataGrade']
  /**
   * 회당 관객 수(기사·주최 발표). 있으면 그라운드 스탠딩 인원 = 관객 수 − 열린 좌석 수로 정하고,
   * 배치의 스탠딩 밀도는 구역끼리의 상대 비율로만 쓴다(조합에서 계산)
   */
  attendance?: Est
  /** 한 줄 소개(목록 카드) */
  summary: string
  notes: string[]
  /** 근거·보정용 자료 링크(이미지는 저장하지 않음) */
  references: Reference[]
}

/** 네 겹을 합친 결과. 좌표는 모두 무대 좌표 */
export interface ComposedShow {
  meta: ShowMeta
  venue: Venue
  layout: Layout
  production: Production
  /** 엔진 입력 */
  config: ShowConfig
  /** 이 공연에서 쓰는 고정 구역(무대 좌표로 옮김) */
  sections: SeatBlock[]
  /** 쓰지 않는 고정 구역(무대 좌표로 옮김, 시각 표현용) */
  closedSections: SeatBlock[]
  /** 인원 요약: 열린 좌석 수, 그라운드 스탠딩 인원(밀도 × 면적), 관객 수에 비해 못 채운 인원 */
  headcount: { seats: number; standing: number; shortfall: number }
  /** 공연장 좌표 → 무대 좌표 변환(3D 공연장 외형 배치용): 공연장 원점의 무대 좌표와 Y축 회전(도) */
  venueTransform: { x: number; z: number; rotationYDeg: number }
}
