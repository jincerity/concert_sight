import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { SampledShow } from '../engine/visibility'

import type { Theme } from './theme'

const screenVertex = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`
// 자체 제작 화면: 느린 그라데이션(주기 약 12초) + 공연 제목 글자. 소용돌이·빠른 반복 무늬 금지(설계 4절)
const screenFragment = /* glsl */ `
uniform float uTime;
uniform vec3 uA;
uniform vec3 uB;
uniform float uBright;
uniform sampler2D uText;
varying vec2 vUv;
void main() {
  float k = vUv.x * 0.65 + vUv.y * 0.35 + 0.22 * sin(uTime * 0.5);
  vec3 c = mix(uA, uB, smoothstep(0.1, 0.9, k));
  vec2 p = vUv - 0.5;
  c *= 0.82 + 0.18 * (1.0 - dot(p, p) * 2.0);
  float t = texture2D(uText, vUv).a;
  c = mix(c, vec3(1.0), t * 0.92);
  gl_FragColor = vec4(c * uBright, 1.0);
}
`

/** 공연 제목을 그린 투명 텍스처(시스템 글꼴, 한글 가능) */
function useTitleTexture(text: string, aspect: number) {
  return useMemo(() => {
    const w = 1024
    const h = Math.max(64, Math.round(w / Math.max(0.2, aspect)))
    const cv = document.createElement('canvas')
    cv.width = w
    cv.height = h
    const g = cv.getContext('2d')!
    g.clearRect(0, 0, w, h)
    g.fillStyle = '#ffffff'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    let size = Math.min(h * 0.16, 120)
    const font = (px: number) => `700 ${px}px system-ui, -apple-system, 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif`
    g.font = font(size)
    while (g.measureText(text).width > w * 0.84 && size > 12) {
      size -= 4
      g.font = font(size)
    }
    g.fillText(text, w / 2, h / 2)
    const tex = new THREE.CanvasTexture(cv)
    tex.colorSpace = THREE.SRGBColorSpace
    tex.anisotropy = 4
    return tex
  }, [text, aspect])
}

function LedScreen({ s, theme, title }: { s: SampledShow['screens'][number]; theme: Theme; title: string }) {
  const tex = useTitleTexture(title, s.w / Math.max(0.1, s.h))
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: screenVertex,
        fragmentShader: screenFragment,
        uniforms: {
          uTime: { value: 0 },
          uA: { value: new THREE.Color(theme.screen.a) },
          uB: { value: new THREE.Color(theme.screen.b) },
          uBright: { value: theme.screen.brightness },
          uText: { value: tex },
        },
        toneMapped: false,
      }),
    [theme, tex],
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
      {/* 멀리서 깊이 충돌(깜빡임)이 없도록 화면과 30cm 떨어뜨린다 */}
      <mesh position={[0, 0, -0.4]}>
        <boxGeometry args={[s.w + 0.4, s.h + 0.4, 0.2]} />
        <meshStandardMaterial color={theme.screen.frame} roughness={0.6} />
      </mesh>
    </group>
  )
}

/** 조명 빔(가짜 볼륨, 가산 혼합, 밤 공연만) — 가림 판정에는 쓰지 않는 시각 효과 */
function Beams({ x0, x1, y, z }: { x0: number; x1: number; y: number; z: number }) {
  const group = useRef<THREE.Group>(null)
  const count = 6
  const mat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#9cc8ff',
        transparent: true,
        opacity: 0.045,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    [],
  )
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime()
    group.current?.children.forEach((c, i) => {
      c.rotation.z = Math.sin(t * 0.18 + i * 1.3) * 0.35
      c.rotation.x = 0.55 + Math.cos(t * 0.13 + i * 0.9) * 0.15
    })
  })
  return (
    <group ref={group}>
      {Array.from({ length: count }, (_, i) => (
        <group key={i} position={[x0 + ((x1 - x0) * i) / (count - 1), y, z]}>
          <mesh position={[0, -14, 0]} material={mat}>
            <coneGeometry args={[2.2, 28, 24, 1, true]} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

type S = SampledShow['structures'][number]

/** 딜레이 스피커 탑: 철골 기둥 4개 + 가로대 + 위에 매달린 스피커 줄(뒤쪽 관객을 향함). 상자 안에 그린다 */
function DelayTower({ s, theme }: { s: S; theme: Theme }) {
  const poles: Array<[number, number]> = [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ]
  const hw = s.wv / 2 - 0.06
  const hd = s.dv / 2 - 0.06
  const braces = Math.max(1, Math.floor(s.hv / 2.2))
  const speakers = 6
  return (
    <group position={[s.xv, s.yv, s.zv]}>
      {poles.map(([px, pz], i) => (
        <mesh key={i} position={[px * hw, s.hv / 2, pz * hd]}>
          <boxGeometry args={[0.1, s.hv, 0.1]} />
          <meshStandardMaterial color="#5b616d" metalness={0.7} roughness={0.35} />
        </mesh>
      ))}
      {Array.from({ length: braces }, (_, i) => (
        <group key={i} position={[0, ((i + 1) * s.hv) / (braces + 1), 0]}>
          <mesh position={[0, 0, hd]}>
            <boxGeometry args={[s.wv - 0.1, 0.06, 0.06]} />
            <meshStandardMaterial color="#5b616d" metalness={0.7} roughness={0.35} />
          </mesh>
          <mesh position={[0, 0, -hd]}>
            <boxGeometry args={[s.wv - 0.1, 0.06, 0.06]} />
            <meshStandardMaterial color="#5b616d" metalness={0.7} roughness={0.35} />
          </mesh>
        </group>
      ))}
      {/* 스피커 줄(라인 어레이): 위에서 아래로 살짝 기울어진 상자들 */}
      {Array.from({ length: speakers }, (_, i) => (
        <mesh key={i} position={[0, s.hv - 0.5 - i * 0.42, 0.05 * i]} rotation={[0.04 * i, 0, 0]}>
          <boxGeometry args={[s.wv * 0.85, 0.38, Math.min(0.7, s.dv * 0.6)]} />
          <meshStandardMaterial color={theme.id === 'day' ? '#26292f' : '#111318'} roughness={0.6} />
        </mesh>
      ))}
    </group>
  )
}

/** 음향 콘솔(FOH) 천막 부스: 단 + 기둥 + 지붕 + 콘솔 책상. 상자 안에 그린다 */
function FohBooth({ s, theme }: { s: S; theme: Theme }) {
  const hw = s.wv / 2 - 0.1
  const hd = s.dv / 2 - 0.1
  return (
    <group position={[s.xv, s.yv, s.zv]}>
      <mesh position={[0, 0.15, 0]}>
        <boxGeometry args={[s.wv, 0.3, s.dv]} />
        <meshStandardMaterial color="#3a3f4a" roughness={0.8} />
      </mesh>
      {[
        [-hw, -hd],
        [hw, -hd],
        [-hw, hd],
        [hw, hd],
      ].map(([x, z], i) => (
        <mesh key={i} position={[x, s.hv / 2, z]}>
          <boxGeometry args={[0.08, s.hv, 0.08]} />
          <meshStandardMaterial color="#8d939e" metalness={0.6} roughness={0.4} />
        </mesh>
      ))}
      <mesh position={[0, s.hv - 0.08, 0]}>
        <boxGeometry args={[s.wv, 0.16, s.dv]} />
        <meshStandardMaterial color={theme.id === 'day' ? '#f2f2f0' : '#1b1e26'} roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.75, -hd * 0.3]}>
        <boxGeometry args={[s.wv * 0.7, 0.9, s.dv * 0.3]} />
        <meshStandardMaterial color="#20232a" roughness={0.5} />
      </mesh>
    </group>
  )
}

/** 은빛 조각상(실존 작품 모양은 재현하지 않는 단순 형태): 받침 + 길쭉한 몸 + 머리. 상자 안에 그린다 */
function Statue({ s }: { s: S }) {
  const base = Math.min(1.8, s.hv * 0.15)
  const r = Math.min(s.wv, s.dv) * 0.22
  const bodyH = s.hv - base - r * 2.4
  return (
    <group position={[s.xv, s.yv, s.zv]}>
      <mesh position={[0, base / 2, 0]}>
        <boxGeometry args={[s.wv, base, s.dv]} />
        <meshStandardMaterial color="#2b2e35" roughness={0.6} />
      </mesh>
      <mesh position={[0, base + bodyH / 2, 0]}>
        <cylinderGeometry args={[r * 0.8, r * 0.55, bodyH, 24]} />
        <meshStandardMaterial color="#e3e7ec" metalness={0.55} roughness={0.25} />
      </mesh>
      <mesh position={[0, base + bodyH + r * 1.1, 0]}>
        <sphereGeometry args={[r * 1.1, 24, 16]} />
        <meshStandardMaterial color="#eef1f4" metalness={0.55} roughness={0.22} />
      </mesh>
    </group>
  )
}

/** 폐허 건물 세트: 몸체 + 들쭉날쭉한 윗부분 + 창문 줄(밤에 은은히 빛남). 상자 안에 그린다 */
function Ruins({ s, theme }: { s: S; theme: Theme }) {
  const win = useMemo(() => new THREE.Color(theme.id === 'day' ? '#2b3140' : '#ffb36b').multiplyScalar(theme.id === 'day' ? 1 : 1.6), [theme])
  const floors = Math.max(2, Math.floor((s.hv * 0.75) / 3))
  return (
    <group position={[s.xv, s.yv, s.zv]}>
      <mesh position={[0, (s.hv * 0.75) / 2, 0]}>
        <boxGeometry args={[s.wv, s.hv * 0.75, s.dv]} />
        <meshStandardMaterial color={theme.id === 'day' ? '#7d7a74' : '#1a1b20'} roughness={0.95} />
      </mesh>
      <mesh position={[-s.wv * 0.2, s.hv * 0.75 + (s.hv * 0.25) / 2, 0]}>
        <boxGeometry args={[s.wv * 0.45, s.hv * 0.25, s.dv * 0.8]} />
        <meshStandardMaterial color={theme.id === 'day' ? '#6f6c66' : '#16171c'} roughness={0.95} />
      </mesh>
      {Array.from({ length: floors }, (_, i) => (
        <mesh key={i} position={[0, 1.6 + i * 3, s.dv / 2 + 0.02]}>
          <boxGeometry args={[s.wv * 0.8, 0.5, 0.02]} />
          <meshBasicMaterial color={win} toneMapped={false} />
        </mesh>
      ))}
    </group>
  )
}

export function StageKit({ show, theme, title }: { show: SampledShow; theme: Theme; title: string }) {
  const main = show.structures.find((s) => s.kind === 'stage')
  const edge = useMemo(() => new THREE.Color(theme.stage.edge).multiplyScalar(theme.stage.edgeGlow), [theme])
  // 무대 구조물은 그림자를 드리우고 받는다(빛나는 화면·띠·빔은 제외)
  const root = useRef<THREE.Group>(null)
  useLayoutEffect(() => {
    root.current?.traverse((o) => {
      const m = o as THREE.Mesh
      if (m.isMesh && m.material instanceof THREE.MeshStandardMaterial) {
        m.castShadow = true
        m.receiveShadow = true
      }
    })
  })
  return (
    <group ref={root}>
      {show.structures.map((s) => {
        const y0 = s.yv
        const perform = s.kind === 'stage' || s.kind === 'runway'
        if (s.kind === 'delay') return <DelayTower key={s.id} s={s} theme={theme} />
        if (s.kind === 'console') return <FohBooth key={s.id} s={s} theme={theme} />
        if (s.look === 'statue') return <Statue key={s.id} s={s} />
        if (s.look === 'ruins') return <Ruins key={s.id} s={s} theme={theme} />
        return (
          <group key={s.id}>
            <mesh position={[s.xv, y0 + s.hv / 2, s.zv]}>
              <boxGeometry args={[s.wv, s.hv, s.dv]} />
              <meshStandardMaterial color={perform ? theme.stage.body : theme.structure} roughness={0.75} metalness={0.1} />
            </mesh>
            {perform && (
              // 무대 윗면 가장자리 띠(앞·좌·우)
              <>
                <mesh position={[s.xv, y0 + s.hv + 0.01, s.zv + s.dv / 2 - 0.04]}>
                  <boxGeometry args={[s.wv, 0.03, 0.08]} />
                  <meshBasicMaterial color={edge} toneMapped={false} />
                </mesh>
                <mesh position={[s.xv - s.wv / 2 + 0.04, y0 + s.hv + 0.01, s.zv]}>
                  <boxGeometry args={[0.08, 0.03, s.dv]} />
                  <meshBasicMaterial color={edge} toneMapped={false} />
                </mesh>
                <mesh position={[s.xv + s.wv / 2 - 0.04, y0 + s.hv + 0.01, s.zv]}>
                  <boxGeometry args={[0.08, 0.03, s.dv]} />
                  <meshBasicMaterial color={edge} toneMapped={false} />
                </mesh>
              </>
            )}
          </group>
        )
      })}
      {show.screens.map((s) => (
        <LedScreen key={s.id} s={s} theme={theme} title={title} />
      ))}
      {main && (
        <>
          {/* 무대 위 트러스 */}
          <mesh position={[main.xv, main.yv + main.hv + 14, main.zv]}>
            <boxGeometry args={[main.wv + 2, 0.5, 0.5]} />
            <meshStandardMaterial color={theme.structure} metalness={0.5} roughness={0.5} />
          </mesh>
          {theme.beams && <Beams x0={main.xv - main.wv / 2 + 2} x1={main.xv + main.wv / 2 - 2} y={main.yv + main.hv + 14} z={main.zv} />}
          {theme.stageWash.intensity > 0 && (
            <>
              <pointLight position={[main.xv, main.yv + main.hv + 8, main.zv + 6]} intensity={180} distance={60} decay={1.6} color="#cfe2ff" />
              {/* 객석 쪽으로 오는 약한 빛: 관객 윤곽을 살린다 */}
              <directionalLight position={[main.xv, main.yv + main.hv + 10, main.zv]} intensity={theme.stageWash.intensity * 0.35} color={theme.stageWash.color} />
            </>
          )}
        </>
      )}
    </group>
  )
}
