import type { ShowConfig } from '../../src/engine/types'
import { est, floorBlock } from '../helpers'

// 요아소비 고양 공연(2027-04-17). 좌석 구성은 예매처 좌석 안내를 참고해 자체 재작도했고(이미지 미보관),
// 무대·스크린·구조물 치수는 공개되지 않아 추정값입니다. 화면에 "추정"과 ± 범위로 표시합니다.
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

export const yoasobiGoyang: ShowConfig = {
  schema: 'show-config/0.1',
  id: 'yoasobi-goyang-2027',
  title: 'YOASOBI 고양 공연',
  venueId: 'goyang-stadium',
  dates: ['2027-04-17'],
  structures: [
    { id: 'main', kind: 'stage', x: est(0, 0, 'derived'), z: est(-7, 1, 'derived'), w: est(26, 2), d: est(14, 2), h: est(1.8, 0.4) },
    { id: 'runway', kind: 'runway', x: est(0, 0.3), z: est(8, 1.5), w: est(3, 0.5), d: est(16, 3), h: est(1.6, 0.4) },
    { id: 'console', kind: 'console', x: est(0, 1), z: est(61, 3), w: est(10, 2), d: est(5, 1), h: est(2.6, 0.5) },
    { id: 'delay-l1', kind: 'delay', x: est(-21, 2), z: est(30, 3), w: est(2, 0.5), d: est(2, 0.5), h: est(14, 3) },
    { id: 'delay-r1', kind: 'delay', x: est(21, 2), z: est(30, 3), w: est(2, 0.5), d: est(2, 0.5), h: est(14, 3) },
    { id: 'delay-l2', kind: 'delay', x: est(-8, 2), z: est(61, 3), w: est(2, 0.5), d: est(2, 0.5), h: est(14, 3) },
    { id: 'delay-r2', kind: 'delay', x: est(8, 2), z: est(61, 3), w: est(2, 0.5), d: est(2, 0.5), h: est(14, 3) },
    { id: 'wall-l', kind: 'wall', x: est(-16, 1.5), z: est(-9, 2), w: est(6, 1), d: est(10, 2), h: est(16, 3) },
    { id: 'wall-r', kind: 'wall', x: est(16, 1.5), z: est(-9, 2), w: est(6, 1), d: est(10, 2), h: est(16, 3) },
  ],
  screens: [
    { id: 'main', x: est(0, 0.5), y: est(9, 1.5), z: est(-13.8, 1), w: est(18, 2), h: est(10, 1.5), yawDeg: est(0, 2) },
    { id: 'left', x: est(-16, 2), y: est(10, 1.5), z: est(-3.9, 2), w: est(6, 1), h: est(10, 1.5), yawDeg: est(8, 5) },
    { id: 'right', x: est(16, 2), y: est(10, 1.5), z: est(-3.9, 2), w: est(6, 1), h: est(10, 1.5), yawDeg: est(-8, 5) },
  ],
  floorBlocks: blocks,
  standingZones: [],
  crowd: {
    standingProbability: est(0.5, 0.2),
    femaleRatio: est(0.6, 0.15),
    lightstickProbability: est(0.3, 0.2),
  },
  dataGrade: 'C',
  notes: [
    '플로어는 단차 없는 평지 지정석(예매처 좌석 안내 문구)',
    '무대·스크린·딜레이타워 위치와 높이는 추정값',
  ],
}
