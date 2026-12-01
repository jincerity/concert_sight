import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { BODY } from '../engine/body'
import type { Person } from '../engine/visibility'

const tmp = new THREE.Object3D()
const col = new THREE.Color()

/**
 * 관객 인스턴스. 엔진과 같은 기하(머리 타원체, 몸통 원기둥, 응원봉)로 그린다.
 * 시야에 영향을 주는 관객은 계산에 쓴 대표 샘플 그대로다.
 */
export function Crowd({ people }: { people: Person[] }) {
  const bodies = useRef<THREE.InstancedMesh>(null)
  const heads = useRef<THREE.InstancedMesh>(null)
  const sticks = useRef<THREE.InstancedMesh>(null)
  const stickPeople = useMemo(() => people.filter((p) => p.stick), [people])

  useLayoutEffect(() => {
    const b = bodies.current
    const h = heads.current
    const s = sticks.current
    if (!b || !h || !s) return
    people.forEach((p, i) => {
      const shoulder = p.crown - BODY.crownToShoulder
      const bh = Math.max(0.2, shoulder - p.floorY)
      tmp.position.set(p.x, p.floorY + bh / 2, p.z)
      tmp.scale.set(BODY.torsoRadius, bh, BODY.torsoRadius * 0.75)
      tmp.rotation.set(0, 0, 0)
      tmp.updateMatrix()
      b.setMatrixAt(i, tmp.matrix)
      const shade = 0.05 + ((i * 2654435761) % 1000) / 1000 * 0.08
      col.setRGB(shade, shade * 1.05, shade * 1.25)
      b.setColorAt(i, col)
      tmp.position.set(p.x, p.crown - BODY.head.ry, p.z)
      tmp.scale.set(BODY.head.rx, BODY.head.ry, BODY.head.rz)
      tmp.updateMatrix()
      h.setMatrixAt(i, tmp.matrix)
      h.setColorAt(i, col)
    })
    b.count = people.length
    h.count = people.length
    b.instanceMatrix.needsUpdate = true
    h.instanceMatrix.needsUpdate = true
    if (b.instanceColor) b.instanceColor.needsUpdate = true
    if (h.instanceColor) h.instanceColor.needsUpdate = true
    stickPeople.forEach((p, i) => {
      tmp.position.set(p.x + 0.15, p.crown - 0.1 + (BODY.lightstick + 0.1) / 2, p.z)
      tmp.scale.set(0.03, BODY.lightstick + 0.1, 0.03)
      tmp.updateMatrix()
      s.setMatrixAt(i, tmp.matrix)
    })
    s.count = stickPeople.length
    s.instanceMatrix.needsUpdate = true
    b.computeBoundingSphere()
    h.computeBoundingSphere()
    s.computeBoundingSphere()
  }, [people, stickPeople])

  const max = Math.max(1, people.length)
  return (
    <group>
      <instancedMesh ref={bodies} args={[undefined, undefined, max]} frustumCulled={false}>
        <cylinderGeometry args={[1, 1, 1, 10]} />
        <meshStandardMaterial roughness={0.9} />
      </instancedMesh>
      <instancedMesh ref={heads} args={[undefined, undefined, max]} frustumCulled={false}>
        <sphereGeometry args={[1, 12, 10]} />
        <meshStandardMaterial roughness={0.8} />
      </instancedMesh>
      <instancedMesh ref={sticks} args={[undefined, undefined, Math.max(1, stickPeople.length)]} frustumCulled={false}>
        <cylinderGeometry args={[1, 1, 1, 6]} />
        <meshBasicMaterial color="#ff7ad9" toneMapped={false} />
      </instancedMesh>
    </group>
  )
}
