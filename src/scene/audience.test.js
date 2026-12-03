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
        if (body && y > 1) {
          // 어깨 위는 실측 단위. 임의 방향으로 돌린 후 월드 Z축에 rz/rx를 적용하는 렌더러와 같은 경계.
          const rise = y - 1
          const height = (rise - BODY.crownToShoulder + BODY.head.ry) / BODY.head.ry
          const radius = Math.hypot(x, z)
          const limits = Math.max(BODY.head.rx * Math.sqrt(Math.max(0, 1 - height * height)),
            rise <= BODY.crownToShoulder - BODY.head.ry ? BODY.neckRadius * BODY.head.rx / BODY.head.rz : 0)
          if (radius > limits + 1e-5) throw new Error(mesh.name + ' 목 또는 머리 경계 이탈')
        }
        extent = Math.max(extent, body ? Math.hypot(x, z) : Math.hypot(x, y, z))
        bottom = Math.min(bottom, y)
        crown = Math.max(crown, y)
      }
    }
    expect(extent, mesh.name).toBeLessThanOrEqual((body ? BODY.torsoRadius : 1) + 1e-6)
    if (body) {
      expect(bottom, mesh.name).toBeGreaterThanOrEqual(-1e-6)
      expect(crown, mesh.name).toBeGreaterThan(1.22)
      expect(crown, mesh.name).toBeLessThanOrEqual(1 + BODY.crownToShoulder + 1e-6)
    }
    if (mesh.name.startsWith('Hair')) expect(crown, mesh.name).toBeCloseTo(1, 6)
  }
})

it('근접 관객의 여섯 자세마다 얼굴 아틀라스와 셔츠 아틀라스가 같은 목선 꼭짓점을 공유한다', () => {
  const bytes = readFileSync(new URL('../../public/models/audience.glb', import.meta.url))
  const size = bytes.readUInt32LE(12)
  const gltf = JSON.parse(bytes.toString('utf8', 20, 20 + size))
  // Blender 내보내기에서 좌표와 UV는 float32, 정점색은 정규화한 uint16이다.
  function readAttribute(attribute, dimensions, componentType = 5126) {
    const accessor = gltf.accessors[attribute]
    expect(accessor.componentType).toBe(componentType)
    const view = gltf.bufferViews[accessor.bufferView]
    const start = 28 + size + (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0)
    const width = componentType === 5126 ? 4 : 2
    const stride = view.byteStride ?? width * dimensions
    return Array.from({ length: accessor.count }, (_, i) => Array.from({ length: dimensions }, (_, j) => {
      const offset = start + i * stride + j * width
      return componentType === 5126 ? bytes.readFloatLE(offset) : bytes.readUInt16LE(offset) / 65535
    }))
  }
  const bodies = gltf.meshes.filter(mesh => /^(Sit|Stand).*Near$/.test(mesh.name))
  expect(bodies).toHaveLength(6)
  for (const mesh of bodies) {
    expect(mesh.primitives).toHaveLength(1)
    const attrs = mesh.primitives[0].attributes
    const points = readAttribute(attrs.POSITION, 3)
    const uv = readAttribute(attrs.TEXCOORD_0, 2)
    const tint = readAttribute(attrs.COLOR_0, 4, 5123)
    const skin = new Set(), fabric = new Set()
    points.forEach((point, i) => {
      if (uv[i][0] > .5 && tint[i][3] !== 1) throw new Error(mesh.name + ' 피부에 의상 염색 마스크가 섞임')
      if (tint[i][3] === 0 && point[1] > 1) throw new Error(mesh.name + ' 셔츠가 어깨 위 목 경계에 진입')
      if (point[1] > .86 && point[1] < 1.06) (uv[i][0] > .5 ? skin : fabric).add(point.join('/'))
    })
    expect([...skin].filter(key => fabric.has(key)).length, mesh.name).toBeGreaterThanOrEqual(6)
  }
})
