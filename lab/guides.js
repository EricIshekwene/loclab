// Guides of grown locs that were worked out before. The locs of the opening head
// come with LocLab: `lab/assets.mjs` grows them when LocLab is built, and a browser
// that finds one here doesn't have to grow it before the loc can stand.
//
// A guide is what `guideFor` of lab/hair/grown.js gives out. Its numbers stay the
// same bits on the way: JSON writes the shortest text that reads back to the same
// number. And everything that decides what a loc is stands in its name, so a guide
// can't be taken for another loc, another day or another version of the growth.
import {sectionsOf} from './design.js'
import {guideFor, nameOf} from './hair/grown.js'
import {contentKey} from './section-key.js'

/** A name of lab/hair/grown.js (`nameOf`) in 32 letters and digits. @param {string} name @returns {string} */
export const shortName = name => contentKey(name)

/** The guides of a whole head as a file. The locs grow here for it. @param {object} settings - of a case with grown locs @returns {string} JSON: short name and guide */
export const guidesAsText = settings => JSON.stringify(Object.fromEntries(sectionsOf(settings).map(({h}) => [shortName(nameOf(h, settings)), guideFor(h, settings)])))
