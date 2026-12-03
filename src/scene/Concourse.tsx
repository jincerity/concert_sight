import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Theme } from './theme'

/** 먼 가로의 높이·창문 리듬으로 경기장 크기를 읽게 한다. 실제 건물의 위치를 나타내지 않는다. */
function District({ night }: { night: boolean }) {
  const geometry = useMemo(() => {
    const parts: THREE.BufferGeometry[] = []
    let seed = 17321
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      return seed / 4294967296
    }
    for (let col = -6; col <= 6; col++)
      for (let row = -7; row <= 7; row++) {
        const x = col * 57 + 19,
          z = row * 62 + 15
        if ((x / 204) ** 2 + (z / 252) ** 2 < 1 || random() < 0.45) continue
        const w = 16 + random() * 19,
          d = 12 + random() * 15,
          h = 6 + random() ** 1.4 * 27
        const base = new THREE.BoxGeometry(w, h, d).translate(x, h / 2 - 0.15, z)
        parts.push(base)
        const penthouse = new THREE.BoxGeometry(w * 0.48, 1.5, d * 0.5).translate(x + w * 0.09, h + 0.6, z)
        parts.push(penthouse)
      }
    const whole = mergeGeometries(parts)!
    parts.forEach((p) => p.dispose())
    return whole
  }, [])
  const material = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ color: night ? '#7f8794' : '#c1baab', roughness: 0.83 })
    m.onBeforeCompile = (shader) => {
      shader.uniforms.evening = { value: night ? 1 : 0 }
      shader.vertexShader =
        'varying vec3 facade; varying vec3 outward;\n' +
        shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfacade=position;outward=normal;')
      shader.fragmentShader =
        'varying vec3 facade; varying vec3 outward; uniform float evening;\n' +
        shader.fragmentShader
          .replace(
            '#include <color_fragment>',
            `
        #include <color_fragment>
        vec2 grid=vec2(dot(facade.xz,abs(outward.zx)),facade.y)/vec2(3.4,3.15);
        vec2 cell=fract(grid),edge=min(cell,1.-cell);
        float glass=smoothstep(.095,.13,edge.x)*smoothstep(.13,.18,edge.y)*(1.-abs(outward.y));
        float lit=step(.86,fract(sin(dot(floor(grid),vec2(12.9,45.7)))*1794.1))*glass*evening;
        diffuseColor.rgb*=mix(vec3(1.),vec3(.28,.36,.39),glass);
      `,
          )
          .replace(
            '#include <emissivemap_fragment>',
            '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=lit*vec3(.25,.125,.045);',
          )
    }
    return m
  }, [night])
  return <mesh geometry={geometry} material={material} castShadow receiveShadow />
}

/** 경기장 밖의 순환 보행로와 수목. 추정 배경이며 수관까지 객석 바깥에 놓는다. */
export function Concourse({ theme }: { theme: Theme }) {
  const trees = useRef<THREE.InstancedMesh>(null!)
  const night = theme.id === 'night'
  const ground = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ roughness: 0.96 })
    m.onBeforeCompile = (shader) => {
      shader.vertexShader =
        'varying vec2 parcel;\n' +
        shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nparcel=vec2(position.x,-position.y);')
      shader.fragmentShader =
        'varying vec2 parcel;\n' +
        shader.fragmentShader.replace(
          '#include <color_fragment>',
          `
        #include <color_fragment>
        float r=length(parcel/vec2(106.,148.));
        float path=1.-smoothstep(.035,.05,abs(r-1.11));
        float crosswalk=1.-smoothstep(2.4,3.3,min(abs(parcel.x),abs(parcel.y)));
        float grass=.5+.28*sin(parcel.x*.057+.9*sin(parcel.y*.092))*cos(parcel.y*.038)+.12*cos(dot(parcel,vec2(.19,.24)));
        vec3 turf=mix(vec3(.078,.125,.077),vec3(.12,.165,.097),grass);
        vec2 joints=abs(fract(parcel/3.)-.5)*3.;
        float groove=1.-smoothstep(.01,.04+fwidth(parcel.x),min(joints.x,joints.y));
        vec3 paving=vec3(.36,.34,.30)*(1.-.13*groove);
        float paved=max(1.-smoothstep(1.01,1.025,r),max(path,crosswalk));
        vec2 block=abs(fract((parcel-vec2(19.,15.))/vec2(57.,62.))-.5)*vec2(57.,62.);
        float street=(1.-smoothstep(2.8,3.6,min(block.x,block.y)))*smoothstep(1.57,1.80,r);
        vec3 asphalt=mix(vec3(.099,.112,.113),vec3(.22,.22,.21),smoothstep(2.3,3.,min(block.x,block.y)));
        diffuseColor.rgb *= mix(mix(turf,paving,paved),asphalt,street);
      `,
        )
    }
    return m
  }, [])
  const canopy = useMemo(() => {
    const parts: THREE.BufferGeometry[] = []
    const stem = new THREE.CylinderGeometry(0.14, 0.29, 4.4, 7).translate(0, 2.2, 0).toNonIndexed()
    stem.setAttribute(
      'color',
      new THREE.Float32BufferAttribute(Array.from({ length: stem.attributes.position.count }, () => [0.16, 0.11, 0.069]).flat(), 3),
    )
    parts.push(stem)
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4
      const g = new THREE.IcosahedronGeometry(1, 1)
      const pos = g.attributes.position,
        colors: number[] = []
      for (let j = 0; j < pos.count; j++) {
        const x = pos.getX(j),
          y = pos.getY(j),
          z = pos.getZ(j)
        const variation = 0.96 + 0.13 * Math.sin(7 * x + 3 * y + 13 * z + i)
        pos.setXYZ(j, x * variation, y * variation, z * variation)
        const light = 0.71 + 0.22 * y + 0.14 * Math.cos(x * 4 + i)
        colors.push(0.11 * light, 0.23 * light, 0.082 * light)
      }
      g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
      g.scale(1.55, 2.1, 1.6).translate(i ? 1.35 * Math.cos(a) : 0, i ? 4.3 + 0.4 * Math.sin(a) : 5.8, i ? 1.35 * Math.sin(a) : 0)
      parts.push(g)
    }
    const g = mergeGeometries(parts)!
    parts.forEach((p) => p.dispose())
    return g
  }, [])
  useLayoutEffect(() => {
    const mesh = trees.current,
      obj = new THREE.Object3D(),
      tint = new THREE.Color()
    let k = 0
    for (let band = 0; band < 3; band++)
      for (let i = 0; i < 103; i++) {
        const a = ((i + 0.32 * Math.sin(i * 11.3 + band)) / 103) * 2 * Math.PI
        if (Math.abs(Math.sin(a * 2)) < 0.11 || Math.sin(a * 11 + band) > 0.87) continue
        const spread = 5 * Math.sin(i * 0.99 + band)
        obj.position.set((132 + band * 19 + spread) * Math.cos(a), -0.09, (181 + band * 21 + spread) * Math.sin(a))
        obj.scale.setScalar(0.8 + 0.32 * (0.5 + 0.5 * Math.cos(i * 7.8 + band)))
        obj.rotation.y = a * 8
        obj.updateMatrix()
        mesh.setMatrixAt(k, obj.matrix)
        mesh.setColorAt(k, tint.setRGB(1.03 + 0.24 * Math.sin(i), 0.91 + 0.15 * Math.cos(i * 2.7), 0.89))
        k++
      }
    mesh.count = k
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [])
  return (
    <group>
      <mesh position={[0, -0.1, 0]} rotation={[-Math.PI / 2, 0, 0]} material={ground} receiveShadow>
        <planeGeometry args={[3600, 3600]} />
      </mesh>
      <District night={night} />
      <instancedMesh ref={trees} args={[canopy, undefined, 309]} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.93} color={night ? '#c2cbd3' : '#fff9e9'} />
      </instancedMesh>
    </group>
  )
}
