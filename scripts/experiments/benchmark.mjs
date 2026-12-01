// Node 22.20: node --experimental-transform-types scripts/experiments/benchmark.mjs <소스 루트>
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

registerHooks({
  resolve(specifier, context, next) {
    try {
      return next(specifier, context)
    } catch (error) {
      if (!specifier.startsWith('.') || error.code !== 'ERR_MODULE_NOT_FOUND') throw error
      return next(specifier + '.ts', context)
    }
  },
})
const root = pathToFileURL(resolve(process.argv[2] ?? '.') + '/')
const { allShows } = await import(new URL('src/data/catalog.ts', root))
const { allSeats, standingPoint, findSeat } = await import(new URL('src/engine/layout.ts', root))
const { computeView, crowdForSample, evaluate } = await import(new URL('src/engine/visibility.ts', root))
const rows = []
for (const show of allShows()) {
  const { config } = show
  const blocks = [...config.floorBlocks, ...show.sections]
  const seats = allSeats(blocks)
  const zone = config.standingZones[0]
  const seat = findSeat(seats, 'F21', 5, 5)
  const viewer = zone
    ? { floor: standingPoint(zone, .5), zoneId: zone.id, height: 1.6, seatHeight: 0, posture: 'stand' }
    : { floor: seat.pos, seat, height: 1.6, seatHeight: seat.seatHeight, posture: 'sit' }
  const crowd = { seats, blocks, standingZones: config.standingZones }
  const options = { samples: 32, seed: 20261201, scenario: { standingProbability: .03 } }
  const durations = []
  let result
  for (let run = 0; run < 6; run++) {
    const start = performance.now()
    result = computeView(config, crowd, viewer, options)
    if (run > 0) durations.push(performance.now() - start)
  }
  for (const rep of Object.values(result.representative)) {
    const draw = crowdForSample(config, crowd, viewer, result.seed, rep.k, options.scenario)
    assert.deepEqual(evaluate(draw.show, draw.eye, draw.people), rep.metrics)
  }
  rows.push({
    show: config.id,
    capacity: allSeats(show.venue.sections).length,
    headcount: show.headcount,
    density: Object.fromEntries(config.standingZones.map(z => [z.id, z.density])),
    samples: result.samples, seed: result.seed,
    artist: result.artist, stage: result.stage, screens: result.screens,
    sortedMs: durations.sort((a, b) => a - b),
  })
}
console.log(JSON.stringify(rows, null, 2))
