import { useMemo } from 'react'
import * as THREE from 'three'
import { ZERO_DELTA, type BlockDelta } from '../engine/layout'
import type { ArcBlock, SeatBlock, VenueConfig } from '../engine/types'
import type { Theme } from './theme'

const DEG = Math.PI / 180

/** 원호 스탠드: 열마다 계단 면(윗면 + 앞면)을 만든다. 계산과 같은 샘플 오차(d)를 적용한다 */
function ArcStand({ b, d, color }: { b: ArcBlock; d: BlockDelta; color: string }) {
  const geom = useMemo(() => {
    const cx = b.center.x.v + d.dx
    const cz = b.center.z.v + d.dz
    const radius = b.radius.v + d.dRadius
    const pitch = b.rowPitch.v + d.dRowPitch
    const riserH = b.riser.v + d.dRiser
    const floorY = b.floorY.v + d.dy
    const start = b.startDeg.v + d.dRotDeg
    const span = b.endDeg.v - b.startDeg.v
    const segs = Math.max(8, Math.round(span / 2))
    const geoms: THREE.BufferGeometry[] = []
    for (let r = 0; r < b.rows; r++) {
      const inner = radius + r * pitch - pitch * 0.45
      const outer = inner + pitch
      const y = floorY + r * riserH
      const tread = new THREE.RingGeometry(inner, outer, segs, 1, (start - 90) * DEG, span * DEG)
      tread.rotateX(-Math.PI / 2)
      tread.translate(cx, y, cz)
      geoms.push(tread)
      const riser = new THREE.CylinderGeometry(inner, inner, Math.max(0.01, riserH), segs, 1, true, start * DEG, span * DEG)
      riser.translate(cx, y - riserH / 2, cz)
      geoms.push(riser)
    }
    // 스탠드 아래를 막는 받침
    const base = new THREE.CylinderGeometry(radius - pitch * 0.45, radius - pitch * 0.45, Math.max(0.01, floorY), 48, 1, true, start * DEG, span * DEG)
    base.translate(cx, floorY / 2, cz)
    geoms.push(base)
    return mergeGeometries(geoms)
  }, [b, d])
  return (
    <mesh geometry={geom}>
      <meshStandardMaterial color={color} roughness={0.9} side={THREE.DoubleSide} />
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

function Stands({ blocks, deltas, color }: { blocks: SeatBlock[]; deltas?: Map<string, BlockDelta>; color: string }) {
  return (
    <group>
      {blocks.filter((b): b is ArcBlock => b.kind === 'arc').map((b) => (
        <ArcStand key={b.id} b={b} d={deltas?.get(b.id) ?? ZERO_DELTA} color={color} />
      ))}
    </group>
  )
}

export function Venue({ venue, deltas, theme }: { venue: VenueConfig; deltas?: Map<string, BlockDelta>; theme: Theme }) {
  const { width, depth, centerZ } = venue.shell
  return (
    <group>
      {/* 바닥(플로어 덮개) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, centerZ]}>
        <planeGeometry args={[width, depth]} />
        <meshStandardMaterial color={theme.ground} roughness={0.95} />
      </mesh>
      {venue.type === 'stadium' && (
        // 트랙
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, centerZ]}>
          <ringGeometry args={[44, 50, 96]} />
          <meshStandardMaterial color={theme.track} roughness={1} />
        </mesh>
      )}
      <Stands blocks={venue.fixedBlocks} deltas={deltas} color={theme.stand} />
    </group>
  )
}
