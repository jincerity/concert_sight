import { useGLTF } from '@react-three/drei'
import { useThree } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { BODY } from '../engine/body'
import type { Vec3 } from '../engine/types'
import type { Person } from '../engine/visibility'
import type { Theme } from './theme'

type Member = { person: Person; yaw: number; index: number }
type Part = 'body' | 'head' | 'collar' | 'shoulder' | 'neck' | 'arm' | 'phone' | 'grip' | 'screen'
type Batch = { part: Part; geometry: THREE.BufferGeometry; members: Member[] }
const up = new THREE.Vector3(0, 1, 0)
const hash = (i: number) => (Math.imul(i ^ (i >>> 13), 2654435761) >>> 0) / 4294967296

function farBody() {
  const g = new THREE.LatheGeometry([[.10, 0], [.13, .47], [.125, .56], [.174, .91], [.12, .985], [.043, 1]].map(([r, y]) => new THREE.Vector2(r, y)), 5)
  const colors = []
  for (let i = 0; i < g.attributes.position.count; i++) {
    colors.push(...(g.attributes.position.getY(i) < .53 ? [.055, .075, .10, 1] : [.90, .90, .90, 0]))
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4))
  g.scale(1, 1, .72)
  return g
}

function sleeve(simplified = false) {
  const profile = simplified ? [[.81, 0], [.82, .42], [.65, .46], [.46, 1]] : [[.75, 0], [.97, .1], [.91, .37], [.72, .45], [.73, .67], [.52, .85], [.62, .91], [.45, .98], [0, 1]]
  const g = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), simplified ? 5 : 7)
  const colors = []
  for (let i = 0; i < g.attributes.position.count; i++) colors.push(...(g.attributes.position.getY(i) < .43 ? [.9, .9, .9, 0] : [.63, .35, .23, 1]))
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4))
  return g
}

/** 휴대폰 가림 원기둥 안쪽에 손바닥·네 손끝·엄지를 배치한다. 양손은 별도 메시로 만들어 면 방향을 보존한다. */
function gripGeometry(side: number) {
  const parts: THREE.BufferGeometry[] = []
  const finger = (x: number, y: number, z: number, width: number, height: number, depth: number, tilt = 0) => {
    const part = new THREE.SphereGeometry(1, 6, 4)
    part.scale(width, height, depth).rotateZ(tilt * side).translate(x * side, y, z)
    parts.push(part)
  }
  finger(.009, -.026, -.014, .021, .032, .012)
  for (let i = 0; i < 4; i++) {
    finger(.029 - i * .0008, .013 - i * .013, .005, .0075, .0051, .008, -.16)
  }
  finger(-.024, -.022, .006, .0058, .017, .007, -.34)
  const geometry = mergeGeometries(parts)!
  parts.forEach(part => part.dispose())
  return geometry
}

function hairMaterial() {
  const material = new THREE.MeshStandardMaterial({vertexColors:true, roughness:.57})
  material.onBeforeCompile = (s) => {
    s.vertexShader = 'varying vec3 vScalp;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvScalp = position;')
    s.fragmentShader = 'varying vec3 vScalp;\n' + s.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec3 h = normalize(vScalp);
      float angle = atan(h.z,h.x);
      float wave = angle*115. + h.y*16. + 1.3*sin(angle*5. + h.y*7.);
      float detail = 1. - smoothstep(.3,2.8,fwidth(wave));
      diffuseColor.rgb *= 1. + detail * (.18*sin(wave) + .09*sin(wave*1.9));
    `)
  }
  return material
}

function garmentMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .92 })
  m.onBeforeCompile = (s) => {
    // 옷감 표식만 인스턴스 팔레트로 바꾸고 피부·데님·신발에는 원래 정점색을 쓴다.
    s.vertexShader = s.vertexShader.replace('#include <color_vertex>', `
      #include <color_vertex>
      #ifdef USE_COLOR_ALPHA
        vColor = vec4(mix(color.rgb * instanceColor.rgb, color.rgb, color.a), 1.);
      #endif
    `)
  }
  return m
}

function Instances({ batch, material, theme }: { batch: Batch; material: THREE.Material; theme: Theme }) {
  const ref = useRef<THREE.InstancedMesh>(null!)
  const gl = useThree((s) => s.gl)
  useLayoutEffect(() => {
    const mesh = ref.current
    const obj = new THREE.Object3D()
    const delta = new THREE.Vector3()
    const matrix = new THREE.Matrix4()
    const headScale = new THREE.Matrix4().makeScale(BODY.head.rx, BODY.head.ry, BODY.head.rz)
    const color = new THREE.Color()
    batch.members.forEach(({ person: p, yaw, index }, i) => {
      const shoulder = p.crown - BODY.crownToShoulder
      obj.position.set(p.x, p.floorY, p.z)
      obj.rotation.set(0, yaw, 0)
      obj.scale.set(1, 1, 1)
      switch (batch.part) {
        case 'body':
          obj.scale.y = shoulder - p.floorY
          break
        case 'head':
          // 엔진 타원체는 월드 축에 고정된다. 단위 구 안에서 얼굴을 돌린 뒤 월드 축별 반지름을 적용한다.
          matrix.makeRotationY(yaw)
          matrix.premultiply(headScale)
          matrix.setPosition(p.x, p.crown - BODY.head.ry, p.z)
          mesh.setMatrixAt(i, matrix)
          return
        case 'collar':
          obj.position.y = shoulder - .086
          break
        case 'shoulder': {
          const a = p.phone!.shoulder
          obj.position.set(p.x + .82*(a.x-p.x), shoulder - .049, p.z + .82*(a.z-p.z))
          break
        }
        case 'neck':
          obj.position.y = shoulder
          obj.scale.set(BODY.neckRadius, BODY.crownToShoulder - BODY.head.ry, BODY.neckRadius)
          break
        case 'arm': {
          const { shoulder: a, hand: b } = p.phone!
          delta.set(b.x - a.x, b.y - a.y, b.z - a.z)
          obj.position.set(a.x, a.y, a.z)
          obj.scale.set(BODY.phone.armRadius, delta.length(), BODY.phone.armRadius)
          obj.quaternion.setFromUnitVectors(up, delta.normalize())
          break
        }
        case 'grip':
        case 'screen':
        case 'phone': {
          const h = p.phone!.hand
          obj.position.set(h.x, h.y, h.z)
          if (batch.part === 'screen') obj.translateZ(.006)
          break
        }
      }
      obj.updateMatrix()
      mesh.setMatrixAt(i, obj.matrix)
      if (batch.part === 'body' || batch.part === 'arm' || batch.part === 'shoulder' || batch.part === 'collar') {
        const clothes = theme.person.clothes
        mesh.setColorAt(i, color.set(clothes[Math.floor(hash(index + 31) * clothes.length)]))
      }
    })
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    mesh.computeBoundingSphere()
    gl.shadowMap.needsUpdate = true
  }, [batch, gl, theme])
  return <instancedMesh ref={ref} args={[batch.geometry, material, batch.members.length]} castShadow={batch.part === 'body' || batch.part === 'head'} receiveShadow />
}

export function Crowd({ people, facing, center, overview, theme }: {
  people: Person[]; facing: { x: number; z: number }; center: Vec3; overview: boolean; theme: Theme
}) {
  const { nodes } = useGLTF('/models/audience.glb', false, false)
  const kit = useMemo(() => {
    const neck = new THREE.LatheGeometry([[.93,0],[.96,.05],[.79,.35],[.78,.62],[.90,1]].map(([r,y])=>new THREE.Vector2(r,y)),8)
    const collar = new THREE.LatheGeometry([[.098,0],[.093,.03],[.075,.062],[.054,.082],[.043,.086]].map(([r,y])=>new THREE.Vector2(r,y)),12)
    collar.scale(1,1,.87)
    const shoulder = new THREE.SphereGeometry(1,8,4).scale(.056,.049,.061)
    const c = document.createElement('canvas')
    c.width = 64
    c.height = 128
    const ctx = c.getContext('2d')!
    const gradient = ctx.createLinearGradient(0, 0, 45, 105)
    gradient.addColorStop(0, '#899cb8')
    gradient.addColorStop(.6, '#707696')
    gradient.addColorStop(1, '#293640')
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, 64, 128)
    ctx.fillStyle = '#d9b0b4'
    ctx.fillRect(19, 52, 27, 16)
    ctx.fillStyle = '#242c3a'
    for (let i = 0; i < 9; i++) {
      ctx.beginPath()
      ctx.ellipse(i * 8, 98 - (i % 3) * 5, 6, 9, 0, 0, 2 * Math.PI)
      ctx.fill()
      ctx.fillRect(i * 8 - 6, 99 - (i % 3) * 5, 12, 30)
    }
    ctx.fillStyle = '#e8e5da'
    ctx.fillRect(7, 8, 10, 2)
    ctx.fillStyle = '#d46864'
    ctx.beginPath(); ctx.arc(32, 116, 4, 0, 2 * Math.PI); ctx.fill()
    const display = new THREE.CanvasTexture(c)
    display.colorSpace = THREE.SRGBColorSpace
    return {
      display, GripR: gripGeometry(1), GripL: gripGeometry(-1), Collar: collar, Shoulder: shoulder, FarBody: farBody(), FarHead: new THREE.SphereGeometry(1, 5, 3), Neck: neck, Arm: sleeve(), MidArm: sleeve(true),
      MidNeck: new THREE.CylinderGeometry(.78, .94, 1, 5, 1, true).translate(0, .5, 0),
      Phone: new THREE.BoxGeometry(.070, BODY.phone.height, .010), Screen: new THREE.PlaneGeometry(.061, .133),
    }
  }, [])
  const materials = useMemo(() => ({
    body: garmentMaterial(), arm: garmentMaterial(),
    grip: new THREE.MeshStandardMaterial({color: new THREE.Color(.63, .35, .23), roughness:.88}),
    collar: new THREE.MeshStandardMaterial({roughness:.95}),
    shoulder: new THREE.MeshStandardMaterial({roughness:.95}),
    hair: hairMaterial(),
    head: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .88 }),
    farHead: new THREE.MeshStandardMaterial({ color: '#483830', roughness: .94 }),
    neck: new THREE.MeshStandardMaterial({ color: '#c68d71', roughness: .95 }),
    phone: new THREE.MeshStandardMaterial({ color: '#252832', roughness: .47, metalness: .28 }),
    screen: new THREE.MeshBasicMaterial({ map: kit.display, color: new THREE.Color(theme.phoneScreen.color).multiplyScalar(theme.phoneScreen.glow), toneMapped: false }),
  }), [theme, kit])
  const batches = useMemo(() => {
    const groups = new Map<string, Batch>()
    const add = (key: string, part: Part, m: Member) => {
      let group = groups.get(key)
      if (!group) {
        const geometry = kit[key as Exclude<keyof typeof kit, 'display'>] ?? (nodes[key] as THREE.Mesh).geometry
        groups.set(key, group = { part, geometry, members: [] })
      }
      group.members.push(m)
    }
    const distance = (p: Person) => (p.x - center.x) ** 2 + (p.z - center.z) ** 2
    const near = new Set(overview ? [] : people.filter(p => distance(p) < 8 ** 2).sort((a, b) => distance(a) - distance(b)).slice(0, 1500))
    people.forEach((p, index) => {
      const yaw = Math.atan2(p.x - facing.x, p.z - facing.z)
      const m = { person: p, yaw, index }
      const lod = near.has(p) ? 'Near' : !overview && distance(p) < 24 ** 2 ? 'Mid' : 'Far'
      if (lod === 'Far') {
        add('FarBody', 'body', m)
        add('FarHead', 'head', m)
      } else {
        const side = !p.phone ? 'Watch' : (p.phone.hand.x - p.x) * Math.cos(yaw) - (p.phone.hand.z - p.z) * Math.sin(yaw) > 0 ? 'R' : 'L'
        add((p.posture === 'sit' ? 'Sit' : 'Stand') + side + lod, 'body', m)
        add('Face' + lod, 'head', m)
        add('Hair' + (index % 3) + lod, 'head', m)
        add(lod === 'Near' ? 'Neck' : 'MidNeck', 'neck', m)
        if (lod === 'Near') {
          add('Collar', 'collar', m)
          if (p.phone) {
            add('Shoulder', 'shoulder', m)
            add('Grip' + side, 'grip', m)
          }
        }
      }
      if (p.phone) {
        if (lod !== 'Far') add(lod === 'Near' ? 'Arm' : 'MidArm', 'arm', m)
        add('Phone', 'phone', m)
        add('Screen', 'screen', m)
      }
    })
    return [...groups]
  }, [people, facing.x, facing.z, center, overview, kit, nodes])
  return <group>{batches.map(([key, batch]) =>
    <Instances key={key} batch={batch} theme={theme} material={key === 'FarHead' ? materials.farHead : key.startsWith('Hair') ? materials.hair : materials[batch.part]} />
  )}</group>
}
