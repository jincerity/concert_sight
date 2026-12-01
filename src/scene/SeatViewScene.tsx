import { Canvas } from '@react-three/fiber'
import * as THREE from 'three'
import type { BlockDelta } from '../engine/layout'
import type { Vec3, VenueConfig } from '../engine/types'
import type { Person, SampledShow } from '../engine/visibility'
import { Crowd } from './Crowd'
import { EyeCamera, type ViewMode } from './EyeCamera'
import { StageKit } from './StageKit'
import { Venue } from './Venue'

export interface SceneProps {
  venue: VenueConfig
  show: SampledShow
  people: Person[]
  eye: Vec3
  lookAt: Vec3
  mode: ViewMode
  /** 계산에 쓴 같은 샘플의 좌석 블록 오차 */
  blockDeltas?: Map<string, BlockDelta>
}

export function SeatViewScene({ venue, show, people, eye, lookAt, mode, blockDeltas }: SceneProps) {
  return (
    <Canvas
      dpr={[1, 2]}
      gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.1 }}
      camera={{ fov: 60, near: 0.05, far: 600 }}
      style={{ touchAction: 'none' }}
    >
      <color attach="background" args={['#05070c']} />
      <fog attach="fog" args={['#05070c', 40, 220]} />
      <hemisphereLight args={['#33405e', '#07080c', 0.35]} />
      <ambientLight intensity={0.08} />
      <Venue venue={venue} deltas={blockDeltas} />
      <StageKit show={show} />
      <Crowd people={people} />
      <EyeCamera eye={eye} lookAt={lookAt} mode={mode} />
    </Canvas>
  )
}
