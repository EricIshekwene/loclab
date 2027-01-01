// Everything that can happen to a head on a certain day, as one list. The interface builds its forms from `eventKinds`,
// saved files are checked with `checkEvents`, and the engine carries the events out in the order of day and place in the list.
//
//   {id, day, kind, where, ...options}     where: {locs: [ids]}, {region: name} or nothing for the whole head
//
// `day` = age of the head: what happens on day 100 is done when the head is 100 days old. A night on day 100 is the night that ends then.
// `ready` tells whether the engine already works with a kind, and with each of its options. What is not ready is refused with a clear
// sentence, so nobody believes that something was simulated that was not. An option that is not ready only takes its usual value.
// Habits (a wash every n days, a cover at night) are values of the person and make their own events; a single event of the same kind
// on the same day takes their place, and after a wash or a retwist of the whole head the next one is counted from there.
// Where a number comes from: `who`, `source`, `url` in words (sources.js), `ids` = rows of the research files behind it.
import {sources as S} from './sources.js'
const measured='measured',derived='derived',professional='professional',assumption='assumption'
const from=([source,ids])=>({...source,...(ids&&{ids})})
const number=(key,label,unit,value,min,max,step,evidence,source,help='',ready=true)=>({key,label,unit,value,min,max,step,evidence,...from(source),help,ready})
const choice=(key,label,options,value,evidence,source,help='',ready=true)=>({key,label,options,value,evidence,...from(source),help,ready})
const later=false
const kind=(group,kind,label,help,options,more={})=>Object.freeze({group,kind,label,help,options:Object.freeze(options),where:'any',ready:false,...more})

/** Parts of the head that `where.region` knows. */
export const regions=Object.freeze(['front','crown','left side','right side','back','nape'])

/** What a hand takes away with a hair that it pulls out or breaks. */
const comesAway=choice('away','Comes away',['What the loc does not hold','All of it','Nothing at first'],0,'input',[S.choice],'"Nothing at first": it lies in the loc like a hair that fell by itself, and drops out within two weeks if nothing holds it.')

/** @type {object[]} {kind, label, group, help, options, where: 'any' | 'locs' | 'head', ready} */
export const eventKinds=Object.freeze([
 kind('Washing','wash','Wash','Wet, soapy hair is rubbed with the fingers. The strongest strokes that hair gets. Water also opens a twist.',[
  number('minutes','Rubbing','min',3,0,20,.5,professional,[S.washRubs,'07-LIF-D13, W15, W24'],'All rounds together. About 20 rubs per place in 3 minutes.'),
  number('pressure','Hand','N',5,1,15,.5,assumption,[S.washHand,'07-LIF-X07, D14'],'3 is gentle, 5 normal, 10 hard.'),
  choice('product','With',['Water','Shampoo','Shampoo and conditioner'],1,measured,[S.knots,'03-FRI-032'],'Conditioner takes about 30 % of the friction between wet hairs away, so holds slip open more easily. Water and shampoo do the same here: what they take out of the hair is not simulated yet.')],{ready:true}),
 kind('Washing','dry','Dry','Hair keeps the shape in which it dries until it gets wet again.',[
  choice('how','How',['In the air','Towel','Hood dryer','Blow dryer'],0,professional,[S.drying,'03-FRI-084, 088']),number('minutes','For','min',0,0,600,5,professional,[S.drying,'03-FRI-088'],'0 = until it is dry. A loc in the air takes 4 to 24 hours.')]),
 kind('Washing','deepclean','Deep clean','A long bath that takes old product and lint out of the locs.',[number('minutes','Bath','min',30,5,120,5,professional,[S.advice,'08-wear'])]),
 kind('Products','product','Put on product','Gel holds until it is washed out. Oil makes hair slide.',[
  choice('what','What',['Gel','Oil','Wax','Leave-in conditioner','Spray'],0,professional,[S.advice,'03-FRI-024 to 029']),number('grams','Amount','g',4,.5,50,.5,professional,[S.advice,'07-LIF-W34'],'For the whole head.')]),
 kind('Life','sleep','Night','About 600 small movements a night, shared between the sides and the back.',[
  choice('cover','Hair lies on',['Cotton pillow','Satin or silk pillow','Satin bonnet'],0,assumption,[S.silk,'07-LIF-S15, X04'],'Cotton grips hair about 1.7 times as well as hair grips hair, silk about 1.1 times. A bonnet goes along with half of the movements (assumption).'),
  number('hours','In bed','h',7.5,0,14,.5,measured,[S.sleep,'07-LIF-S05']),
  choice('side','Mostly on',['Left side','Right side','Back','Front','Changing'],4,measured,[S.sleep,'07-LIF-S01 to S03'],'Mostly = 80 % of the night (assumption).')],{where:'head',ready:true,first:1}),
 kind('Life','move','Sport or movement','Sweat wets the roots. Hanging length swings.',[number('minutes','For','min',45,1,600,1,measured,[S.moving,'07-LIF-M15']),choice('what','What',['Walking','Running','Dancing'],1,measured,[S.moving,'07-LIF-M08 to M11'])],{where:'head'}),
 kind('Life','style','Wear a hairstyle','Holds locs together and pulls at the roots.',[choice('what','What',['Ponytail','Bun','Barrel twist','Two strand twist'],0,professional,[S.advice,'06-RTS']),
  number('tightness','Pull per loc','N',1,0,10,.1,assumption,[S.nobody]),number('hours','For','h',10,.5,2000,.5,'input',[S.choice])]),
 kind('Life','hat','Hat or helmet','Presses hair flat and rubs it.',[number('hours','For','h',4,.5,24,.5,'input',[S.choice]),choice('what','What',['Cap','Wool hat','Helmet'],0,measured,[S.helmet,'07-LIF-H01'])]),
 kind('Life','swim','Swim','Water pulls at the locs, salt or chlorine wears the hair.',[number('minutes','For','min',45,5,300,5,'input',[S.choice]),choice('water','Water',['Pool','Sea','Lake'],0,measured,[S.pool,'07-LIF-D18, A02'])],{where:'head'}),
 kind('Life','rain','Rain','Wets the hair and opens twists. Nothing rubs.',[number('minutes','For','min',10,1,240,1,derived,[S.rain],'Moderate rain. Ten minutes bring about as much water as the hair of a head can take up.')],{where:'head',ready:true}),
 kind('Care','retwist','Retwist','Loose hair is gathered to its own loc, turned and dried. The first inch of the loc is turned with it.',[
  choice('how','How',['Palm roll','Comb','Fingers'],0,professional,[S.retwisting,'06-RTS-P01 to P04']),number('turns','Turns','',5,1,20,1,professional,[S.retwisting,'06-RTS-P01, P02'],'',later),number('gel','Gel','g',10,0,60,1,professional,[S.retwisting,'06-RTS-P18'],'For the whole head.',later),choice('clips','Clips while drying',['No','Yes'],1,professional,[S.retwisting,'06-RTS-P17'],'',later)],{ready:true}),
 kind('Care','interlock','Interlock','The tip of the loc is pulled through its own root. Water does not open it.',[choice('pattern','Pattern',['2-point','3-point','4-point'],2,professional,[S.interlocking,'06-RTS-I04, I07'],'',later),number('passes','Passes','',0,0,20,1,professional,[S.interlocking,'06-RTS-I12'],'0 = until the tool no longer passes.',later)],{ready:true}),
 kind('Care','crochet','Crochet','A fine hook pulls loose hair into the loc.',[number('passes','Passes per strand','',3,1,20,1,professional,[S.crochet,'06-RTS-I09'])]),
 kind('Care','separate','Separate roots','A hand goes along the parts, from the skin outward. Each hair that crosses slides out or breaks. Where they hold together more than the hand pulls, the locs stay joined.',[
  number('force','Hand','N',6,.5,40,.5,derived,[S.separatePull,'06-RTS-S, D'],'6 is an easy pull with two fingers, 15 a hard one.'),number('liftMm','Height above the skin','mm',2,0,60,.5,professional,[S.separating,'06-RTS-S02'],'Where the finger goes in. What crosses below stays.'),
  choice('tool','With',['Fingers','Steel comb tail','Hook'],0,assumption,[S.separating,'06-RTS-S02, S05, S21'],'Fingers load a stretch of 25 mm at once, the tail of a comb opens it strand by strand (5 mm), a hook takes a few hairs (2 mm). The three lengths are assumptions.'),choice('damp','Hair',['Dry','Damp'],0,professional,[S.separating,'06-RTS-S11, S12'],'Damp hair slides out at 0.54 of the force and breaks at 0.8 of it, so more of it comes out whole. Locticians do not agree on which is better.'),number('speed','Speed','mm/s',20,1,300,1,assumption,[S.nobody],'',later)],{ready:true}),
 kind('Care','trimfuzz','Trim loose ends','Cuts hair that stands out from the loc.',[number('mm','Shorter than','mm',2,.5,20,.5,'input',[S.choice])]),
 kind('Changes','habits','New habits','From this day on the head is cared for in another way.',[
  number('washEvery','Washed every','days',14,1,3650,1,professional,[S.washing,'07-D01, W01 to W10']),number('retwistEvery','Retwisted every','weeks',5,0,520,1,professional,[S.retwist,'06-P10, P12, P19'],'0 = never again.'),
  choice('retwistBy','Retwisted by',['Palm roll','Comb twist','Interlock'],0,'input',[S.choice]),choice('nightCover','Sleeps on',['Cotton','Satin or silk','Satin bonnet'],1,'input',[S.choice]),
  choice('separateBy','Roots separated',['Never','With a retwist','After every wash too','Every day'],1,'input',[S.separateHabit,'06-RTS-S16, S17'])],{where:'head',ready:true}),
 kind('Changes','start','Start locs','Makes locs out of loose hair.',[choice('how','How',['Comb coils','Two strand twists','Palm roll','Braids','Interlock','Freeform','Backcomb'],0,professional,[S.advice,'05-stages']),number('count','Number of locs','',134,5,800,1,professional,[S.advice,'05-stages'])],{where:'head'}),
 kind('Changes','combine','Combine locs','Two or more locs become one from now on.',[number('fromMm','From the skin up to','mm',30,0,1500,1,professional,[S.advice,'06-RTS-J20'])],{where:'locs'}),
 kind('Changes','split','Split a loc','One loc is torn or cut into two along its length.',[number('upToMm','From the skin up to','mm',30,0,1500,1,professional,[S.advice,'06-RTS-S09'])],{where:'locs'}),
 kind('Changes','cut','Cut','Takes the ends off. Every hair that is cut has a blunt end there.',[number('fromTipMm','Off the end','mm',10,1,1500,1,'input',[S.choice],'More than the loc is long leaves only stubble.')],{ready:true}),
 kind('Changes','newpart','New parts','Hair is sorted to a new grid.',[number('count','Number of locs','',134,5,800,1,professional,[S.advice,'06-RTS-R03'])],{where:'head'}),
 kind('Changes','addhair','Add hair','Hair from outside is worked into the ends.',[number('mm','Length','mm',150,10,900,5,professional,[S.advice,'05-stages'])],{where:'locs'}),
 kind('Changes','repair','Repair a thin place','Loose hair is hooked in where the loc is thin.',[number('atMm','At','mm',10,0,1500,1,professional,[S.advice,'06-RTS'])],{where:'locs'}),
 kind('Changes','closetip','Close the end','The end is hooked or curled shut.',[],{where:'any'}),
 kind('Changes','combout','Comb out','Opens locs with conditioner and a comb.',[number('minutes','Per loc','min',20,1,240,1,professional,[S.advice,'05-stages'])]),
 kind('Hair and body','pluck','Pull out single hairs','They come out with the root and grow back by their own clock.',[number('hairs','Hairs','',1,1,100000,1,'input',[S.choice]),comesAway],{ready:true}),
 kind('Hair and body','snap','Break single hairs','The end comes off. The rest stands in the scalp and grows on.',[number('hairs','Hairs','',1,1,100000,1,'input',[S.choice],'Which ones is chance.'),number('leftMm','Left on the scalp','mm',10,0,3000,.5,'input',[S.choice],'Measured along the hair. Hairs that are shorter stay as they are.'),comesAway],{ready:true}),
 kind('Hair and body','cutloose','Cut loose hair','All hair that belongs to no loc is cut to one length.',[number('mm','To','mm',10,1,3000,1,'input',[S.choice])],{ready:true}),
 kind('Hair and body','shed','Sudden shedding','A share of the growing hairs goes to rest at once and falls 2 to 3 months later.',[number('share','Share','%',20,1,100,1,'input',[S.choice])],{where:'head',ready:true}),
 kind('Hair and body','childbirth','Birth of a child','More hairs than usual go to rest, seen about four months later.',[number('share','More hairs at rest','%',3,0,40,.5,measured,[S.birth,'01-I07'],'Points on top of the usual share, four months after the birth. Small on average, large in a few women.')],{where:'head',ready:true}),
 kind('Hair and body','medicine','Medicine that stops growth','Growing hairs break off or fall within weeks.',[number('share','Share','%',90,1,100,1,professional,[S.advice,'08-wear'])],{where:'head'}),
 kind('Hair and body','heat','Heat','Flat iron or hot dryer. Weakens hair and loosens the curl.',[number('degrees','Heat','°C',180,60,240,5,'input',[S.choice]),number('seconds','For','s',10,1,600,1,'input',[S.choice])]),
 kind('Hair and body','colour','Bleach or colour','Weakens hair and roughens it.',[choice('what','What',['Bleach','Permanent colour','Henna'],0,'input',[S.choice])]),
 kind('Hair and body','snag','Snag','A loc is caught and pulled.',[number('force','Pull','N',20,1,300,1,assumption,[S.nobody])],{where:'locs'}),
])
/** The same list by name. */
export const eventKind=Object.freeze(Object.fromEntries(eventKinds.map(k=>[k.kind,k])))

/** Checks a list of events, fills in what was left out and sorts it by day. Never changes the list that is given.
 * @param {object[]} list - events as described above
 * @param {{anything?:boolean}} [o] - anything: accept kinds the engine cannot do yet (for saved files that are only shown)
 * @returns {object[]} new list: each with id, day, order, kind, where and all options. `pluck` and `snap` on one loc may name the hairs: `holes` = their numbers in the section; `leftMm` of `snap` is then one number for all of them or a list
 * @throws {Error} with the first thing that is wrong, in a sentence for the person in front of the screen
 */
export function checkEvents(list,{anything=false}={}){
 if(!Array.isArray(list))throw new Error('Events have to be a list.')
 const ids=new Set(list.map(e=>e?.id).filter(id=>id!==undefined));if(ids.size!==list.filter(e=>e?.id!==undefined).length)throw new Error('Two events have the same number.')
 let next=1;const out=list.map((e,k)=>{
  if(!e||typeof e!=='object')throw new Error(`Event ${k+1} is empty.`)
  const {id,day,order,kind,where,...given}=e,K=eventKind[kind];if(!K)throw new Error(`Event ${k+1}: "${kind}" is not known.`)
  if(!K.ready&&!anything)throw new Error(`"${K.label}" is planned, but the engine cannot do it yet.`)
  if(!Number.isInteger(day)||day<(K.first??0))throw new Error(`${K.label}: the day has to be a whole number from ${K.first??0} on.`)
  let place;if(where!==undefined&&where!==null){
   if(K.where==='head')throw new Error(`${K.label} always concerns the whole head.`)
   const {locs,region}=where;if((locs===undefined)===(region===undefined))throw new Error(`${K.label}: give either locs or a part of the head.`)
   if(region!==undefined&&!regions.includes(region))throw new Error(`${K.label}: there is no part called "${region}".`)
   if(locs!==undefined&&(!Array.isArray(locs)||!locs.length||new Set(locs).size!==locs.length))throw new Error(`${K.label}: the list of locs is empty or names one twice.`)
   if(region!==undefined&&K.where==='locs')throw new Error(`${K.label} needs the names of the locs.`)
   place=region!==undefined?{region}:{locs:[...locs]}
  }else if(K.where==='locs')throw new Error(`${K.label} needs the names of the locs.`)
  if(kind==='combine'&&place.locs.length<2)throw new Error('Combine locs: name at least two.')
  const options={},single=given.holes!==undefined&&(kind==='pluck'||kind==='snap');if(single){
   const {holes,leftMm}=given;delete given.holes;if(!Array.isArray(holes)||!holes.length||!holes.every(k=>Number.isInteger(k)&&k>=0)||new Set(holes).size!==holes.length||place?.locs?.length!==1)throw new Error(`${K.label}: hairs are named by the numbers of their holes, each once, for one loc at a time.`)
   options.holes=[...holes];given.hairs=holes.length;if(Array.isArray(leftMm)){if(kind!=='snap'||leftMm.length!==holes.length||!leftMm.every(x=>typeof x==='number'&&x>=0&&x<Infinity))throw new Error(`${K.label}: give one length for each hair.`);options.leftMm=[...leftMm];delete given.leftMm}
  }
  for(const o of K.options){
   if(options[o.key]!==undefined)continue
   const x=given[o.key]??o.value;delete given[o.key]
   if(o.options?!(Number.isInteger(x)&&x>=0&&x<o.options.length):!(typeof x==='number'&&x>=o.min&&x<=o.max))throw new Error(`${K.label}: ${o.label} ${o.options?`has the choices 0 to ${o.options.length-1}`:`goes from ${o.min} to ${o.max}${o.unit?' '+o.unit:''}`}, not ${x}.`)
   if(!o.ready&&K.ready&&!anything&&x!==o.value)throw new Error(`${K.label}: "${o.label}" is planned, but the engine does not use it yet.`)
   options[o.key]=x
  }
  const extra=Object.keys(given)[0];if(extra)throw new Error(`${K.label} has no "${extra}".`)
  while(id===undefined&&ids.has(next))next++;if(id===undefined)ids.add(next)
  return {id:id??next,day,order:k,kind,...(place&&{where:place}),...options}
 })
 return out.sort((a,b)=>a.day-b.day||a.order-b.order).map((e,k)=>({...e,order:k}))
}
