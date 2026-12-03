import type { Production } from '../../src/model/types'
import { box, est } from '../helpers'

// 오아시스 'Live '25' 투어 무대(엔드 스테이지). 고양 공연(2025-10-21) 후기 사진으로 보정 예정 — 지금은 모두 추정값(등급 D).
export const oasisLive25: Production = {
  id: 'oasis-live25',
  title: "Oasis Live '25 투어 무대",
  screenArt: 'hills',
  screenColors: ['#1e4651', '#a88c53'],
  structures: [
    box('main', 'stage', est(0, 0, 'derived'), est(-8, 2, 'derived'), est(32, 4), est(16, 3), est(2.0, 0.5)),
    { ...box('lighting-bridge', 'set', est(0, 0, 'derived'), est(-8, 2, 'derived'), est(32, 4), est(1.1, .1), est(.85, .1)), y: est(15.4, 1), look: 'rig' },
    // 음향 부스는 가운데·뒤 스탠딩 사이 통로에 있다고 본다 [추정]
    box('console', 'console', est(0, 1), est(64, 3), est(10, 2), est(4, 1), est(2.8, 0.6)),
  ],
  screens: [
    { id: 'main', x: est(0, 1), y: est(10, 2), z: est(-16, 2), w: est(36, 6), h: est(13, 3), yawDeg: est(0, 2) },
    { id: 'left', x: est(-24, 3), y: est(11, 2), z: est(-6, 3), w: est(9, 2), h: est(14, 3), yawDeg: est(10, 6) },
    { id: 'right', x: est(24, 3), y: est(11, 2), z: est(-6, 3), w: est(9, 2), h: est(14, 3), yawDeg: est(-10, 6) },
  ],
  notes: ['무대·스크린 크기와 위치는 공개 사진 보정 전 추정값', '딜레이타워는 근거를 찾지 못해 넣지 않음'],
}
