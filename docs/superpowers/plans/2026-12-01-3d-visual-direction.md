# 3D 화면 디자인 방향 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.
> 실행 방식: 사용자 지시("승인, 구현 시작")와 스프린트 규칙(AGENTS.md 13절)에 따라 이 세션에서 직접 구현한다.

**Goal:** 두 분위기(밝게/밤 공연), 의자·마네킹 관객(직접 보기 + 휴대폰 촬영), 전체→구역→좌석→내 시야 카메라 흐름을 갖춘 3D 화면.

**Architecture:** 장면 하나 + `theme` 프리셋. 휴대폰 자세는 엔진(`Person.phone`)에서 뽑고, 같은 값으로 가림 판정과 화면을 만든다. 카메라는 단계별 목표 자세를 감속 보간하는 컨트롤러 하나.

**Tech Stack:** React Three Fiber 9, drei 10, three 0.187, `@react-three/postprocessing`(밤 모드 빛 번짐, 사용자 승인).

**Spec:** `docs/superpowers/specs/2026-12-01-3d-visual-direction-design.md`

## Global Constraints

- 시각 자산은 판정 메쉬를 벗어나지 않는다: 몸통은 반지름 0.2m 안, 든 팔·휴대폰은 엔진과 같은 위치·굵기.
- 두 분위기에서 같은 좌석의 수치가 같다(조명만 바뀜).
- 스크린: 소용돌이·빠른 반복 무늬 금지, 색 변화 주기 10초 이상. 실존 아티스트 얼굴·로고·영상 금지.
- 응원봉 제거, `lightstickProbability` → `phoneProbability`(est 0.25 ± 0.15, [가설]).
- 휴대폰 화소 배율 최대 1.5, PC 2. 그림자 맵 없음.

## Review Focus

- 휴대폰을 든 사람의 손이 PeopleGrid 후보 범위(PERSON_PAD) 밖으로 나가 가림이 누락됨 → PERSON_PAD ≥ 손 수평 거리 + 반지름, 테스트로 고정(Task 1).
- 휴대폰 확률을 바꾸면 사람 키까지 바뀌어 비교가 흔들림 → 난수 소비 수를 자세와 무관하게 고정(Task 1).
- 밤/낮 전환 시 수치가 바뀜 → 테마는 계산 입력에 들어가지 않음(Task 2, 화면 확인).
- PC에서 무대가 패널에 가림 → 카메라 view offset(Task 4).
- 스탠드 좌석에서 의자와 사람이 어긋남 → 의자도 같은 blockDeltas로 배치(Task 3).

---

### Task 1: 엔진 — 휴대폰 든 관객

**Files:** Modify `src/engine/body.ts`, `src/engine/geometry.ts`, `src/engine/visibility.ts`, `src/engine/types.ts`, `data/shows/yoasobi-goyang-2027.ts`, `src/engine/engine.test.ts`

**Interfaces — Produces:**
- `BODY.phone = { armRadius: 0.045, radius: 0.04, height: 0.155, forward: 0.30, side: 0.15, raise: { v: 0.10, err: 0.15 } }`
- `Person.phone: { shoulder: Vec3; hand: Vec3 } | null`(`stick` 삭제)
- `phonePose(x, z, crown, facing: {x,z}, side: 1|-1, raise: number): { shoulder: Vec3; hand: Vec3 }`
- `segmentSegmentDistance(p0, p1, q0, q1): number`
- `CrowdScenario.phoneProbability?`, `ShowConfig.crowd.phoneProbability: Est`

- [ ] 테스트: 앞사람이 휴대폰을 들면 같은 자리 직접 보기보다 아티스트 가시율이 낮다 / 손이 시선 위에 있으면 가림 / `segmentSegmentDistance` 평행·교차 케이스 / 휴대폰 확률을 0↔1로 바꿔도 관객 정수리 높이 배열이 같다
- [ ] 실패 확인 → 구현 → 통과 → 커밋

### Task 2: 분위기 프리셋·조명·스크린·빛 번짐

**Files:** Create `src/scene/theme.ts`, `src/scene/Sky.tsx`; Modify `SeatViewScene.tsx`, `StageKit.tsx`, `Venue.tsx`; `package.json`

- `type ThemeId = 'day' | 'night'`, `THEMES[id]`: 배경 위·아래 색, 안개, 조명 세기·색, 의자 색 3종, 관객 색·윤곽광, 무대·가장자리·스크린 밝기, `bloom: boolean`, `beams: boolean`
- 스크린 셰이더: 느린 그라데이션(주기 ≥ 10초) + 공연 제목 캔버스 텍스처
- [ ] 빌드 통과, 두 분위기 화면 확인, 커밋

### Task 3: 의자·마네킹·구역 표지

**Files:** Create `src/scene/Chairs.tsx`, `src/scene/SectionLabels.tsx`; Rewrite `src/scene/Crowd.tsx`

- 의자: 좌판+등받이 합친 지오메트리 1개, 모든 좌석 인스턴스, `perturbSeat`+blockDeltas 위치, 격자는 블록 회전, 원호는 중심을 향함
- 마네킹: 머리(엔진 타원체), 캡슐 몸통(반지름 ≤ 0.2), 목, 내린 팔(몸통 안), 든 팔(엔진 팔 원기둥), 휴대폰 판 + 화면(밤 모드 발광). 앉은 사람은 좌면 위부터
- 윤곽광: MeshStandardMaterial `onBeforeCompile` 프레넬
- [ ] 빌드 통과, 화면 확인, 커밋

### Task 4: 카메라 흐름·패널

**Files:** Create `src/scene/CameraRig.tsx`(EyeCamera 대체); Modify `src/App.tsx`, `src/index.css`

- `type Stage = 'overview' | 'block' | 'seat' | 'eye'`; 단계별 목표 자세(위치·바라보는 점), 감속 보간 0.8–1.2초, eye 단계 도착 후 드래그로 고개 돌리기(기존 제한 유지), overview 자동 회전(드래그 시 멈춤)
- view offset: PC 패널 폭만큼 오른쪽, 휴대폰 아래 시트 높이만큼 위
- 좌석 카드(drei `Html`), 아래 결과 카드, 분위기 전환 버튼, 뒤로 버튼. 3D 의자 누르면 그 구역으로
- [ ] 테스트·빌드 통과, 화면 확인, 커밋 → main 반영·푸시
