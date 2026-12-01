import type { VenueConfig } from '../../src/engine/types'
import { standBlock } from '../helpers'

// 고양종합운동장 주경기장 — 콘서트 배치(무대는 남측 끝).
// 치수는 공개 자료를 찾지 못해 모두 추정값입니다(기획 8-6 등급 C 수준). 경기장 중심을 (0, 46)에 둡니다.
const center = { x: 0, z: 46 }

export const goyangStadium: VenueConfig = {
  id: 'goyang-stadium',
  name: '고양종합운동장 주경기장',
  type: 'stadium',
  shell: { width: 190, depth: 230, height: 32, centerZ: center.z },
  fixedBlocks: [
    standBlock('W', '서측 1층', -140, -40, { center, radius: 52, rows: 22, floorY: 1.2, riser: 0.38 }),
    standBlock('N', '북측 1층', -40, 40, { center, radius: 60, rows: 22, floorY: 1.2, riser: 0.38 }),
    standBlock('E', '동측 1층', 40, 140, { center, radius: 52, rows: 22, floorY: 1.2, riser: 0.38 }),
    standBlock('W2', '서측 2층', -130, -50, { center, radius: 74, rows: 16, floorY: 11, riser: 0.45 }),
    standBlock('E2', '동측 2층', 50, 130, { center, radius: 74, rows: 16, floorY: 11, riser: 0.45 }),
  ],
}
