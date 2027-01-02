import {maxElapsedDays} from './growth.js'

// A case has no start date. Use the mean Gregorian year and store the
// resulting whole day, so changing the display unit cannot change the case.
const year=365.2425
const scale={days:1,weeks:7,months:year/12,years:year}
export const extrapolationNote='Locking and shared roots are model estimates. Long runs are unvalidated.'

// `most` is the last day that can be worked out. Locs that grow hair by hair have none.
export function resolveDuration(amount,unit,most=maxElapsedDays){
  if(!Object.hasOwn(scale,unit))return {error:'Choose a duration unit.'}
  if(!Number.isFinite(amount)||amount<0)return {error:'Enter zero or a positive number.'}
  if(unit==='days'&&!Number.isInteger(amount))return {error:'Enter a whole number of days.'}
  const days=Math.round(amount*scale[unit])
  if(days>most)return {error:`Enter at most ${most} days (about ${Math.round(most/year)} years).`}
  if(!Number.isSafeInteger(days))return {error:'Enter a smaller number.'}
  if(amount>0&&days===0)return {error:'This rounds to zero days. Enter 0 for the start or a longer time.'}
  return {days}
}

// Use the shortest decimal that rounds back to the same day. Three
// fractional places are sufficient even for years (error < 0.183 day).
export function durationAmount(days,unit,most=maxElapsedDays){
  for(let digits=0;digits<=3;digits++){
    const amount=Number((days/scale[unit]).toFixed(digits))
    if(resolveDuration(amount,unit,most).days===days)return amount
  }
  throw RangeError('Invalid elapsed day or unit')
}
