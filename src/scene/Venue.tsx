import { useMemo } from 'react'
import * as THREE from 'three'
import { ZERO_DELTA, type BlockDelta } from '../engine/layout'
import type { ArcBlock, SeatBlock, StandingZone } from '../engine/types'
import type { ComposedShow } from '../model/types'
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
    <mesh geometry={geom} castShadow receiveShadow>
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

/** 스탠딩 구역 바닥 표시(구역 경계선). 시각 안내용이며 가림 판정과 무관 */
function ZoneFloor({ zone, color }: { zone: StandingZone; color: string }) {
  const w = zone.w.v
  const d = zone.d.v
  const t = 0.12
  const y = zone.floorY.v + 0.012
  const edges: Array<[number, number, number, number]> = [
    [0, -d / 2, w, t],
    [0, d / 2, w, t],
    [-w / 2, 0, t, d],
    [w / 2, 0, t, d],
  ]
  return (
    <group position={[zone.x.v, y, zone.z.v]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[w, d]} />
        <meshStandardMaterial color={color} roughness={1} transparent opacity={0.35} depthWrite={false} />
      </mesh>
      {edges.map(([x, z, ew, ed], i) => (
        <mesh key={i} position={[x, 0.002, z]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[ew, ed]} />
          <meshBasicMaterial color={color} />
        </mesh>
      ))}
    </group>
  )
}

/**
 * 공연장 외형. 바닥·트랙은 공연장 좌표로 그린 뒤 조합 변환(venueTransform)으로 무대 좌표에 놓고,
 * 스탠드는 무대 좌표로 옮긴 구역(열린 구역 + 닫은 구역)으로 그린다.
 */
export function Venue({ show, deltas, theme }: { show: ComposedShow; deltas?: Map<string, BlockDelta>; theme: Theme }) {
  const { venue, venueTransform: vt } = show
  const { width, depth, track } = venue.ground
  return (
    <group>
      <group position={[vt.x, 0, vt.z]} rotation={[0, (vt.rotationYDeg * Math.PI) / 180, 0]}>
        {/* 바닥(그라운드 덮개) */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]} receiveShadow>
          <planeGeometry args={[width, depth]} />
          <meshStandardMaterial color={theme.ground} roughness={0.95} />
        </mesh>
        {track && (
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, 0]} receiveShadow>
            <ringGeometry args={[track.inner, track.outer, 96]} />
            <meshStandardMaterial color={theme.track} roughness={1} />
          </mesh>
        )}
      </group>
      <Stands blocks={[...show.sections, ...show.closedSections]} deltas={deltas} color={theme.stand} />
      {show.config.standingZones.map((z) => (
        <ZoneFloor key={z.id} zone={z} color={theme.chair.floor} />
      ))}
    </group>
  )
}
