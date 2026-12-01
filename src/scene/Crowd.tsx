import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { BODY } from '../engine/body'
import type { Vec3 } from '../engine/types'
import type { Person } from '../engine/visibility'
import type { Theme } from './theme'

const tmp = new THREE.Object3D()
const col = new THREE.Color()
const UP = new THREE.Vector3(0, 1, 0)
const dir = new THREE.Vector3()

/**
 * 관객 마네킹(설계 5절). 얼굴 없는 매끈한 형태.
 * - 머리: 엔진 타원체 그대로. 몸통·다리·내린 팔: 엔진 몸통 원기둥(반지름 0.2m) 안.
 * - 휴대폰 든 팔·휴대폰: 엔진 phonePose 위치·굵기 그대로.
 * 내 주변(detailRadius 안)은 자세히, 그 밖은 한 덩어리 간단 모형으로 그린다(시각이 판정 메쉬를 벗어나지 않음).
 */

/** 몸통(엉덩이→어깨) 회전체 단면: (반지름 m, 높이 비율 0..1) */
const TORSO_PROFILE: Array<[number, number]> = [
  [0.0, 0.0],
  [0.13, 0.0],
  [0.15, 0.25],
  [0.16, 0.6],
  [0.175, 0.85],
  [0.16, 0.95],
  [0.1, 1.0],
  [0.0, 1.0],
]
/** 먼 관객 한 덩어리(바닥/좌면→정수리) 단면 */
const LITE_PROFILE: Array<[number, number]> = [
  [0.0, 0.0],
  [0.15, 0.0],
  [0.16, 0.55],
  [0.17, 0.74],
  [0.11, 0.8],
  [0.05, 0.82],
  [0.075, 0.86],
  [0.08, 0.93],
  [0.06, 0.985],
  [0.0, 1.0],
]

function lathe(profile: Array<[number, number]>, segments: number) {
  return new THREE.LatheGeometry(
    profile.map(([r, y]) => new THREE.Vector2(r, y)),
    segments,
  )
}

/** 무광 재질 + 가장자리 윤곽광(프레넬). 밤에는 무대 쪽 빛에 실루엣이 보이게 한다 */
function rimMaterial(rim: string, strength: number, extra: THREE.MeshStandardMaterialParameters = {}) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, ...extra })
  const rimColor = new THREE.Color(rim)
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uRim = { value: rimColor }
    shader.uniforms.uRimStrength = { value: strength }
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uRim;\nuniform float uRimStrength;')
      .replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\nfloat fres = pow(1.0 - saturate(dot(normalize(vNormal), normalize(vViewPosition))), 3.0);\ntotalEmissiveRadiance += uRim * fres * uRimStrength;',
      )
  }
  m.customProgramCacheKey = () => `rim-${rim}-${strength}`
  return m
}

/** 사람이 무대를 바라보는 방향(Y축 회전): 로컬 -Z가 무대 쪽 */
function yawToward(p: { x: number; z: number }, facing: { x: number; z: number }) {
  return Math.atan2(-(facing.x - p.x), -(facing.z - p.z))
}

/** 로컬 (lx, lz)를 yaw만큼 돌린 월드 오프셋 */
function rot(lx: number, lz: number, yaw: number): [number, number] {
  const c = Math.cos(yaw)
  const s = Math.sin(yaw)
  return [lx * c + lz * s, -lx * s + lz * c]
}

/** 두 점을 잇는 팔·다리(높이 1, 반지름 1인 원기둥)를 배치. 엔진의 팔 판정(반지름 있는 선분) 안에 들어간다 */
function placeLimb(a: Vec3, b: Vec3, radius: number) {
  dir.set(b.x - a.x, b.y - a.y, b.z - a.z)
  const len = dir.length()
  tmp.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2)
  tmp.quaternion.setFromUnitVectors(UP, dir.normalize())
  tmp.scale.set(radius, len, radius)
  tmp.updateMatrix()
}

const hash = (i: number) => (Math.imul(i + 0x9e37, 2654435761) >>> 0) / 4294967296

/** 사람마다 옷 색(팔레트에서 고르고 명도를 살짝 흔든다). 분위기에 따라 밝기만 낮춘다 */
function shadeOf(i: number, theme: Theme) {
  const pal = theme.person.clothes
  const k = (1 - theme.person.spread + hash(i * 3 + 1) * theme.person.spread * 2) * theme.person.clothesDim
  return col.set(pal[Math.floor(hash(i) * pal.length)]).multiplyScalar(k)
}

/** 먼 관객 한 덩어리 모형: 머리 부분(위 18%)은 어둡게(머리카락), 몸은 흰색 → 사람별 옷 색과 곱해진다 */
function liteGeometry() {
  const g = lathe(LITE_PROFILE, 7)
  const pos = g.attributes.position
  const colors = new Float32Array(pos.count * 3)
  for (let i = 0; i < pos.count; i++) {
    const head = pos.getY(i) > 0.82
    const v = head ? 0.22 : 1
    colors[i * 3] = v
    colors[i * 3 + 1] = v * 0.95
    colors[i * 3 + 2] = v * 0.92
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  return g
}

interface Built {
  heads: Person[]
  people: Person[]
  lite: Person[]
}

export function Crowd({
  people,
  facing,
  center,
  theme,
  detailRadius = 30,
  maxDetailed = 1500,
}: {
  people: Person[]
  facing: { x: number; z: number }
  center: Vec3
  theme: Theme
  detailRadius?: number
  maxDetailed?: number
}) {
  // 자세히 그리는 사람은 내 주변 반경 안에서 가까운 순으로 최대 maxDetailed명(빽빽한 스탠딩에서도 화면이 버티도록)
  const split: Built = useMemo(() => {
    const d = people.map((p, i) => ({ i, d: Math.hypot(p.x - center.x, p.z - center.z) }))
    d.sort((a, b) => a.d - b.d)
    const isNear = new Uint8Array(people.length)
    for (let k = 0; k < d.length && k < maxDetailed && d[k].d <= detailRadius; k++) isNear[d[k].i] = 1
    const near: Person[] = []
    const lite: Person[] = []
    people.forEach((p, i) => (isNear[i] ? near : lite).push(p))
    return { heads: near, people: near, lite }
  }, [people, center, detailRadius, maxDetailed])

  const geo = useMemo(
    () => ({
      head: new THREE.SphereGeometry(1, 18, 12),
      neck: new THREE.CylinderGeometry(0.045, 0.05, 1, 10),
      torso: lathe(TORSO_PROFILE, 16),
      limb: new THREE.CylinderGeometry(1, 0.85, 1, 8),
      phone: new THREE.BoxGeometry(BODY.phone.height * 0.48, BODY.phone.height, 0.01),
      screen: new THREE.PlaneGeometry(BODY.phone.height * 0.42, BODY.phone.height * 0.9),
      lite: liteGeometry(),
    }),
    [],
  )
  const mats = useMemo(
    () => ({
      body: rimMaterial(theme.person.rim, theme.person.rimStrength),
      liteBody: rimMaterial(theme.person.rim, theme.person.rimStrength, { vertexColors: true }),
      phone: new THREE.MeshStandardMaterial({ color: '#1b1d22', roughness: 0.4, metalness: 0.3 }),
      screen: new THREE.MeshBasicMaterial({
        color: new THREE.Color(theme.phoneScreen.color).multiplyScalar(theme.phoneScreen.glow),
        toneMapped: false,
        side: THREE.DoubleSide,
      }),
    }),
    [theme],
  )

  const refs = {
    head: useRef<THREE.InstancedMesh>(null),
    neck: useRef<THREE.InstancedMesh>(null),
    torso: useRef<THREE.InstancedMesh>(null),
    limb: useRef<THREE.InstancedMesh>(null),
    phone: useRef<THREE.InstancedMesh>(null),
    screen: useRef<THREE.InstancedMesh>(null),
    lite: useRef<THREE.InstancedMesh>(null),
    liteScreen: useRef<THREE.InstancedMesh>(null),
  }

  const near = split.people
  const nearPhones = useMemo(() => near.filter((p) => p.phone), [near])
  const litePhones = useMemo(() => split.lite.filter((p) => p.phone), [split.lite])
  // 다리 2 + 팔(직접 보기 2 / 휴대폰 1 내린 팔 + 1 든 팔)
  const limbCount = useMemo(() => near.reduce((n, p) => n + (p.posture === 'stand' ? 2 : 0) + 2, 0), [near])

  useLayoutEffect(() => {
    const head = refs.head.current!
    const neck = refs.neck.current!
    const torso = refs.torso.current!
    const limb = refs.limb.current!
    const phone = refs.phone.current!
    const screen = refs.screen.current!
    let li = 0
    let pi = 0
    near.forEach((p, i) => {
      const c = shadeOf(i, theme).clone()
      const yaw = yawToward(p, facing)
      const shoulderY = p.crown - BODY.crownToShoulder
      const headC = p.crown - BODY.head.ry
      // 머리(엔진 타원체)
      tmp.position.set(p.x, headC, p.z)
      tmp.quaternion.identity()
      tmp.rotation.set(0, yaw, 0)
      tmp.scale.set(BODY.head.rx, BODY.head.ry, BODY.head.rz)
      tmp.updateMatrix()
      head.setMatrixAt(i, tmp.matrix)
      head.setColorAt(i, col.set(theme.person.hair[((i * 2654435761) >>> 0) % theme.person.hair.length]))
      // 목
      const neckTop = headC - BODY.head.ry * 0.7
      const neckBot = shoulderY - 0.02
      tmp.position.set(p.x, (neckTop + neckBot) / 2, p.z)
      tmp.scale.set(1, Math.max(0.02, neckTop - neckBot), 1)
      tmp.updateMatrix()
      neck.setMatrixAt(i, tmp.matrix)
      neck.setColorAt(i, c)
      // 몸통: 기립은 엉덩이(키의 약 47%)부터, 착석은 좌면 위부터
      const height = p.crown - p.floorY
      const hipY = p.posture === 'stand' ? p.floorY + height * 0.47 : p.floorY + Math.max(0.3, height - 0.86)
      tmp.position.set(p.x, hipY, p.z)
      tmp.scale.set(1, Math.max(0.2, shoulderY - hipY), 0.72)
      tmp.updateMatrix()
      torso.setMatrixAt(i, tmp.matrix)
      torso.setColorAt(i, c)
      // 다리(기립만)
      if (p.posture === 'stand') {
        for (const side of [-1, 1]) {
          const [ox, oz] = rot(side * 0.085, 0, yaw)
          placeLimb({ x: p.x + ox, y: p.floorY, z: p.z + oz }, { x: p.x + ox, y: hipY + 0.04, z: p.z + oz }, 0.07)
          limb.setMatrixAt(li, tmp.matrix)
          limb.setColorAt(li++, c)
        }
      }
      // 팔: 내린 팔은 몸통 옆(몸통 원기둥 안), 든 팔은 엔진 위치
      const phoneSide = p.phone ? Math.sign((p.phone.hand.x - p.x) * Math.cos(yaw) - (p.phone.hand.z - p.z) * Math.sin(yaw)) || 1 : 0
      for (const side of [-1, 1]) {
        if (p.phone && side === phoneSide) {
          placeLimb(p.phone.shoulder, p.phone.hand, BODY.phone.armRadius * 0.9)
        } else {
          const [ox, oz] = rot(side * 0.155, 0, yaw)
          placeLimb({ x: p.x + ox, y: shoulderY - 0.03, z: p.z + oz }, { x: p.x + ox, y: shoulderY - 0.58, z: p.z + oz }, 0.04)
        }
        limb.setMatrixAt(li, tmp.matrix)
        limb.setColorAt(li++, c)
      }
      // 휴대폰: 손 위치, 화면은 든 사람(=뒤쪽 관객) 쪽
      if (p.phone) {
        const h = p.phone.hand
        tmp.position.set(h.x, h.y, h.z)
        tmp.rotation.set(-0.15, yaw, 0)
        tmp.scale.set(1, 1, 1)
        tmp.updateMatrix()
        phone.setMatrixAt(pi, tmp.matrix)
        const [sx, sz] = rot(0, 0.006, yaw)
        tmp.position.set(h.x + sx, h.y, h.z + sz)
        tmp.updateMatrix()
        screen.setMatrixAt(pi++, tmp.matrix)
      }
    })
    head.count = near.length
    neck.count = near.length
    torso.count = near.length
    limb.count = li
    phone.count = pi
    screen.count = pi
    for (const m of [head, neck, torso, limb, phone, screen]) {
      m.instanceMatrix.needsUpdate = true
      if (m.instanceColor) m.instanceColor.needsUpdate = true
      m.computeBoundingSphere()
    }
  }, [near, facing, theme, limbCount])

  useLayoutEffect(() => {
    const lite = refs.lite.current!
    const ls = refs.liteScreen.current!
    let pi = 0
    split.lite.forEach((p, i) => {
      const yaw = yawToward(p, facing)
      const base = p.posture === 'stand' ? p.floorY : p.floorY + Math.max(0.3, p.crown - p.floorY - 0.86)
      tmp.position.set(p.x, base, p.z)
      tmp.rotation.set(0, yaw, 0)
      tmp.scale.set(1, p.crown - base, 0.8)
      tmp.updateMatrix()
      lite.setMatrixAt(i, tmp.matrix)
      lite.setColorAt(i, shadeOf(i + 7, theme))
      if (p.phone) {
        const h = p.phone.hand
        tmp.position.set(h.x, h.y, h.z)
        tmp.scale.set(1, 1, 1)
        tmp.updateMatrix()
        ls.setMatrixAt(pi++, tmp.matrix)
      }
    })
    lite.count = split.lite.length
    ls.count = pi
    for (const m of [lite, ls]) {
      m.instanceMatrix.needsUpdate = true
      if (m.instanceColor) m.instanceColor.needsUpdate = true
      m.computeBoundingSphere()
    }
  }, [split.lite, facing, theme])

  const n = (k: number) => Math.max(1, k)
  return (
    <group>
      <instancedMesh ref={refs.head} args={[geo.head, mats.body, n(near.length)]} castShadow receiveShadow />
      <instancedMesh ref={refs.neck} args={[geo.neck, mats.body, n(near.length)]} castShadow />
      <instancedMesh ref={refs.torso} args={[geo.torso, mats.body, n(near.length)]} castShadow receiveShadow />
      <instancedMesh ref={refs.limb} args={[geo.limb, mats.body, n(limbCount)]} castShadow />
      <instancedMesh ref={refs.phone} args={[geo.phone, mats.phone, n(nearPhones.length)]} />
      <instancedMesh ref={refs.screen} args={[geo.screen, mats.screen, n(nearPhones.length)]} />
      <instancedMesh ref={refs.lite} args={[geo.lite, mats.liteBody, n(split.lite.length)]} receiveShadow />
      <instancedMesh ref={refs.liteScreen} args={[geo.screen, mats.screen, n(litePhones.length)]} />
    </group>
  )
}
