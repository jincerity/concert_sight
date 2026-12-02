import { Html } from '@react-three/drei'
import { Canvas, useThree } from '@react-three/fiber'
import { Bloom, EffectComposer, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing'
import { useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { allSeats, type BlockDelta } from '../engine/layout'
import type { Seat, SeatBlock, Vec3 } from '../engine/types'
import type { ComposedShow } from '../model/types'
import type { Person, SampleDraw, SampledShow } from '../engine/visibility'
import { CameraRig, type Inset, type Pose, type Stage, type ViewMode } from './CameraRig'
import { Chairs, type ChairTier } from './Chairs'
import { Crowd } from './Crowd'
import { SectionLabels } from './SectionLabels'
import { Sky } from './Sky'
import type { DisplayScale } from './displayScale'
import { StageReference } from './StageReference'
import { StageKit } from './StageKit'
import type { Theme } from './theme'
import { Venue } from './Venue'

export interface SceneProps {
  /** 조합한 공연(공연장·배치·무대) */
  show: ComposedShow
  /** 대표 샘플의 무대(오차를 뽑은 값) */
  zones: SampleDraw['zones']
  sampled: SampledShow
  title: string
  people: Person[]
  /** 관객이 바라보는 점(무대 중심) */
  facing: { x: number; z: number }
  /** 자세히 그릴 관객의 중심(내 자리) */
  focus: Vec3
  theme: Theme
  stage: Stage
  pose: Pose
  orbit: { target: Vec3; radius: number; height: number }
  showScaleFigure: boolean
  displayScale: DisplayScale
  mode: ViewMode
  inset: Inset
  seats: Seat[]
  blocks: SeatBlock[]
  tierOf: (blockId: string) => ChairTier
  blockDeltas?: Map<string, BlockDelta>
  selectedBlock?: string
  /** 고른 좌석 바닥 위치(하이라이트 링·카드 위치) */
  marker?: Vec3
  card?: ReactNode
  onPickSeat?: (seat: Seat) => void
}

function SeatMarker({ at, color }: { at: Vec3; color: string }) {
  return (
    <mesh position={[at.x, at.y + 0.03, at.z]} rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[0.32, 0.42, 40]} />
      <meshBasicMaterial color={color} toneMapped={false} />
    </mesh>
  )
}

/** 부드러운 주변광 반사(내장 실내 환경, 외부 파일 없음) */
function EnvLight({ theme }: { theme: Theme }) {
  const { gl, scene } = useThree()
  useEffect(() => {
    const pm = new THREE.PMREMGenerator(gl)
    const room = new RoomEnvironment()
    const target = pm.fromScene(room, .04)
    room.dispose()
    const env = target.texture
    scene.environment = env
    return () => {
      scene.environment = null
      target.dispose()
      pm.dispose()
    }
  }, [gl, scene])
  useEffect(() => { scene.environmentIntensity = theme.id === 'day' ? .35 : .16 }, [scene, theme])
  return null
}

/** 해: 공연장 중심을 비추고, 밝게 모드에서만 부드러운 그림자를 만든다 */
function Sun({ theme, center }: { theme: Theme; center: Vec3 }) {
  const ref = useRef<THREE.DirectionalLight>(null)
  useLayoutEffect(() => {
    const l = ref.current
    if (!l) return
    l.target.position.set(center.x, 0, center.z)
    l.target.updateMatrixWorld()
  }, [center])
  const [sx, sy, sz] = theme.sun.position
  const shadows = theme.id === 'day'
  const R = 140
  return (
    <directionalLight
      ref={ref}
      position={[center.x + sx, sy, center.z + sz]}
      intensity={theme.sun.intensity}
      color={theme.sun.color}
      castShadow={shadows}
      shadow-mapSize={[2048, 2048]}
      shadow-camera-left={-R}
      shadow-camera-right={R}
      shadow-camera-top={R}
      shadow-camera-bottom={-R}
      shadow-camera-near={10}
      shadow-camera-far={500}
      shadow-bias={-0.0005}
      shadow-normalBias={0.05}
    />
  )
}

const isMobile = () => typeof window !== 'undefined' && window.innerWidth < 768

export function SeatViewScene(p: SceneProps) {
  const t = p.theme
  const mobile = isMobile()
  const mainStage = p.sampled.structures.find(part => part.kind === 'stage')
  const closedSeats = useMemo(() => allSeats(p.show.closedSections), [p.show.closedSections])
  const closedTier = useMemo(() => {
    const upper = new Set(p.show.closedSections.filter(b => b.floorY.v > 5).map(b => b.id))
    return (id: string): ChairTier => upper.has(id) ? 'upper' : 'lower'
  }, [p.show.closedSections])
  return (
    <Canvas
      dpr={[1, mobile ? 1.5 : 2]}
      shadows={{ type: THREE.PCFSoftShadowMap }}
      onCreated={({ gl }) => { gl.shadowMap.autoUpdate = false; gl.shadowMap.needsUpdate = true }}
      gl={{ antialias: false, toneMappingExposure: t.exposure }}
      camera={{ fov: 42, near: 0.05, far: 1200, position: [0, 80, 200] }}
      style={{ touchAction: 'none' }}
    >
      <fog attach="fog" args={[t.fog.color, t.fog.near, t.fog.far]} />
      <Sky theme={t} />
      <EnvLight theme={t} />
      <hemisphereLight args={[t.hemi.sky, t.hemi.ground, t.hemi.intensity]} />
      <Sun theme={t} center={p.orbit.target} />
      <Venue show={p.show} zones={p.zones} deltas={p.blockDeltas} theme={t} />
      <StageKit show={p.sampled} theme={t} title={p.title} rotation={p.show.venueTransform.rotationYDeg} colors={p.show.production.screenColors} motif={p.show.production.screenArt} />
      {mainStage && p.stage === 'eye' && p.showScaleFigure && <StageReference stage={mainStage}/>}
      <Chairs
        focus={p.stage === 'eye' || p.stage === 'seat' ? p.focus : undefined}
        seats={p.seats}
        blocks={p.blocks}
        deltas={p.blockDeltas}
        tierOf={p.tierOf}
        theme={t}
        onPick={p.stage === 'eye' ? undefined : p.onPickSeat}
      />
      {closedSeats.length > 0 && <Chairs seats={closedSeats} blocks={p.show.closedSections} tierOf={closedTier} theme={t} />}
      <Crowd production={p.show.production} people={p.people} facing={p.facing} center={p.stage === 'eye' ? p.focus : p.pose.pos} overview={p.stage === 'overview'} theme={t} />
      {p.stage !== 'eye' && <SectionLabels blocks={p.blocks} seats={p.seats} zones={p.zones} theme={t} highlight={p.selectedBlock} />}
      {p.marker && p.stage !== 'eye' && <SeatMarker at={p.marker} color={t.id === 'day' ? '#ff7a1a' : '#ffb347'} />}
      {p.marker && p.stage === 'seat' && p.card && (
        <Html position={[p.marker.x, p.marker.y + 1.5, p.marker.z]} zIndexRange={[20, 0]} style={{ transform: 'translate(-50%, -100%)' }}>
          <div className="seat-card-wrap">{p.card}</div>
        </Html>
      )}
      <CameraRig stage={p.stage} pose={p.pose} orbit={p.orbit} mode={p.mode} displayScale={p.displayScale} inset={p.inset} />
      {/* 계단 현상을 완화하고 밤에 광원 주변만 번지게 한다. 정적 그림자는 인스턴스 배치가 바뀔 때 갱신한다. */}
      <EffectComposer multisampling={0}>
        {t.bloom ? <Bloom mipmapBlur luminanceThreshold={0.95} luminanceSmoothing={0.2} intensity={0.44} /> : <></>}
        <SMAA />
        <Vignette offset={0.3} darkness={t.id === 'day' ? 0.19 : 0.31} />
        <ToneMapping />
      </EffectComposer>
    </Canvas>
  )
}
