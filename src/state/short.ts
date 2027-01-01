// An explanation says one thing first, in a plain sentence of fewer than ten words. Everything else it has to say comes
// after that: one quiet line in a tooltip, or behind "More" where there is a lot of it.
export const most = 9

/** The words of a text as they stand between spaces. A lone dot or dash is none. */
export const wordsIn = (text: string) => text.split(/\s+/).filter(part => /[\p{L}\p{N}]/u.test(part)).length

// A help text may begin with what nothing at all stands for, "0 = never." That is no sentence about the setting, so it goes to the rest.
const parts = /^(?:(0 = [^.]+\.)\s+)?(.*?[.!?…])(?:\s+(.*))?$/s
export function split(text = ''): {main: string; rest: string} {
  const [, zero = '', main = text.trim(), rest = ''] = parts.exec(text.trim()) ?? []
  return {main, rest: [zero, rest].filter(Boolean).join(' ')}
}

/** As many names as fit into the first sentence, and how many more there are. */
export function listed(names: string[]) {
  let take = names.length
  const text = () => take === names.length ? names.join(', ') : take ? `${names.slice(0, take).join(', ')} and ${names.length - take} more` : names[0]
  while (take > 0 && wordsIn(text()) > most) take--
  return names.length ? text() : ''
}
