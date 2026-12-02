import * as THREE from 'three'
import type { Production } from '../model/types'

/** 화면 좌우는 한 무대 배경화의 다른 부분을 보여 준다. 공연 실황을 사용하지 않는 자체 제작 그래픽. */
export function screenArt(motif: Production['screenArt'], colors: [string, string], title: string, id: string, aspect: number) {
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = Math.min(1536, Math.max(256, Math.round(c.width / aspect)))
  const g = c.getContext('2d')!
  const w = c.width,
    h = c.height
  const left = id === 'left' ? -0.4 : id === 'right' ? 0.72 : 0
  const span = id === 'main' ? 1 : 0.64
  const px = (u: number) => ((u - left) / span) * w
  let seed = 39571
  const roll = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const sky = g.createLinearGradient(0, 0, 0, h)
  sky.addColorStop(0, '#111827')
  sky.addColorStop(0.36, colors[0])
  sky.addColorStop(0.7, colors[1])
  sky.addColorStop(1, '#29222f')
  g.fillStyle = sky
  g.fillRect(0, 0, w, h)
  const glow = (x: number, y: number, r: number, hot: string) => {
    const halo = g.createRadialGradient(x, y, 0, x, y, r)
    halo.addColorStop(0, hot)
    halo.addColorStop(1, 'rgba(255,207,156,0)')
    g.fillStyle = halo
    g.fillRect(x - r, y - r, 2 * r, 2 * r)
  }
  if (motif === 'city') {
    const x = px(0.64),
      y = h * 0.43,
      radius = h * 0.24
    glow(x, y, radius * 2.3, 'rgba(255,132,68,.80)')
    const sun = g.createLinearGradient(0, y - radius, 0, y + radius)
    sun.addColorStop(0, '#ffdfaa')
    sun.addColorStop(0.78, '#f67749')
    sun.addColorStop(1, '#a4383b')
    g.fillStyle = sun
    g.beginPath()
    g.arc(x, y, radius, 0, 2 * Math.PI)
    g.fill()
    for (let k = 0; k < 3; k++) {
      g.fillStyle = ['#81564e', '#513c43', '#292630'][k]
      for (let u = -0.5; u < 1.55; ) {
        const bw = 0.014 + roll() * 0.039,
          top = (0.7 + k * 0.09 - 0.23 * roll()) * h
        g.fillRect(px(u), top, (bw * w) / span, h - top)
        if (k === 2 && roll() > 0.55) {
          g.fillStyle = '#b46c49'
          for (let j = 0; j < 4; j++) g.fillRect(px(u + 0.004 + (j * bw) / 5), top + 0.03 * h, 2, 5)
          g.fillStyle = '#292630'
        }
        u += bw
      }
    }
  } else if (motif === 'ribbons') {
    glow(px(0.67), h * 0.47, h * 0.89, 'rgba(255,155,129,.64)')
    for (let i = 0; i < 94; i++) {
      const y = (i / 94) * 0.34
      g.beginPath()
      for (let x = 0; x <= w + 4; x += 4) {
        const u = left + (x / w) * span
        const v =
          0.38 + y + 0.096 * Math.sin(u * 5.4 + y * 6) + 0.075 * Math.cos(7.7 * u - 2.1 * y) + 0.075 * Math.sin(3 * u + i * 0.012)
        if (x === 0) g.moveTo(x, v * h)
        else g.lineTo(x, v * h)
      }
      g.lineWidth = h * (0.001 + 0.004 * (i / 94))
      g.strokeStyle = i % 5 === 0 ? 'rgba(255,213,177,.72)' : 'rgba(236,157,184,.32)'
      g.stroke()
    }
  } else {
    glow(px(0.34), h * 0.48, h * 0.85, 'rgba(255,223,155,.85)')
    for (let layer = 0; layer < 5; layer++) {
      const shade = ['#b3af87', '#929c82', '#70887d', '#476c69', '#2d4f51'][layer]
      g.beginPath()
      g.moveTo(0, h)
      for (let x = 0; x <= w + 2; x += 2) {
        const u = left + (x / w) * span
        const y =
          0.48 +
          layer * 0.079 +
          0.059 * Math.sin(8 * u + layer * 1.7) +
          0.022 * Math.sin(24 * u + layer) +
          0.008 * Math.cos(76 * u + layer * 3) +
          0.003 * Math.sin(303 * u)
        g.lineTo(x, y * h)
      }
      g.lineTo(w, h)
      g.fillStyle = shade
      g.fill()
    }
  }
  if (id === 'main') {
    const size = Math.min(w * 0.054, h * 0.155)
    g.font = `600 ${size}px system-ui, sans-serif`
    g.fillStyle = '#f3e9d7'
    g.fillText(title, 0.062 * w, 0.87 * h, w * 0.84)
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}
