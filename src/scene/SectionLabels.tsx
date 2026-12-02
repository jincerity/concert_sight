import { useMemo } from 'react'
import * as THREE from 'three'
import type { Seat, SeatBlock } from '../engine/types'
import type { SampleDraw } from '../engine/visibility'
import type { Theme } from './theme'

function labelTexture(text: string, color: string) {
  const cv = document.createElement('canvas')
  cv.width = 512
  cv.height = 128
  const g = cv.getContext('2d')!
  const dark = color.toLowerCase() === '#cfe0ff'
  g.fillStyle = dark ? '#182c44' : '#fff7e9'
  g.beginPath()
  g.roundRect(16, 12, 480, 104, 23)
  g.fill()
  g.strokeStyle = dark ? '#7790a7' : '#8c8274'
  g.lineWidth = 3
  g.stroke()
  g.fillStyle = color
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.font = "800 72px system-ui, -apple-system, 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif"
  g.fillText(text, 256, 64)
  const tex = new THREE.CanvasTexture(cv)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/** 구역 이름 표지(설계 6절). 전체·구역 보기에서만 보인다. 가림 판정과 무관한 안내 표시 */
export function SectionLabels({
  blocks,
  seats,
  zones,
  theme,
  highlight,
}: {
  blocks: SeatBlock[]
  seats: Seat[]
  zones: SampleDraw['zones']
  theme: Theme
  highlight?: string
}) {
  const items = useMemo(() => {
    const zoneItems = zones.map(({ geom, zone }) => ({ id: geom.id, text: zone.label, pos: [geom.x, geom.floorY + 4, geom.z] as [number, number, number], width: 9 }))
    const floorBlocks = blocks.filter(b => b.kind === 'grid')
    const stride = Math.max(1, Math.ceil(floorBlocks.length / 3))
    const floorLabels = new Set(floorBlocks.filter((_, i) => i % stride === 0).map(b => b.id))
    const visible = blocks.filter(b => b.kind === 'arc' || (highlight ? b.id === highlight : floorLabels.has(b.id)))
    return [...zoneItems, ...visible.map((b) => {
      const own = seats.filter((s) => s.blockId === b.id)
      let x = 0
      let z = 0
      let top = 0
      for (const s of own) {
        x += s.pos.x
        z += s.pos.z
        top = Math.max(top, s.pos.y)
      }
      x /= Math.max(1, own.length)
      z /= Math.max(1, own.length)
      const floor = b.kind === 'grid'
      return { id: b.id, text: b.label, pos: [x, top + (floor ? 3 : 5), z] as [number, number, number], width: floor ? 3.2 : 15 }
    })]
  }, [blocks, seats, zones, highlight])
  const textures = useMemo(() => new Map(items.map((it) => [it.id, labelTexture(it.text, theme.sectionLabel.color)])), [items, theme])
  return (
    <group>
      {items.map((it) => (
        <sprite key={it.id} position={it.pos} scale={[it.width, it.width / 4, 1]}>
          <spriteMaterial
            map={textures.get(it.id)}
            transparent
            depthWrite={false}
            opacity={highlight && highlight !== it.id ? theme.sectionLabel.opacity * 0.45 : theme.sectionLabel.opacity}
            fog={false}
          />
        </sprite>
      ))}
    </group>
  )
}
