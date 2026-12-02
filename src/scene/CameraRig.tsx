import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import type { Vec3 } from '../engine/types'

export type ViewMode = 'wide' | 'real' | 'scope'
export type Stage = 'overview' | 'block' | 'seat' | 'eye'

export interface Pose {
  pos: Vec3
  target: Vec3
}

/** 화면 일부를 덮는 패널(px). 카메라 화면 중심을 남은 영역 가운데로 옮긴다 */
export interface Inset {
  left: number
  bottom: number
}

const DEG = Math.PI / 180
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
const DURATION: Record<Stage, number> = { overview: 0.9, block: 1.0, seat: 0.6, eye: 1.2 }

/** 가로 시야각 → 세로 시야각 */
function vfov(hfovDeg: number, aspect: number) {
  return (2 * Math.atan(Math.tan((hfovDeg * DEG) / 2) / aspect)) / DEG
}

/**
 * 단계별 카메라(설계 3절). 단계·목표가 바뀌면 현재 자리에서 새 자리로 감속 곡선으로 날아간다.
 * - overview: 공연장 위를 천천히 돈다(드래그하면 직접 돌리고 자동 회전은 멈춘다)
 * - eye: 내 눈 위치에 고정, 드래그로 고개만 돌린다(yaw ±100°, pitch −30°~+40°, 기획 7-3 S4)
 */
export function CameraRig({
  stage,
  pose,
  orbit,
  mode,
  inset,
}: {
  stage: Stage
  /** overview 외 단계의 목표 자세 */
  pose: Pose
  /** overview 궤도: 바라보는 점, 수평 반지름, 높이 */
  orbit: { target: Vec3; radius: number; height: number }
  mode: ViewMode
  inset: Inset
}) {
  const { camera, gl, size } = useThree()
  const cur = useRef({ pos: new THREE.Vector3(0, 80, 200), target: new THREE.Vector3(0, 0, 30) })
  const from = useRef({ pos: new THREE.Vector3(), target: new THREE.Vector3() })
  const t = useRef(1)
  const angle = useRef(0)
  const autoSpin = useRef(true)
  /** 자동 회전은 객석 쪽 반원 안에서만 천천히 오간다(무대 뒤 화면 뒷면이 보이지 않게) */
  const spinT = useRef(0)
  const look = useRef({ yaw: 0, pitch: 0 })
  const stageRef = useRef(stage)
  stageRef.current = stage

  // 목표가 바뀌면 전환 시작
  const key = stage === 'overview' ? 'overview' : `${stage}:${pose.pos.x},${pose.pos.y},${pose.pos.z}:${pose.target.x},${pose.target.z}`
  useEffect(() => {
    from.current.pos.copy(cur.current.pos)
    from.current.target.copy(cur.current.target)
    t.current = 0
    look.current = { yaw: 0, pitch: 0 }
    if (stage === 'overview') {
      // 지금 카메라가 있는 쪽에서 궤도를 이어간다
      angle.current = Math.atan2(cur.current.pos.x - orbit.target.x, cur.current.pos.z - orbit.target.z)
      spinT.current = Math.asin(THREE.MathUtils.clamp(angle.current / 0.95, -1, 1)) / 0.12
      autoSpin.current = true
    }
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const el = gl.domElement
    let dragging = false
    let lx = 0
    let ly = 0
    const down = (e: PointerEvent) => {
      dragging = true
      lx = e.clientX
      ly = e.clientY
    }
    const move = (e: PointerEvent) => {
      if (!dragging) return
      const dx = e.clientX - lx
      const dy = e.clientY - ly
      lx = e.clientX
      ly = e.clientY
      if (stageRef.current === 'overview') {
        autoSpin.current = false
        angle.current -= dx * 0.005
      } else if (stageRef.current === 'eye') {
        const k = 0.004
        look.current.yaw = THREE.MathUtils.clamp(look.current.yaw - dx * k, -100 * DEG, 100 * DEG)
        look.current.pitch = THREE.MathUtils.clamp(look.current.pitch + dy * k, -30 * DEG, 40 * DEG)
      }
    }
    const up = () => {
      dragging = false
    }
    const dbl = () => {
      look.current = { yaw: 0, pitch: 0 }
    }
    el.addEventListener('pointerdown', down)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    el.addEventListener('dblclick', dbl)
    return () => {
      el.removeEventListener('pointerdown', down)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      el.removeEventListener('dblclick', dbl)
    }
  }, [gl])

  const goal = useRef({ pos: new THREE.Vector3(), target: new THREE.Vector3() })

  useFrame((_, dt) => {
    const cam = camera as THREE.PerspectiveCamera
    // 목표 자세
    if (stage === 'overview') {
      if (autoSpin.current) {
        spinT.current += dt
        angle.current = Math.sin(spinT.current * 0.12) * 0.95
      }
      const a = angle.current
      goal.current.pos.set(orbit.target.x + Math.sin(a) * orbit.radius, orbit.target.y + orbit.height, orbit.target.z + Math.cos(a) * orbit.radius)
      goal.current.target.set(orbit.target.x, orbit.target.y, orbit.target.z)
    } else {
      goal.current.pos.set(pose.pos.x, pose.pos.y, pose.pos.z)
      goal.current.target.set(pose.target.x, pose.target.y, pose.target.z)
    }
    // 전환
    if (t.current < 1) {
      t.current = Math.min(1, t.current + dt / DURATION[stage])
      const k = ease(t.current)
      cur.current.pos.lerpVectors(from.current.pos, goal.current.pos, k)
      cur.current.target.lerpVectors(from.current.target, goal.current.target, k)
      // 위에서 내려앉는 느낌: 전환 중간에 살짝 위로 띄운다
      cur.current.pos.y += Math.sin(Math.PI * k) * (stage === 'eye' ? 4 : 2)
    } else {
      cur.current.pos.copy(goal.current.pos)
      cur.current.target.copy(goal.current.target)
    }

    // 시야각: 내 시야 단계만 화면 모드를 따른다
    const w = size.width
    const h = size.height
    const visW = Math.max(1, w - inset.left)
    const visH = Math.max(1, h - inset.bottom)
    let fovV: number
    if (stage === 'eye' && t.current >= 1) {
      // 넓게: 가로 90°. 실제 크기: 화면이 눈에 차지하는 각도(96dpi, 휴대폰 35cm·PC 60cm 가정 [추정]). 망원경: 가로 30°
      const widthM = visW * 0.000265
      const dist = w < 768 ? 0.35 : 0.6
      const realH = (2 * Math.atan(widthM / 2 / dist)) / DEG
      const hf = mode === 'wide' ? 90 : mode === 'real' ? realH : 30
      fovV = vfov(hf, visW / visH)
    } else {
      fovV = stage === 'eye' ? 60 : 42
    }
    // 보이는 영역(visW×visH)이 원하는 시야각이 되도록 전체(패널 포함) 시야각을 정한다
    const fullH = h + inset.bottom
    const fullW = w + inset.left
    const fovFull = (2 * Math.atan(Math.tan((fovV * DEG) / 2) * (fullH / visH))) / DEG
    if (Math.abs(cam.fov - fovFull) > 0.01 || Math.abs(cam.aspect - fullW / fullH) > 1e-4) {
      cam.fov = fovFull
      cam.aspect = fullW / fullH
    }
    if (inset.left > 0 || inset.bottom > 0) cam.setViewOffset(fullW, fullH, 0, inset.bottom, w, h)
    else cam.clearViewOffset()
    // 멀리서 8개 트랙 레인과 바닥 덮개가 깊이 버퍼에서 겹치지 않게 한다.
    cam.near=THREE.MathUtils.clamp(cur.current.pos.y*.022,.045,2.4)
    cam.updateProjectionMatrix()

    cam.position.copy(cur.current.pos)
    if (stage === 'eye' && t.current >= 1) {
      const p = cur.current.pos
      const tg = cur.current.target
      const baseYaw = Math.atan2(tg.x - p.x, -(tg.z - p.z))
      const basePitch = Math.atan2(tg.y - p.y, Math.hypot(tg.x - p.x, tg.z - p.z))
      const y = baseYaw + look.current.yaw
      const pp = basePitch + look.current.pitch
      cam.lookAt(p.x + Math.sin(y) * Math.cos(pp), p.y + Math.sin(pp), p.z - Math.cos(y) * Math.cos(pp))
    } else {
      cam.lookAt(cur.current.target)
    }
  })
  return null
}
