import { useMemo } from 'react'
import * as THREE from 'three'
import type { Theme } from './theme'

/** 위→아래 그라데이션 하늘(안개 영향 없음) */
export function Sky({ theme }: { theme: Theme }) {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: { uTop: { value: new THREE.Color(theme.sky.top) }, uBottom: { value: new THREE.Color(theme.sky.bottom) } },
        vertexShader: /* glsl */ `
          varying vec3 vDir;
          void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uTop; uniform vec3 uBottom; varying vec3 vDir;
          void main() { float k = smoothstep(-0.05, 0.6, vDir.y); gl_FragColor = vec4(mix(uBottom, uTop, k), 1.0); }
        `,
      }),
    [theme],
  )
  return (
    <mesh material={mat} renderOrder={-1}>
      <sphereGeometry args={[500, 32, 16]} />
    </mesh>
  )
}
