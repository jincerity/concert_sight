import { useLayoutEffect } from 'react'
import { useThree } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { BODY } from '../engine/body'
import type { SampledStructure } from '../engine/visibility'

/** 크기 비교용 관람 대상. 광선 판정에 사용하는 공연 영역 위에 서고 깊이 검사를 그대로 받는다. */
export function StageReference({ stage }: { stage: SampledStructure }) {
  const { nodes } = useGLTF('/models/audience.glb', false, false)
  const renderer = useThree(state => state.gl)
  useLayoutEffect(() => {
    renderer.shadowMap.needsUpdate = true
    return () => { renderer.shadowMap.needsUpdate = true }
  }, [renderer, stage])
  const body = nodes.StandWatchNear as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>
  const face = nodes.FaceNear as typeof body
  const hair = nodes.Hair3Near as typeof body
  const height = 1.7
  const shoulder = height - BODY.crownToShoulder
  return <group name="stage-scale-figure" position={[stage.xv, stage.yv + stage.hv, stage.zv]} rotation={[0, Math.PI, 0]}>
    <mesh geometry={body.geometry} scale={[1, shoulder, 1]} castShadow receiveShadow>
      <meshStandardMaterial map={body.material.map} color="#a3b7ca" roughness={.88}/>
    </mesh>
    <mesh position={[0, shoulder + .032, 0]} castShadow>
      <cylinderGeometry args={[.037,.044,.065,10]}/><meshStandardMaterial color="#bf9076" roughness={.85}/>
    </mesh>
    <group position={[0, height - BODY.head.ry, 0]} scale={[BODY.head.rx, BODY.head.ry, BODY.head.rz]}>
      <mesh geometry={face.geometry} castShadow receiveShadow><meshStandardMaterial vertexColors map={face.material.map} roughness={.8}/></mesh>
      <mesh geometry={hair.geometry} castShadow receiveShadow><meshStandardMaterial vertexColors roughness={.65}/></mesh>
    </group>
  </group>
}
