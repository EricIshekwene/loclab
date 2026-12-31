// People: average heads, named presets and random heads with the measured spreads and links.
//
// A head is a list of numbers (mm, degrees). Twelve of them come from the US Army survey ANSUR II with
// all their links. Eight more were measured on other people. Everything is one joint normal
// distribution, so any number can be locked and the rest follows, on average or at random.
import data from './population-data.js'
import {solve} from './fit.js'
const {imul,log,max,min,sqrt}=Math

/** Every cap, guess and simplification in this file.
 * @returns {object[]} entries {id, where, what, why, effect, evidence} [none]
 * @equation none, bookkeeping
 * @source written with the code, see each entry
 * @limits a reviewer should find nothing missing here
 */
export const limits=[
 {id:'people-soldiers',where:'groups',what:'All means and spreads come from US soldiers of 17 to 58 years.',why:'These data are public. A civilian survey exists but its page did not answer (09-L14).',effect:'Necks and shoulders are those of trained people. No children, few old people.',evidence:'measured'},
 {id:'people-women-hair',where:'groups',what:'Heads of Black women are an estimate of the bare scalp. White, Hispanic and Asian women may have had some hair under the tape.',
  why:'Braids were measured as part of the head (09-D01).',effect:'Circumference of Black women could be 10 mm smaller than given (09-D08).',evidence:'derived'},
 {id:'people-normal',where:'drawHead',what:'Every number is drawn from a normal distribution.',why:'Skew and tails of the survey are small.',effect:'Very rare heads are a little too rare.',evidence:'assumption'},
 {id:'people-no-links',where:'extras',what:'Hairline, temple recession, nape height, and bulge of the back are not linked to head size.',why:'No data (09-heads, "Joint distribution").',effect:'Odd pairs, such as a small head with a very high hairline, are a little too common.',evidence:'assumption'},
 {id:'people-ear-links',where:'extras',what:'Ear to back follows head length in proportion. Ear-to-ear breadth is linked to face breadth with 0.8 and to head breadth with 0.7.',why:'The 1988 report prints means and spreads only.',
  effect:'The spread of both is as measured, their link to the rest is a guess.',evidence:'assumption'},
 {id:'people-slope',where:'extras',what:'Shoulder slope is linked with 0.8 to the height of the bony neck point over the shoulder point.',why:'Both describe the same drop. The 1988 numbers for the drop beside the neck (SD 11.7 mm) and its distance to the bony point (SD 7.1 mm) leave about this much.',effect:'A guess, but without it slope and height contradict each other in many drawn people.',evidence:'derived'},
 {id:'people-recession',where:'extras',what:'Temple recession: men 12 (SD 13), women 0 (SD 6) mm along the skin. The outer hairline of men lies 9.6 mm higher over the brow than that of women; the spread is what is left after that of the middle; divided by 0.8 for the slope of the skin.',
  why:'09-F08 gives heights on photographs.',effect:'Low confidence. Age is not in it, although hairlines recede with age (09-F18).',evidence:'derived'},
 {id:'people-nape',where:'extras',what:'Nape border 24 mm below the ear notch, SD 8.',why:'Nobody measured it. 24 mm is today\'s head.',effect:'A guess.',evidence:'assumption'},
 {id:'people-redraw',where:'drawHead',what:'A drawn hairline that would lie less than 15 mm below the top, or outer points wider than 0.93 of the head breadth, or lower than 38 mm over the ear, are drawn again.',
  why:'Such a line does not fit on the head.',effect:'Redrawn over 10,000 people: 1 to 3 % of the heights, 27 % of the widths of men and 44 % of those of women, 1 to 8 % of the recessions. The mean width falls from 137 to 132 mm (men) and from 136 to 130 mm (women), its SD by a quarter. The magazine widths do not fit on the smaller army heads.',evidence:'derived'}
]

/** Names of the numbers that describe a person, in the order of the survey and then of `extras`.
 * @type {string[]} names [none]
 * @equation none
 * @source INTERFACE.md section 1; faceBreadth, earLength, earProtrusion, earToNeckBone, shoulderLength and earToShoulder come on top
 * @limits none
 */
const survey=Object.freeze({headlength:'length',headbreadth:'breadth',tragiontopofhead:'earToTop',headcircumference:'circumference',bizygomaticbreadth:'faceBreadth',earlength:'earLength',earprotrusion:'earProtrusion',
 neckcircumference:'neck',cervicaletotragion:'earToNeckBone',biacromialbreadth:'shoulder',shoulderlength:'shoulderLength',tragiontoacromion:'earToShoulder'})

/** The front line has to fit on the head: least distance below the top, and largest width as a part of the head breadth, and least height of the outer points: templeRecession >= lowest - hairlineHeight.
 * @type {number} [mm] and [none]
 * @equation hairlineHeight <= earToTop - highest; hairlineWidth <= widest x breadth
 * @source tried on 200 drawn heads
 * @limits see limits: people-redraw
 */
export const highest=15,widest=.93,lowest=66

/** Numbers that the army survey does not hold.
 * @param {string} sex - male or female [none]
 * @param {string} key - group [none]
 * @returns {object[]} {name, mean or part, of, sd, on, link}: `part` = mean as a part of the mean of `of`; link = correlation with each of `on`, or with the sum of `along`, null for "in proportion" [mm, degrees]
 * @equation none
 * @source earToBack 09-B15, B16; earBreadth 09-B17, B18; backBulge 09-E01 and heads-data/howells-vault.csv; hairlineHeight 09-F20 to F23; hairlineWidth 09-F07; templeRecession 09-F08; shoulderSlope 09-B09, B10
 * @limits see limits: people-no-links, people-ear-links, people-recession, people-nape
 */
function extras(sex,key){
 const man=sex==='male',black=key.startsWith('black'),white=key.startsWith('white')
 return [
  {name:'earToBack',part:man?98.9/197.1:97.4/187.2,of:'length',sd:man?5.8:5.5,on:'length',link:null},
  {name:'earBreadth',part:man?144.8/151.68:136.4/144.44,of:'breadth',sd:man?6:5.2,on:['faceBreadth','breadth'],link:[.8,.7]},
  {name:'backBulge',mean:man?(black?26:white?29.6:28.3):(black?25:white?28.8:27.3),sd:man?(black?4:white?3.3:3.6):(black?4:white?3.2:3.5)},
  {name:'hairlineHeight',mean:man?(black?92:89):(black?85:82),sd:10},
  {name:'hairlineWidth',mean:man?137:136,sd:man?10:8},
  {name:'templeRecession',mean:man?12:0,sd:man?13:6},
  {name:'napeHeight',mean:-24,sd:8},
  {name:'shoulderSlope',mean:man?26.4:25.7,sd:man?4:3.9,along:{earToShoulder:1,earToNeckBone:-1},link:.8}]
}

/** All groups with their means, spreads and links.
 * @returns {object} group: {title, sex, n, names, mean, sd, covariance}, frozen [mm]
 * @equation an extra number y = part x + rest: cov(y, z) = beta cov(x, z), beta from the links to one or two x, or mean(y) / mean(x) when in proportion
 * @source lab/shape/population-data.js (ANSUR II) and `extras`
 * @limits see limits
 */
export const groups=(()=>{
 const out={}
 for(const [key,g] of Object.entries(data.groups)){
  const names=data.parameters.map(p=>survey[p]),mean=[...g.mean],sd=[...g.sd],n=names.length,C=names.map((_,i)=>names.map((_,j)=>i===j?sd[i]*sd[i]:0))
  let k=0;for(let i=0;i<n;i++)for(let j=i+1;j<n;j++)C[i][j]=C[j][i]=g.upper[k++]*sd[i]*sd[j]
  for(const e of extras(g.sex,key)){
   const on=(e.along?Object.keys(e.along):[e.on??[]].flat()).map(n=>names.indexOf(n)),m=e.part?e.part*mean[names.indexOf(e.of)]:e.mean
   const way=e.along&&Object.values(e.along),spread=way&&sqrt(way.reduce((s,a,k)=>s+a*way.reduce((r,b,l)=>r+b*C[on[k]][on[l]],0),0))
   const beta=way?way.map(a=>a*e.link*e.sd/spread):!on.length?[]:e.link===null?[m/mean[on[0]]]:solve(on.map(i=>on.map(j=>C[i][j])),on.map((i,k)=>[e.link[k]*e.sd*sd[i]])).map(r=>r[0])
   const row=C.map(r=>on.reduce((s,i,k)=>s+beta[k]*r[i],0));C.forEach((r,i)=>r.push(row[i]));C.push([...row,e.sd*e.sd]);names.push(e.name);mean.push(m);sd.push(e.sd)
  }
  out[key]=Object.freeze({title:g.title,sex:g.sex,n:g.n,evidence:g.evidence,names:Object.freeze(names),mean:Object.freeze(mean),sd:Object.freeze(sd),covariance:C})
 }
 return Object.freeze(out)
})()

/** Group for a sex, or by its own name.
 * @param {string} name - a key of `groups`, or male, female [none]
 * @returns {object} the group [none]
 * @equation none
 * @source male and female mean Black men and Black women, the people this lab is made for
 * @limits throws for an unknown name
 */
export function groupOf(name='male'){
 const g=groups[name==='male'?'black men':name==='female'?'black women':name]
 if(!g)throw Error(`There is no group called "${name}". Choose one of: ${Object.keys(groups).join(', ')}.`)
 return g
}

/** Lets the numbers that were not given follow from those that were.
 * @param {object} base - a complete person [mm, degrees]
 * @param {object} given - some numbers that replace those of `base` [mm, degrees]
 * @param {object} group - result of `groupOf` [none]
 * @returns {object} complete person: the given numbers, and every other one moved by the measured links [mm, degrees]
 * @equation x_M = base_M + C_MG C_GG^-1 (given - base_G), C the covariance of the group
 * @source regression of a joint normal distribution; links: ANSUR II
 * @limits see limits: people-no-links
 */
export function follow(base,given,group){
 const {names,covariance:C}=group,known=names.map((n,i)=>given[n]===undefined?-1:i).filter(i=>i>=0),out={...base}
 if(known.length){
  const weight=solve(known.map(i=>known.map(j=>C[i][j])),known.map(i=>[given[names[i]]-base[names[i]]])).map(r=>r[0])
  names.forEach((name,i)=>{out[name]=base[name]+known.reduce((s,j,k)=>s+C[i][j]*weight[k],0)})
 }
 return {...out,...given}
}

/** Average person of a group.
 * @param {string} name - group [none]
 * @returns {object} one number per name [mm, degrees]
 * @equation mean
 * @source `groups`
 * @limits an average of numbers, not a person anyone has met
 */
export function average(name){const g=groupOf(name);return Object.fromEntries(g.names.map((n,i)=>[n,g.mean[i]]))}

/** Ready-made heads. Each says by how many SDs some numbers differ from the average; the others follow by the measured links.
 * @type {object} key: {title, help, sex, by} [SD]
 * @equation value = mean + by x SD
 * @source spreads of `groups`; index classes 09-S01 to S05, height index 09-S08
 * @limits names are descriptions, not types of people
 */
export const presets=Object.freeze({
 'average-man':{title:'Average man',help:'Mean of 642 Black men.',sex:'male',by:{}},
 'average-woman':{title:'Average woman',help:'Mean of 656 Black women, hair taken off by an estimate.',sex:'female',by:{}},
 'long-narrow':{title:'Long and narrow',help:'Breadth is about 70 % of length.',by:{length:1.2,breadth:-1.3}},
 'round':{title:'Round',help:'Breadth is about 85 % of length.',by:{length:-1.4,breadth:1.5}},
 'high-crown':{title:'High crown',help:'The top lies far above the ears.',by:{earToTop:2}},
 'flat-back':{title:'Flat back of the head',help:'Short behind the ears with little bulge.',by:{backBulge:-2.3,earToBack:-1.6,length:-1.3,breadth:.8}},
 'strong-back':{title:'Strong back of the head',help:'Long behind the ears with a large bulge.',by:{backBulge:2.2,earToBack:1.5,length:1.1}},
 'small':{title:'Small',help:'Two SDs below the average in circumference.',by:{circumference:-2}},
 'large':{title:'Large',help:'Two SDs above the average in circumference.',by:{circumference:2}},
 'high-hairline':{title:'High hairline',help:'Hair begins further up, with receded temples.',by:{hairlineHeight:1.6,templeRecession:1}},
 'low-hairline':{title:'Low hairline',help:'Hair begins low on the forehead.',by:{hairlineHeight:-1.6,templeRecession:-.9}}
})

/** Complete person for a preset.
 * @param {string} name - key of `presets` [none]
 * @param {string} sex - male or female, when the preset does not fix it [none]
 * @returns {object} {person, group} [mm, degrees]
 * @equation see `presets` and `follow`
 * @source see `presets`
 * @limits throws for an unknown name
 */
export function presetHead(name,sex){
 const p=presets[name];if(!p)throw Error(`There is no head called "${name}". Choose one of: ${Object.keys(presets).join(', ')}.`)
 const which=p.sex??sex??'male',group=groupOf(which),base=average(which),given=Object.fromEntries(Object.entries(p.by).map(([k,z])=>{const i=group.names.indexOf(k);return [k,group.mean[i]+z*group.sd[i]]}))
 return {person:follow(base,given,group),group}
}

/** Even random numbers from a seed, when no other source is passed in.
 * @param {number} seed - any whole number [none]
 * @returns {Function} (purpose, index) -> number above 0 and below 1 [none]
 * @equation mixing steps of MurmurHash3 over seed, purpose and index
 * @source A. Appleby, MurmurHash3 (public domain)
 * @limits the same question always gives the same answer; not for secrets
 */
export function evenRandom(seed){
 const mix=(h,k)=>{k=imul(k,0xcc9e2d51);k=k<<15|k>>>17;h^=imul(k,0x1b873593);h=h<<13|h>>>19;return imul(h,5)+0xe6546b64|0},end=h=>{h^=h>>>16;h=imul(h,0x85ebca6b);h^=h>>>13;h=imul(h,0xc2b2ae35);return (h^h>>>16)>>>0}
 return (purpose,index=0)=>{let h=mix(0x9747b28c,seed|0);h=mix(h,Math.floor(seed/2**32)|0);for(let i=0;i<purpose.length;i++)h=mix(h,purpose.charCodeAt(i));h=mix(h,index|0);const a=end(h),b=end(mix(h,0x5bd1e995));return (a*2**21+(b>>>11)+.5)/2**53}
}

/** Turns an even random number into a normal one.
 * @param {number} p - above 0 and below 1 [none]
 * @returns {number} z with mean 0 and SD 1 [SD]
 * @equation inverse of the normal distribution, rational approximation, relative error below 1.2e-9
 * @source P. J. Acklam 2003
 * @limits p is kept inside 1e-15 to 1 - 1e-15: |z| below 8
 */
export function normalOf(p){
 p=min(1-1e-15,max(1e-15,p))
 const a=[-39.69683028665376,220.9460984245205,-275.9285104469687,138.357751867269,-30.66479806614716,2.506628277459239],b=[-54.47609879822406,161.5858368580409,-155.6989798598866,66.80131188771972,-13.28068155288572]
 const c=[-.007784894002430293,-.3223964580411365,-2.400758277161838,-2.549732539343734,4.374664141464968,2.938163982698783],d=[.007784695709041462,.3224671290700398,2.445134137142996,3.754408661907416]
 const tail=q=>(((((c[0]*q+c[1])*q+c[2])*q+c[3])*q+c[4])*q+c[5])/((((d[0]*q+d[1])*q+d[2])*q+d[3])*q+1)
 if(p<.02425)return tail(sqrt(-2*log(p)))
 if(p>1-.02425)return -tail(sqrt(-2*log(1-p)))
 const q=p-.5,r=q*q;return (((((a[0]*r+a[1])*r+a[2])*r+a[3])*r+a[4])*r+a[5])*q/(((((b[0]*r+b[1])*r+b[2])*r+b[3])*r+b[4])*r+1)
}

const roots=new Map()
/** Triangular root of a covariance matrix.
 * @param {object} group - result of `groupOf` [none]
 * @returns {number[][]} K with K K^T = C [mm]
 * @equation Cholesky
 * @source textbook
 * @limits throws when the numbers of a group cannot belong together
 */
function rootOf(group){
 if(roots.has(group))return roots.get(group)
 const C=group.covariance,n=C.length,K=C.map(()=>new Array(n).fill(0))
 for(let i=0;i<n;i++)for(let j=0;j<=i;j++){let s=C[i][j];for(let k=0;k<j;k++)s-=K[i][k]*K[j][k];if(i===j){if(!(s>1e-9))throw Error('The links of this group contradict each other.');K[i][i]=sqrt(s)}else K[i][j]=s/K[j][j]}
 roots.set(group,K);return K
}

/** Draws a random head.
 * @param {number} seed - the same seed gives the same head [none]
 * @param {object} locks - numbers that are fixed, named as in `headShape`; `sex` too [mm, degrees]
 * @param {string} group - key of `groups`; without it Black men or Black women, half and half [none]
 * @param {Function} draw - (purpose, index) -> even random number between 0 and 1; `evenRandom(seed)` when left out [none]
 * @returns {object} settings for `headShape`: sex and all numbers [mm, degrees]
 * @equation x = mean + K z; then x_M + C_MG C_GG^-1 (lock - x_G). The second step gives exactly the distribution of the rest once the locks are known, and an unlocked number moves smoothly with a lock
 * @source ANSUR II and `extras`; second step: Matheron's rule
 * @limits see limits: people-normal, people-redraw
 */
export function drawHead(seed,locks={},group,draw=evenRandom(seed)){
 const sex=locks.sex??(group?groupOf(group).sex:draw('head sex',0)<.5?'male':'female'),g=groupOf(group??sex),K=rootOf(g),{names,mean,sd}=g
 if(locks.sex&&group&&g.sex!==locks.sex)throw Error(`The group "${group}" does not hold ${locks.sex==='male'?'men':'women'}.`)
 const z=names.map((_,i)=>normalOf(draw('head size',i))),free={}
 names.forEach((name,i)=>{let s=mean[i];for(let k=0;k<=i;k++)s+=K[i][k]*z[k];free[name]=s})
 const fixed=Object.fromEntries(Object.entries(locks).filter(([k,v])=>names.includes(k)&&v!==undefined)),out=follow(free,fixed,g)
 const again=(name,fits)=>{const i=names.indexOf(name);for(let n=1;fixed[name]===undefined&&!fits(out[name])&&n<60;n++)out[name]=mean[i]+sd[i]*normalOf(draw('head '+name,n))}
 again('hairlineHeight',x=>x<=out.earToTop-highest);again('hairlineWidth',x=>x<=widest*out.breadth);again('templeRecession',x=>x>=lowest-out.hairlineHeight)
 return {sex,...out}
}
