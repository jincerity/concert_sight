import type { Production } from '../../src/model/types'
import { box, est } from '../helpers'

// 요아소비 2027 고양 무대(좌석도에 돌출 무대·딜레이타워 표시 [확인], 치수는 추정)
export const yoasobi2027: Production = {
  id: 'yoasobi-2027',
  title: 'YOASOBI 2027 아시아 투어 무대',
  screenArt: 'ribbons',
  screenColors: ['#413a75', '#ca727d'],
  structures: [
    box('main', 'stage', est(0, 0, 'derived'), est(-7, 1, 'derived'), est(26, 2), est(14, 2), est(1.8, 0.4)),
    { ...box('lighting-bridge', 'set', est(0, 0, 'derived'), est(-7, 1, 'derived'), est(26, 2), est(1.1, .1), est(.85, .1)), y: est(15.2, 1), look: 'rig' },
    box('runway', 'runway', est(0, 0.3), est(8, 1.5), est(3, 0.5), est(16, 3), est(1.6, 0.4)),
    box('console', 'console', est(0, 1), est(61, 3), est(10, 2), est(5, 1), est(2.6, 0.5)),
    box('delay-l1', 'delay', est(-21, 2), est(30, 3), est(2, 0.5), est(2, 0.5), est(14, 3)),
    box('delay-r1', 'delay', est(21, 2), est(30, 3), est(2, 0.5), est(2, 0.5), est(14, 3)),
    box('delay-l2', 'delay', est(-8, 2), est(61, 3), est(2, 0.5), est(2, 0.5), est(14, 3)),
    box('delay-r2', 'delay', est(8, 2), est(61, 3), est(2, 0.5), est(2, 0.5), est(14, 3)),
  ],
  screens: [
    { id: 'main', x: est(0, 0.5), y: est(9, 1.5), z: est(-13.8, 1), w: est(18, 2), h: est(10, 1.5), yawDeg: est(0, 2) },
    { id: 'left', x: est(-16, 2), y: est(10, 1.5), z: est(-3.9, 2), w: est(6, 1), h: est(10, 1.5), yawDeg: est(8, 5) },
    { id: 'right', x: est(16, 2), y: est(10, 1.5), z: est(-3.9, 2), w: est(6, 1), h: est(10, 1.5), yawDeg: est(-8, 5) },
  ],
  notes: ['무대·스크린·딜레이타워 위치와 높이는 추정값', '근거 없는 무대 옆 벽은 뺐음(2026-12-01 사용자 지적)'],
}
