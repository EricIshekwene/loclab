// A short name for the exact input of one loc section. Two sections with the
// same name have the same hairs, so finished geometry can be kept and found
// again, in memory or in the browser's storage.

// Raise this when a change to the generator changes any hair, or what is kept
// with a finished drawing. 2: the openings of the hairs in the skin. 3: how the
// flat side of every hair is turned, and new laws of growth. 4: every stretch of
// a grown hair is drawn as long as it is. 5 and 6: growing in steps, and holes that
// belong to the head. 7: hairs that cross a part, and what a hand does to them. 8:
// solved hairs run the right way round inside a loc, and crossing hairs are drawn
// where they have grown to. 9 and 10: joined roots as one sheet, and how long a
// hair stays at rest. 11: every tangle is kept with its two hairs, wear, everyday
// life, more kinds of events, and new numbers for the laws of growth. 12: locs that
// were started with a hook or a comb begin as long as they should, and hold better.
// 13: combined locs are one round body, and the first outline of a grown loc is lighter.
// 15: every loc hangs down to rest by its own weight (lab/scalp/hang.js), and a loc of
// real hairs tells how far up its root hairs are fixed. 16: new laws of growth, in which a
// firm loc goes on getting firmer and bad luck of a place passes; loose ends, added hair,
// beads and worked roots are drawn as what was done to them asks. 17: the laws of growth
// once more, now that a walk bends a loc less than a pillow does; a loc is white from the root,
// falls off when its roots no longer bear it, hangs as one body with those it was made one
// with, and holds hair from outside with its own curl. 18: each hairstyle holds a loc in its
// own way, a crochet hook works only where it is meant to, and how stiff the hair of a head is
// counts while it grows. 19: a loc turns on its root hairs and lies on the head by its own weight.
export const generatorVersion = 19

import {rootKeys, switchKey} from './hair/settings.js'

// Settings that never reach the hair geometry of a section.
const unrelated = ['patch', 'cross', 'slack', 'gravity', 'stiffness', 'density', 'damping']

// Two independent 53-bit mixes over 32-bit words. Not for security, only to
// tell inputs apart. The chance of two different sections colliding is about
// one in 10^31.
function mixer() {
  let a = 0xdeadbeef, b = 0x41c6ce57, c = 0x9e3779b9, d = 0x1b873593
  return {
    words(view) {
      for (let i = 0; i < view.length; i++) {
        const w = view[i]
        a = Math.imul(a ^ w, 2654435761); a ^= a >>> 15
        b = Math.imul(b ^ w, 1597334677); b ^= b >>> 13
        c = Math.imul(c + w | 0, 3266489909); c = c << 13 | c >>> 19
        d = Math.imul(d ^ (w + i | 0), 668265263); d = d << 17 | d >>> 15
      }
    },
    text(value) {
      for (let i = 0; i < value.length; i++) {
        const w = value.charCodeAt(i)
        a = Math.imul(a ^ w, 2654435761); a ^= a >>> 15
        b = Math.imul(b ^ w, 1597334677); b ^= b >>> 13
        c = Math.imul(c + w | 0, 3266489909); c = c << 13 | c >>> 19
        d = Math.imul(d ^ (w + i | 0), 668265263); d = d << 17 | d >>> 15
      }
    },
    end() {
      const out = [a ^ d, b ^ c, c ^ a >>> 3, d ^ b >>> 5]
      return out.map(n => {
        n = Math.imul(n ^ n >>> 16, 2246822507); n = Math.imul(n ^ n >>> 13, 3266489909)
        return ((n ^ n >>> 16) >>> 0).toString(16).padStart(8, '0')
      }).join('')
    },
  }
}

// A name for anything else that is drawn, from a text and lists of numbers with
// 4 or 8 bytes each.
export function contentKey(text, ...lists) {
  const hash = mixer()
  hash.text(generatorVersion + text)
  for (const {buffer, byteOffset, byteLength} of lists) hash.words(new Int32Array(buffer, byteOffset, byteLength / 4))
  return hash.end()
}

let scratch = new Float64Array(4096)
function numbers(hash, rows) {
  // Every coordinate by its bits, including the sign of zero.
  let n = 0
  for (const row of rows) {
    const flat = typeof row[0] === 'number'
    const size = flat ? row.length : row.length * 3
    if (n + size > scratch.length) {
      const next = new Float64Array(2 * (n + size))
      next.set(scratch); scratch = next
    }
    if (flat) for (let i = 0; i < row.length; i++) scratch[n++] = row[i]
    else for (const p of row) { scratch[n++] = p[0]; scratch[n++] = p[1]; scratch[n++] = p[2] }
  }
  hash.words(new Int32Array(scratch.buffer, 0, 2 * n))
}

export const appearanceOf = settings => {
  const seen = {...settings}
  for (const key of unrelated) delete seen[key]
  // The living scalp moves the hairs that are there. It never changes them.
  for (const key of Object.keys(seen)) if (key.startsWith('scalp.')) delete seen[key]
  // But a loc of real hairs is made of hairs as thick, as stiff and as steep as the skin has them.
  if (settings[switchKey] === true) seen.roots = rootKeys.map(key => settings[key])
  // Old cases without individual roots sample a crop more finely than a head.
  if (!settings.arealRoots) seen.patch = settings.patch
  return JSON.stringify(seen)
}

// Carried hair paths are megabytes of text that never change once made.
const feedNames = new WeakMap()
function feedName(feed) {
  let name = feedNames.get(feed)
  if (!name) {
    const hash = mixer()
    hash.text(feed.from + '/' + feed.day + '/' + feed.xyz)
    feedNames.set(feed, name = hash.end())
  }
  return name
}

export const isStill = h => !!h.rest && h.line.every((p, i) => {
  const q = h.rest[i]
  return p[0] === q[0] && p[1] === q[1] && p[2] === q[2]
})

export function sectionKey(h, settings, appearance = appearanceOf(settings)) {
  const hash = mixer()
  hash.text(generatorVersion + appearance)
  for (const source of [h, h._start]) {
    if (!source) { hash.text('none'); continue }
    hash.text(JSON.stringify([source.id, source.seed, source.traits, source.local, source.offset,
      source.history, source.links, source._mat?.interfaces, source.line.length]))
    numbers(hash, [source.box, source.p, source.n, source.line, [source.L, source.r], source.radii])
  }
  if (h.history?.day) hash.text(JSON.stringify(h.patchBoxes ?? null))
  // What was done to a grown loc on certain days.
  if (h.care?.length) hash.text(JSON.stringify(h.care))
  // The locs that it was made of, when the head was parted in another way since.
  if (h.was) hash.text(h.was.key)
  // Which share of a body it is that it forms with others.
  if (h.part) hash.text(JSON.stringify(h.part))
  // The locs beside it, because hairs cross between them.
  for (const g of h._beside ?? []) { hash.text(JSON.stringify([g.id, g.care ?? null, ...(g.was ? [g.was.key] : []), ...(g.part ? [g.part] : [])])); numbers(hash, [g.box, g.p, g.n, g.line, [g.L]]) }
  // A carried growth step only shows on the pose that it was solved for.
  if (h.feed && isStill(h)) hash.text(feedName(h.feed))
  return hash.end()
}
