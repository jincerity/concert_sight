import { useGLTF } from '@react-three/drei'
import { useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { BODY } from '../engine/body'
import type { Vec3 } from '../engine/types'
import type { Person } from '../engine/visibility'
import { garmentMaterial, hairMaterial } from './AudienceMaterials'
import type { Production } from '../model/types'
import { screenArt } from './ScreenArt'
import type { Theme } from './theme'

type Member = { person: Person; yaw: number; index: number }
type Part = 'contact' | 'body' | 'head' | 'collar' | 'hood' | 'shoulder' | 'neck' | 'arm' | 'phone' | 'grip' | 'screen'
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
  const profile = simplified ? [[.77, 0], [.82, .38], [.62, .42], [.40, 1]] : [[.72, 0], [.90, .10], [.77, .31], [.87, .375], [.83, .39], [.60, .395], [.56, .49], [.70, .58], [.49, .79], [.34, .91], [.38, .97], [.25, 1]]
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

/** 등 중앙으로 접혀 내려오는 후드. 모든 고리는 몸통 반경과 어깨 높이 안쪽에 있다. */
function foldedHood() {
  const points:number[]=[],indices:number[]=[],colors:number[]=[]
  const segments=16, bands=3
  for(let j=0;j<=bands;j++)for(let i=0;i<=segments;i++){
    const angle=i/segments*Math.PI*2,t=j/bands,back=(1+Math.cos(angle))/2
    const spread=Math.sin(Math.PI*t)
    const x=Math.sin(angle)*(.066+.082*t+.014*spread)
    const z=Math.cos(angle)*(.062+t*(.032+.036*back))+.030*back
    points.push(x,-.012-.025*t-.137*t*back**2+.010*Math.sin(3*angle)*spread,z)
    const fold=.55+.42*spread+.11*Math.cos(angle*5+t*8)*spread
    colors.push(fold,fold,fold)
    if(i<segments && j<bands){
      const k=j*(segments+1)+i
      indices.push(k,k+segments+1,k+1,k+1,k+segments+1,k+segments+2)
    }
  }
  const g=new THREE.BufferGeometry()
  g.setAttribute('position',new THREE.Float32BufferAttribute(points,3))
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
  g.setIndex(indices);g.computeVertexNormals()
  return g
}

function Instances({ label, batch, material, theme, hair }: { label: string; batch: Batch; hair: boolean; material: THREE.Material; theme: Theme }) {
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
          // 체형 차이는 엔진 몸통 안에서만 만든다.
          obj.scale.set(.84 + .16*hash(index+729), shoulder - p.floorY, .86 + .14*hash(index+412))
          break
        case 'head':
          // 엔진 타원체는 월드 축에 고정된다. 단위 구 안에서 얼굴을 돌린 뒤 월드 축별 반지름을 적용한다.
          matrix.makeRotationY(yaw + (hash(index+701)-.5)*.36)
          matrix.premultiply(headScale)
          matrix.setPosition(p.x, p.crown - BODY.head.ry, p.z)
          mesh.setMatrixAt(i, matrix)
          if (hair) {
            const shade = ['#9d8874','#cab5a5','#887367','#b4a798','#e5caa9','#847a77']
            mesh.setColorAt(i,color.set(shade[Math.floor(hash(index+199)*shade.length)]))
          }
          return
        case 'hood':
          obj.position.y=shoulder
          break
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
      if (batch.part === 'body' || batch.part === 'arm' || batch.part === 'shoulder' || batch.part === 'collar' || batch.part === 'hood') {
        const clothes = theme.person.clothes
        mesh.setColorAt(i, color.set(clothes[Math.floor(hash(index + 31) * clothes.length)]))
      }
    })
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    mesh.computeBoundingSphere()
    gl.shadowMap.needsUpdate = true
  }, [batch, gl, theme, hair])
  return <instancedMesh renderOrder={batch.part === 'contact' ? 1 : 0} name={label} ref={ref} args={[batch.geometry, material, batch.members.length]} castShadow={batch.part === 'body' || batch.part === 'head'} receiveShadow />
}

export function Crowd({ people, facing, center, overview, theme, production }: {
  people: Person[]; facing: { x: number; z: number }; center: Vec3; overview: boolean; theme: Theme; production: Production
}) {
  const { nodes } = useGLTF('/models/audience.glb', false, false)
  const atlas = (key: string) => ((nodes[key] as THREE.Mesh).material as THREE.MeshStandardMaterial).map
  const clothMap=atlas('StandWatchNear'), faceMap=atlas('FaceNear')
  const kit = useMemo(() => {
    const neck = new THREE.LatheGeometry([[.93,0],[.96,.05],[.79,.35],[.78,.62],[.90,1]].map(([r,y])=>new THREE.Vector2(r,y)),8)
    const neckColors:number[]=[]
    for(let i=0;i<neck.attributes.position.count;i++){
      const q=neck.attributes.position,y=q.getY(i),underJaw=Math.max(0,-q.getZ(i))
      const shade=.74+.24*Math.sin(Math.PI*Math.min(1,y*1.05))-.17*underJaw*y
      neckColors.push(shade,shade*.94,shade*.88)
    }
    neck.setAttribute('color',new THREE.Float32BufferAttribute(neckColors,3))
    // 옷깃 안쪽은 목의 밑면과 겹친다. 뒤에서도 틈으로 다음 줄 관객이 보이지 않게 한다.
    const collar = new THREE.LatheGeometry([[.152,0],[.149,.030],[.112,.061],[.073,.077],[.050,.084],[.042,.086],[0,.086]].map(([r,y])=>new THREE.Vector2(r,y)),10)
    collar.scale(1,1,.83)
    const shoulder = new THREE.SphereGeometry(1,8,4).scale(.056,.049,.061)
    return {
      Contact: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      GripR: gripGeometry(1), GripL: gripGeometry(-1), Collar: collar, Hood: foldedHood(), Shoulder: shoulder, FarBody: farBody(), FarHead: new THREE.SphereGeometry(1, 5, 3), Neck: neck, Arm: sleeve(), MidArm: sleeve(true),
      MidNeck: new THREE.CylinderGeometry(.78, .94, 1, 5, 1, true).translate(0, .5, 0),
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
    tailored: garmentMaterial(clothMap), body: garmentMaterial(), arm: garmentMaterial(),
    grip: new THREE.MeshStandardMaterial({color: new THREE.Color(.63, .35, .23), roughness:.88}),
    hood: new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.93}),
    collar: new THREE.MeshStandardMaterial({roughness:.95}),
    shoulder: new THREE.MeshStandardMaterial({roughness:.95}),
    hair: hairMaterial(),
    face: new THREE.MeshStandardMaterial({map:faceMap,vertexColors:true,roughness:.81}),
    head: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .88 }),
    farHead: new THREE.MeshStandardMaterial({ color: '#483830', roughness: .94 }),
    nearNeck: new THREE.MeshStandardMaterial({vertexColors:true,color:'#c99175',roughness:.84}),
    neck: new THREE.MeshStandardMaterial({ color: '#ba8267', roughness: .89 }),
    phone: new THREE.MeshStandardMaterial({ color: '#252832', roughness: .47, metalness: .28 }),
    screen: new THREE.MeshBasicMaterial({ map: display, color: new THREE.Color(theme.phoneScreen.color).multiplyScalar(theme.phoneScreen.glow), toneMapped: false }),
  }), [theme, display, faceMap, clothMap, contactMap])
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
        add('Hair' + Math.floor(hash(index+883)*5) + lod, 'head', m)
        add(lod === 'Near' ? 'Neck' : 'MidNeck', 'neck', m)
        if (lod === 'Near') {
          add('Contact', 'contact', m)
          add('Collar','collar',m)
          if (hash(index+995)<.37) add('Hood','hood',m)
          if (p.phone) {
            add('Shoulder', 'shoulder', m)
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
    <Instances key={key} label={key} batch={batch} theme={theme} hair={key.startsWith('Hair')} material={key === 'FaceNear' ? materials.face : key === 'Neck' ? materials.nearNeck : batch.part === 'body' && key.endsWith('Near') ? materials.tailored : key === 'FarHead' ? materials.farHead : key.startsWith('Hair') ? materials.hair : materials[batch.part]} />
  )}</group>
}
