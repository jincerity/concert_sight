import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { ThreeEvent } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { perturbSeat, type BlockDelta } from '../engine/layout'
import type { Seat, SeatBlock, Vec3 } from '../engine/types'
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

/** 가까운 의자의 등판은 가운데가 파이고 상단에 손잡이가 난 사출 성형 단면이다. */
function moldedChair() {
  const positions:number[]=[], indices:number[]=[]
  const xs=[-1,-.78,-.37,.37,.78,1], ys=[0,.12,.70,.78,.88,.95,1]
  const count=xs.length*ys.length
  for (const rear of [false,true]) for (const y of ys) for (const x of xs) {
    const edge=Math.abs(x)
    const width=.216*(.90+.10*Math.sin(y*Math.PI))*(1.-.075*Math.max(0,y-.88)/.12)
    positions.push(x*width,BASE_SEAT_H+.038+y*.455-.025*edge**4*y,.137+.072*y+.032*(1-x*x)+(rear?.020:0))
  }
  const quad=(a:number,b:number,c:number,d:number)=>indices.push(a,b,d,b,c,d)
  const n=xs.length
  for(let y=0;y<ys.length-1;y++) for(let x=0;x<n-1;x++) {
    const a=y*n+x
    if(y===3 && x===2) {
      quad(a,a+n,a+n+count,a+count);quad(a+1,a+1+count,a+n+1+count,a+n+1)
      quad(a,a+count,a+1+count,a+1);quad(a+n,a+n+1,a+n+1+count,a+n+count)
      continue
    }
    quad(a,a+n,a+n+1,a+1);quad(a+count,a+1+count,a+n+1+count,a+n+count)
    if(!x)quad(a,a+count,a+count+n,a+n)
    if(x===n-2)quad(a+1,a+1+n,a+1+n+count,a+1+count)
    if(!y)quad(a,a+1,a+1+count,a+count)
    if(y===ys.length-2)quad(a+n,a+n+count,a+n+1+count,a+n+1)
  }
  const back=new THREE.BufferGeometry()
  back.setAttribute('position',new THREE.Float32BufferAttribute(positions,3))
  back.setIndex(indices);back.computeVertexNormals()
  const parts=[back.toNonIndexed()]
  const seat=new RoundedBoxGeometry(.416,.04,.388,1,.015).translate(0,BASE_SEAT_H-.02,-.013)
  parts.push(seat)
  for(const side of [-1,1]) for(const lean of [-1,1]) {
    parts.push(new THREE.CylinderGeometry(.012,.014,.424,7).rotateX(lean*.39).translate(side*.166,.204,lean*.056).toNonIndexed())
  }
  for (const side of [-1,1]) {
    const hinge = new THREE.CylinderGeometry(.018,.018,.011,10).rotateZ(Math.PI/2)
    parts.push(hinge.translate(side*.179,.204,0).toNonIndexed())
  }
  parts.forEach((part,i)=>{
    part.deleteAttribute('uv')
    const shade=i>1?.23:1
    part.setAttribute('color',new THREE.Float32BufferAttribute(Array.from({length:part.attributes.position.count},()=>[shade,shade,shade]).flat(),3))
  })
  const result=mergeGeometries(parts)!
  parts.forEach(part=>part.dispose());back.dispose()
  return result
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
interface ChairProps {
  seats: Seat[]
  blocks: SeatBlock[]
  deltas?: Map<string, BlockDelta>
  tierOf: (blockId:string)=>ChairTier
  theme: Theme
  onPick?: (seat:Seat)=>void
}

export function Chairs({focus, ...props}: ChairProps & {focus?: Vec3}) {
  const {seats,blocks,deltas}=props
  const [near,far]=useMemo(()=>{
    if (!focus) return [[],seats]
    const byId=new Map(blocks.map(b=>[b.id,b]))
    const close:Seat[]=[], distant:Seat[]=[]
    for (const seat of seats) {
      const pos=perturbSeat(seat,byId.get(seat.blockId)!,deltas?.get(seat.blockId)).pos
      const distance=(pos.x-focus.x)**2+(pos.z-focus.z)**2+(pos.y-focus.y)**2
      const batch = distance < 100 ? close : distant
      batch.push(seat)
    }
    return [close,distant]
  },[seats,blocks,deltas,focus])
  return <>
    {far.length>0 && <ChairBatch {...props} seats={far} detailed={false} />}
    {near.length>0 && <ChairBatch {...props} seats={near} detailed />}
  </>
}

function ChairBatch({seats,blocks,deltas,tierOf,theme,onPick,detailed}: ChairProps & {detailed:boolean}) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const geom = useMemo(()=>detailed?moldedChair():chairGeometry(), [detailed])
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
      <meshStandardMaterial vertexColors={detailed} roughness={detailed?.45:.72} metalness={.04} />
    </instancedMesh>
  )
}
