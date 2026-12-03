import { useMemo } from 'react'
import * as THREE from 'three'
import type { Theme } from './theme'

/** 카메라 이동과 관계없이 같은 방위에서 해·구름·원경을 본다. 산 윤곽은 실제 지형을 특정하지 않는다. */
export function Sky({ theme }: { theme: Theme }) {
  const uniforms = useMemo(
    () => ({
      zenith: { value: new THREE.Color(theme.sky.top) },
      horizon: { value: new THREE.Color(theme.sky.bottom) },
      distant: { value: new THREE.Color(theme.fog.color) },
      sun: { value: new THREE.Vector3(...theme.sun.position).normalize() },
      daylight: { value: theme.id === 'day' ? 1 : 0 },
    }),
    [theme],
  )
  return (
    <mesh frustumCulled={false} renderOrder={-100}>
      <sphereGeometry args={[1, 32, 20]} />
      <shaderMaterial
        side={THREE.BackSide}
        depthWrite={false}
        depthTest={false}
        uniforms={uniforms}
        vertexShader={`
        varying vec3 ray;
        void main() {
          ray = position;
          vec4 clip = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.);
          gl_Position = clip.xyww;
        }
      `}
        fragmentShader={`
        varying vec3 ray;
        uniform vec3 zenith, horizon, sun, distant;
        uniform float daylight;
        float hash(vec2 p) { return fract(sin(dot(p,vec2(123.4,74.7)))*43758.5); }
        float noise(vec2 p) {
          vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
          return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
        }
        void main() {
          vec3 d=normalize(ray);
          float y=max(0.,d.y), toward=max(dot(d,sun),0.);
          vec3 sky=mix(horizon,zenith,smoothstep(-.03,.59,y));
          sky+=daylight*vec3(.58,.32,.13)*pow(toward,12.);
          vec2 p=d.xz/(.14+y)*vec2(2.4,7.5);
          float clouds=noise(p)*.54+noise(p*2.08)*.28+noise(p*4.13)*.13+noise(p*8.3)*.05;
          float veil=smoothstep(.49,.72,clouds)*smoothstep(.015,.14,y)*(1.-.55*y);
          sky=mix(sky,mix(vec3(.079,.12,.18),vec3(1.18,1.06,.93),daylight),veil*mix(.24,.65,daylight));
          sky+=daylight*vec3(1.,.77,.48)*(pow(toward,165.)*.7+smoothstep(.99970,.99991,toward)*2.);
          float a=atan(d.z,d.x);
          float ridge=.022+.013*sin(4.*a+1.)+.009*sin(9.*a)+.004*cos(23.*a);
          sky=mix(sky,mix(vec3(.058,.079,.114),vec3(.45,.49,.49),daylight),1.-smoothstep(ridge-.002,ridge+.002,d.y));
          float lower=.007+.005*sin(7.*a)+.003*cos(31.*a);
          sky=mix(sky,mix(vec3(.038,.061,.079),vec3(.29,.36,.34),daylight),1.-smoothstep(lower-.001,lower+.002,d.y));
          gl_FragColor=vec4(mix(distant,sky,smoothstep(-.025,.0,d.y)),1.);
        }
      `}
      />
    </mesh>
  )
}
