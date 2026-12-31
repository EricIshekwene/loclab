// The variables of a head as settings of a case: `hair.growthSpeed` and so on, next to all other settings.
import {variables,usual} from './variables.js'
const {PI,sqrt}=Math

/** Start of the name of every setting of this folder in a case. */
export const prefix='hair.'
/** Every variable in the form of lab/settings.js, one panel per card. */
export const hairSettings=variables.map(v=>({...v,key:prefix+v.key,group:'hair',panel:v.card}))
export const hairKeys=hairSettings.map(v=>v.key)
/** Starting values of a new case. */
export const hairBase=Object.fromEntries(hairSettings.map(v=>[v.key,v.value]))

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
