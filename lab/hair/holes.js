// Which hair holes a head has. A section, the square of scalp and the scalp under a loc all take them from here, and a new parting only moves borders.
import {scalpOf} from '../scalp/settings.js'
import {emptyShare} from './areas.js'
import {valuesOf} from './settings.js'

/** What decides which holes the head has and where: the same list, the same holes, whatever way the head is parted. `density` = holes per cm2 with those that are empty at the moment, mean of crown, back and temple.
 * @equation density = hairs per cm2 of the person / (1 - share of empty holes)
 */
export const headOf=s=>{const v=valuesOf(s);return {density:v.density/(1-emptyShare(v)),settings:scalpOf(s),width:s.width,depth:s.depth,seed:s.seed}}
/** What decides how many holes a section has, and so which hair a number names: two cases of the same head with the same list count their hairs alike. */
export const countedBy=s=>{const {density,settings,width,depth}=headOf(s);return [width,depth,density,settings.unitDensity]}
