// Where a value lies on its slider. Most sliders are even: half the way is half the range.
// Some ranges are so wide that all usual values would share the first few pixels, for
// example 3 to 400 mm of hair per turn with 6.3 mm for 4C. Their sliders start slowly:
// the usual value lies at 30 % of the way, and every step on from there is a larger one.

const usualAt = .3, crowded = .12, solved = new Map()

// The bend of a slider in the unit of its setting: small means strongly bent, 0 means even.
// value = min + c (e^(a way) - 1) with a = ln(1 + (max - min) / c), so both ends are exact.
// `middle` is there when the value to start with is not a usual one, such as a single hair.
export function bendOf({min, max, value: first = min, middle: value = first}) {
  const reach = max - min, usual = (value - min) / reach
  if (!(usual > 0 && usual < crowded)) return 0
  const name = min + ' ' + max + ' ' + value
  if (!solved.has(name)) {
    let low = reach * 1e-9, high = reach
    for (let i = 0; i < 60; i++) { // not a limit: halves the range until nothing changes any more
      const c = Math.sqrt(low * high)
      if (c * (Math.exp(usualAt * Math.log1p(reach / c)) - 1) > value - min) high = c; else low = c
    }
    solved.set(name, Math.sqrt(low * high))
  }
  return solved.get(name)
}
// From a value to its place on the way from 0 to 1.
export function placeOf(item, value) {
  const c = bendOf(item), reach = item.max - item.min, v = Math.min(1, Math.max(0, (value - item.min) / reach))
  return c ? Math.log1p(v * reach / c) / Math.log1p(reach / c) : v
}
// From a place on the way to its value, not rounded to a step.
export function valueAt(item, place) {
  const c = bendOf(item), reach = item.max - item.min, s = Math.min(1, Math.max(0, place))
  return s === 1 ? item.max : item.min + (c ? c * Math.expm1(s * Math.log1p(reach / c)) : s * reach)
}
