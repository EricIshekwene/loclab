// The variables of a head as settings of a case: `hair.growthSpeed` and so on, next to all other settings.
import {drawPerson,keptAside,wrong} from './person.js'
import {variables,usual} from './variables.js'
const {PI,sqrt}=Math

/** Start of the name of every setting of this folder in a case. */
export const prefix='hair.'
/** Every variable in the form of lab/settings.js, one panel per card. */
export const hairSettings=variables.map(v=>({...v,key:prefix+v.key,group:'hair',panel:v.card}))
export const hairKeys=hairSettings.map(v=>v.key)
/** Switch of the growth engine: true = the locs of this case are grown from day 0, hair by hair. */
export const switchKey=prefix+'on'
/** Starting values of a new case. */
export const hairBase=Object.freeze({[switchKey]:false,...Object.fromEntries(hairSettings.map(v=>[v.key,v.value]))})
/** Does a case know the growth engine? Cases from before it have none of these settings and keep the hair they were saved with. */
export const hasHair=settings=>settings[switchKey]!==undefined
/** Variables that came after the first saved cases with grown locs. */
const later=['separateBy','friction','waterUptake','before','beforeMm','sportHours','coverHours','coverWhat','headrest','flakes','sunHours','humidity','hardWater','dust','gravity','washWith','dryHow','oilWeekly','retwistGel','retwistPull','rootHold']
/** Settings of a saved case with the usual value for every variable that did not exist yet when it was saved. */
export const completedHair=settings=>({...Object.fromEntries(later.map(key=>[prefix+key,usual[key]])),...settings})
/** What is wrong with the hair settings of a case from outside, in words, or null. */
export function wrongHair(settings){
 for(const key of Object.keys(settings))if(key.startsWith(prefix)&&!Object.hasOwn(hairBase,key))return 'Unknown setting '+key
 if(typeof settings[switchKey]!=='boolean')return switchKey+' has to be true or false.'
 for(const {key} of variables){const value=settings[prefix+key];if(value===undefined)return 'Missing setting '+prefix+key;const bad=wrong(key,value);if(bad)return bad}
 return null
}
/** Hair settings of another person, drawn from the measured spreads. Locked ones, the start and the switch stay as they are. */
export function drawHair(settings,locks,seed){
 const locked={};for(const {key} of variables)if(locks.has(prefix+key))locked[key]=settings[prefix+key]
 return {[switchKey]:settings[switchKey],...settingsOf(drawPerson(keptAside(seed)?seed+1000:seed,{locked}))}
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
