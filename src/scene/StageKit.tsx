import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { SampledShow } from '../engine/visibility'

const screenVertex = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`
// 자체 제작 추상 모션 그래픽(아티스트 영상 대신, 기획 8-5)
const screenFragment = /* glsl */ `
uniform float uTime;
uniform vec3 uA;
uniform vec3 uB;
varying vec2 vUv;
void main() {
  vec2 p = vUv - 0.5;
  float r = length(p * vec2(1.6, 1.0));
  float w = sin(r * 18.0 - uTime * 2.2) * 0.5 + 0.5;
  float s = sin((vUv.x + vUv.y) * 9.0 + uTime * 0.9) * 0.5 + 0.5;
  vec3 c = mix(uA, uB, w * 0.7 + s * 0.3);
  c *= 0.55 + 0.45 * smoothstep(0.75, 0.0, r);
  gl_FragColor = vec4(c, 1.0);
}
`

function LedScreen({ s, a, b }: { s: SampledShow['screens'][number]; a: string; b: string }) {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: screenVertex,
        fragmentShader: screenFragment,
        uniforms: { uTime: { value: 0 }, uA: { value: new THREE.Color(a) }, uB: { value: new THREE.Color(b) } },
        toneMapped: false,
      }),
    [a, b],
  )
  useFrame((_, dt) => {
    mat.uniforms.uTime.value += dt
  })
  const yaw = (s.yawDeg * Math.PI) / 180
  return (
    <group position={[s.x, s.y, s.z]} rotation={[0, yaw, 0]}>
      <mesh material={mat}>
        <planeGeometry args={[s.w, s.h]} />
      </mesh>
      {/* 화면 테두리·뒤판 */}
      <mesh position={[0, 0, -0.12]}>
        <boxGeometry args={[s.w + 0.4, s.h + 0.4, 0.2]} />
        <meshStandardMaterial color="#05060a" />
      </mesh>
    </group>
  )
}

/** 조명 빔(가짜 볼륨, 가산 혼합) — 가림 판정에는 쓰지 않는 시각 효과 */
function Beams({ x0, x1, y, z }: { x0: number; x1: number; y: number; z: number }) {
  const group = useRef<THREE.Group>(null)
  const count = 8
  const mat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#8fc8ff',
        transparent: true,
        opacity: 0.07,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    [],
  )
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime()
    group.current?.children.forEach((c, i) => {
      c.rotation.z = Math.sin(t * 0.6 + i) * 0.45
      c.rotation.x = 0.5 + Math.cos(t * 0.4 + i * 0.7) * 0.25
    })
  })
  return (
    <group ref={group}>
      {Array.from({ length: count }, (_, i) => (
        <group key={i} position={[x0 + ((x1 - x0) * i) / (count - 1), y, z]}>
          <mesh position={[0, -14, 0]} material={mat}>
            <coneGeometry args={[2.4, 28, 24, 1, true]} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

export function StageKit({ show }: { show: SampledShow }) {
  const main = show.structures.find((s) => s.kind === 'stage')
  return (
    <group>
      {show.structures.map((s) => {
        const y0 = s.yv
        const color = s.kind === 'stage' || s.kind === 'runway' ? '#151a26' : s.kind === 'wall' ? '#0b0d13' : '#1c2130'
        return (
          <group key={s.id}>
            <mesh position={[s.xv, y0 + s.hv / 2, s.zv]} castShadow receiveShadow>
              <boxGeometry args={[s.wv, s.hv, s.dv]} />
              <meshStandardMaterial color={color} roughness={0.7} metalness={0.2} />
            </mesh>
            {(s.kind === 'stage' || s.kind === 'runway') && (
              // 무대 가장자리 조명 띠
              <mesh position={[s.xv, y0 + s.hv - 0.05, s.zv + s.dv / 2 + 0.02]}>
                <boxGeometry args={[s.wv, 0.08, 0.04]} />
                <meshBasicMaterial color="#9fd3ff" toneMapped={false} />
              </mesh>
            )}
            {s.kind === 'delay' && (
              <mesh position={[s.xv, y0 + s.hv - 1.2, s.zv + s.dv / 2 + 0.05]}>
                <boxGeometry args={[s.wv * 0.9, 2, 0.1]} />
                <meshStandardMaterial color="#232838" />
              </mesh>
            )}
          </group>
        )
      })}
      {show.screens.map((s, i) => (
        <LedScreen key={s.id} s={s} a={i === 0 ? '#1a3cff' : '#4b1aff'} b={i === 0 ? '#ff4fd8' : '#26e0ff'} />
      ))}
      {main && (
        <>
          {/* 무대 위 트러스 */}
          <mesh position={[main.xv, main.yv + main.hv + 14, main.zv]}>
            <boxGeometry args={[main.wv + 2, 0.5, 0.5]} />
            <meshStandardMaterial color="#2a2f3d" metalness={0.6} roughness={0.4} />
          </mesh>
          <Beams x0={main.xv - main.wv / 2 + 1} x1={main.xv + main.wv / 2 - 1} y={main.yv + main.hv + 14} z={main.zv} />
          <pointLight position={[main.xv, main.yv + main.hv + 6, main.zv + 4]} intensity={60} distance={40} color="#7fb8ff" />
          <pointLight position={[main.xv, main.yv + main.hv + 10, main.zv + 16]} intensity={120} distance={70} color="#ffd9f1" />
        </>
      )}
    </group>
  )
}
