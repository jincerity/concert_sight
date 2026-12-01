import type { Venue } from '../../src/model/types'
import { standBlock } from '../helpers'

// 고양종합운동장 주경기장(2003년 완공, 41,311석 [확인: 위키백과]). 지붕은 본부석 스탠드 일부에만 있는 막 구조 [확인: 2008년 공개 사진].
// 공연장 좌표: 그라운드 중심 바닥 원점, +Z = 공연장 북쪽 [추정]. 치수는 공개 도면을 찾지 못해 모두 추정값입니다(등급 C).
// 외형 단계 1(대표 공연장): 막 지붕·전광판·트랙 같은 특징 모델은 Blender 작업 후 붙인다(설계 multi-venue 3절).
const center = { x: 0, z: 0 }

export const goyangStadium: Venue = {
  id: 'goyang-stadium',
  name: '고양종합운동장 주경기장',
  city: '고양',
  kind: 'stadium',
  tier: 1,
  ground: { width: 190, depth: 230, track: { inner: 44, outer: 50 } },
  // 총 좌석 41,311석 [확인]에 맞춰 층·열 수를 추정했다(1층 사방 + 2층 사방). 실제 층 구성·구역 경계는 확인 필요
  sections: [
    standBlock('W', '서측 1층', -140, -40, { center, radius: 52, rows: 26, floorY: 1.2, riser: 0.38 }),
    standBlock('N', '북측 1층', -40, 40, { center, radius: 60, rows: 26, floorY: 1.2, riser: 0.38 }),
    standBlock('E', '동측 1층', 40, 140, { center, radius: 52, rows: 26, floorY: 1.2, riser: 0.38 }),
    standBlock('S', '남측 1층', 140, 220, { center, radius: 66, rows: 26, floorY: 1.2, riser: 0.38 }),
    standBlock('W2', '서측 2층', -130, -50, { center, radius: 76, rows: 24, floorY: 12, riser: 0.45 }),
    standBlock('N2', '북측 2층', -35, 35, { center, radius: 84, rows: 18, floorY: 12, riser: 0.45 }),
    standBlock('E2', '동측 2층', 50, 130, { center, radius: 76, rows: 24, floorY: 12, riser: 0.45 }),
    standBlock('S2', '남측 2층', 145, 215, { center, radius: 84, rows: 18, floorY: 12, riser: 0.45 }),
  ],
  occluders: [],
  notes: ['스탠드 층 구성(예매처 좌석도의 1–3층 표기)과 구역 경계는 추정값'],
}
