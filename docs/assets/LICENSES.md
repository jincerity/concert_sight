# 3D 자산 출처

| 배포 파일 | 원본 파일 | 제작자 · 라이선스 | 가공 |
| --- | --- | --- | --- |
| `public/models/audience.glb` | `Female_Adult_01.fbx` (609,152바이트) | Microsoft Rocketbox, Copyright (c) 2020 Microsoft · MIT | Blender에서 기립·착석 및 좌우 촬영 자세, 근·중거리 메시, 정점색을 생성했다. 머리카락과 휴대폰 화면은 이 프로젝트에서 제작했다. |
| `public/models/audience.glb` 안의 의상·얼굴 JPEG 아틀라스 | `f001_body_color.tga`, `f001_head_color.tga` (각 12,582,956바이트) | Microsoft Rocketbox, Copyright (c) 2020 Microsoft · MIT | 각각 512×512로 축소하고 1024×512 아틀라스에 나란히 넣었다. 얼굴과 의상의 원본 UV를 활용했다. 근접 모델은 턱밑과 셔츠 사이의 면을 다시 연결하고 양쪽 절단면의 색을 이어받았다. |

FBX와 TGA 원본은 저장소 밖에서 가공한다. 배포 디렉터리에 MIT 고지를 함께 둔다. [원본 파일](https://github.com/microsoft/Microsoft-Rocketbox/blob/master/Assets/Avatars/Adults/Female_Adult_01/Export/Female_Adult_01.fbx) · [원본 라이선스](https://github.com/microsoft/Microsoft-Rocketbox/blob/master/LICENSE.md) · [배포 고지](../../public/models/audience.LICENSE.txt)

경기장, 지붕 막, 무대 장비, 전광판과 스크린 그래픽은 코드로 제작했다. 참고 사진과 위성지도는 링크로만 기록했다.

가공 재현 명령은 `blender --background --factory-startup -P scripts/experiments/bake-audience.py -- 원본.fbx 출력.glb 텍스처폴더`이다. [의복 원본](https://github.com/microsoft/Microsoft-Rocketbox/blob/master/Assets/Avatars/Adults/Female_Adult_01/Textures/f001_body_color.tga) · [얼굴 원본](https://github.com/microsoft/Microsoft-Rocketbox/blob/master/Assets/Avatars/Adults/Female_Adult_01/Textures/f001_head_color.tga)
