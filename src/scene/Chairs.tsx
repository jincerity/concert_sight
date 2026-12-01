import type { ThreeEvent } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { perturbSeat, type BlockDelta } from '../engine/layout'
import type { Seat, SeatBlock } from '../engine/types'
import type { Theme } from './theme'

const tmp = new THREE.Object3D()
const col = new THREE.Color()

/** 좌면 높이(m) 기준 의자 모델. 좌석마다 좌면 높이에 맞춰 높이만 살짝 늘린다 */
const BASE_SEAT_H = 0.44

/** 좌판 + 등받이 + 다리를 하나로 합친 의자(앞 = -Z) */
function chairGeometry() {
  const seat = new THREE.BoxGeometry(0.44, 0.05, 0.42)
  seat.translate(0, BASE_SEAT_H - 0.025, 0)
  const back = new THREE.BoxGeometry(0.44, 0.48, 0.05)
  back.rotateX(-0.12)
  back.translate(0, BASE_SEAT_H + 0.27, 0.2)
  const leg = new THREE.BoxGeometry(0.36, BASE_SEAT_H - 0.05, 0.04)
  leg.translate(0, (BASE_SEAT_H - 0.05) / 2, 0.05)
  const parts = [seat, back, leg].map((g) => g.toNonIndexed())
  let n = 0
  for (const g of parts) n += g.attributes.position.count
  const pos = new Float32Array(n * 3)
  let o = 0
  for (const g of parts) {
    pos.set(g.attributes.position.array as Float32Array, o * 3)
    o += g.attributes.position.count
  }
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  out.computeVertexNormals()
  return out
}

export type ChairTier = 'floor' | 'lower' | 'upper'

/** 의자가 무대 쪽(블록 정면)을 보는 방향(라디안, Y축) */
function chairYaw(seat: Seat, block: SeatBlock, d: BlockDelta | undefined) {
  if (block.kind === 'grid') return ((block.rotationDeg.v + (d?.dRotDeg ?? 0)) * Math.PI) / 180
  // 원호 스탠드는 원 중심을 바라본다
  const cx = block.center.x.v + (d?.dx ?? 0)
  const cz = block.center.z.v + (d?.dz ?? 0)
  return Math.atan2(seat.pos.x - cx, seat.pos.z - cz)
}

/**
 * 모든 좌석의 의자(인스턴스). 관객과 같은 샘플의 블록 오차(deltas)로 놓는다.
 * 의자는 가림 판정에 쓰지 않는다(앉은 관객 몸통 판정 안에 들어가는 크기).
 */
export function Chairs({
  seats,
  blocks,
  deltas,
  tierOf,
  theme,
  onPick,
}: {
  seats: Seat[]
  blocks: SeatBlock[]
  deltas?: Map<string, BlockDelta>
  tierOf: (blockId: string) => ChairTier
  theme: Theme
  onPick?: (seat: Seat) => void
}) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const geom = useMemo(chairGeometry, [])
  const byId = useMemo(() => new Map(blocks.map((b) => [b.id, b])), [blocks])

  useLayoutEffect(() => {
    const m = ref.current
    if (!m) return
    seats.forEach((s, i) => {
      const b = byId.get(s.blockId)!
      const d = deltas?.get(s.blockId)
      const p = perturbSeat(s, b, d)
      tmp.position.set(p.pos.x, p.pos.y, p.pos.z)
      tmp.rotation.set(0, chairYaw({ ...s, pos: p.pos }, b, d), 0)
      tmp.scale.set(1, p.seatHeight / BASE_SEAT_H, 1)
      tmp.updateMatrix()
      m.setMatrixAt(i, tmp.matrix)
      // 열마다 아주 살짝 명도를 바꿔 줄이 읽히게 한다
      col.set(theme.chair[tierOf(s.blockId)]).multiplyScalar(s.rowIndex % 2 ? 0.94 : 1)
      m.setColorAt(i, col)
    })
    m.count = seats.length
    m.instanceMatrix.needsUpdate = true
    if (m.instanceColor) m.instanceColor.needsUpdate = true
    m.computeBoundingSphere()
  }, [seats, byId, deltas, tierOf, theme])

  return (
    <instancedMesh
      ref={ref}
      args={[geom, undefined, Math.max(1, seats.length)]}
      castShadow
      receiveShadow
      onClick={
        onPick
          ? (e: ThreeEvent<MouseEvent>) => {
              e.stopPropagation()
              if (e.instanceId !== undefined) onPick(seats[e.instanceId])
            }
          : undefined
      }
    >
      <meshStandardMaterial roughness={0.7} metalness={0.05} />
    </instancedMesh>
  )
}
