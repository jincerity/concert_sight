import { expect, it } from 'vitest'
import { physicalFov } from './displayScale'

it('보정한 화면에서 1.7m 인물이 거리 비례로 투영되고 망원에서 길이가 3배가 된다', () => {
  const scale = { rulerPixels: 120, distanceCm: 40 }
  for (const width of [320, 900]) {
    for (const zoom of [1, 3]) {
      const angle = physicalFov(width, scale, zoom) * Math.PI / 180
      const pixels = (width / 2) * (1.7 / 40) / Math.tan(angle / 2)
      expect(pixels / 40).toBeCloseTo(1.7 * zoom, 8)
    }
  }
})
