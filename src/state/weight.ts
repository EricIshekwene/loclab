// A pull reads as the weight that would pull as hard. Newtons mean little to most people, so they stand behind it.
export function grams(newtons: number) {
  const g = 101.97 * newtons
  return g < .05 ? '0 g' : g < 9.95 ? g.toFixed(1) + ' g' : g < 999.5 ? Math.round(g) + ' g' : (g / 1000).toFixed(2) + ' kg'
}
export const force = (newtons: number) => `${grams(newtons)} · ${newtons.toFixed(newtons < .0995 ? 3 : 2)} N`
