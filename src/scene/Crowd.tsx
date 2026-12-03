import { useGLTF } from '@react-three/drei'
import { useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { BODY } from '../engine/body'
import type { Vec3 } from '../engine/types'
import type { Person } from '../engine/visibility'
import { audienceModelUrl, avatarDepthMaterial, garmentMaterial, hairMaterial } from './AudienceMaterials'
import type { Production } from '../model/types'
import { screenArt } from './ScreenArt'
import type { Theme } from './theme'

type Member = { person: Person; yaw: number; index: number }
type Part = 'contact' | 'body' | 'head' | 'arm' | 'phone' | 'grip' | 'screen'
type Batch = { part: Part; geometry: THREE.BufferGeometry; members: Member[] }
const up = new THREE.Vector3(0, 1, 0)
function hash(i: number) {
  i = Math.imul(i ^ (i >>> 16), 0x21f0aaad)
  i = Math.imul(i ^ (i >>> 15), 0x735a2d97)
  return ((i ^ (i >>> 15)) >>> 0) / 4294967296
}

/** 원거리에서도 어깨선·허리·두 다리가 읽히게 한 메시로 합친다. 높이는 발바닥~어깨의 비율. */
function farBody(seated: boolean) {
  const hip = seated ? .45 : .55
  const profile = [[.105, hip-.025], [.136, hip+.05], [.123, hip+.15], [.166, .91], [.12, .972], [.044, 1]]
  const torso = new THREE.LatheGeometry(profile.map(([r,y]) => new THREE.Vector2(r,y)), 6)
  torso.scale(1, 1, .70)
  const parts = [torso]
  for (const side of [-1,1]) {
    const leg = new THREE.LatheGeometry([[.043,0],[.056,hip*.52],[.072,hip+.05]].map(([r,y]) => new THREE.Vector2(r,y)), 4)
    const pos = leg.attributes.position
    for (let i=0; i<pos.count; i++) {
      const y = pos.getY(i)
      const bend = seated ? .075 + .037*Math.sin(Math.PI*y/hip)-.14*y*y : .013
      pos.setXYZ(i, pos.getX(i)+side*.065, y, pos.getZ(i)*.80-bend)
    }
    leg.computeVertexNormals()
    parts.push(leg)
  }
  parts.forEach((part,index) => {
    const shade = index ? [.055,.075,.10,1] : [.88,.88,.88,0]
    const colors = Array.from({length:part.attributes.position.count}, () => shade).flat()
    part.setAttribute('color', new THREE.Float32BufferAttribute(colors,4))
  })
  const result = mergeGeometries(parts)!
  parts.forEach(part => part.dispose())
  return result
}

function farHead() {
  const g = new THREE.SphereGeometry(1, 6, 4)
  const pos = g.attributes.position
  const colors = []
  for (let i=0; i<pos.count; i++) {
    const hairline = -.1 - .71*pos.getZ(i)
    colors.push(...(pos.getY(i) > hairline ? [.069,.043,.031] : [.43,.24,.16]))
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors,3))
  return g
}

function sleeve(simplified = false) {
  const profile = simplified ? [[.50, -.065], [.94, .07], [.82, .42], [.58, .64], [.40, 1]] : [[.48, -.065], [.7, -.03], [.89, .014], [.95, .11], [.81, .29], [.84, .365], [.83, .39], [.64, .396], [.61, .49], [.68, .58], [.49, .79], [.34, .91], [.38, .97], [.25, 1]]
  const g = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), simplified ? 5 : 9)
  const colors = []
  const pos = g.attributes.position
  for (let i=0; i<pos.count; i++) {
    const y=pos.getY(i)
    pos.setXYZ(i,pos.getX(i)*.78+.20*Math.sin(Math.PI*y),y,pos.getZ(i)*.88+.10*Math.sin(2*Math.PI*y))
    colors.push(...(y < .392 ? [.9,.9,.9,0] : [.54,.29,.19,1]))
  }
  g.computeVertexNormals()
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4))
  return g
}

/** 휴대폰 가림 원기둥 안쪽에 손바닥·네 손끝·엄지를 배치한다. 양손은 별도 메시로 만들어 면 방향을 보존한다. */
function gripGeometry(side: number) {
  const parts: THREE.BufferGeometry[] = []
  const finger = (x: number, y: number, z: number, width: number, height: number, depth: number, tilt = 0) => {
    const part = new THREE.SphereGeometry(1, 5, 3)
    part.scale(width, height, depth).rotateZ(tilt * side).translate(x * side, y, z)
    parts.push(part)
  }
  finger(.007, -.029, -.016, .023, .037, .014, .13)
  finger(.019, -.015, -.011, .014, .038, .013, -.12)
  for (let i = 0; i < 4; i++) {
    finger(.031 - i * .0008, .013 - i * .013, -.003, .0055, .0050, .015, -.16)
    finger(.027 - i * .0008, .013 - i * .013, .010, .0082, .0046, .006, -.20)
  }
  finger(-.022, -.024, .006, .007, .024, .006, -.47)
  const geometry = mergeGeometries(parts)!
  parts.forEach(part => part.dispose())
  return geometry
}

function handset() {
  const w=.035, h=BODY.phone.height/2, r=.006
  const shell=new THREE.Shape()
  shell.moveTo(-w+r,-h);shell.lineTo(w-r,-h);shell.quadraticCurveTo(w,-h,w,-h+r)
  shell.lineTo(w,h-r);shell.quadraticCurveTo(w,h,w-r,h);shell.lineTo(-w+r,h)
  shell.quadraticCurveTo(-w,h,-w,h-r);shell.lineTo(-w,-h+r);shell.quadraticCurveTo(-w,-h,-w+r,-h)
  return new THREE.ExtrudeGeometry(shell,{depth:.010,bevelEnabled:false,curveSegments:2}).translate(0,0,-.005)
}

function Instances({ label, batch, material, theme, hair, depth }: { depth?: THREE.MeshDepthMaterial; label: string; batch: Batch; hair: boolean; material: THREE.Material; theme: Theme }) {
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
        case 'contact':
          obj.position.y = Math.max(0, p.floorY) + .006
          obj.scale.set(.48, 1, p.posture === 'sit' ? .60 : .41)
          break
        case 'body':
          obj.scale.set(1, shoulder - p.floorY, 1)
          break
        case 'head':
          // 엔진 타원체는 월드 축에 고정된다. 단위 구 안에서 얼굴을 돌린 뒤 월드 축별 반지름을 적용한다.
          matrix.makeRotationY(yaw)
          matrix.premultiply(headScale)
          matrix.setPosition(p.x, p.crown - BODY.head.ry, p.z)
          mesh.setMatrixAt(i, matrix)
          if (hair) {
            const shade = ['#9d8874','#cab5a5','#887367','#b4a798','#e5caa9','#847a77']
            mesh.setColorAt(i,color.set(shade[Math.floor(hash(index+199)*shade.length)]))
          }
          return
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
      if (batch.part === 'body' || batch.part === 'arm') {
        const clothes = theme.person.clothes
        mesh.setColorAt(i, color.set(clothes[Math.floor(hash(index + 31) * clothes.length)]))
      }
    })
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    mesh.computeBoundingSphere()
    gl.shadowMap.needsUpdate = true
  }, [batch, gl, theme, hair])
  return <instancedMesh customDepthMaterial={depth} renderOrder={batch.part === 'contact' ? 1 : 0} name={label} ref={ref} args={[batch.geometry, material, batch.members.length]} castShadow={batch.part === 'body' || batch.part === 'head'} receiveShadow />
}

export function Crowd({ people, facing, center, overview, theme, production }: {
  people: Person[]; facing: { x: number; z: number }; center: Vec3; overview: boolean; theme: Theme; production: Production
}) {
  const { nodes } = useGLTF(audienceModelUrl, false, false)
  const atlas = (key: string) => ((nodes[key] as THREE.Mesh).material as THREE.MeshStandardMaterial).map
  const clothMap = atlas('StandWatchNear')
  const kit = useMemo(() => {
    return {
      Contact: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      GripR: gripGeometry(1), GripL: gripGeometry(-1), FarSit: farBody(true), FarStand: farBody(false), FarHead: farHead(), Arm: sleeve(), MidArm: sleeve(true),
      Handset: handset(), Phone: new THREE.BoxGeometry(.070, BODY.phone.height, .010), Screen: new THREE.PlaneGeometry(.061, .133),
    }
  }, [])
  const display=useMemo(()=>{
    const canvas=document.createElement('canvas')
    canvas.width=96; canvas.height=192
    const g=canvas.getContext('2d')!
    const palette=production.screenColors ?? ['#39485c','#ba9b82']
    const picture=screenArt(production.screenArt,palette,'','main',1.7)
    const gradient=g.createLinearGradient(0,0,90,160)
    gradient.addColorStop(0,theme.id==='night'?'#192331':'#718797')
    gradient.addColorStop(1,'#39414b')
    g.fillStyle='#151a20';g.fillRect(0,0,96,192)
    g.fillStyle=gradient;g.fillRect(1,20,94,146)
    g.drawImage(picture.image,10,65,78,48)
    picture.dispose()
    g.fillStyle='#20232b'
    for(let i=0;i<9;i++){
      const x=i*12-2,y=126-(i%3)*7
      g.beginPath();g.ellipse(x,y,7,10,0,0,Math.PI*2);g.fill()
      g.fillRect(x-7,y+6,15,166-y-6)
    }
    g.fillStyle='#dd5a52';g.beginPath();g.arc(11,9,3,0,Math.PI*2);g.fill()
    g.fillStyle='#e9e6df';g.font='9px system-ui';g.fillText('00:18',19,13)
    g.strokeStyle='#eceae5';g.lineWidth=2;g.beginPath();g.arc(48,179,9,0,Math.PI*2);g.stroke()
    g.fillStyle='#dd5a52';g.fillRect(44,175,8,8)
    const texture=new THREE.CanvasTexture(canvas)
    texture.colorSpace=THREE.SRGBColorSpace
    return texture
  },[production,theme.id])
  useEffect(()=>()=>display.dispose(),[display])
  // 발밑과 의자 아래에서 가장 짙고 바깥으로 사라지는 접촉 그림자. 가까운 관객만 한 번에 그린다.
  const contactMap = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 64
    const context = canvas.getContext('2d')!
    const gradient = context.createRadialGradient(32, 32, 0, 32, 32, 31)
    gradient.addColorStop(0, '#ffffff')
    gradient.addColorStop(.4, '#bababa')
    gradient.addColorStop(1, '#000000')
    context.fillStyle = gradient
    context.fillRect(0, 0, 64, 64)
    return new THREE.CanvasTexture(canvas)
  }, [])
  useEffect(() => () => contactMap.dispose(), [contactMap])
  const materials = useMemo(() => ({
    contact: new THREE.MeshBasicMaterial({ color: '#191c24', alphaMap: contactMap, transparent: true,
      opacity: theme.id === 'day' ? .46 : .36, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }),
    tailored: garmentMaterial(clothMap, true), torso: garmentMaterial(undefined, true), body: garmentMaterial(), arm: garmentMaterial(),
    grip: new THREE.MeshStandardMaterial({color: new THREE.Color(.63, .35, .23), roughness:.88}),
    hair: hairMaterial(),
    head: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .88 }),
    farHead: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .92 }),
    phone: new THREE.MeshStandardMaterial({ color: '#252832', roughness: .47, metalness: .28 }),
    screen: new THREE.MeshBasicMaterial({ map: display, color: new THREE.Color(theme.phoneScreen.color).multiplyScalar(theme.phoneScreen.glow), toneMapped: false }),
  }), [theme, display, clothMap, contactMap])
  const depth = useMemo(avatarDepthMaterial, [])
  useEffect(() => () => depth.dispose(), [depth])
  const batches = useMemo(() => {
    const groups = new Map<string, Batch>()
    const add = (key: string, part: Part, m: Member) => {
      let group = groups.get(key)
      if (!group) {
        const geometry = kit[key as keyof typeof kit] ?? (nodes[key] as THREE.Mesh).geometry
        groups.set(key, group = { part, geometry, members: [] })
      }
      group.members.push(m)
    }
    const distance = (p: Person) => (p.x - center.x) ** 2 + (p.z - center.z) ** 2
    const near = new Set(overview ? [] : people.filter(p => distance(p) < 8 ** 2).sort((a, b) => distance(a) - distance(b)).slice(0, 1500))
    people.forEach((p, index) => {
      const yaw = Math.atan2(p.x - facing.x, p.z - facing.z) + (p.phone ? 0 : (hash(index+701)-.5)*.20)
      const m = { person: p, yaw, index }
      const lod = near.has(p) ? 'Near' : !overview && distance(p) < 24 ** 2 ? 'Mid' : 'Far'
      if (lod === 'Far') {
        add(p.posture === 'sit' ? 'FarSit' : 'FarStand', 'body', m)
        add('FarHead', 'head', m)
      } else {
        const side = !p.phone ? 'Watch' : (p.phone.hand.x - p.x) * Math.cos(yaw) - (p.phone.hand.z - p.z) * Math.sin(yaw) > 0 ? 'R' : 'L'
        add((p.posture === 'sit' ? 'Sit' : 'Stand') + side + lod, 'body', m)
        add('Hair' + Math.floor(hash(index+883)*5) + lod, 'head', m)
        if (lod === 'Near') {
          add('Contact', 'contact', m)
          if (p.phone) {
            add('Grip' + side, 'grip', m)
          }
        }
      }
      if (p.phone) {
        if (lod !== 'Far') add(lod === 'Near' ? 'Arm' : 'MidArm', 'arm', m)
        add(lod === 'Near' ? 'Handset':'Phone', 'phone', m)
        add('Screen', 'screen', m)
      }
    })
    return [...groups]
  }, [people, facing.x, facing.z, center, overview, kit, nodes])
  return <group>{batches.map(([key, batch]) =>
    <Instances key={key} depth={batch.part === 'body' && !key.startsWith('Far') ? depth : undefined} label={key} batch={batch} theme={theme} hair={key.startsWith('Hair')} material={batch.part === 'body' && !key.startsWith('Far') ? (key.endsWith('Near') ? materials.tailored : materials.torso) : key === 'FarHead' ? materials.farHead : key.startsWith('Hair') ? materials.hair : materials[batch.part]} />
  )}</group>
}
