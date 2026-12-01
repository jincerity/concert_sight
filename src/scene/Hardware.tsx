import { useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { SampledStructure } from '../engine/visibility'
import type { Theme } from './theme'

type Point = [number, number, number]
type Bar = [Point, Point]

/** 한 구조물의 철골을 한 번에 그린다. 좌표는 상자 중심 기준, y만 바닥 기준이다. */
function Steel({ bars, radius = .035, color = '#a5adb4' }: { bars: Bar[]; radius?: number; color?: string }) {
  const geometry = useMemo(() => {
    const up = new THREE.Vector3(0, 1, 0)
    const parts = bars.map(([start, end]) => {
      const a = new THREE.Vector3(...start), b = new THREE.Vector3(...end)
      const delta = b.clone().sub(a)
      const g = new THREE.CylinderGeometry(radius, radius, delta.length(), 6, 1)
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, delta.normalize()))
      a.lerp(b, .5)
      return g.translate(a.x, a.y, a.z)
    })
    const total = mergeGeometries(parts)!
    parts.forEach(g => g.dispose())
    return total
  }, [bars, radius])
  return <mesh geometry={geometry} castShadow receiveShadow><meshStandardMaterial color={color} roughness={.43} metalness={.48} /></mesh>
}

export function Lattice({ s, vertical }: { s: SampledStructure; vertical?: boolean }) {
  const bars = useMemo(() => {
    const hx = s.wv / 2 - .05, hz = s.dv / 2 - .05
    const lo = .05, hi = s.hv - .05
    const start: Point[] = vertical ? [[-hx,lo,-hz],[hx,lo,-hz],[hx,lo,hz],[-hx,lo,hz]]
      : [[-hx,lo,-hz],[-hx,hi,-hz],[-hx,hi,hz],[-hx,lo,hz]]
    const end: Point[] = start.map(([x,y,z]) => vertical ? [x,hi,z] : [hx,y,z])
    const bars: Bar[] = start.map((p,i) => [p,end[i]])
    const bays = Math.max(2, Math.round(vertical ? s.hv / 1.9 : s.wv / 1.6))
    const at = (corner: number, step: number): Point => {
      const [x,y,z] = start[corner]
      return vertical ? [x,lo + (hi-lo)*step/bays,z] : [-hx + 2*hx*step/bays,y,z]
    }
    for (let i=0;i<bays;i++) for (let side=0;side<4;side++) {
      const next = (side+1)%4
      bars.push([at(side,i),at(next,i)], [at(i%2 ? next : side,i),at(i%2 ? side : next,i+1)])
    }
    return bars
  }, [s, vertical])
  return <Steel bars={bars} />
}

function Membrane({ profile }: { profile: NonNullable<SampledStructure['canopy']> }) {
  const { geometry, seams } = useMemo(() => {
    const positions: number[] = [], indices: number[] = []
    const seams: Bar[] = []
    const point = (u: number, v: number): Point => {
      const peak = (1 - Math.abs(v * 2 - 1)) ** 1.6
      const across = (profile.side === 'west' ? u - .5 : .5 - u) * (1 - Math.abs(profile.skew))
      return [.994 * (across + profile.skew * (v - .5)), .10 + .76 * peak * (1-u) ** 1.45 + .13 * u ** 3, v - .5]
    }
    for (let j=0;j<=12;j++) for (let i=0;i<=8;i++) {
      positions.push(...point(i/8,j/12))
      const a=j*9+i
      if (i<8 && j<12) indices.push(a,a+9,a+1,a+1,a+9,a+10)
    }
    const g=new THREE.BufferGeometry()
    g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3))
    g.setIndex(indices); g.computeVertexNormals()
    for (const v of [.02,.5,.98]) for (let i=0;i<8;i++) seams.push([point(i/8,v),point((i+1)/8,v)])
    return { geometry:g, seams }
  }, [profile])
  return <><mesh geometry={geometry} castShadow receiveShadow>
    <meshStandardMaterial color="#f9f0d9" roughness={.78} side={THREE.DoubleSide} />
  </mesh><Steel bars={seams} radius={.0025} color="#ccc8bc" /></>
}

function Board() {
  const texture = useMemo(() => {
    const c=document.createElement('canvas'); c.width=768; c.height=224
    const g=c.getContext('2d')!
    g.fillStyle='#172d36'; g.fillRect(0,0,768,224)
    g.fillStyle='#5ab6a8'; g.fillRect(40,36,78,6)
    g.fillStyle='#f4f1da'; g.textAlign='center'; g.textBaseline='middle'
    g.font='bold 66px system-ui';g.fillText('고양종합운동장',384,120)
    const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace
    return t
  }, [])
  return <><mesh position={[0,.5,0]}><boxGeometry args={[1,1,.91]}/><meshStandardMaterial color="#263c43" /></mesh>
    <mesh position={[0,.50,.48]}><planeGeometry args={[.95,.85]}/><meshBasicMaterial map={texture} /></mesh>
    <mesh position={[0,.50,-.48]} rotation={[0,Math.PI,0]}><planeGeometry args={[.96,.86]}/><meshBasicMaterial map={texture} /></mesh></>
}

export function Landmark({ s, rotation }: { s: SampledStructure; rotation: number }) {
  const quarter = Math.abs(rotation) % 180 === 90
  return <group position={[s.xv,s.yv,s.zv]} rotation={[0,rotation*Math.PI/180,0]}
    scale={[quarter?s.dv:s.wv,s.hv,quarter?s.wv:s.dv]}>
    {s.canopy ? <Membrane profile={s.canopy} /> : s.look === 'board' ? <Board /> :
      <mesh position={[0,.5,0]} castShadow><cylinderGeometry args={[.21,.49,1,10]} /><meshStandardMaterial color="#fff2d9" metalness={.25} roughness={.55} /></mesh>}
  </group>
}

export function ArrayTower({ s, theme }: { s: SampledStructure; theme: Theme }) {
  const cases = 8, height = Math.min(s.hv * .052, .56)
  return <group position={[s.xv,s.yv,s.zv]}>
    <Lattice s={s} vertical />
    {Array.from({length:cases},(_,i) => {
      const y = s.hv - .45 - (i+.5)*height
      const z = s.dv * (.05 + .14*(i/(cases-1))**2)
      return <group key={i} position={[0,y,z]} rotation={[i*.018,0,0]}>
        <mesh><boxGeometry args={[s.wv*.60,height*.96,s.dv*.30]} /><meshStandardMaterial color="#232a31" roughness={.6} /></mesh>
        <mesh position={[0,0,s.dv*.152]}><boxGeometry args={[s.wv*.52,height*.66,.012]}/><meshStandardMaterial color={theme.id==='day'?'#39434a':'#343d4e'} roughness={.87}/></mesh>
      </group>
    })}
  </group>
}
