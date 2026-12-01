import { Html } from '@react-three/drei'
import { Canvas, useThree } from '@react-three/fiber'
import { Bloom, EffectComposer, N8AO, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing'
import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import type { BlockDelta } from '../engine/layout'
import type { Seat, SeatBlock, Vec3 } from '../engine/types'
import type { ComposedShow } from '../model/types'
import type { Person, SampledShow } from '../engine/visibility'
import { CameraRig, type Inset, type Pose, type Stage, type ViewMode } from './CameraRig'
import { Chairs, type ChairTier } from './Chairs'
import { Crowd } from './Crowd'
import { SectionLabels } from './SectionLabels'
import { Sky } from './Sky'
import { StageKit } from './StageKit'
import type { Theme } from './theme'
import { Venue } from './Venue'

export interface SceneProps {
  /** 조합한 공연(공연장·배치·무대) */
  show: ComposedShow
  /** 대표 샘플의 무대(오차를 뽑은 값) */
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
    const env = pm.fromScene(new RoomEnvironment(), 0.04).texture
    scene.environment = env
    scene.environmentIntensity = theme.id === 'day' ? 0.45 : 0.06
    return () => {
      scene.environment = null
      env.dispose()
      pm.dispose()
    }
  }, [gl, scene, theme])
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
      shadow-mapSize={[4096, 4096]}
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
  return (
    <Canvas
      dpr={[1, mobile ? 1.5 : 2]}
      shadows={{ type: THREE.PCFSoftShadowMap }}
      gl={{ antialias: false, toneMappingExposure: t.exposure }}
      camera={{ fov: 42, near: 0.05, far: 1200, position: [0, 80, 200] }}
      style={{ touchAction: 'none' }}
    >
      <fog attach="fog" args={[t.fog.color, t.fog.near, t.fog.far]} />
      <Sky theme={t} />
      <EnvLight theme={t} />
      <hemisphereLight args={[t.hemi.sky, t.hemi.ground, t.hemi.intensity]} />
      <Sun theme={t} center={p.orbit.target} />
      <Venue show={p.show} deltas={p.blockDeltas} theme={t} />
      <StageKit show={p.sampled} theme={t} title={p.title} />
      <Chairs
        seats={p.seats}
        blocks={p.blocks}
        deltas={p.blockDeltas}
        tierOf={p.tierOf}
        theme={t}
        onPick={p.stage === 'eye' ? undefined : p.onPickSeat}
      />
      <Crowd people={p.people} facing={p.facing} center={p.focus} theme={t} />
      {p.stage !== 'eye' && <SectionLabels blocks={p.blocks} seats={p.seats} zones={p.show.config.standingZones} theme={t} highlight={p.selectedBlock} />}
      {p.marker && p.stage !== 'eye' && <SeatMarker at={p.marker} color={t.id === 'day' ? '#ff7a1a' : '#ffb347'} />}
      {p.marker && p.stage === 'seat' && p.card && (
        <Html position={[p.marker.x, p.marker.y + 1.5, p.marker.z]} zIndexRange={[20, 0]} style={{ transform: 'translate(-50%, -100%)' }}>
          <div className="seat-card-wrap">{p.card}</div>
        </Html>
      )}
      <CameraRig stage={p.stage} pose={p.pose} orbit={p.orbit} mode={p.mode} inset={p.inset} />
      {/* 화면 효과: 접촉 음영(AO)으로 사람·의자·계단이 바닥에 붙어 보이게, 가장자리 계단 현상 제거, 밤에는 빛 번짐 */}
      <EffectComposer multisampling={0}>
        <N8AO aoRadius={1.6} distanceFalloff={1} intensity={t.id === 'day' ? 2.4 : 1.4} quality={mobile ? 'performance' : 'medium'} halfRes={mobile} />
        {t.bloom ? <Bloom mipmapBlur luminanceThreshold={0.95} luminanceSmoothing={0.2} intensity={0.9} /> : <></>}
        <SMAA />
        <Vignette offset={0.3} darkness={t.id === 'day' ? 0.3 : 0.55} />
        <ToneMapping />
      </EffectComposer>
    </Canvas>
  )
}
