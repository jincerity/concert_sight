# 고양 공연장 3D 품질 비교 실험

## 앞사람의 목선과 옷 · 2026-12-03

[확인] 요아소비 F21 5열 5번에서 고개를 옆으로 돌려 직전 실험(`9c9a468`)과 비교했다. 예전 화면에서는 턱 아래에 목 원기둥의 윗면이 보였고, 납작한 옷깃이 어깨를 가로질렀다. 근접 모델의 여섯 자세에서 턱밑과 상의를 연결하고 피부·옷감의 경계에 같은 꼭짓점을 썼다. 아래 두 장은 밤 공연 화면의 같은 영역이다. [수정 전 원본](audience-fit/before/profile-night.jpg) · [수정 후 원본](audience-fit/after/profile-night.jpg) · [낮 옆모습](audience-fit/after/profile.jpg) · [앞줄 뒷모습](audience-fit/after/back.jpg)

![요아소비 같은 좌석에서 본 관객의 턱·목·어깨. 왼쪽은 수정 전, 오른쪽은 수정 후](audience-fit/profile-comparison.jpg)

### 릴스 세 편에서 확인한 차이

| 영상 | 직접 재생해 본 장면 | 이 실험에 적용한 기준과 남은 차이 |
| --- | --- | --- |
| [비행기 좌석 예매](https://www.instagram.com/reel/Df9SNknHAYB/) | [확인] 따뜻한 베이지색 기내에서는 좌석 모서리와 바닥 그림자가 부드럽다. 짙은 호박색 통로의 ‘The Residence’ 장면을 거쳐 구름 위 비행기 정면으로 끝난다. | 앞사람을 크게 볼 때 가장 먼저 눈에 띄던 턱·목·어깨의 이음매를 고쳤다. 머리카락은 다섯 실루엣으로 나눴지만, 바로 옆자리에서는 여전히 큰 덩어리로 읽힌다. |
| [Ticketgenie 경기장](https://www.instagram.com/reel/DgNGGvLxLig/) | [확인] 빨강·노랑 구역과 잔디가 한눈에 구분되고 흰 거리 카드가 시야 아래에 놓인다. 마지막에는 경기장 바깥에서 전체를 내려다본다. | 가까운 의자의 좌판 모서리를 둥글게 하고 접이식 다리의 회전축을 넣었다. 고양에서는 약 5만 관객이 겹쳐 구역 색과 빈 열의 윤곽이 영상보다 덜 두드러진다. |
| [The FUTURE of TICKETING](https://www.instagram.com/reel/DgPoXzHiAvL/) | [확인] 가까운 파란 등받이, 어두운 지지대, 밝은 단차가 겹쳐 보이고 카메라가 경기장 전경까지 물러난다. | 원거리 착석·기립 관객의 다리와 상체 윤곽을 구분했다. 남은 차이는 먼 객석의 반복감과 야간 통로·표지의 명암이다. |

[확인] 세 영상은 끝 장면까지 재생해 좌석·건축·카메라 구성을 비교했다. 턱·뒷목·옷깃은 사용자가 제공한 스크린샷과 실제 서비스의 네 가지 근접 캡처에서 비교했다. 가까이서는 같은 얼굴이 반복되고, 귀 주변의 머리 끝과 셔츠 깃에 각진 면이 보인다. 촬영 팔도 여러 사람이 나란히 들면 각도가 비슷하다.

### 가시율과 렌더링 검증

[확인] 키 160cm, 시드 20261201, 32회 표본에서 세 공연의 아티스트·무대·스크린 P10/P50/P90이 직전 실험과 모두 일치했다. 대표 장면 아홉 개는 화면용 관객을 다시 생성해 지표도 대조했다. 배포 GLB의 목·머리·몸통 경계, 정수리 높이, 여섯 근접 자세의 목선 연결과 피부 염색 마스크를 검사했다. [엔진 원자료](audience-fit/engine.json) · [모델 회귀 테스트](../../../src/scene/audience.test.js) · [자산 출처](../../assets/LICENSES.md)

[확인] 다음 12장의 카메라 좌표·회전은 기존 비교 장면과 같다. 근접 비교 네 장도 전후의 위치·회전이 일치한다. [전체 카메라 기록](audience-fit/cameras.json) · [근접 수정 전](audience-fit/before/cameras.json) · [근접 수정 후](audience-fit/after/cameras.json)

고정 카메라 빌드에서 `node scripts/experiments/capture.mjs <빌드경로> <출력경로> fixed --audience-profile`을 실행하면 같은 자리의 낮 뒷모습·옆모습·비스듬한 앞모습과 밤 옆모습을 다시 촬영한다.

| 공연 | 전체 낮 | 전체 밤 | 내 시야 낮 | 내 시야 밤 |
| --- | --- | --- | --- | --- |
| 요아소비 | [전체 낮](audience-fit/yoasobi-overview-day.jpg) | [전체 밤](audience-fit/yoasobi-overview-night.jpg) | [좌석 낮](audience-fit/yoasobi-eye-day.jpg) | [좌석 밤](audience-fit/yoasobi-eye-night.jpg) |
| 오아시스 | [전체 낮](audience-fit/oasis-overview-day.jpg) | [전체 밤](audience-fit/oasis-overview-night.jpg) | [좌석 낮](audience-fit/oasis-eye-day.jpg) | [좌석 밤](audience-fit/oasis-eye-night.jpg) |
| 위켄드 | [전체 낮](audience-fit/weeknd-overview-day.jpg) | [전체 밤](audience-fit/weeknd-overview-night.jpg) | [좌석 낮](audience-fit/weeknd-eye-day.jpg) | [좌석 밤](audience-fit/weeknd-eye-night.jpg) |


[확인] 최신 관객 GLB는 590,812바이트다. 근접 인물 한 명의 메시 합은 자세·헤어·휴대폰에 따라 2,063–2,841개 삼각형이다. 정수리 쪽은 작은 고리에 적은 면을 쓰고, 몸통은 어깨 아래쪽을 단순화했다. 촬영 자세의 손가락·기기를 포함해 3천 개 이내다. [렌더링 메시별 삼각형](audience-fit/mesh-triangles.json)

[확인] Apple M2의 로컬 Chrome에서 일반 빌드의 첫 3D 프레임과 전환이 끝난 네 장면의 평균 FPS를 측정했다. 첫 목록의 콘텐츠 표시는 데스크톱 0.28초, 휴대폰 크기 0.31초였다. 휴대폰 크기는 390×844 에뮬레이션이며 실기기와 이동통신망에서의 수치는 미측정이다. 테스트 61개와 프로덕션 빌드가 통과했다. 공연 화면 청크는 gzip 약 398kB이며 Vite 크기 경고가 남는다. [데스크톱 측정](audience-fit/measurements.json) · [휴대폰 크기 측정](audience-fit/measurements-mobile.json)

| 공연 | 데스크톱 첫 3D · FPS | 휴대폰 크기 첫 3D · FPS |
| --- | ---: | ---: |
| 요아소비 | 1.26초 · 54.6–60.0 FPS | 1.40초 · 60.0 FPS |
| 오아시스 | 1.52초 · 44.4–60.0 FPS | 1.40초 · 42.4–60.0 FPS |
| 위켄드 | 1.82초 · 35.6–51.4 FPS | 1.76초 · 54.5–60.0 FPS |

## 예매 공지와 1인칭 시야 보완 · 2026-12-02

[확인] 요아소비의 플로어 F1–F29와 평지 지정석 안내를 공연 설정에 입력했다. F21을 선택하면 배치도 원문을 열 수 있다. 개별 열·번호의 판매 범위를 따로 발표한 근거는 이번 입력에 포함되지 않았다. 공지에 없는 고정석 6개 구역도 판매 범위 미확인으로 남겼다. `npm run review:show -- yoasobi-goyang-2027`로 신규 판본의 회차, 구역명, 좌석 양 끝, 중복·폐쇄 구역 충돌을 확인할 수 있다. [운영 절차](../../planning/2026-11-30-seat-view-planning.md#9-3-1-예매-공지에서-첫-시야-공개까지) · [예매처 원문](https://ticket.melon.com/performance/index.htm?prodId=214279)

[확인] 구현 커밋은 `f649320`이다. 시야에 가장 큰 차이를 준 변경은 다음과 같다.

- 1인칭에서는 무대 중앙의 1.7m 인물을 켜고 끌 수 있다. 앞사람의 머리와 휴대폰이 인물을 실제로 가린다. 자로 화면의 3cm를 맞추고 시청 거리를 입력하면 그 거리에서의 무대 각크기를 비교할 수 있다. 기기 보정 전에는 기본값을 쓴다. [요아소비 F21 5열 5번 · 실제 크기 모드 기본값](notice-preview/yoasobi-eye-real.jpg)
- 가까운 관객 발밑에 접촉 그림자를 더했다. 상층석에서도 카메라의 가까운 절단면을 4.5cm로 유지해 근접 가림이 사라지는 문제를 줄였다. 확대하면 관객의 머리와 얼굴 형태가 여전히 반복된다.
- 스탠딩 바닥의 경계·표지와 내 위치를 같은 표본으로 그린다. 존 폭이나 깊이 추정값이 바뀌면 앞·뒤·측면 가장자리에서 선택한 위치도 함께 움직인다. 이 때문에 중앙을 벗어난 위치의 가시율은 달라질 수 있다. 고정 검수 세 자리에서 32회 표본의 무대·아티스트·스크린 P10/P50/P90은 직전 실험과 일치했다. [계산 결과](notice-preview/engine.json)

### 같은 좌석에서 비교하기

[확인] 아래 12장은 `main`과 직전 실험의 좌표·회전과 일치한다. 각 장면의 이전 이미지는 아래 공연별 비교표에 있다. [카메라 기록](notice-preview/cameras.json)

| 공연 | 전체 · 낮 | 전체 · 밤 | 내 시야 · 낮 | 내 시야 · 밤 |
| --- | --- | --- | --- | --- |
| 요아소비 | [전체 낮](notice-preview/yoasobi-overview-day.jpg) | [전체 밤](notice-preview/yoasobi-overview-night.jpg) | [좌석 낮](notice-preview/yoasobi-eye-day.jpg) | [좌석 밤](notice-preview/yoasobi-eye-night.jpg) |
| 오아시스 | [전체 낮](notice-preview/oasis-overview-day.jpg) | [전체 밤](notice-preview/oasis-overview-night.jpg) | [좌석 낮](notice-preview/oasis-eye-day.jpg) | [좌석 밤](notice-preview/oasis-eye-night.jpg) |
| 위켄드 | [전체 낮](notice-preview/weeknd-overview-day.jpg) | [전체 밤](notice-preview/weeknd-overview-night.jpg) | [좌석 낮](notice-preview/weeknd-eye-day.jpg) | [좌석 밤](notice-preview/weeknd-eye-night.jpg) |

### 일반 빌드 성능과 검증 범위

[확인] Apple M2의 Chrome에서 로컬 일반 빌드를 실행했다. 첫 3D 프레임 시간과 전체·좌석의 낮·밤 네 장면 FPS 범위를 기록했다. 휴대폰 크기는 390×844 에뮬레이션이다. [데스크톱 원자료](notice-preview/measurements.json) · [휴대폰 크기 원자료](notice-preview/measurements-mobile.json)

| 공연 | 데스크톱 첫 3D · FPS | 휴대폰 크기 첫 3D · FPS |
| --- | ---: | ---: |
| 요아소비 | 1.47초 · 60.0 FPS | 1.88초 · 59.0–60.0 FPS |
| 오아시스 | 3.23초 · 50.0–60.0 FPS | 1.45초 · 60.0 FPS |
| 위켄드 | 2.82초 · 49.3–60.0 FPS | 2.40초 · 55.4–60.0 FPS |

[확인] 첫 목록 화면의 첫 콘텐츠 표시는 데스크톱 0.39초, 휴대폰 크기 0.46초였다. `npm test` 60개 통과, `npm run build` 성공. 공연 화면 청크는 gzip 약 397kB이며 Vite의 크기 경고가 남는다. 캡처 도구에 `--check-preview`를 붙여 판매 원문의 연결, 인물 토글, 화면 중앙의 정확한 3배 투영과 가시율 유지도 검증했다.

[가설] 준비된 공연장과 투어는 공지 당일에 운영자 작업 4시간 이내로 첫 검수 구역을 열 수 있다. 다음 두 공연에서 공지 확인부터 공개까지 걸린 시간과 직접 작업 시간을 따로 잰다. 실제 좌석 사진과의 가림 일치율, 휴대폰 실기기 성능, 신규 공연장 제작 시간은 이번 검증에서 측정하지 않았다.

## 이전 비교 실험

[확인] 기준은 `main`의 `232478f`, 1차 실험 기록은 `b77d626`, Golden Line을 반영한 최종 구현은 `6eefbb7`이다. 세 공연의 전체 보기와 내 시야를 낮·밤으로 촬영했다. 세 빌드 모두 12개 장면의 카메라 위치와 회전이 일치한다.

![직전 실험과 최종 화면. 위는 요아소비 전체, 아래는 오아시스 1인칭](golden-line/comparison.jpg)

[확인] 위쪽은 밤의 8레인 트랙과 2층 외벽, 아래쪽은 앞사람의 셔츠 주름과 휴대폰 너머의 LED를 비교한 것이다. 각 쌍은 같은 화면 영역을 잘랐다. 원본은 아래 공연별 표에서 볼 수 있다. [오아시스 정보 패널을 접은 1인칭](golden-line/oasis-unobstructed-night.jpg)

## Golden Line에서 가져온 디자인 방향

[확인] 열차가 달리는 화면과 기관실 시점을 직접 열어 보았다. 기관실 옆 보일러의 이음매와 반사광은 가까이서 선명하고, 뒤쪽 들판·수목·산은 겹칠수록 채도와 대비가 낮아진다. 이 두 장면을 기준으로 공연장에서는 앞사람, 무대, 객석 뒤 배경의 재질과 빛을 다르게 설계했다. [레퍼런스](https://starknightt.github.io/golden-line/) · [제작자 기술 설명](https://github.com/StarKnightt/golden-line#how-it-works)

| 장면 | 적용한 변화 | 캡처에서 남은 차이 |
| --- | --- | --- |
| 내 앞의 사람 | [확인] 원본 UV를 따라 피부와 의복 텍스처를 입혔다. 근거리에서 셔츠 주름·데님·귀가 보인다. 체폭과 머리 방향에 차이를 두고 다섯 헤어스타일, 접힌 후드, 촬영 손의 손가락과 휴대폰 케이스를 조합했다. | [추정] 한 인물 원본에서 만든 체형과 얼굴이 반복된다. 휴대폰을 든 사람이 여럿 겹치면 팔꿈치와 손목 각도가 특히 비슷하다. |
| 객석에서 본 무대 | [확인] 요아소비는 리본, 오아시스는 산등성이, 위켄드는 노을 속 도시로 자체 LED 배경화를 만들었다. 측면 스크린과 휴대폰에 같은 배경화의 다른 부분이 보인다. 밤에는 광선이 트러스 안의 렌즈에서 시작해 퍼지고, 앞열에 공연별 색이 닿는다. | [추정] 실제 투어의 영상이나 조명 큐를 복원한 화면은 아니다. 빛안개는 렌즈 방향과 카메라에 맞춘 투명 면으로 표현했다. |
| 고양 전체 보기 | [확인] 양측 막 지붕 아래 외벽의 개구부, 수목과 순환 보행로, 원경의 건물·산 능선을 더했다. 먼 카메라의 깊이 정밀도를 조정해 8개 트랙 레인이 한 면에서 이어진다. 내 자리 가까이에서는 성형 등판의 손잡이와 지지대가 보인다. | [추정] 외벽 상세와 경기장 밖 도로·수목·건물·능선은 규모와 거리를 읽기 위한 배경이다. 실제 고양의 개별 건물과 조망을 대조한 지형 모델은 아니다. |
| 내 시야 조작 | [확인] 1인칭에서 **시야만 보기**를 누르면 패널이 접히고 같은 자리에서 화면이 넓어진다. **정보 보기** 또는 Esc로 복귀하고 H로 전환한다. 휴대폰 크기와 데스크톱에서 복귀 후 시야 수치가 같은지 검사했다. | [확인] 사진 위 추정값 안내는 시야 전용 화면에서도 읽을 수 있다. |

## 관객 모델과 가림 정확도

[확인] Microsoft Rocketbox의 `Female_Adult_01.fbx`를 Blender에서 서기·앉기와 직접 보기·좌우 촬영의 여섯 자세로 가공했다. 얼굴과 의복의 컬러 텍스처 두 개를 각각 512×512 JPEG로 축소해 근거리 메시가 공유한다. 최종 GLB는 **445,476바이트**이다. 원본은 저장소 밖에서 가공했고 배포본에 MIT 고지를 포함했다. [원본·라이선스와 재현 명령](../../assets/LICENSES.md)

[확인] 8m 안의 가까운 순서로 최대 1,500명을 상세히 그린다. 근거리 인당 삼각형은 자세·헤어·후드·기기에 따라 **2,228–2,976개**, 중거리는 24m 이내에서 **278–359개**다. 전체 보기와 원거리의 기본 관객은 몸과 머리를 합쳐 70개다. [실제 렌더링 메시별 삼각형 수](golden-line/mesh-triangles.json)

[확인] 배포 GLB의 24개 메시 전체에서 몸통과 머리의 모든 정점을 검사했다. 기립·착석 몸통은 엔진의 반지름 0.2m 안에 있고, 다섯 헤어스타일의 정수리는 모두 `Person.crown`에 닿는다. 목은 반지름 4.5cm, 손과 기기는 엔진의 `phonePose`를 기준으로 놓는다. 헤어의 일부 정점이 타원체를 넘는 현상을 이 검사에서 찾아 가공 단계에서 보정했다. [GLB 경계 테스트](../../../src/scene/audience.test.js) · [가공 스크립트](../../../scripts/experiments/bake-audience.py)

## 일반 빌드의 계산 시간과 아티스트 가시율

[확인] Node 22.20에서 키 160cm, 시드 20261201, 32샘플을 사용했다. 같은 공연을 한 번 예열하고 다섯 번 계산한 시간의 중앙값이다. 가시율 열은 P10 / P50 / P90 백분율이다.

| 공연 | main 계산 | 직전 실험 | 최종 계산 | main 가시율 | 최종 가시율 |
| --- | ---: | ---: | ---: | --- | --- |
| 요아소비 | 234ms | 221ms | 235ms | 10.8 / 25.7 / 41.1 | 14.8 / 28.9 / 37.2 |
| 오아시스 | 719ms | 382ms | 357ms | 3.1 / 7.6 / 13.6 | 2.8 / 6.4 / 15.4 |
| 위켄드 | 1,028ms | 558ms | 564ms | 5.8 / 11.4 / 15.6 | 4.3 / 9.8 / 17.6 |

[확인] 직전 실험과 최종 빌드에서 세 공연의 아티스트·무대 바닥·각 스크린 가시율이 모두 일치했다. 보통·최선·최악의 대표 장면 아홉 개도 전체 관객을 다시 만들어 지표를 재계산해 검증했다. main과의 차이는 1차 실험에서 추가한 목·장비·지붕 가림체, 좌석 좌표와 스탠딩 인원, 구조물 샘플링 시 난수 소비의 변화에서 생겼다. 계산 최적화만 적용한 커밋 `3864113`에서는 아티스트 P50이 세 공연 모두 main과 같았다. [기준](main/engine.json) · [직전 실험](experiment/engine.json) · [최종 실험](golden-line/engine.json)

## 고양종합운동장과 위켄드 그라운드

[확인] 고양시 공개 자료에는 육상 8레인과 관람석 41,311석이 기재돼 있다. 위성영상에서는 긴 트랙의 양쪽 직선 스탠드를 흰 막 지붕이 덮고 양 끝 곡선 스탠드는 열려 있다. 한쪽만 지붕이 있다는 기존 설명은 이 영상과 달랐다. [고양시 공공체육시설](https://www.goyang.go.kr/www/www03/www03_11/www03_11_7.jsp) · [위성영상](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/export?bbox=126.7413,37.67485,126.7451,37.67785&bboxSR=4326&imageSR=3857&size=640,640&format=jpg&f=image) · [경기장 사진](https://en.wikipedia.org/wiki/Goyang_Stadium)

[추정] 1열의 단·장반축은 62±1m와 104±4m, 서·동측 지붕 폭은 32±1m와 25±1m로 잡았다. 사진에 보이는 비율에 맞춘 모델이다. 정확한 구역 경계, 열 수, 지붕 높이, 공연별 장비 위치는 실측이 필요하다. [확인] 같은 타원식이 좌석과 계단을 만들며, 좌석 합은 **41,174석**으로 공개 수치보다 137석 적다. 지붕 막·마스트·전광판은 공연장 영구 가림체로 조합한다. 지붕 판정은 패널별 보수적 상자를 사용해 경계 근처의 일부 시선에서는 실제보다 가림을 크게 잡을 수 있다.

| 위켄드 배치 | 열린 좌석 | 스탠딩 면적 | 배치 인원 | 회당 54,000명 대비 부족 |
| --- | ---: | ---: | ---: | ---: |
| main | 31,933석 | 4,763m² | 21,159명 | 908명 |
| 타원형 객석만 적용, 기존 A–F 경계 | 32,653석 | 4,763m² | 20,680명 | 667명 |
| 타원형 객석과 북측 E·F 연장 | 32,653석 | 5,825m² | 21,347명 | 0명 |

[확인] 타원형 객석만으로는 부족분이 남았다. 후방 E·F의 깊이를 30m에서 48m로 늘리자 구역별 명목 밀도가 3.25–4.40명/m²가 되어 배치 상한 4.7명/m² 이내에서 목표 인원을 채웠다. 오아시스의 모델 인원은 좌석 32,653명과 스탠딩 22,347명이다. [추정] 위켄드의 E·F 개방 범위와 입장 형태는 실제 회차의 운영 자료로 확인할 부분이다.

## 기존 레퍼런스와 비교한 1차 실험

| 기준 | 캡처에서 확인한 변화 | 남은 차이 |
| --- | --- | --- |
| 비행기 좌석 예매 | [확인] 전체→구역→좌석 카드→1인칭 동선을 유지하고 첫 카메라의 높이와 거리를 조정했다. 밝은 모드에서는 좌석 열과 옷의 명도가 구분된다. | [추정] 좌석 하나로 접근하는 구간의 연출과 카드의 집중도는 레퍼런스보다 약하다. [영상](https://www.instagram.com/reels/Df9SNknHAYB/) |
| Ticketgenie 경기장 | [확인] 양측 지붕, 마스트, 층 사이 띠, 개별 의자와 붉은 트랙이 한 화면에 들어온다. 폐쇄 구역도 빈 의자를 그린다. | [추정] 출입구, 외벽 재질과 실제 구역 경계는 사진에서 보이는 특징을 더 단순하게 표현한다. [영상](https://www.instagram.com/reels/DgNGGvLxLig/) |
| The FUTURE of TICKETING | [확인] 남색 배경에서 스탠드·사람이 함께 보인다. 구역판 수를 줄이고 바탕을 넣었다. 무대별 LED 색, 트러스의 대각 가새, 라인어레이와 음향 콘솔이 보인다. | [추정] 벽면에 통합된 큰 구역 표지와 객석 통로 조명의 깊이감은 차이가 남는다. [영상](https://www.instagram.com/reels/DgPoXzHiAvL/) |
| 산타 그랑프리 | [확인] 시네마틱에서 순록의 볼 털, 코의 반사광, 털 목도리의 경계와 레터박스를 직접 확인했다. 실험에서는 머리결과 피부, 옷, 기기의 재질을 분리했다. | [추정] 앞사람이 화면을 크게 채우면 같은 체형과 얼굴이 반복된다. 천 주름과 피부의 부드러운 명암은 레퍼런스의 캐릭터 클로즈업에 못 미친다. [서비스](https://santa-grand-prix.vercel.app/) |
| 실제 고양 주경기장 | [확인] 위성영상의 양쪽 흰 지붕과 열린 곡선 관람석, 공개 사진의 마스트와 트랙을 대조했다. | [추정] 구조 부재와 전광판 치수, 동서남북 방위와 공연 무대의 대응은 현장 확인이 필요하다. [경기장 사진](https://en.wikipedia.org/wiki/Goyang_Stadium) |

[확인] 위 1차 표는 당시 사용자가 제공한 장면 설명과 설계 문서를 기준으로 작성했다. 12월 3일 직접 재생해 비교한 내용은 문서 첫 절에 기록했다.

## 최종 빌드의 첫 표시와 프레임 속도

[확인] Apple M2의 Chrome 158.0.8127.38, ANGLE Metal, 로컬 프로덕션 빌드에서 측정했다. 데스크톱은 1280×800, 휴대폰 에뮬레이션은 390×844와 기기 배율 2다. 각 칸은 공연 주소 진입 후 첫 3D 프레임까지 걸린 시간과 네 장면의 안정 구간 평균 FPS 범위다. 카메라 전환이 끝난 뒤 연속 60개 프레임 간격을 측정했다.

| 공연 | main 데스크톱 | 직전 실험 데스크톱 | 최종 데스크톱 | 최종 휴대폰 크기 |
| --- | ---: | ---: | ---: | ---: |
| 요아소비 | 0.85초 · 32.7–55.4 FPS | 1.11초 · 60.0 FPS | 1.24초 · 60.0 FPS | 1.22초 · 60.0 FPS |
| 오아시스 | 2.31초 · 31.3–51.4 FPS | 1.23초 · 60.0 FPS | 1.34초 · 60.0 FPS | 1.31초 · 60.0 FPS |
| 위켄드 | 1.86초 · 37.5–59.0 FPS | 1.41초 · 60.0 FPS | 1.49초 · 60.0 FPS | 1.52초 · 60.0 FPS |

[확인] 공연 목록의 첫 콘텐츠 표시는 main 데스크톱 292ms, 직전 실험 188ms, 최종 데스크톱 316ms, 최종 휴대폰 크기 316ms였다. 같은 프로필에서 공연을 차례로 열었으므로 두 번째 공연부터 공통 자원이 캐시될 수 있다. 실제 휴대폰 GPU와 이동통신망에서의 30 FPS·5초 목표는 미검증이다. [main 기록](main/measurements.json) · [직전 기록](experiment/measurements.json) · [최종 데스크톱](golden-line/measurements.json) · [최종 휴대폰 크기](golden-line/measurements-mobile.json)

## 같은 카메라에서 본 12쌍

[확인] 전체 카메라는 (161, 156, 256)에서 (0, 4, 46)을 본다. 1인칭은 요아소비 F21 5열 5번, 오아시스·위켄드는 스탠딩 A 중앙이다. 비교 전용 빌드는 선택 구역과 눈높이를 명목값에 고정한다. 이미지에 보이는 수치는 해당 조건부 계산값이며 위 성능·가시율 표는 일반 빌드의 결과다. [main 좌표·회전](main/cameras.json) · [직전](experiment/cameras.json) · [최종](golden-line/cameras.json)

### 요아소비

| 시점 · 조명 | main | Golden Line 반영 후 | 직전 실험 |
| --- | --- | --- | --- |
| 전체 · 낮 | ![요아소비 전체 낮 main](main/yoasobi-overview-day.jpg) | ![요아소비 전체 낮 최종](golden-line/yoasobi-overview-day.jpg) | [원본](experiment/yoasobi-overview-day.jpg) |
| 전체 · 밤 | ![요아소비 전체 밤 main](main/yoasobi-overview-night.jpg) | ![요아소비 전체 밤 최종](golden-line/yoasobi-overview-night.jpg) | [원본](experiment/yoasobi-overview-night.jpg) |
| 내 시야 · 낮 | ![요아소비 내 시야 낮 main](main/yoasobi-eye-day.jpg) | ![요아소비 내 시야 낮 최종](golden-line/yoasobi-eye-day.jpg) | [원본](experiment/yoasobi-eye-day.jpg) |
| 내 시야 · 밤 | ![요아소비 내 시야 밤 main](main/yoasobi-eye-night.jpg) | ![요아소비 내 시야 밤 최종](golden-line/yoasobi-eye-night.jpg) | [원본](experiment/yoasobi-eye-night.jpg) |

### 오아시스

| 시점 · 조명 | main | Golden Line 반영 후 | 직전 실험 |
| --- | --- | --- | --- |
| 전체 · 낮 | ![오아시스 전체 낮 main](main/oasis-overview-day.jpg) | ![오아시스 전체 낮 최종](golden-line/oasis-overview-day.jpg) | [원본](experiment/oasis-overview-day.jpg) |
| 전체 · 밤 | ![오아시스 전체 밤 main](main/oasis-overview-night.jpg) | ![오아시스 전체 밤 최종](golden-line/oasis-overview-night.jpg) | [원본](experiment/oasis-overview-night.jpg) |
| 내 시야 · 낮 | ![오아시스 내 시야 낮 main](main/oasis-eye-day.jpg) | ![오아시스 내 시야 낮 최종](golden-line/oasis-eye-day.jpg) | [원본](experiment/oasis-eye-day.jpg) |
| 내 시야 · 밤 | ![오아시스 내 시야 밤 main](main/oasis-eye-night.jpg) | ![오아시스 내 시야 밤 최종](golden-line/oasis-eye-night.jpg) | [원본](experiment/oasis-eye-night.jpg) |

### 위켄드

| 시점 · 조명 | main | Golden Line 반영 후 | 직전 실험 |
| --- | --- | --- | --- |
| 전체 · 낮 | ![위켄드 전체 낮 main](main/weeknd-overview-day.jpg) | ![위켄드 전체 낮 최종](golden-line/weeknd-overview-day.jpg) | [원본](experiment/weeknd-overview-day.jpg) |
| 전체 · 밤 | ![위켄드 전체 밤 main](main/weeknd-overview-night.jpg) | ![위켄드 전체 밤 최종](golden-line/weeknd-overview-night.jpg) | [원본](experiment/weeknd-overview-night.jpg) |
| 내 시야 · 낮 | ![위켄드 내 시야 낮 main](main/weeknd-eye-day.jpg) | ![위켄드 내 시야 낮 최종](golden-line/weeknd-eye-day.jpg) | [원본](experiment/weeknd-eye-day.jpg) |
| 내 시야 · 밤 | ![위켄드 내 시야 밤 main](main/weeknd-eye-night.jpg) | ![위켄드 내 시야 밤 최종](golden-line/weeknd-eye-night.jpg) | [원본](experiment/weeknd-eye-night.jpg) |

## 검증과 재현

[확인] `npm test`에서 테스트 53개가 통과했고 `npm run build`가 성공했다. 공연 화면 청크는 압축 전 약 1.30MB, gzip 약 395kB로 Vite의 500kB 경고가 남았다. 캡처 도구가 세 공연에서 브라우저 실행 오류와 셰이더 오류를 검사했다.

Node 22.20에서 실험 브랜치 루트를 기준으로 실행한다. `MAIN_DIR`은 기준 커밋을 별도로 풀어 놓은 디렉터리다. 두 소스 트리에는 잠금 파일에 맞는 의존성이 준비되어 있어야 한다. 캡처 도구는 로컬 Chrome을 사용하며, macOS 기본 위치 외에는 `CHROME_BIN`으로 경로를 지정한다.

```sh
npm test
npm run build
node --experimental-transform-types scripts/experiments/benchmark.mjs .
node scripts/experiments/build-fixed-camera.mjs "$MAIN_DIR" /tmp/seat-view-main-fixed
node scripts/experiments/build-fixed-camera.mjs . /tmp/seat-view-exp-fixed
node scripts/experiments/capture.mjs /tmp/seat-view-main-fixed /tmp/seat-view-main-images fixed
node scripts/experiments/capture.mjs /tmp/seat-view-exp-fixed /tmp/seat-view-exp-images fixed
node scripts/experiments/capture.mjs dist /tmp/seat-view-performance desktop
node scripts/experiments/capture.mjs dist /tmp/seat-view-performance mobile
```
