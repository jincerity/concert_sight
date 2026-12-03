// 화면 분위기 프리셋(설계 2026-12-01 4절). 기하는 바꾸지 않고 조명·색·효과만 바꾼다.

export type ThemeId = 'day' | 'night'

export interface Theme {
  id: ThemeId
  label: string
  sky: { top: string; bottom: string }
  fog: { color: string; near: number; far: number }
  exposure: number
  hemi: { sky: string; ground: string; intensity: number }
  sun: { color: string; intensity: number; position: [number, number, number] }
  /** 무대 쪽에서 객석으로 오는 빛(밤: 관객 윤곽을 살림) */
  stageWash: { color: string; intensity: number }
  ground: string
  track: string
  stand: string
  /** 의자 색: 플로어 / 1층 / 2층 */
  chair: { floor: string; lower: string; upper: string }
  /** clothes: 옷 색 팔레트(공연 관객처럼 검정·흰색·데님 위주), clothesDim: 분위기별 밝기 배율 */
  person: { base: string; spread: number; rim: string; rimStrength: number; hair: string[]; clothes: string[]; clothesDim: number }
  phoneScreen: { color: string; glow: number }
  stage: { body: string; edge: string; edgeGlow: number }
  structure: string
  screen: { a: string; b: string; brightness: number; frame: string }
  sectionLabel: { color: string; opacity: number }
  bloom: boolean
  beams: boolean
}

/** 공연 관객 옷 색(검정·회색·흰색·데님이 많고 원색은 적게) */
const CLOTHES = ['#23262d', '#2c2f36', '#e8e5de', '#f2f0ea', '#4b6a93', '#3b4f6e', '#8c8f94', '#6e7178', '#b04a3a', '#3e5b45', '#d6c2a3', '#151619', '#9c6b4e', '#c9c4ba']

export const THEMES: Record<ThemeId, Theme> = {
  day: {
    id: 'day',
    label: '밝게',
    sky: { top: '#70a5c3', bottom: '#f2dbbc' },
    fog: { color: '#ceccbb', near: 365, far: 940 },
    exposure: 1.0,
    hemi: { sky: '#d7e8fa', ground: '#958677', intensity: .88 },
    sun: { color: '#ffdfaf', intensity: 2.85, position: [-98, 76, -57] },
    stageWash: { color: '#ffffff', intensity: 0 },
    ground: '#d9d6cf',
    track: '#ba664f',
    stand: '#e4e1db',
    chair: { floor: '#739fb7', lower: '#6896aa', upper: '#c4a074' },
    // 뒤에서 보면 머리카락이 보이므로 머리는 어두운 머리색으로 칠한다(민머리 마네킹 느낌을 줄임)
    person: { base: '#c8c3bb', spread: 0.12, rim: '#ffffff', rimStrength: 0.15, hair: ['#3a322d', '#2a2522', '#54443a', '#46392f', '#6a5545'], clothes: CLOTHES, clothesDim: 1 },
    phoneScreen: { color: '#f4f7ff', glow: 1 },
    stage: { body: '#4a4f5a', edge: '#ffffff', edgeGlow: 1 },
    structure: '#9aa0aa',
    screen: { a: '#9fc3ff', b: '#ffd2e6', brightness: 0.95, frame: '#3a3e47' },
    sectionLabel: { color: '#33405a', opacity: 0.85 },
    bloom: false,
    beams: false,
  },
  night: {
    id: 'night',
    label: '밤 공연',
    sky: { top: '#0b1731', bottom: '#5e7087' },
    fog: { color: '#243449', near: 270, far: 830 },
    exposure: 1.05,
    hemi: { sky: '#a3b9db', ground: '#273347', intensity: .66 },
    sun: { color: '#accbef', intensity: .88, position: [-78, 68, 44] },
    stageWash: { color: '#a8c6ff', intensity: 2.2 },
    ground: '#697381',
    track: '#754c49',
    stand: '#66748b',
    chair: { floor: '#415c7b', lower: '#537487', upper: '#867e70' },
    person: { base: '#1f2638', spread: 0.08, rim: '#9fc2ff', rimStrength: 0.5, hair: ['#0d0f15', '#12141c', '#181a22', '#0f1118', '#1a1c24'], clothes: CLOTHES, clothesDim: 0.42 },
    phoneScreen: { color: '#ffffff', glow: .95 },
    stage: { body: '#07080c', edge: '#9fd3ff', edgeGlow: 3 },
    structure: '#1a1e29',
    screen: { a: '#2b5cff', b: '#ff6fcf', brightness: 1.6, frame: '#293647' },
    sectionLabel: { color: '#cfe0ff', opacity: 0.7 },
    bloom: true,
    beams: true,
  },
}
