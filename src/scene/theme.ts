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
  person: { base: string; spread: number; rim: string; rimStrength: number; hair: string[] }
  phoneScreen: { color: string; glow: number }
  stage: { body: string; edge: string; edgeGlow: number }
  structure: string
  screen: { a: string; b: string; brightness: number; frame: string }
  sectionLabel: { color: string; opacity: number }
  bloom: boolean
  beams: boolean
}

export const THEMES: Record<ThemeId, Theme> = {
  day: {
    id: 'day',
    label: '밝게',
    sky: { top: '#cfe0f2', bottom: '#f4f1ea' },
    fog: { color: '#eef0f2', near: 120, far: 420 },
    exposure: 1.0,
    hemi: { sky: '#ffffff', ground: '#cbbfae', intensity: 1.6 },
    sun: { color: '#fff4e2', intensity: 1.8, position: [60, 120, 90] },
    stageWash: { color: '#ffffff', intensity: 0 },
    ground: '#d9d6cf',
    track: '#c99c84',
    stand: '#e4e1db',
    chair: { floor: '#8fb7e0', lower: '#c9ced6', upper: '#e2d2b4' },
    // 뒤에서 보면 머리카락이 보이므로 머리는 어두운 머리색으로 칠한다(민머리 마네킹 느낌을 줄임)
    person: { base: '#c8c3bb', spread: 0.12, rim: '#ffffff', rimStrength: 0.15, hair: ['#3a322d', '#2a2522', '#54443a', '#46392f', '#6a5545'] },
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
    sky: { top: '#03050c', bottom: '#0c1430' },
    fog: { color: '#070a16', near: 60, far: 260 },
    exposure: 1.05,
    hemi: { sky: '#3a4a7a', ground: '#05060a', intensity: 0.45 },
    sun: { color: '#8aa4ff', intensity: 0.25, position: [-40, 80, 120] },
    stageWash: { color: '#a8c6ff', intensity: 2.2 },
    ground: '#10131c',
    track: '#1b1418',
    stand: '#141824',
    chair: { floor: '#24405f', lower: '#262b38', upper: '#3a3326' },
    person: { base: '#1f2638', spread: 0.08, rim: '#9fc2ff', rimStrength: 0.5, hair: ['#0d0f15', '#12141c', '#181a22', '#0f1118', '#1a1c24'] },
    phoneScreen: { color: '#ffffff', glow: 3 },
    stage: { body: '#07080c', edge: '#9fd3ff', edgeGlow: 3 },
    structure: '#1a1e29',
    screen: { a: '#2b5cff', b: '#ff6fcf', brightness: 1.6, frame: '#05060a' },
    sectionLabel: { color: '#cfe0ff', opacity: 0.7 },
    bloom: true,
    beams: true,
  },
}
