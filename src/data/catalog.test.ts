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
        { seats: [...floor, ...fixed], standingZones: show.standingZones },
        { floor: me.pos, seatHeight: me.seatHeight, height: 1.6, posture: 'sit' },
        { samples: 8 },
      )
      expect(r.artist.p50).toBeGreaterThanOrEqual(0)
      expect(r.artist.p50).toBeLessThanOrEqual(1)
    })
  }
})
