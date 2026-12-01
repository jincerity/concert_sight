# 고양 공연장 3D 품질 비교 실험

기준은 `main`의 `232478f`, 실험은 `exp/codex-3d-quality`의 `3943b78`이다. 2026년 12월 1–2일에 측정했다.

[확인] 1인칭에서는 앞사람의 옷깃·머리카락·휴대폰을 쥔 손이 구분되고, 밤 전체 보기에서는 관객 뒤쪽까지 객석의 층과 트랙이 보인다. 세 공연의 전체·1인칭, 낮·밤을 같은 카메라에서 비교했다. [추정] 가장 큰 차이가 남은 부분은 가까운 관객이 겹칠 때 반복되는 체형과 소매 실루엣이다.

## 관객과 시야 계산

- [확인] 승인된 Microsoft Rocketbox 원본 한 개를 Blender로 가공했다. 서기·앉기마다 직접 보기, 왼손 촬영, 오른손 촬영을 만들어 여섯 가지 자세로 배치했다. 같은 몸체에서 헤어 세 가지와 의상 팔레트를 조합한다. 배포 GLB는 247,088바이트다. [자산 출처와 MIT 고지](../../assets/LICENSES.md)
- [확인] 근거리는 선택한 위치에서 8m 안의 가까운 순서로 최대 1,500명이다. 몸·머리·손과 휴대폰까지 합쳐 인당 2,399–2,930개 삼각형이다. 중거리는 24m 안에서 278–359개, 원거리와 전체 보기는 단순한 몸·머리 메시를 인스턴싱한다.
- [확인] 머리는 단위 구 안에서 회전한 뒤 월드 축의 머리 타원체에 맞추므로 고개 방향이 달라도 정수리가 `Person.crown`에 놓인다. 몸통은 반지름 0.2m 안에서 어깨까지 늘인다. 촬영한 손과 기기는 엔진의 `phonePose`를 사용한다. 어깨와 머리 사이를 연결하는 반지름 4.5cm의 목은 엔진 가림체에 추가했다. 목을 통과하는 광선과 옆을 지나는 광선을 테스트했다.
- [확인] 스탠딩 위치를 임시 객체 배열에 전부 담던 경로를 순회 방식으로 바꿨다. 시야 밖에서는 사람 객체와 휴대폰 자세 생성을 생략하면서 난수 순서를 보존한다. 공간 격자는 샘플마다 한 번 만들고 광선이 첫 가림체를 만나면 중단한다. 세 공연의 보통·최선·최악을 전체 관객으로 다시 재생한 아홉 장면에서 지표가 모두 일치했다.

### 일반 빌드의 계산 시간과 아티스트 가시율

[확인] Node 22.20, 키 160cm, 시드 20261201, 32샘플이다. 공연마다 한 번 예열한 뒤 5회 측정한 중앙값이다. 가시율 열은 백분율 P10 / P50 / P90 순서다.

| 공연 | main → 실험 | 시간 감소 | main 가시율(%) | 실험 가시율(%) |
| --- | ---: | ---: | ---: | ---: |
| 요아소비 | 234 → 221 ms | 6% | 10.8 / 25.7 / 41.1 | 14.8 / 28.9 / 37.2 |
| 오아시스 | 719 → 382 ms | 47% | 3.1 / 7.6 / 13.6 | 2.8 / 6.4 / 15.4 |
| 위켄드 | 1,028 → 558 ms | 46% | 5.8 / 11.4 / 15.6 | 4.3 / 9.8 / 17.6 |

[확인] 최적화만 적용한 중간 커밋 `3864113`에서는 세 공연의 아티스트 P50이 기준과 같았다. 최종 커밋에서는 목과 장비·지붕 가림체, 좌석 좌표, 스탠딩 인원이 바뀌었다. 구조물을 샘플링할 때 소비하는 난수 수도 달라져 같은 시드에서도 개별 관객이 달라진다. 변화량에는 이 효과가 함께 들어 있다. [main 측정값](main/engine.json) · [실험 측정값](experiment/engine.json) · [계산 재현 스크립트](../../../scripts/experiments/benchmark.mjs)

## 고양종합운동장과 위켄드 그라운드

[확인] 고양시 공개 자료에는 육상 8레인과 관람석 41,311석이 기재돼 있다. 위성영상에서는 긴 트랙의 양쪽 직선 스탠드를 흰 막 지붕이 덮고 양 끝 곡선 스탠드는 열려 있다. 한쪽만 지붕이 있다는 기존 설명은 이 영상과 달랐다. [고양시 공공체육시설](https://www.goyang.go.kr/www/www03/www03_11/www03_11_7.jsp) · [위성영상](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/export?bbox=126.7413,37.67485,126.7451,37.67785&bboxSR=4326&imageSR=3857&size=640,640&format=jpg&f=image) · [경기장 사진](https://en.wikipedia.org/wiki/Goyang_Stadium)

[추정] 1열의 단·장반축은 62±1m와 104±4m, 서·동측 지붕 폭은 32±1m와 25±1m로 잡았다. 사진에 보이는 비율에 맞춘 모델이다. 정확한 구역 경계, 열 수, 지붕 높이, 공연별 장비 위치는 실측이 필요하다. [확인] 같은 타원식이 좌석과 계단을 만들며, 좌석 합은 **41,174석**으로 공개 수치보다 137석 적다. 지붕 막·마스트·전광판은 공연장 영구 가림체로 조합한다. 지붕 판정은 패널별 보수적 상자를 사용해 경계 근처의 일부 시선에서는 실제보다 가림을 크게 잡을 수 있다.

| 위켄드 배치 | 열린 좌석 | 스탠딩 면적 | 배치 인원 | 회당 54,000명 대비 부족 |
| --- | ---: | ---: | ---: | ---: |
| main | 31,933석 | 4,763m² | 21,159명 | 908명 |
| 타원형 객석만 적용, 기존 A–F 경계 | 32,653석 | 4,763m² | 20,680명 | 667명 |
| 타원형 객석과 북측 E·F 연장 | 32,653석 | 5,825m² | 21,347명 | 0명 |

[확인] 타원형 객석만으로는 부족분이 남았다. 후방 E·F의 깊이를 30m에서 48m로 늘리자 구역별 명목 밀도가 3.25–4.40명/m²가 되어 배치 상한 4.7명/m² 이내에서 목표 인원을 채웠다. 오아시스의 모델 인원은 좌석 32,653명과 스탠딩 22,347명이다. [추정] 위켄드의 E·F 개방 범위와 입장 형태는 실제 회차의 운영 자료로 확인할 부분이다.

## 레퍼런스별 화면 차이

| 기준 | 캡처에서 확인한 변화 | 남은 차이 |
| --- | --- | --- |
| 비행기 좌석 예매 | [확인] 전체→구역→좌석 카드→1인칭 동선을 유지하고 첫 카메라의 높이와 거리를 조정했다. 밝은 모드에서는 좌석 열과 옷의 명도가 구분된다. | [추정] 좌석 하나로 접근하는 구간의 연출과 카드의 집중도는 레퍼런스보다 약하다. [영상](https://www.instagram.com/reels/Df9SNknHAYB/) |
| Ticketgenie 경기장 | [확인] 양측 지붕, 마스트, 층 사이 띠, 개별 의자와 붉은 트랙이 한 화면에 들어온다. 폐쇄 구역도 빈 의자를 그린다. | [추정] 출입구, 외벽 재질과 실제 구역 경계는 사진에서 보이는 특징을 더 단순하게 표현한다. [영상](https://www.instagram.com/reels/DgNGGvLxLig/) |
| The FUTURE of TICKETING | [확인] 남색 배경에서 스탠드·사람이 함께 보인다. 구역판 수를 줄이고 바탕을 넣었다. 무대별 LED 색, 트러스의 대각 가새, 라인어레이와 음향 콘솔이 보인다. | [추정] 벽면에 통합된 큰 구역 표지와 객석 통로 조명의 깊이감은 차이가 남는다. [영상](https://www.instagram.com/reels/DgPoXzHiAvL/) |
| 산타 그랑프리 | [확인] 시네마틱에서 순록의 볼 털, 코의 반사광, 털 목도리의 경계와 레터박스를 직접 확인했다. 실험에서는 머리결과 피부, 옷, 기기의 재질을 분리했다. | [추정] 앞사람이 화면을 크게 채우면 같은 체형과 얼굴이 반복된다. 천 주름과 피부의 부드러운 명암은 레퍼런스의 캐릭터 클로즈업에 못 미친다. [서비스](https://santa-grand-prix.vercel.app/) |
| 실제 고양 주경기장 | [확인] 위성영상의 양쪽 흰 지붕과 열린 곡선 관람석, 공개 사진의 마스트와 트랙을 대조했다. | [추정] 구조 부재와 전광판 치수, 동서남북 방위와 공연 무대의 대응은 현장 확인이 필요하다. [경기장 사진](https://en.wikipedia.org/wiki/Goyang_Stadium) |

[확인] 인스타그램 세 영상의 전체 재생은 확인하지 못했다. 해당 세 행의 레퍼런스 기준은 사용자가 제공한 장면 설명과 저장소 설계 문서를 사용했다.

## 첫 표시와 프레임 시간

[확인] Apple M2, Chrome 158.0.8127.38, ANGLE Metal, 로컬 프로덕션 빌드에서 측정했다. 데스크톱은 1280×800, 휴대폰 크기는 390×844와 기기 배율 2를 사용했다. 공연 목록의 첫 콘텐츠 표시는 main 데스크톱 292ms, 실험 데스크톱 188ms, 실험 휴대폰 크기 144ms였다.

| 공연 | main 데스크톱 | 실험 데스크톱 | 실험 휴대폰 크기 |
| --- | ---: | ---: | ---: |
| 요아소비 | 0.85초 · 32.7–55.4 | 1.11초 · 60.0–60.0 | 1.10초 · 60.0–60.0 |
| 오아시스 | 2.31초 · 31.3–51.4 | 1.23초 · 60.0–60.0 | 1.22초 · 60.0–60.0 |
| 위켄드 | 1.86초 · 37.5–59.0 | 1.41초 · 60.0–60.0 | 1.44초 · 60.0–60.0 |

각 칸은 공연 주소 진입부터 첫 3D 렌더 직후의 브라우저 프레임까지 걸린 시간과, 네 장면에서 측정한 평균 FPS의 최솟값–최댓값이다. 카메라 전환과 조명 변경이 끝난 뒤 연속 60개 프레임 간격으로 계산했다. 전용 프로필에서 공연을 차례로 열었으므로 두 번째 공연부터 공유 자원이 캐시될 수 있다. 첫 표시 목표 5초와 휴대폰 30fps의 실제 기기·모바일 네트워크 검증은 남아 있다. Vite는 공연 화면 청크가 압축 전 500kB를 넘는다는 경고를 출력했다. [main 기록](main/measurements.json) · [실험 데스크톱](experiment/measurements.json) · [실험 휴대폰 크기](experiment/measurements-mobile.json)

## 같은 카메라에서 본 12쌍

[확인] 전체 카메라는 무대 좌표 (161, 156, 256)에서 (0, 4, 46)을 본다. 1인칭은 요아소비 F21 5열 5번, 오아시스·위켄드 스탠딩 A 중앙이다. 비교 전용 빌드에서 선택 구역과 관찰자의 눈높이를 명목값으로 고정해 12쌍 모두 위치와 회전이 일치한다. 따라서 아래 이미지 속 숫자는 고정된 자리에서의 조건부 결과다. 위 계산·성능 표는 기본 오차 분포를 사용하는 일반 빌드로 측정했다. [main 카메라 기록](main/cameras.json) · [실험 카메라 기록](experiment/cameras.json)

### 요아소비

| 시점 · 조명 | main | 실험 |
| --- | --- | --- |
| 전체 · 낮 | ![요아소비 전체 낮 기준](main/yoasobi-overview-day.jpg) | ![요아소비 전체 낮 실험](experiment/yoasobi-overview-day.jpg) |
| 전체 · 밤 | ![요아소비 전체 밤 기준](main/yoasobi-overview-night.jpg) | ![요아소비 전체 밤 실험](experiment/yoasobi-overview-night.jpg) |
| 내 시야 · 낮 | ![요아소비 내 시야 낮 기준](main/yoasobi-eye-day.jpg) | ![요아소비 내 시야 낮 실험](experiment/yoasobi-eye-day.jpg) |
| 내 시야 · 밤 | ![요아소비 내 시야 밤 기준](main/yoasobi-eye-night.jpg) | ![요아소비 내 시야 밤 실험](experiment/yoasobi-eye-night.jpg) |

### 오아시스

| 시점 · 조명 | main | 실험 |
| --- | --- | --- |
| 전체 · 낮 | ![오아시스 전체 낮 기준](main/oasis-overview-day.jpg) | ![오아시스 전체 낮 실험](experiment/oasis-overview-day.jpg) |
| 전체 · 밤 | ![오아시스 전체 밤 기준](main/oasis-overview-night.jpg) | ![오아시스 전체 밤 실험](experiment/oasis-overview-night.jpg) |
| 내 시야 · 낮 | ![오아시스 내 시야 낮 기준](main/oasis-eye-day.jpg) | ![오아시스 내 시야 낮 실험](experiment/oasis-eye-day.jpg) |
| 내 시야 · 밤 | ![오아시스 내 시야 밤 기준](main/oasis-eye-night.jpg) | ![오아시스 내 시야 밤 실험](experiment/oasis-eye-night.jpg) |

### 위켄드

| 시점 · 조명 | main | 실험 |
| --- | --- | --- |
| 전체 · 낮 | ![위켄드 전체 낮 기준](main/weeknd-overview-day.jpg) | ![위켄드 전체 낮 실험](experiment/weeknd-overview-day.jpg) |
| 전체 · 밤 | ![위켄드 전체 밤 기준](main/weeknd-overview-night.jpg) | ![위켄드 전체 밤 실험](experiment/weeknd-overview-night.jpg) |
| 내 시야 · 낮 | ![위켄드 내 시야 낮 기준](main/weeknd-eye-day.jpg) | ![위켄드 내 시야 낮 실험](experiment/weeknd-eye-day.jpg) |
| 내 시야 · 밤 | ![위켄드 내 시야 밤 기준](main/weeknd-eye-night.jpg) | ![위켄드 내 시야 밤 실험](experiment/weeknd-eye-night.jpg) |

## 검증과 재현

[확인] `npm test`에서 52개 테스트가 통과했고 `npm run build`가 성공했다. 가공 GLB의 20개 메시에서 몸통 반경, 머리 단위 구의 경계와 정수리 높이를 검사했다. 시야 계산 재현에는 기립·착석의 원래 눈높이 테스트와 목·스탠딩 난수·지붕 이음매 회귀 테스트가 포함된다.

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
