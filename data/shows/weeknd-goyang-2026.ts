import type { Layout, ShowMeta } from '../../src/model/types'
import { est, standZone } from '../helpers'

// 위켄드 고양 공연(현대카드 슈퍼콘서트 28, 2026-10-07·08, 회당 약 5만 4천 명 [확인: 기사]).
// 그라운드가 스탠딩인지, 구역 나눔은 확인하지 못함 — 긴 돌출 무대 양옆 스탠딩으로 추정(등급 D).
export const weekndLayout: Layout = {
  id: 'goyang-weeknd-2026',
  venueId: 'goyang-stadium',
  productionId: 'weeknd-ahtd',
  stage: { x: 0, z: -46, facingDeg: 0 },
  floorBlocks: [],
  standingZones: [
    standZone('A', '스탠딩 A', -15, 14, 24, 24, est(2.6, 0.8)),
    standZone('B', '스탠딩 B', 15, 14, 24, 24, est(2.6, 0.8)),
    standZone('C', '스탠딩 C', -17, 45, 22, 26, est(2.2, 0.7)),
    standZone('D', '스탠딩 D', 17, 45, 22, 26, est(2.2, 0.7)),
  ],
  closedSections: ['S'],
  notes: ['그라운드 스탠딩 여부와 구역 나눔은 추정값'],
}

export const weekndGoyang: ShowMeta = {
  id: 'weeknd-goyang-2026',
  title: '현대카드 슈퍼콘서트 28 The Weeknd',
  artist: 'The Weeknd',
  dates: ['2026-10-07', '2026-10-08'],
  status: 'past',
  layoutId: weekndLayout.id,
  crowd: {
    standingProbability: est(0.8, 0.1),
    femaleRatio: est(0.5, 0.15),
    phoneProbability: est(0.35, 0.15),
  },
  dataGrade: 'D',
  summary: '긴 돌출·십자 무대 · 12m 로봇 조각상',
  notes: ['지난 공연 예시: 무대·구역은 후기 사진 보정 전 추정값'],
  references: [
    { label: '더팩트 현장 리뷰(십자 무대)', url: 'https://news.tf.co.kr/read/ogmeta/2374167.htm' },
    { label: '경향신문(로봇 조각상·폐허 세트)', url: 'https://khan.co.kr/article/202610082056025' },
    { label: 'NOL 티켓 예매 페이지', url: 'https://nol.yanolja.com/ticket/products/26006903' },
  ],
}
