import type { Venue } from '../../src/model/types'
import type { ArcBlock, Box } from '../../src/engine/types'
import { box, est, standBlock } from '../helpers'

// 고양시 공개 수용 규모 41,311석·육상 8레인. 단·구역·축 길이는 사진과 위성지도 윤곽에 맞춘 추정치다.
const sectors: Array<[string, string, number, number]> = [
  ['W', '서측', -135, -45], ['N', '북측', -42, 42],
  ['E', '동측', 45, 135], ['S', '남측', 138, 222],
]
const sections: ArcBlock[] = [false, true].flatMap(upper => sectors.map(([id, label, start, end]) => {
  const block = standBlock(id + (upper ? '2' : ''), label + (upper ? ' 2층' : ' 1층'), start, end, {
    center: {x: 0, z: 0}, radius: upper ? 82 : 62, rows: upper ? 15 : 19, floorY: upper ? 12 : 1.2, riser: upper ? .46 : .39,
  })
  return { ...block, extension: { axis: 'z' as const, length: est(42, 3) } }
}))

// 지붕은 블록별로 나눈 보수적 상자다. 막 최저점은 24±1m로 최상단 열보다 높다.
// 마스트는 뒤쪽에서만 지지한다. 전광판과 막은 같은 샘플의 상자 안에서 렌더링한다.
const roof: Box[] = []
for (const side of ['west', 'east'] as const) {
  const sign = side === 'west' ? -1 : 1
  const width = side === 'west' ? 32 : 25
  const centerAt = (z: number) => sign * 81 * Math.sqrt(1 - (z / 124) ** 2)
  for (let panel = 0; panel < 12; panel++) {
    const z = (panel - 5.5) * 14
    const start = centerAt(z - 7), end = centerAt(z + 7)
    const centerX = (start + end) / 2
    const boxWidth = width + Math.abs(end - start)
    roof.push({
      ...box(`canopy-${side}-${panel}`, 'set', est(centerX, .25), est(z, 0), est(boxWidth, 1), est(14, 0), est(6.5, .5)),
      y: est(24, 1), look: 'membrane', canopy: { side, skew: (end - start) / boxWidth },
    }, {
      ...box(`mast-${side}-${panel}`, 'wall', est(centerX + sign * width * .47, .25), est(z, .15), est(.55, .05), est(.55, .05), est(36, 2)),
      look: 'mast',
    })
  }
}

export const goyangStadium: Venue = {
  id: 'goyang-stadium', name: '고양종합운동장 주경기장', city: '고양', kind: 'stadium', tier: 1,
  ground: { width: 218, depth: 306, track: { inner: 36.5, outer: 46.26, straightHalf: est(42, 3) } },
  sections,
  occluders: [...roof, {
    ...box('north-board', 'set', est(0, .8), est(137, .8), est(24, 2), est(1.2, .2), est(8, 1)),
    y: est(18, 1), look: 'board',
  }],
  notes: ['타원형 1열 반축 62±1m · 104±4m, 서·동 지붕 폭 32±1m·25±1m, 지붕 가림 상자 하단 24±1m (추정)'],
}
