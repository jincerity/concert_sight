import { Html } from '@react-three/drei'
import { Canvas } from '@react-three/fiber'
import { Bloom, EffectComposer, ToneMapping } from '@react-three/postprocessing'
import type { ReactNode } from 'react'
import * as THREE from 'three'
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

export function SeatViewScene(p: SceneProps) {
  const t = p.theme
  return (
    <Canvas
      dpr={[1, typeof window !== 'undefined' && window.innerWidth < 768 ? 1.5 : 2]}
      gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: t.exposure }}
      camera={{ fov: 42, near: 0.05, far: 1200, position: [0, 80, 200] }}
      style={{ touchAction: 'none' }}
    >
      <fog attach="fog" args={[t.fog.color, t.fog.near, t.fog.far]} />
      <Sky theme={t} />
      <hemisphereLight args={[t.hemi.sky, t.hemi.ground, t.hemi.intensity]} />
      <directionalLight position={t.sun.position} intensity={t.sun.intensity} color={t.sun.color} />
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
      {t.bloom && (
        <EffectComposer multisampling={4}>
          <Bloom mipmapBlur luminanceThreshold={0.95} luminanceSmoothing={0.2} intensity={0.9} />
          <ToneMapping />
        </EffectComposer>
      )}
    </Canvas>
  )
}
