// The variables of a head as settings of a case: `hair.growthSpeed` and so on, next to all other settings.
import {timeBounds} from '../growth.js'
import {whiteSince} from './clock.js'
import {drawPerson,keptAside,wrong} from './person.js'
import {variables,usual} from './variables.js'
const {PI,max,min,round,sqrt}=Math

/** Start of the name of every setting of this folder in a case. */
export const prefix='hair.'
/** Every variable in the form of lab/settings.js, one panel per card. */
export const hairSettings=variables.map(v=>({...v,key:prefix+v.key,group:'hair',panel:v.card}))
export const hairKeys=hairSettings.map(v=>v.key)
/** Switch of the growth engine: true = the locs of this case are grown from day 0, hair by hair. */
export const switchKey=prefix+'on'
/** Starting values of a new case. */
export const hairBase=Object.freeze({[switchKey]:false,...Object.fromEntries(hairSettings.map(v=>[v.key,v.value]))})
/** Values of the skin and its hair (lab/scalp/settings.js) that make a loc of real hairs another one: how many hairs stand in a group, how thick and how stiff they are, and which way they leave the skin. After a change of one of them such locs grow anew. */
export const rootKeys=Object.freeze(['unitDensity','follicleTurn','hairWide','hairThin','hairSpread','hairModulus','exitBlend','exitScatter','directionScatter'].map(key=>'scalp.'+key))
/** Does a case know the growth engine? Cases from before it have none of these settings and keep the hair they were saved with. */
export const hasHair=settings=>settings[switchKey]!==undefined
/** Variables that came after the first saved cases with grown locs. */
const later=['separateBy','friction','waterUptake','before','beforeMm','sportHours','coverHours','coverWhat','headrest','flakes','sunHours','humidity','hardWater','dust','gravity','washWith','dryHow','oilWeekly','startGel','retwistGel','retwistPull','rootHold','startAbove','startAreas','whiteFrom','partStray','area','restMm']
/** Settings that have another name now. Until 1 January 2027 a case said how many hairs are white on day 0. Now it says at which age they begin to turn. */
export const nowCalled=Object.freeze({[prefix+'whiteShare']:prefix+'whiteFrom'})
/** Settings of a saved case with the usual value for every variable that did not exist yet when it was saved. White hair gets the age that gives as much of it on day 0; who had none gets none before the usual age. */
export function completedHair(settings){
 const all={...Object.fromEntries(later.map(key=>[prefix+key,usual[key]])),...settings},old=prefix+'whiteShare',key=prefix+'whiteFrom',share=all[old],age=all[prefix+'age']
 if(!(share>=0&&share<=1&&age>0))return all
 delete all[old];if(settings[key]===undefined){const {min:low,max:high}=variables.find(v=>v.key==='whiteFrom');all[key]=min(high,max(low,round(share>0?whiteSince(share,age):max(age,usual.whiteFrom))))}
 return all
}
/** What is wrong with the hair settings of a case from outside, in words, or null. */
export function wrongHair(settings){
 for(const key of Object.keys(settings))if(key.startsWith(prefix)&&!Object.hasOwn(hairBase,key))return 'Unknown setting '+key
 if(typeof settings[switchKey]!=='boolean')return switchKey+' has to be true or false.'
 for(const {key} of variables){const value=settings[prefix+key];if(value===undefined)return 'Missing setting '+prefix+key;const bad=wrong(key,value);if(bad)return bad}
 return null
}
/** What a case keeps under two names: how fast the hair grows and how many hairs stand on a square centimetre. The first name belongs to the locs of the older kind, the second to the hair of the person, from which real hairs and the square of scalp grow. [older name, name here, times] */
const twins=[['rate',prefix+'growthSpeed',1000],['fibreDensity',prefix+'density',1]]
/** A change of settings with what has to change along with it: one head has one speed of growth and one number of hairs, in every view and for both kinds of locs. A change that names both, as a whole case does, stays as it is, so a saved case opens as it was saved.
 * @param {object} change - some settings of a case @returns {object} the same and the twins
 * @limits the older kind knows speeds from 0 on, real hair from 120 um a day on: below that the two stay apart
 */
export function withTwins(change){
 const all={...change},put=(key,value)=>{const {min,max,step}=ranges[key];all[key]=Math.min(max,Math.max(min,+(Math.round(value/step)*step).toFixed(6)))}
 for(const [older,here,times] of twins){if(older in change===here in change)continue;if(older in change)put(here,change[older]*times);else put(older,change[here]/times)}
 return all
}
const ranges=Object.fromEntries(twins.flatMap(([older,here])=>{const [min,max,step]=timeBounds[older];return [[older,{min,max,step}],[here,hairSettings.find(v=>v.key===here)]]}))
/** Hair settings of another person, drawn from the measured spreads. Locked ones, the start and the switch stay as they are. `moves` as in `drawPerson`. */
export function drawHair(settings,locks,seed,moves={}){
 const locked={};for(const {key} of variables)if(locks.has(prefix+key))locked[key]=settings[prefix+key]
 return withTwins({[switchKey]:settings[switchKey],...settingsOf(drawPerson(keptAside(seed)?seed+1000:seed,{locked,moves}))})
}

/** Values of the person in a case. What a case does not say has its usual value.
 * A case that only knows the curl radius of the scalp settings gets the coil with that radius and the usual height.
 * @equation hair in one coil = 2 pi radius / sqrt(1 - height^2)
 */
export function valuesOf(settings={}){
 const v={...usual};for(const {key} of variables){const given=settings[prefix+key];if(given!==undefined)v[key]=given}
 const radius=settings['scalp.curlRadius'];if(settings[prefix+'turnMm']===undefined&&radius!==undefined)v.turnMm=2*PI*radius/sqrt(1-v.coilRise**2)
 return v
}
/** The same the other way round, for a person that was drawn. */
export const settingsOf=values=>Object.fromEntries(variables.filter(v=>values[v.key]!==undefined).map(v=>[prefix+v.key,values[v.key]]))
