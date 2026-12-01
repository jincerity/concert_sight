// 신장 → 눈높이 변환 (기획 7-2(1)). 모든 값은 m.

export const BODY = {
  /** 앉은키 / 신장 비율 기본값 [추정, 범위 0.52–0.55] */
  sitRatio: 0.535,
  /** 정수리 → 눈 [추정, 10.5–12.5cm] */
  crownToEye: 0.115,
  /** 등받이에 기대 앉은 자세 보정 [추정, 0–5cm] */
  slouch: 0.03,
  /** 신발 높이 기본 */
  shoe: 0.02,
  /** 머리 타원체 반지름(폭·깊이·높이의 절반) [추정] */
  head: { rx: 0.08, rz: 0.1, ry: 0.115 },
  /** 몸통 원기둥 반지름(어깨폭 약 0.42m의 절반) [추정] */
  torsoRadius: 0.2,
  /** 어깨와 머리 사이의 목을 잇는 원기둥 반지름(m) [추정] */
  neckRadius: 0.045,
  /** 정수리 → 어깨 */
  crownToShoulder: 0.27,
  /**
   * 휴대폰으로 찍는 자세(설계 2026-12-01 5-2절). 팔 = 어깨→손 원기둥, 휴대폰 = 손 위치의 세로 원기둥 근사 [추정]
   * 손: 몸 앞(무대 쪽) forward m, 옆 side m, 정수리 + raise m [가설 0.10 ± 0.15]
   */
  phone: { armRadius: 0.045, radius: 0.04, height: 0.155, forward: 0.3, side: 0.15, shoulderSide: 0.17, raise: { v: 0.1, err: 0.15 } },
}

export type Posture = 'sit' | 'stand'

export interface BodyInput {
  /** 신장(m) */
  height: number
  /** 앉은키를 직접 입력한 경우(m) */
  sittingHeight?: number
  posture: Posture
  /** 바닥 높이 */
  floorY: number
  /** 좌면 높이(착석 시) */
  seatHeight: number
  shoe?: number
  slouch?: number
  sitRatio?: number
  crownToEye?: number
}

/** 정수리 높이(바닥 기준 월드 Y) */
export function crownY(b: BodyInput): number {
  if (b.posture === 'stand') return b.floorY + b.height + (b.shoe ?? BODY.shoe)
  const sitting = b.sittingHeight ?? b.height * (b.sitRatio ?? BODY.sitRatio)
  return b.floorY + b.seatHeight + sitting - (b.slouch ?? BODY.slouch)
}

/** 눈높이(월드 Y) */
export function eyeY(b: BodyInput): number {
  return crownY(b) - (b.crownToEye ?? BODY.crownToEye)
}

/** 한국 성인 신장 분포(사이즈코리아 8차 평균: 남 172.5cm, 여 159.6cm) [확인], 표준편차 약 5.8cm [추정] */
export const HEIGHT_DIST = {
  male: { mean: 1.725, sd: 0.058 },
  female: { mean: 1.596, sd: 0.055 },
}
