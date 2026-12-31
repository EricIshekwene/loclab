import {maxElapsedDays} from './growth.js'

// A case has no start date. Use the mean Gregorian year and store the
// resulting whole day, so changing the display unit cannot change the case.
const year=365.2425
const scale={days:1,weeks:7,months:year/12,years:year}
export const extrapolationNote='Locking and shared roots are model estimates. Long runs are unvalidated.'

export function resolveDuration(amount,unit){
  if(!Object.hasOwn(scale,unit))return {error:'Choose a duration unit.'}
  if(!Number.isFinite(amount)||amount<0)return {error:'Enter zero or a positive number.'}
  if(unit==='days'&&!Number.isInteger(amount))return {error:'Enter a whole number of days.'}
  const days=Math.round(amount*scale[unit])
  if(days>maxElapsedDays)return {error:`Enter at most ${maxElapsedDays} days (about ${Math.round(maxElapsedDays/year)} years).`}
  if(amount>0&&days===0)return {error:'This rounds to zero days. Enter 0 for the start or a longer time.'}
  return {days}
}

// Use the shortest decimal that rounds back to the same day. Three
// fractional places are sufficient even for years (error < 0.183 day).
export function durationAmount(days,unit){
  for(let digits=0;digits<=3;digits++){
    const amount=Number((days/scale[unit]).toFixed(digits))
    if(resolveDuration(amount,unit).days===days)return amount
  }
  throw RangeError('Invalid elapsed day or unit')
}
