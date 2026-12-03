import * as THREE from 'three'

export const audienceModelUrl = '/models/audience.glb?fit=2'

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
      float a=atan(h.z+.15*(1.-h.y),h.x-.23*(h.y+.4));
      float sweep=a+(.20+.09*sin(3.*a))*h.y+.085*sin(4.*a+3.*h.y);
      float clump=sin(28.*sweep+1.4*sin(7.*a)+.65*sin(9.*h.y+5.*a));
      float strand=164.*sweep+2.8*clump;
      float fade=1.-smoothstep(.5,2.7,fwidth(strand));
      diffuseColor.rgb *= (1.07+.16*clump+.075*cos(51.*sweep))*(1.+fade*.23*sin(strand));
    `,
        )
        .replace('#include <roughnessmap_fragment>', `
      #include <roughnessmap_fragment>
      roughnessFactor *= .97 + .075*clump;
    `)
        .replace(
          '#include <normal_fragment_maps>',
          `
      #include <normal_fragment_maps>
      float ridge=.00013*clump+.00004*fade*sin(strand);
      vec3 tangent=cross(dFdy(-vViewPosition),normal), bitangent=cross(normal,dFdx(-vViewPosition));
      float area=dot(dFdx(-vViewPosition),tangent);
      normal=normalize(normal-sign(area)*(dFdx(ridge)*tangent+dFdy(ridge)*bitangent)/max(abs(area),1e-9));
    `,
        )
  }
  return mat
}

/** 몸통만 정수리 높이에 맞춰 늘린다. 턱·목·얼굴의 세로 길이는 m 단위로 유지한다. */
function fitAvatar(source: string) {
  return source.replace('#include <begin_vertex>', `
    #include <begin_vertex>
    #ifdef USE_INSTANCING
      mat4 avatarMatrix = instanceMatrix;
    #else
      mat4 avatarMatrix = modelMatrix;
    #endif
    float rise = max(0., position.y - 1.);
    transformed.y = min(1., position.y) + rise / length(avatarMatrix[1].xyz);
    vec2 worldZ = normalize(vec2(avatarMatrix[0].z, avatarMatrix[2].z));
    transformed.xz += .25 * smoothstep(.035,.080,rise) * dot(worldZ,transformed.xz)*worldZ;
  `)
}

export function avatarDepthMaterial() {
  const material = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking })
  material.onBeforeCompile = shader => { shader.vertexShader = fitAvatar(shader.vertexShader) }
  return material
}

/** 정점색의 알파는 피부와 옷을 나눈다. 근거리 상의에만 봉제선과 주름의 미세 법선을 계산한다. */
export function garmentMaterial(clothMap?: THREE.Texture | null, avatar = false) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.91, map: clothMap ?? null })
  const tailored = Boolean(clothMap)
  mat.customProgramCacheKey = () => 'garment-' + tailored + '-' + avatar
  mat.onBeforeCompile = (shader) => {
    if (avatar) shader.vertexShader = fitAvatar(shader.vertexShader)
    const varyings = 'varying vec3 clothPoint; varying float dyeMask; varying float cut;\n'
    shader.vertexShader =
      (tailored ? varyings : '') +
      shader.vertexShader.replace(
        '#include <color_vertex>',
        `
      #include <color_vertex>
      #ifdef USE_COLOR_ALPHA
        #ifdef USE_INSTANCING_COLOR
          vec3 dye = instanceColor.rgb;
          vec2 location = instanceMatrix[3].xz;
        #else
          vec3 dye = vec3(1.);
          vec2 location = vec2(0.);
        #endif
        vColor=vec4(mix(color.rgb*dye,color.rgb,color.a),1.);
        ${tailored ? 'clothPoint=position; dyeMask=1.-color.a; cut=fract(sin(dot(location,vec2(12.41,31.17)))*5348.35);' : ''}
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
      diffuseColor.rgb=mix(atlas*vColor.rgb,diffuseColor.rgb*clamp(luminance*5.5,.13,1.75),clamp(dyeMask,0.,1.));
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
      // 열린 셔츠 아래의 티셔츠와 체크 직조. 같은 피부 UV를 목선 위에서는 그대로 사용한다.
      float lined = step(.36,cut);
      float opening = .985 + .014*back + .022*min(abs(x)/.06,1.);
      float undershirt = lined*step(.5,vMapUv.x)*(1.-smoothstep(opening-.002, opening+.002,y));
      vec3 cotton = mix(vec3(.68,.65,.60),vec3(.046,.056,.069),step(.73,cut));
      float binding = exp(-abs(y-opening+.005)*340.);
      diffuseColor.rgb = mix(diffuseColor.rgb, cotton*(.96-.16*binding+.024*nap), undershirt);
      float checkX = (x+.36*clothPoint.z)*145.;
      float checkY = y*142.;
      float threads = smoothstep(.80,.96,cos(checkX))*(1.-smoothstep(.4,2.6,fwidth(checkX)))
                    + smoothstep(.81,.96,cos(checkY))*(1.-smoothstep(.4,2.6,fwidth(checkY)));
      diffuseColor.rgb *= 1.-.14*threads*step(.81,cut)*dyeMask;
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
