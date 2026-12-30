import {maxElapsedDays,rootWindowDays} from './growth.js'

// A case has no start date. Use the mean Gregorian year and store the
// resulting whole day, so changing the display unit cannot change the case.
const year=365.2425
const scale={days:1,weeks:7,months:year/12,years:year}
const hints={
  days:'',
  weeks:'Weeks use 7 days.',
  months:`Months average ${year} ÷ 12 days.`,
  years:`Years average ${year} days.`
}
export const extrapolationNote=`Beyond day ${rootWindowDays}, the model projects constant rates and moves older growth into the shaft. This extrapolation is unverified.`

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

export function mountDuration(form,apply){
  form.innerHTML=`
    <div class="row">
      <label for="ageDaysNum">Growth duration</label>
      <output id="durationEquivalent" for="ageDaysNum durationUnit"></output>
    </div>
    <div class="durationInputs">
      <input type="number" id="ageDaysNum" min="0" required inputmode="decimal" enterkeyhint="go"
        aria-describedby="durationHelp durationEquivalent durationError" autocomplete="off">
      <select id="durationUnit" aria-label="Duration unit">
        <option value="days">Days</option>
        <option value="weeks">Weeks</option>
        <option value="months">Months</option>
        <option value="years">Years</option>
      </select>
      <button id="applyDuration" type="submit" class="primary">Apply</button>
    </div>
    <p id="durationError" role="alert" hidden></p>
    <p id="durationHelp"><span id="durationScale"></span>Apply keeps care dates and resets the pose.</p>
    <p id="durationNote" hidden>${extrapolationNote}</p>`
  const node=id=>form.querySelector('#'+id)
  const box=node('ageDaysNum'),unit=node('durationUnit'),error=node('durationError')
  let current,submitted,editing=false
  function preview(){
    const result=resolveDuration(box.valueAsNumber,unit.value)
    box.setCustomValidity(result.error||'')
    box.setAttribute('aria-invalid',String(!!result.error))
    error.hidden=!result.error
    error.textContent=result.error||''
    const pending=result.days!=null&&result.days!==current
    node('durationEquivalent').textContent=pending?`Day ${current} → day ${result.days}`:`Day ${current}`
    node('durationNote').hidden=current<=rootWindowDays&&!(result.days>rootWindowDays)
    return result.days
  }
  function display(){
    const u=unit.value
    box.step=u==='days'?'1':'any'
    node('durationScale').textContent=hints[u]?hints[u]+' Rounds to the nearest day. ':''
    if(!editing){
      box.value=submitted?.days===current&&submitted.unit===u?submitted.value:durationAmount(current,u)
    }
    preview()
  }
  // An in-progress number belongs to the unit the user is choosing. Once
  // applied, switching units simply reformats the same canonical day.
  box.oninput=()=>{editing=true;preview()}
  unit.onchange=display
  form.addEventListener('reset',e=>{
    e.preventDefault()
    editing=false
    submitted=undefined
    if(current!=null)display()
  })
  form.onsubmit=e=>{
    e.preventDefault()
    const days=preview()
    if(days==null){box.focus();return}
    submitted={days,unit:unit.value,value:box.value}
    editing=false
    if(days!==current)apply({ageDays:days})
  }
  return day=>{
    if(day===current)return
    current=day
    editing=false
    display()
  }
}
