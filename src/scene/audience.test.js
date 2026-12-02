import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { BODY } from '../engine/body'

it('배포하는 모든 관객 자세와 헤어가 엔진 경계 안에 있고 헤어의 정수리가 기준 높이에 닿는다', () => {
  const bytes = readFileSync(new URL('../../public/models/audience.glb', import.meta.url))
  const jsonLength = bytes.readUInt32LE(12)
  const asset = JSON.parse(bytes.toString('utf8', 20, 20 + jsonLength))
  const binaryStart = 28 + jsonLength
  const expected = ['Near', 'Mid'].flatMap((lod) => [
    ...['Sit', 'Stand'].flatMap((pose) => ['Watch', 'L', 'R'].map((hand) => pose + hand + lod)),
    'Face' + lod,
    ...Array.from({ length: 5 }, (_, i) => 'Hair' + i + lod),
  ])
  expect(asset.meshes.map((m) => m.name).sort()).toEqual(expected.sort())
  for (const mesh of asset.meshes) {
    let extent = 0,
      bottom = Infinity,
      crown = -Infinity
    const body = mesh.name.startsWith('Stand') || mesh.name.startsWith('Sit')
    for (const primitive of mesh.primitives) {
      const positions = asset.accessors[primitive.attributes.POSITION]
      expect(positions.componentType).toBe(5126)
      const view = asset.bufferViews[positions.bufferView]
      const start = binaryStart + (view.byteOffset ?? 0) + (positions.byteOffset ?? 0)
      for (let i = 0; i < positions.count; i++) {
        const offset = start + i * (view.byteStride ?? 12)
        const x = bytes.readFloatLE(offset),
          y = bytes.readFloatLE(offset + 4),
          z = bytes.readFloatLE(offset + 8)
        extent = Math.max(extent, body ? Math.hypot(x, z) : Math.hypot(x, y, z))
        bottom = Math.min(bottom, y)
        crown = Math.max(crown, y)
      }
    }
    expect(extent, mesh.name).toBeLessThanOrEqual((body ? BODY.torsoRadius : 1) + 1e-6)
    if (body) {
      expect(bottom, mesh.name).toBeGreaterThanOrEqual(-1e-6)
      expect(crown, mesh.name).toBeLessThanOrEqual(1 + 1e-6)
    }
    if (mesh.name.startsWith('Hair')) expect(crown, mesh.name).toBeCloseTo(1, 6)
  }
})
