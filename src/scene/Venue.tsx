import { useMemo } from 'react'
import * as THREE from 'three'
import { arcAxes, ZERO_DELTA, type BlockDelta, type ZoneGeom } from '../engine/layout'
import type { ArcBlock, SeatBlock } from '../engine/types'
import type { SampleDraw } from '../engine/visibility'
import type { ComposedShow } from '../model/types'
import { Concourse } from './Concourse'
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
    const positions: number[] = []
    const colors: number[] = []
    const wallCoords: number[] = []
    // 각 열의 발밑과 계단을 같은 타원 방정식으로 만든다. 층 사이 띠와 외벽도 같은 단면을 따른다.
    const strip = (ra: number, ya: number, rb: number, yb: number, shade: number, facade = false) => {
      const a = arcAxes(b, ra, d.dExtension)
      const bb = arcAxes(b, rb, d.dExtension)
      const point = (rx: number, rz: number, y: number, j: number) => {
        const theta = (start + span * j / segs) * DEG
        return [cx + rx * Math.sin(theta), y, cz + rz * Math.cos(theta)]
      }
      for (let j = 0; j < segs; j++) {
        const v = point(a.x, a.z, ya, j), w = point(bb.x, bb.z, yb, j)
        const vn = point(a.x, a.z, ya, j + 1), wn = point(bb.x, bb.z, yb, j + 1)
        positions.push(...v, ...w, ...wn, ...v, ...wn, ...vn)
        const u0 = (start+span*j/segs)*DEG*ra, u1=(start+span*(j+1)/segs)*DEG*ra
        for (const [u,y] of [[u0,ya],[u0,yb],[u1,yb],[u0,ya],[u1,yb],[u1,ya]]) {
          wallCoords.push(u,y,facade?1:0)
          colors.push(shade,shade,shade)
        }
      }
    }
    const inner = radius - pitch * .45
    const outer = inner + b.rows * pitch
    const top = floorY + (b.rows - 1) * riserH
    for (let row = 0; row < b.rows; row++) {
      const r = inner + row * pitch, y = floorY + row * riserH
      strip(r, y, r + pitch, y, 1)
      strip(r, y - riserH, r, y, .72)
    }
    strip(inner, Math.max(0, floorY - 2.3), inner, floorY, .5)
    strip(inner - .12, floorY - .38, inner - .12, floorY - .12, 1.45)
    strip(outer, top, outer + 1.3, top, .87)
    strip(outer + 1.3, top, outer + 1.3, 0, .67, true)
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
    g.setAttribute('wallCoords',new THREE.Float32BufferAttribute(wallCoords,3))
    g.computeVertexNormals()
    return g
  }, [b, d])
  const material=useMemo(()=>{
    const m=new THREE.MeshStandardMaterial({color,vertexColors:true,roughness:.88,side:THREE.DoubleSide})
    m.onBeforeCompile=shader=>{
      shader.vertexShader='attribute vec3 wallCoords; varying vec3 wall;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nwall=wallCoords;')
      shader.fragmentShader='varying vec3 wall;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        if(wall.z>.5){
          vec2 bay=fract(wall.xy/vec2(6.6,5.2));
          float post=min(bay.x,1.-bay.x);
          float inside=smoothstep(.085,.105,post)*smoothstep(.16,.18,bay.y)*(1.-smoothstep(.72,.76,bay.y));
          float mullion=step(.018,abs(bay.x-.5));
          vec3 recess=mix(vec3(.21,.25,.25),vec3(.040,.069,.086),bay.y);
          vec3 panes=mix(vec3(.46,.44,.40),recess,mullion);
          diffuseColor.rgb*=mix(vec3(.98,.95,.90),panes,inside);
          diffuseColor.rgb*=.82+.18*smoothstep(.035,.14,bay.y);
        }
      `)
    }
    return m
  },[color])
  return <mesh geometry={geom} material={material} castShadow receiveShadow/>
}

/** 평행한 직선 두 개와 반원 두 개를 연결한 육상 트랙. 레인 선도 같은 곡선을 쓴다. */
function RunningTrack({ inner, outer, straight, theme }: { inner: number; outer: number; straight: number; theme: Theme }) {
  const material=useMemo(()=>{
    const m=new THREE.MeshStandardMaterial({color:theme.track,roughness:.94})
    m.onBeforeCompile=shader=>{
      shader.vertexShader='varying vec2 trackPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ntrackPoint=position.xy;')
      shader.uniforms.inner={value:inner};shader.uniforms.outer={value:outer};shader.uniforms.straight={value:straight}
      shader.fragmentShader='varying vec2 trackPoint; uniform float inner,outer,straight;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        float radius=length(vec2(trackPoint.x,max(abs(trackPoint.y)-straight,0.)));
        if(radius<inner || radius>outer) discard;
        float lane=8.*(radius-inner)/(outer-inner);
        float d=abs(fract(lane+.5)-.5), fw=max(.01,fwidth(lane));
        float line=(1.-smoothstep(0.,.033+.52*fw,d))*min(1.,.067/fw);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.80,.70,.58),line*.92);
      `)
    }
    return m
  },[inner,outer,straight,theme.track])
  return <mesh rotation={[-Math.PI/2,0,0]} position={[0,-.018,0]} material={material} receiveShadow>
    <planeGeometry args={[2*outer,2*(straight+outer)]}/>
  </mesh>
}

function FieldCover({ theme }: { theme: Theme }) {
  const texture = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = c.height = 128
    const ctx = c.getContext('2d')!
    ctx.fillStyle = '#eeeae0'
    ctx.fillRect(0, 0, 128, 128)
    ctx.strokeStyle = '#c7c7bf'
    ctx.strokeRect(.5, .5, 127, 127)
    ctx.strokeRect(.5, 63.5, 127, 64)
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(20, 24)
    t.anisotropy = 4
    return t
  }, [])
  return <mesh position={[0, -.004, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
    <planeGeometry args={[74, 114]} />
    <meshStandardMaterial map={texture} color={theme.ground} roughness={.85} />
  </mesh>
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
function ZoneFloor({ zone, color }: { zone: ZoneGeom; color: string }) {
  const w = zone.w
  const d = zone.d
  const t = 0.12
  const y = zone.floorY + 0.012
  const edges: Array<[number, number, number, number]> = [
    [0, -d / 2, w, t],
    [0, d / 2, w, t],
    [-w / 2, 0, t, d],
    [w / 2, 0, t, d],
  ]
  return (
    <group position={[zone.x, y, zone.z]}>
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
export function Venue({ show, zones, deltas, theme }: { show: ComposedShow; zones: SampleDraw['zones']; deltas?: Map<string, BlockDelta>; theme: Theme }) {
  const { venue, venueTransform: vt } = show
  const { width, depth, track } = venue.ground
  return (
    <group>
      <group position={[vt.x, 0, vt.z]} rotation={[0, (vt.rotationYDeg * Math.PI) / 180, 0]}>
        {venue.id === 'goyang-stadium' && <Concourse theme={theme} />}
        {/* 바닥(그라운드 덮개) */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.045, 0]} scale={venue.id === 'goyang-stadium' ? [width*.29,depth*.35,1] : [width/2,depth/2,1]} receiveShadow>
          {venue.id === 'goyang-stadium' ? <circleGeometry args={[1, 128]} /> : <planeGeometry args={[2, 2]} />}
          <meshStandardMaterial color={theme.id === 'day' ? '#829269' : '#495d57'} roughness={0.95} />
        </mesh>
        {track && <RunningTrack inner={track.inner} outer={track.outer} straight={track.straightHalf?.v ?? 0} theme={theme} />}
        {venue.id === 'goyang-stadium' && <FieldCover theme={theme} />}
      </group>
      <Stands blocks={[...show.sections, ...show.closedSections]} deltas={deltas} color={theme.stand} />
      {zones.map(({ geom: z }) => (
        <ZoneFloor key={z.id} zone={z} color={theme.chair.floor} />
      ))}
    </group>
  )
}
