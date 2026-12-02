import { useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { SampledStructure } from '../engine/visibility'

/** 하우징과 렌즈는 트러스 상자 안에 두고, 렌즈와 같은 지점에서 빛안개를 시작한다. */
export function StageLights({ rig, night, accent }: { rig: SampledStructure; night: boolean; accent: string }) {
  const { housings, lenses, haze } = useMemo(() => {
    const shells: THREE.BufferGeometry[] = [],
      lamps: THREE.BufferGeometry[] = []
    const vertices: number[] = [],
      ends: number[] = [],
      uv: number[] = [],
      colors: number[] = []
    const tint = new THREE.Color(accent).lerp(new THREE.Color('#ffdfb0'), 0.38)
    const count = Math.max(5, Math.round(rig.wv / 3.2))
    for (let i = 0; i < count; i++) {
      const u = i / (count - 1),
        x = (u - 0.5) * (rig.wv - 0.85)
      const radius = Math.min(0.16, rig.dv * 0.16, rig.hv * 0.19)
      const origin = new THREE.Vector3(x, rig.hv * 0.41, rig.dv * 0.29)
      const axis = new THREE.Vector3((u - 0.5) * 0.96 + 0.13 * Math.sin(i * 1.9), -0.54 - 0.13 * Math.cos(i), 0.79).normalize()
      const rotation = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis)
      const shell = new THREE.CylinderGeometry(radius, radius * 0.91, radius * 2.3, 12).applyQuaternion(rotation)
      shell.translate(origin.x, origin.y, origin.z)
      shells.push(shell)
      const lens = origin.clone().addScaledVector(axis, radius * 1.17)
      const disk = new THREE.CircleGeometry(radius * 0.77, 12)
      disk
        .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), axis))
        .translate(lens.x, lens.y, lens.z)
      lamps.push(disk)
      const end = lens.clone().addScaledVector(axis, 19 + 4 * Math.sin(i * 1.6))
      const col = i % 3 === 0 ? new THREE.Color('#d4e4ff') : tint
      for (const [s, t] of [
        [-1, 0],
        [1, 0],
        [1, 1],
        [-1, 0],
        [1, 1],
        [-1, 1],
      ]) {
        vertices.push(...lens.toArray())
        ends.push(...end.toArray())
        uv.push(s, t)
        colors.push(col.r, col.g, col.b)
      }
    }
    const merged = (parts: THREE.BufferGeometry[]) => {
      const all = mergeGeometries(parts)!
      parts.forEach((p) => p.dispose())
      return all
    }
    const veil = new THREE.BufferGeometry()
    veil.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
    veil.setAttribute('endPoint', new THREE.Float32BufferAttribute(ends, 3))
    veil.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    veil.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
    return { housings: merged(shells), lenses: merged(lamps), haze: veil }
  }, [rig, accent])
  return (
    <>
      <mesh geometry={housings}>
        <meshStandardMaterial color="#272c32" metalness={0.55} roughness={0.44} />
      </mesh>
      <mesh geometry={lenses}>
        <meshBasicMaterial
          color={night ? new THREE.Color(accent).lerp(new THREE.Color('#fff5dd'), 0.78).multiplyScalar(4) : '#bfced0'}
          side={THREE.DoubleSide}
        />
      </mesh>
      {night && (
        <mesh geometry={haze} frustumCulled={false} renderOrder={2}>
          <shaderMaterial
            transparent
            depthWrite={false}
            side={THREE.DoubleSide}
            vertexColors
            blending={THREE.AdditiveBlending}
            vertexShader={`
          attribute vec3 endPoint;
          varying vec2 beam; varying vec3 lightColor;
          void main(){
            vec3 a=(modelViewMatrix*vec4(position,1.)).xyz,b=(modelViewMatrix*vec4(endPoint,1.)).xyz;
            vec3 axis=normalize(b-a),toEye=normalize(-mix(a,b,.5));
            vec3 across=normalize(cross(axis,toEye)+vec3(.00001,0.,0.));
            beam=uv; lightColor=color;
            gl_Position=projectionMatrix*vec4(mix(a,b,uv.y)+across*uv.x*mix(.11,1.95,uv.y),1.);
          }`}
            fragmentShader={`
          varying vec2 beam; varying vec3 lightColor;
          void main(){
            float falloff=pow(max(0.,1.-beam.x*beam.x),2.)*pow(1.-beam.y,1.5);
            gl_FragColor=vec4(lightColor,falloff*(.27+.42*exp(-beam.y*16.)));
          }`}
          />
        </mesh>
      )}
    </>
  )
}
