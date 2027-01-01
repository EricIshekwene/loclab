// Brings a line of a card into view and moves nothing but that card. The browser's own
// `scrollIntoView` moves everything around the line too, up to the whole page.
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches

// `where`: 'middle' puts it in the middle of the card at once, 'whole' moves only as far as it takes to see all of it.
export function reveal(line: Element | null | undefined, where: 'middle' | 'whole' = 'whole') {
  const card = line?.closest('.scroller')
  if (!line || !card) return
  const own = line.getBoundingClientRect(), room = card.getBoundingClientRect(), top = own.top - room.top, below = own.bottom - room.bottom
  // The lowest 28 pixels of a card fade away.
  const by = where === 'middle' ? top - (room.height - own.height) / 2 : top < 4 || own.height > room.height - 32 ? top - 4 : below > -28 ? below + 28 : 0
  if (Math.abs(by) > 1) card.scrollBy({top: by, behavior: where === 'middle' || still() ? 'auto' : 'smooth'})
}
