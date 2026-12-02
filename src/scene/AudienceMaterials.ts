import * as THREE from 'three'

export function hairMaterial() {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.65 })
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 scalp;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nscalp=position;')
    shader.fragmentShader =
      'varying vec3 scalp;\n' +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
      #include <color_fragment>
      vec3 h=normalize(scalp);
      float a=atan(h.z,h.x);
      float sweep=a+(.20+.09*sin(3.*a))*h.y+.085*sin(4.*a+3.*h.y);
      float clump=sin(18.*sweep+.7*sin(7.*a));
      float strand=262.*sweep+4.*clump;
      float fade=1.-smoothstep(.5,2.7,fwidth(strand));
      diffuseColor.rgb *= (.84+.24*clump+.13*cos(37.*sweep))*(1.+fade*.18*sin(strand));
    `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
      #include <normal_fragment_maps>
      float ridge=.00037*clump+.000065*fade*sin(strand);
      vec3 tangent=cross(dFdy(-vViewPosition),normal), bitangent=cross(normal,dFdx(-vViewPosition));
      float area=dot(dFdx(-vViewPosition),tangent);
      normal=normalize(normal-sign(area)*(dFdx(ridge)*tangent+dFdy(ridge)*bitangent)/max(abs(area),1e-9));
    `,
        )
  }
  return mat
}

/** 정점색의 알파는 피부와 옷을 나눈다. 근거리 상의에만 봉제선과 주름의 미세 법선을 계산한다. */
export function garmentMaterial(clothMap?: THREE.Texture | null) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.91, map: clothMap ?? null })
  const tailored = Boolean(clothMap)
  mat.customProgramCacheKey = () => (tailored ? 'tailored' : 'plain')
  mat.onBeforeCompile = (shader) => {
    const varyings = 'varying vec3 clothPoint; varying float dyeMask; varying float cut;\n'
    shader.vertexShader =
      (tailored ? varyings : '') +
      shader.vertexShader.replace(
        '#include <color_vertex>',
        `
      #include <color_vertex>
      #ifdef USE_COLOR_ALPHA
        vColor=vec4(mix(color.rgb*instanceColor.rgb,color.rgb,color.a),1.);
        ${tailored ? 'clothPoint=position; dyeMask=1.-color.a; cut=fract(sin(dot(instanceMatrix[3].xz,vec2(12.41,31.17)))*5348.35);' : ''}
      #endif
    `,
      )
    if (!tailored) return
    shader.fragmentShader =
      varyings +
      shader.fragmentShader
        .replace('#include <map_fragment>', 'vec3 atlas=texture2D(map,vMapUv).rgb;')
        .replace(
          '#include <color_fragment>',
          `
      #include <color_fragment>
      float luminance=dot(atlas,vec3(.2126,.7152,.0722));
      diffuseColor.rgb=mix(atlas,diffuseColor.rgb*clamp(luminance*5.5,.13,1.75),clamp(dyeMask,0.,1.));
      float x=clothPoint.x, y=clothPoint.y;
      float angle=atan(clothPoint.x,clothPoint.z);
      float shoulder=abs(x)/.19;
      float back=smoothstep(-.01,.06,clothPoint.z);
      float drape=y*50.+4.8*shoulder+1.5*sin(2.*angle+cut*6.);
      float fold=sin(drape)*(.36+.64*shoulder)+.26*sin(drape*1.73);
      float yokeLine=.862+.045*shoulder;
      float seam=exp(-abs(y-yokeLine)*410.)*back;
      float welt=exp(-abs(y-yokeLine-.006)*380.)*back;
      float warp=clothPoint.y*910., weft=angle*103.;
      float nap=(1.-smoothstep(.35,2.4,fwidth(warp)))*sin(warp)
               +(1.-smoothstep(.35,2.4,fwidth(weft)))*sin(weft);
      float jacket=step(.54,cut);
      float panelShade=mix(1.,mix(.78,1.03,smoothstep(yokeLine-.002,yokeLine+.002,y)),jacket*back);
      float rib=1.-.11*step(cut,.25)*smoothstep(.20,.65,cos(y*101.));
      diffuseColor.rgb*=mix(1.,(.97+.085*fold+.025*nap-(.10+.18*jacket)*seam+(.05+.09*jacket)*welt)*panelShade*rib,dyeMask);
    `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
      #include <normal_fragment_maps>
      float relief=dyeMask*(.0036*fold-.00085*seam+.00065*welt);
      vec3 tx=cross(dFdy(-vViewPosition),normal),ty=cross(normal,dFdx(-vViewPosition));
      float det=dot(dFdx(-vViewPosition),tx);
      normal=normalize(normal-sign(det)*(dFdx(relief)*tx+dFdy(relief)*ty)/max(abs(det),1e-8));
    `,
        )
  }
  return mat
}
