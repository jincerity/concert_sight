import type { Layout, ShowMeta } from '../../src/model/types'
import { est, standZone } from '../helpers'

// 위켄드 고양 공연(현대카드 슈퍼콘서트 28, 2026-10-07·08, 회당 약 5만 4천 명 [확인: 기사]).
// 그라운드가 스탠딩인지, 구역 나눔은 확인하지 못함 — 돌출 무대 양옆 스탠딩으로 추정(등급 D). 인원은 관객 수 − 열린 좌석 수(derived).
export const weekndLayout: Layout = {
  id: 'goyang-weeknd-2026',
  venueId: 'goyang-stadium',
  productionId: 'weeknd-ahtd',
  stage: { x: 0, z: -46, facingDeg: 0 },
  floorBlocks: [],
  // 돌출 무대(가운데 폭 4m)·십자 무대·B무대·음향 부스를 피해 그라운드 전체를 나눈다(스탠드와 겹치지 않게).
  // 타원형 볼의 북측 여유 공간까지 후방 E·F를 연장한다(66–114m, 구역 경계 추정).
  // 상대 밀도 앞 1.15 : 가운데 1.0 : 뒤 0.85 [추정]
  standingZones: [
    standZone('A', '스탠딩 A', -14.75, 14.5, 24.5, 25, est(1.15, 0)),
    standZone('B', '스탠딩 B', 14.75, 14.5, 24.5, 25, est(1.15, 0)),
    standZone('C', '스탠딩 C', -22.5, 46, 34, 26, est(1.0, 0)),
    standZone('D', '스탠딩 D', 22.5, 46, 34, 26, est(1.0, 0)),
    standZone('E', '스탠딩 E', -15.25, 90, 29.5, 48, est(0.85, 0)),
    standZone('F', '스탠딩 F', 15.25, 90, 29.5, 48, est(0.85, 0)),
  ],
  closedSections: ['S', 'S2'],
  notes: ['그라운드 스탠딩 여부와 구역 나눔은 추정값'],
}

export const weekndGoyang: ShowMeta = {
  id: 'weeknd-goyang-2026',
  title: '현대카드 슈퍼콘서트 28 The Weeknd',
  artist: 'The Weeknd',
  dates: ['2026-10-07', '2026-10-08'],
  status: 'past',
  layoutId: weekndLayout.id,
  attendance: est(54000, 3000, 'community'),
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
