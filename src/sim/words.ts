// What to say when something goes wrong. The messages that are meant for people
// are sentences with a full stop. Anything else comes from the browser or is a
// note for programmers: it goes to the console, and people read a plain sentence.
export const unclear = 'That did not work. Something went wrong inside LocLab.'
const foreign = (error: unknown) => typeof DOMException !== 'undefined' && error instanceof DOMException

export function wordsFor(error: unknown, otherwise = unclear) {
  const said = error instanceof Error ? error.message : String(error)
  if (!foreign(error) && /^\p{Lu}.*[.!?]$/su.test(said)) return said
  console.error(error)
  return otherwise
}
