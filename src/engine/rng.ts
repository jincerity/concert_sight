/** 시드 고정 난수(mulberry32). 같은 시드면 같은 결과가 나와 테스트와 공유 링크가 재현된다. */
export function createRng(seed: number) {
  let a = seed >>> 0
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  let spare: number | null = null
  const normal = (mean = 0, sd = 1) => {
    if (spare !== null) {
      const s = spare
      spare = null
      return mean + sd * s
    }
    let u = 0
    let v = 0
    while (u === 0) u = next()
    v = next()
    const r = Math.sqrt(-2 * Math.log(u))
    spare = r * Math.sin(2 * Math.PI * v)
    return mean + sd * r * Math.cos(2 * Math.PI * v)
  }
  /** 값 ± 오차 범위 안에서 균등 샘플 */
  const within = (v: number, err: number) => v + (next() * 2 - 1) * err
  const skip = (count: number) => { a = (a + Math.imul(0x6d2b79f5, count)) >>> 0 }
  const uniformCopy = () => createRng(a)
  return { uniformCopy, skip, next, normal, within }
}

export type Rng = ReturnType<typeof createRng>
