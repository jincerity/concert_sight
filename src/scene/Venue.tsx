import { useMemo } from 'react'
import * as THREE from 'three'
import type { ArcBlock, SeatBlock, VenueConfig } from '../engine/types'

const DEG = Math.PI / 180

/** 원호 스탠드: 열마다 계단 면(윗면 + 앞면)을 만든다 */
function ArcStand({ b }: { b: ArcBlock }) {
  const geom = useMemo(() => {
    const geoms: THREE.BufferGeometry[] = []
    for (let r = 0; r < b.rows; r++) {
      const inner = b.radius + r * b.rowPitch.v - b.rowPitch.v * 0.45
      const outer = inner + b.rowPitch.v
      const y = b.floorY.v + r * b.riser.v
      const tread = new THREE.RingGeometry(inner, outer, Math.max(8, Math.round((b.endDeg - b.startDeg) / 2)), 1, (b.startDeg - 90) * DEG, (b.endDeg - b.startDeg) * DEG)
      tread.rotateX(-Math.PI / 2)
      tread.translate(b.center.x, y, b.center.z)
      geoms.push(tread)
      const riser = new THREE.CylinderGeometry(inner, inner, b.riser.v, Math.max(8, Math.round((b.endDeg - b.startDeg) / 2)), 1, true, b.startDeg * DEG, (b.endDeg - b.startDeg) * DEG)
      riser.translate(b.center.x, y - b.riser.v / 2, b.center.z)
      geoms.push(riser)
    }
    // 스탠드 아래를 막는 받침
    const base = new THREE.CylinderGeometry(b.radius - b.rowPitch.v * 0.45, b.radius - b.rowPitch.v * 0.45, b.floorY.v, 48, 1, true, b.startDeg * DEG, (b.endDeg - b.startDeg) * DEG)
    base.translate(b.center.x, b.floorY.v / 2, b.center.z)
    geoms.push(base)
    return mergeGeometries(geoms)
  }, [b])
  return (
    <mesh geometry={geom} receiveShadow>
      <meshStandardMaterial color="#1a1f2c" roughness={0.9} side={THREE.DoubleSide} />
    </mesh>
  )
}

function mergeGeometries(list: THREE.BufferGeometry[]) {
  const nonIndexed = list.map((g) => (g.index ? g.toNonIndexed() : g))
  let count = 0
  for (const g of nonIndexed) count += g.attributes.position.count
  const pos = new Float32Array(count * 3)
  const nor = new Float32Array(count * 3)
  let o = 0
  for (const g of nonIndexed) {
    g.computeVertexNormals()
    pos.set(g.attributes.position.array as Float32Array, o * 3)
    nor.set(g.attributes.normal.array as Float32Array, o * 3)
    o += g.attributes.position.count
  }
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
  return out
}

function Stands({ blocks }: { blocks: SeatBlock[] }) {
  return (
    <group>
      {blocks.filter((b): b is ArcBlock => b.kind === 'arc').map((b) => (
        <ArcStand key={b.id} b={b} />
      ))}
    </group>
  )
}

export function Venue({ venue }: { venue: VenueConfig }) {
  const { width, depth, centerZ } = venue.shell
  return (
    <group>
      {/* 바닥(플로어 덮개) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, centerZ]} receiveShadow>
        <planeGeometry args={[width, depth]} />
        <meshStandardMaterial color="#0d1017" roughness={0.95} />
      </mesh>
      {venue.type === 'stadium' && (
        // 트랙
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, centerZ]}>
          <ringGeometry args={[44, 50, 96]} />
          <meshStandardMaterial color="#2a1416" roughness={1} />
        </mesh>
      )}
      <Stands blocks={venue.fixedBlocks} />
    </group>
  )
}
