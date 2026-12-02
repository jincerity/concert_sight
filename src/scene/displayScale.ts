export interface DisplayScale {
  /** 자로 잰 3cm에 대응하는 CSS 픽셀 수 */
  rulerPixels: number
  distanceCm: number
}

export const defaultScale = (viewportWidth: number): DisplayScale => ({
  rulerPixels: Math.round(3 * 96 / 2.54),
  distanceCm: viewportWidth < 768 ? 35 : 60,
})

/** 가로 화각. 망원 모드에서는 중심에 있는 물체의 투영 길이를 실제 크기 모드의 3배로 한다. */
export function physicalFov(visiblePixels: number, scale: DisplayScale, zoom: number) {
  const widthCm = 3 * visiblePixels / scale.rulerPixels
  return 2 * Math.atan(widthCm / (2 * scale.distanceCm * zoom)) * 180 / Math.PI
}
