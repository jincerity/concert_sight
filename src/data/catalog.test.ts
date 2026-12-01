import { describe, expect, it } from 'vitest'
import { allSeats } from '../engine/layout'
import { computeView } from '../engine/visibility'
import { shows, venueOf } from './catalog'

describe('공연 설정', () => {
  for (const show of shows) {
    it(`${show.id}: 좌석이 생성되고 플로어 좌석 시야를 계산할 수 있다`, () => {
      const venue = venueOf(show)
      const floor = allSeats(show.floorBlocks)
      const fixed = allSeats(venue.fixedBlocks)
      expect(floor.length).toBeGreaterThan(100)
      expect(fixed.length).toBeGreaterThan(100)
      const me = floor[Math.floor(floor.length / 2)]
      const r = computeView(
        show,
        { seats: [...floor, ...fixed], standingZones: show.standingZones, blocks: [...show.floorBlocks, ...venue.fixedBlocks] },
        { floor: me.pos, seatHeight: me.seatHeight, height: 1.6, posture: 'sit' },
        { samples: 8 },
      )
      expect(r.artist.p50).toBeGreaterThanOrEqual(0)
      expect(r.artist.p50).toBeLessThanOrEqual(1)
    })
    it(`${show.id}: 가림에 쓰이는 기하 입력은 모두 출처와 ± 범위를 가진다(감사 r1 지적 7)`, () => {
      const isEst = (e: unknown) =>
        typeof e === 'object' && e !== null && Number.isFinite((e as { v: number }).v) && (e as { err: number }).err >= 0 && typeof (e as { prov: string }).prov === 'string'
      for (const s of show.structures) for (const e of [s.x, s.z, s.w, s.d, s.h]) expect(isEst(e)).toBe(true)
      for (const s of show.screens) for (const e of [s.x, s.y, s.z, s.w, s.h, s.yawDeg]) expect(isEst(e)).toBe(true)
      for (const z of show.standingZones) for (const e of [z.x, z.z, z.w, z.d, z.floorY, z.density]) expect(isEst(e)).toBe(true)
      for (const b of [...show.floorBlocks, ...venueOf(show).fixedBlocks]) {
        const geo = b.kind === 'grid' ? [b.origin.x, b.origin.z, b.rotationDeg] : [b.center.x, b.center.z, b.radius, b.startDeg, b.endDeg]
        for (const e of [...geo, b.seatPitch, b.rowPitch, b.floorY, b.riser, b.seatHeight]) expect(isEst(e)).toBe(true)
      }
      for (const z of show.standingZones) expect(z.density.v).toBeGreaterThanOrEqual(0)
    })
  }
})
