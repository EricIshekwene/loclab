// The settings of the living scalp, in the form that the rest of the simulator uses.
// In a case they stand next to all other settings, with names like `scalp.skinStretch`.
// A case that has none of them comes from before the living scalp: its head does not give way.
import {checkSettings,descriptors,randomize,relations} from './evidence.js'

/** What this module decides by itself.
 * @returns {object[]} entries {id, where, what, why, effect, evidence} [none]
 * @equation none, bookkeeping
 * @source this file
 * @limits covers this module only
 */
export const limits=[
 {id:'settings-start-locks',where:'startLocks',what:'Wetness, hand, finger and blade are locked in a new case, everything else about the scalp is drawn again for a new random head.',why:'Those are conditions that somebody sets. The others differ from person to person, or are not known well.',effect:'Unlock them to have them drawn too.',evidence:'assumption'}
]

/** Start of the name of every scalp setting in a case.
 * @returns {string} text [none]
 * @equation none
 * @source this file
 * @limits none
 */
export const prefix='scalp.'

/** The panels of the scalp settings in reading order.
 * @returns {Array} [{id, label, help, keys}] with full names of the settings [none]
 * @equation none, bookkeeping
 * @source `descriptors` in evidence.js
 * @limits none
 */
export const scalpGroups=descriptors().map(({id,title,note,settings})=>({id,label:title,help:note,keys:settings.map(item=>prefix+item.key)}))

/** Every scalp setting in the form of lab/settings.js.
 * @returns {Array} [{key, group: 'scalp', panel, label, help, unit, value, min, max, step, evidence, source, url, who, spread}] [unit named in each entry]
 * @equation none, bookkeeping
 * @source `descriptors` in evidence.js
 * @limits none
 */
export const scalpSettings=descriptors().flatMap(({id,settings})=>settings.map(({key,title,note,kind,...rest})=>({...rest,key:prefix+key,group:'scalp',panel:id,label:title,help:note,evidence:kind})))

/** Names of all scalp settings in a case.
 * @returns {string[]} names with the prefix [none]
 * @equation none, bookkeeping
 * @source evidence.js
 * @limits none
 */
export const scalpKeys=scalpSettings.map(item=>item.key)

/** Starting values of a new case.
 * @returns {object} full name: value [unit of each entry]
 * @equation none, bookkeeping
 * @source evidence.js
 * @limits none
 */
export const scalpBase=Object.fromEntries(scalpSettings.map(({key,value})=>[key,value]))

/** Settings that a new case keeps when a random head is drawn.
 * @returns {string[]} full names [none]
 * @equation none, bookkeeping
 * @source this file
 * @limits settings-start-locks
 */
export const startLocks=[prefix+'wetness',...scalpGroups.find(group=>group.id==='hand-and-tools').keys]

/** Does a case have a living scalp?
 * @param {object} settings - settings of a case [none]
 * @returns {boolean} true when it has scalp settings
 * @equation none
 * @source this file
 * @limits one setting is enough; `checkedSettings` in lab/case-file.js sees to it that all are there
 */
export const hasScalp=settings=>scalpKeys.some(key=>settings[key]!==undefined)

/** Scalp settings of a case, with the short names that this folder uses.
 * @param {object} settings - settings of a case [none]
 * @returns {object} short name: value [unit of each entry]
 * @equation none, bookkeeping
 * @source this file
 * @limits a missing setting is missing in the result too; `checkSettings` fills it and says so
 */
export function scalpOf(settings){
 const out={}
 for(const key of scalpKeys)if(settings[key]!==undefined)out[key.slice(prefix.length)]=settings[key]
 return out
}

/** Settings of a case without those of the scalp.
 * @param {object} settings - settings of a case [none]
 * @returns {object} copy without scalp settings [unit of each entry]
 * @equation none, bookkeeping
 * @source this file
 * @limits none
 */
export const withoutScalp=settings=>Object.fromEntries(Object.entries(settings).filter(([key])=>!key.startsWith(prefix)))

/** Draws the scalp of another random head.
 * @param {object} settings - settings of a case, with scalp settings [none]
 * @param {Set} locks - names of locked settings [none]
 * @param {number} seed - seed of the new head [none]
 * @returns {object} full name: value of every scalp setting, locked ones as they were [unit of each entry]
 * @equation see `randomize` in evidence.js
 * @source spreads in evidence.js
 * @limits as `randomize`
 */
export function drawScalp(settings,locks,seed){
 const held=scalpKeys.filter(key=>locks.has(key)).map(key=>key.slice(prefix.length)),drawn=randomize(seed,held,scalpOf(settings))
 return Object.fromEntries(Object.entries(drawn).map(([key,value])=>[prefix+key,value]))
}

// Settings that came after the first files with a living scalp.
const later=[prefix+'locHold']
/** Gives a case that was saved before a scalp setting existed the usual value of that setting.
 * @param {object} settings - settings of a case with a living scalp [none]
 * @returns {object} the same settings with nothing of `later` missing [unit of each entry]
 * @equation none, bookkeeping
 * @source evidence.js
 * @limits only for settings that were added later; any other missing one is still a fault, see `wrongIn`
 */
export const completed=settings=>({...Object.fromEntries(later.map(key=>[key,scalpBase[key]])),...settings})

// Units as a person reads them. Those with an empty text say what they are without one.
const signs={none:'',ratio:'',share:'','L*':'','SD of ln':'',x:' times',um:' \u00b5m',deg:'\u00b0',gf:' g','N/mm2':' N/mm\u00b2','per cm2':' per cm\u00b2','ug/cm2':' \u00b5g/cm\u00b2'}
/** Checks the scalp settings of a case that comes from outside.
 * @param {object} settings - settings of a case [none]
 * @returns {(string|null)} first thing that is wrong, as a sentence for the person who opens the file, or null [none]
 * @equation none, bookkeeping
 * @source ranges and pairs in evidence.js
 * @limits a value between two steps of its slider is allowed
 */
export function wrongIn(settings){
 const {changes,filled}=checkSettings(scalpOf(settings)),unknown=Object.keys(settings).find(key=>key.startsWith(prefix)&&!scalpKeys.includes(key))
 /** Entry of a scalp setting: name, range and unit.
  * @param {string} key - its name without the word scalp in front [none]
  * @returns {object} entry of `scalpSettings` [unit named in the entry]
  * @equation none, bookkeeping
  * @source this file
  * @limits none
  */
 const of=key=>scalpSettings.find(item=>item.key===prefix+key)
 if(unknown)return 'LocLab does not know the scalp setting '+unknown.slice(prefix.length)+' in this file.'
 if(filled.length)return 'The scalp setting "'+of(filled[0]).label+'" is missing in this file.'
 if(!changes.length)return null
 const [{key,from,reason}]=changes,{label,min,max,unit}=of(key),pair=relations.find(r=>r.low===key&&r.why===reason)
 if(typeof from!=='number'||!Number.isFinite(from))return 'The scalp setting "'+label+'" in this file is not a number.'
 if(pair)return '"'+label+'" is higher than "'+of(pair.high).label+'" in this file, but '+reason+'.'
 return '"'+label+'" is '+from+' in this file. It can be '+min+' to '+max+(signs[unit]??' '+unit)+'.' // not a limit: a unit without a sign of its own is written as it is
}
