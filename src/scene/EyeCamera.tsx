import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import type { Vec3 } from '../engine/types'

export type ViewMode = 'wide' | 'real' | 'scope'

/** 가로 시야각 → 세로 시야각 */
function vfov(hfovDeg: number, aspect: number) {
  return (2 * Math.atan(Math.tan((hfovDeg * Math.PI) / 360) / aspect) * 180) / Math.PI
}

/**
 * 내 눈 위치에 고정된 카메라. 드래그하면 고개를 돌리듯 시선만 바뀐다(자리 이탈 없음).
 * yaw ±100°, pitch −30°~+40° 제한 (기획 7-3 S4).
 */
export function EyeCamera({ eye, lookAt, mode }: { eye: Vec3; lookAt: Vec3; mode: ViewMode }) {
  const { camera, gl, size } = useThree()
  const yaw = useRef(0)
  const pitch = useRef(0)
  const base = useRef({ yaw: 0, pitch: 0 })

  useEffect(() => {
    const dx = lookAt.x - eye.x
    const dz = lookAt.z - eye.z
    const dy = lookAt.y - eye.y
    base.current = { yaw: Math.atan2(dx, -dz), pitch: Math.atan2(dy, Math.hypot(dx, dz)) }
    yaw.current = 0
    pitch.current = 0
  }, [eye.x, eye.y, eye.z, lookAt.x, lookAt.y, lookAt.z])

  useEffect(() => {
    const el = gl.domElement
    let dragging = false
    let lx = 0
    let ly = 0
    const down = (e: PointerEvent) => {
      dragging = true
      lx = e.clientX
      ly = e.clientY
      el.setPointerCapture(e.pointerId)
    }
    const move = (e: PointerEvent) => {
      if (!dragging) return
      const k = 0.004
      yaw.current = THREE.MathUtils.clamp(yaw.current - (e.clientX - lx) * k, -100 * THREE.MathUtils.DEG2RAD, 100 * THREE.MathUtils.DEG2RAD)
      pitch.current = THREE.MathUtils.clamp(pitch.current + (e.clientY - ly) * k, -30 * THREE.MathUtils.DEG2RAD, 40 * THREE.MathUtils.DEG2RAD)
      lx = e.clientX
      ly = e.clientY
    }
    const up = () => {
      dragging = false
    }
    const dbl = () => {
      yaw.current = 0
      pitch.current = 0
    }
    el.addEventListener('pointerdown', down)
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
    el.addEventListener('dblclick', dbl)
    return () => {
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', up)
      el.removeEventListener('dblclick', dbl)
    }
  }, [gl])

  useFrame(() => {
    const cam = camera as THREE.PerspectiveCamera
    const aspect = size.width / size.height
    // 넓게 보기: 가로 90°(절충값). 실제 크기: 화면이 내 눈에 차지하는 각도와 같게 해서 아티스트 크기가 실제와 같아진다.
    // 화면 폭은 CSS px로 추정(96dpi), 보는 거리는 휴대폰 35cm·PC 60cm로 가정 [추정]. 망원경: 넓게 보기의 ×3
    const widthM = size.width * 0.000265
    const dist = size.width < 700 ? 0.35 : 0.6
    const realH = (2 * Math.atan(widthM / 2 / dist) * 180) / Math.PI
    const h = mode === 'wide' ? 90 : mode === 'real' ? realH : 30
    const v = vfov(h, aspect)
    if (Math.abs(cam.fov - v) > 0.01) {
      cam.fov = v
      cam.updateProjectionMatrix()
    }
    cam.position.set(eye.x, eye.y, eye.z)
    const y = base.current.yaw + yaw.current
    const p = base.current.pitch + pitch.current
    cam.lookAt(eye.x + Math.sin(y) * Math.cos(p), eye.y + Math.sin(p), eye.z - Math.cos(y) * Math.cos(p))
  })
  return null
}
