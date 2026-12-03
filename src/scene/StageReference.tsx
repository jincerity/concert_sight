import { useEffect, useLayoutEffect, useMemo } from 'react'
import { useThree } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { audienceModelUrl, avatarDepthMaterial, garmentMaterial } from './AudienceMaterials'
import { BODY } from '../engine/body'
import type { SampledStructure } from '../engine/visibility'

/** 크기 비교용 관람 대상. 광선 판정에 사용하는 공연 영역 위에 서고 깊이 검사를 그대로 받는다. */
export function StageReference({ stage }: { stage: SampledStructure }) {
  const { nodes } = useGLTF(audienceModelUrl, false, false)
  const renderer = useThree(state => state.gl)
  useLayoutEffect(() => {
    renderer.shadowMap.needsUpdate = true
    return () => { renderer.shadowMap.needsUpdate = true }
  }, [renderer, stage])
  const body = nodes.StandWatchNear as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>
  const fabric = useMemo(() => {
    const material = garmentMaterial(body.material.map, true)
    material.color.set('#a3b7ca')
    return material
  }, [body])
  const depth = useMemo(avatarDepthMaterial, [])
  useEffect(() => () => { fabric.dispose(); depth.dispose() }, [fabric, depth])
  const hair = nodes.Hair3Near as typeof body
  const height = 1.7
  const shoulder = height - BODY.crownToShoulder
  return <group name="stage-scale-figure" position={[stage.xv, stage.yv + stage.hv, stage.zv]} rotation={[0, Math.PI, 0]}>
    <mesh geometry={body.geometry} material={fabric} customDepthMaterial={depth} scale={[1, shoulder, 1]} castShadow receiveShadow />
    <group position={[0, height - BODY.head.ry, 0]} scale={[BODY.head.rx, BODY.head.ry, BODY.head.rz]}>
      <mesh geometry={hair.geometry} castShadow receiveShadow><meshStandardMaterial vertexColors roughness={.65}/></mesh>
    </group>
  </group>
}
