import type { Layout, ShowMeta } from '../../src/model/types'
import { est, floorBlock } from '../helpers'

// 요아소비 고양 공연(2027-04-17). 좌석도 [확인]: "FLOOR 구역은 단차가 없는 평지에 의자 설치", 전석 지정석(F1–F29).
// 좌석 구성은 예매처 좌석 안내를 참고해 자체 재작도(이미지 미보관). 블록 위치·크기는 추정값.
const rowA = [-17, -11, -5, 5, 11, 17] // 돌출 무대 양옆
const rowC = [-18, -12, -6, 0, 6, 12, 18]
const rowD = [-12, -6, 0, 6, 12]

let n = 1
const blocks = [
  ...rowA.map((x) => floorBlock(`F${n++}`, x, 6)),
  ...rowA.map((x) => floorBlock(`F${n++}`, x, 17)),
  ...rowC.map((x) => floorBlock(`F${n++}`, x, 28)),
  ...rowD.map((x) => floorBlock(`F${n++}`, x, 39)),
  ...rowD.map((x) => floorBlock(`F${n++}`, x, 50)),
]

export const yoasobiLayout: Layout = {
  id: 'goyang-yoasobi-2027',
  venueId: 'goyang-stadium',
  productionId: 'yoasobi-2027',
  stage: { x: 0, z: -46, facingDeg: 0 },
  floorBlocks: blocks,
  standingZones: [],
  closedSections: ['S', 'S2'],
  notes: ['플로어는 단차 없는 평지 지정석(예매처 좌석 안내 문구)'],
}

export const yoasobiGoyang: ShowMeta = {
  id: 'yoasobi-goyang-2027',
  title: 'YOASOBI 고양 공연',
  artist: 'YOASOBI',
  dates: ['2027-04-17'],
  status: 'upcoming',
  layoutId: yoasobiLayout.id,
  saleNotices: [{
    dates: ['2027-04-17'],
    edition: '플로어 좌석 배치도',
    checkedAt: '2026-12-01',
    url: 'https://ticket.melon.com/performance/index.htm?prodId=214279',
    areas: [{
      ids: Array.from({ length: 29 }, (_, i) => 'F' + (i + 1)),
      state: 'listed',
      note: '플로어 F1–F29는 단차 없는 지정석입니다.',
    }],
  }],
  crowd: {
    standingProbability: est(0.5, 0.2),
    femaleRatio: est(0.6, 0.15),
    phoneProbability: est(0.25, 0.15),
  },
  dataGrade: 'C',
  summary: '그라운드 전석 지정석 · 돌출 무대',
  notes: [],
  references: [{ label: '멜론티켓 예매 페이지(좌석 안내)', url: 'https://ticket.melon.com/performance/index.htm?prodId=214279' }],
}
