import type { Layout, ShowMeta } from '../../src/model/types'
import { est, standZone } from '../helpers'

// 오아시스 고양 공연(2025-10-21, 약 5만 5천 명, 그라운드 스탠딩 + 스탠드 지정석 [확인: 기사]).
// 스탠딩 구역 경계·인원 밀도는 추정값. 후기 사진·영상으로 보정 예정(등급 D).
export const oasisLayout: Layout = {
  id: 'goyang-oasis-2025',
  venueId: 'goyang-stadium',
  productionId: 'oasis-live25',
  stage: { x: 0, z: -46, facingDeg: 0 },
  floorBlocks: [],
  standingZones: [
    standZone('A', '스탠딩 A', -15, 18, 28, 28, est(2.8, 0.8)),
    standZone('B', '스탠딩 B', 15, 18, 28, 28, est(2.8, 0.8)),
    standZone('C', '스탠딩 C', -15, 42, 28, 16, est(2.0, 0.6)),
    standZone('D', '스탠딩 D', 15, 42, 28, 16, est(2.0, 0.6)),
  ],
  closedSections: ['S'],
  notes: ['스탠딩 구역 나눔(A–D)과 경계는 추정값'],
}

export const oasisGoyang: ShowMeta = {
  id: 'oasis-goyang-2025',
  title: "Oasis Live '25 고양",
  artist: 'Oasis',
  dates: ['2025-10-21'],
  status: 'past',
  layoutId: oasisLayout.id,
  crowd: {
    // 대부분 서서 떼창하는 공연 [추정]
    standingProbability: est(0.85, 0.1),
    femaleRatio: est(0.45, 0.15),
    phoneProbability: est(0.3, 0.15),
  },
  dataGrade: 'D',
  summary: '그라운드 스탠딩 · 엔드 스테이지',
  notes: ['지난 공연 예시: 무대·구역은 후기 사진 보정 전 추정값'],
  references: [
    { label: '노컷뉴스(관객 5만 5천, 스탠딩·지정석)', url: 'https://nocutnews.co.kr/news/6416464' },
    { label: '서울신문 공연 리뷰', url: 'https://m.seoul.co.kr/news/2025/10/23/20251023025004' },
  ],
}
