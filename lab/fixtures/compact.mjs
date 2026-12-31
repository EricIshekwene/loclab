// Shrinks a saved state of the simulator to what a comparison needs: every
// setting and reading, each guide to a millionth of a mm and a sample of the
// carried hair paths. Used to record the build from before the interface was
// split off, and to check that today's module still gives the same results.
const round = n => typeof n === 'number' && Number.isFinite(n) ? Math.round(n * 1e6) / 1e6 + 0 : n
const tidy = value => Array.isArray(value) ? value.map(tidy)
  : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined).map(([k, v]) => [k, tidy(v)]))
    : round(value)

function feedSample(feed) {
  if (!feed) return undefined
  const bytes = Uint8Array.from(atob(feed.xyz), c => c.charCodeAt(0)), path = new Float32Array(bytes.buffer), out = []
  for (let i = 0; i < path.length; i += 4999) out.push(Math.round(path[i] * 1e3) / 1e3)
  return {from: feed.from, day: feed.day, length: path.length, sample: out}
}

export function compact({snapshot, study, crossings}, keepEvery = 1) {
  const {strands, background, camera, archive, crossing, released, ...rest} = snapshot
  const {residuals, ...stats} = rest.feedStats ?? {}
  const guide = h => ({
    id: h.id, L: h.L, r: h.r, line: h.line.flat(), radii: h.radii, traits: h.traits, history: h.history, links: h.links,
    speed: h.velocity ? h.velocity.reduce((a, b) => a + b * b, 0) ** .5 : undefined, feed: feedSample(h.feed),
  })
  return tidy({
    ...rest, feedStats: rest.feedStats ? {...stats, passes: residuals?.length} : undefined,
    released: released.map(({state, ...r}) => ({...r, line: state.line.flat(), lengths: state.lengths})),
    archive: archive.length, crossing: crossing && {...crossing, line: crossing.line.flat()},
    strands: strands.filter((_, i) => i % keepEvery === 0).map(guide), count: [strands.length, background.length],
    study: study && {scope: study.scope, block: study.block, round: study.round, opened: study.opened, cases: study.cases.map(c => [c.split, c.settings.seed, c.settings.productionKey, c.settings.diameter])},
    crossings: crossings && crossings.map(c => [c.id, c.toward, c.mm, c.firstSample]),
  })
}

// The largest gap between two numbers in matching places, or a difference in shape.
export function gap(a, b, path = '') {
  if (typeof a === 'number' && typeof b === 'number') return {size: Math.abs(a - b), path}
  if (a === b || a == null && b == null) return {size: 0, path}
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return {size: Infinity, path: path + ' ' + a + ' / ' + b}
  let worst = {size: 0, path}
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const next = gap(a[key], b[key], path + '.' + key)
    if (next.size > worst.size) worst = next
  }
  return worst
}
