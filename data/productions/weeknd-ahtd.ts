import type { Production } from '../../src/model/types'
import { box, est } from '../helpers'

// 위켄드 'After Hours Til Dawn' 투어 무대. 고양 공연(2026-10-07·08) 기사 [확인]: 12m 은빛 로봇 조각상, 무너진 건물 세트·영상, 십자형·돌출 무대.
// 조각상 위치(그라운드 가운데 돌출 무대 끝)와 모든 치수는 추정값 — 후기 사진으로 보정 예정(등급 D).
export const weekndAhtd: Production = {
  id: 'weeknd-ahtd',
  title: 'The Weeknd After Hours Til Dawn 투어 무대',
  screenArt: 'city',
  screenColors: ['#441e37', '#ad5937'],
  structures: [
    box('main', 'stage', est(0, 0, 'derived'), est(-9, 2, 'derived'), est(44, 6), est(18, 3), est(2.2, 0.5)),
    { ...box('lighting-bridge', 'set', est(0, 0, 'derived'), est(-9, 2, 'derived'), est(44, 6), est(1.1, .1), est(.85, .1)), y: est(15.6, 1), look: 'rig' },
    // 무대 뒤 폐허 도시 세트(가림체: 무대 뒤라 객석 시선에는 거의 영향 없음)
    { ...box('city-l', 'set', est(-15, 3), est(-17, 2), est(12, 4), est(5, 2), est(24, 6)), look: 'ruins' },
    { ...box('city-r', 'set', est(15, 3), est(-17, 2), est(12, 4), est(5, 2), est(20, 6)), look: 'ruins' },
    // 긴 돌출 무대와 가로지르는 십자 무대
    box('runway', 'runway', est(0, 0.5), est(22, 4), est(4, 1), est(44, 6), est(1.8, 0.4)),
    box('cross', 'runway', est(0, 0.5), est(30, 4), est(26, 4), est(4, 1), est(1.8, 0.4)),
    box('b-stage', 'runway', est(0, 1), est(48, 5), est(10, 2), est(10, 2), est(1.8, 0.4)),
    // 12m 로봇 조각상(받침 포함). 사람 시선을 가리는 세트라 가림체로 넣는다
    { ...box('statue', 'set', est(0, 1), est(48, 5), est(3, 1), est(3, 1), est(13.8, 1.5)), look: 'statue' },
    box('console', 'console', est(0, 1), est(62, 3), est(10, 2), est(4, 1), est(2.8, 0.6)),
  ],
  screens: [
    { id: 'main', x: est(0, 1), y: est(12, 3), z: est(-19.6, 2), w: est(18, 6), h: est(10, 3), yawDeg: est(0, 2) },
    { id: 'left', x: est(-28, 4), y: est(11, 2), z: est(-6, 3), w: est(9, 2), h: est(14, 3), yawDeg: est(10, 6) },
    { id: 'right', x: est(28, 4), y: est(11, 2), z: est(-6, 3), w: est(9, 2), h: est(14, 3), yawDeg: est(-10, 6) },
  ],
  notes: ['로봇 조각상 위치와 무대 치수는 후기 사진 보정 전 추정값', '실존 작품의 모양은 재현하지 않고 크기·위치만 가림체로 넣음'],
}
