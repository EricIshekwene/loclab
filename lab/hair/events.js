// Everything that can happen to a head on a certain day, as one list. The interface builds its forms from `eventKinds`,
// saved files are checked with `checkEvents`, and the engine carries the events out in the order of day and place in the list.
//
//   {id, day, kind, where, ...options}     where: {locs: [ids]}, {region: name} or nothing for the whole head
//
// `ready` tells whether the engine already works with it. What is not ready is refused with a clear sentence, so nobody
// believes that something was simulated that was not. Habits (a wash every n days, a cover at night) are values of the
// person and make their own events; a single event of the same kind on the same day takes their place.
const measured='measured',derived='derived',professional='professional',assumption='assumption'
const number=(key,label,unit,value,min,max,step,evidence,source,help='')=>({key,label,unit,value,min,max,step,evidence,source,help})
const choice=(key,label,options,value,evidence,source,help='')=>({key,label,options,value,evidence,source,help})
const kind=(group,kind,label,help,options,more={})=>Object.freeze({group,kind,label,help,options:Object.freeze(options),where:'any',ready:false,...more})

/** Parts of the head that `where.region` knows. */
export const regions=Object.freeze(['front','crown','left side','right side','back','nape'])

/** @type {object[]} {kind, label, group, help, options, where: 'any' | 'locs' | 'head', ready} */
export const eventKinds=Object.freeze([
 kind('Washing','wash','Wash','Wet, soapy hair is rubbed with the fingers. The strongest strokes that hair gets.',[
  number('minutes','Rubbing','min',3,0,20,.5,professional,'07-LIF-D13, W15, W24','All rounds together. About 20 rubs per place in 3 minutes.'),
  number('pressure','Hand','N',5,1,15,.5,assumption,'07-LIF-X07','3 is gentle, 5 normal, 10 hard.'),
  choice('product','With',['Water','Shampoo','Shampoo and conditioner'],1,professional,'03-FRI-032','Conditioner takes a third of the friction away.')]),
 kind('Washing','dry','Dry','Hair keeps the shape in which it dries until it gets wet again.',[
  choice('how','How',['In the air','Towel','Hood dryer','Blow dryer'],0,professional,'03-FRI-084, 088'),number('minutes','For','min',0,0,600,5,professional,'03-FRI-088','0 = until it is dry. A loc in the air takes 4 to 24 hours.')]),
 kind('Washing','deepclean','Deep clean','A long bath that takes old product and lint out of the locs.',[number('minutes','Bath','min',30,5,120,5,professional,'08-wear')]),
 kind('Products','product','Put on product','Gel holds until it is washed out. Oil makes hair slide.',[
  choice('what','What',['Gel','Oil','Wax','Leave-in conditioner','Spray'],0,professional,'03-FRI-024 to 029'),number('grams','Amount','g',4,.5,50,.5,professional,'07-LIF-W34','For the whole head.')]),
 kind('Life','sleep','Night','About 600 small movements a night, shared between the sides and the back.',[
  choice('cover','Cover',['Cotton pillow','Silk pillow','Satin bonnet','None'],0,assumption,'07-LIF-S15, X04'),number('hours','Hours','h',7.5,0,14,.5,measured,'07-LIF-S05'),
  choice('side','Mostly on',['Left side','Right side','Back','Front','Changing'],4,measured,'07-LIF-S01 to S03')],{where:'head'}),
 kind('Life','move','Sport or movement','Sweat wets the roots. Hanging length swings.',[number('minutes','For','min',45,1,600,1,measured,'07-LIF-M15'),choice('what','What',['Walking','Running','Dancing'],1,measured,'07-LIF-M08 to M11')],{where:'head'}),
 kind('Life','style','Wear a hairstyle','Holds locs together and pulls at the roots.',[choice('what','What',['Ponytail','Bun','Barrel twist','Two strand twist'],0,professional,'06-RTS'),
  number('tightness','Pull per loc','N',1,0,10,.1,assumption,'no measurement found'),number('hours','For','h',10,.5,2000,.5,professional,'free choice')]),
 kind('Life','hat','Hat or helmet','Presses hair flat and rubs it.',[number('hours','For','h',4,.5,24,.5,professional,'free choice'),choice('what','What',['Cap','Wool hat','Helmet'],0,measured,'07-LIF-H01')]),
 kind('Life','swim','Swim','Water pulls at the locs, salt or chlorine wears the hair.',[number('minutes','For','min',45,5,300,5,professional,'free choice'),choice('water','Water',['Pool','Sea','Lake'],0,measured,'07-LIF-D18, A02')],{where:'head'}),
 kind('Life','rain','Rain','Wets the hair and takes twist out.',[number('minutes','For','min',10,1,240,1,professional,'free choice')],{where:'head'}),
 kind('Care','retwist','Retwist','Loose hair is gathered to its own loc, turned and dried.',[
  choice('how','How',['Palm roll','Comb','Fingers'],0,professional,'06-RTS-P01 to P04'),number('turns','Turns','',5,1,20,1,professional,'06-RTS-P01, P02'),number('gel','Gel','g',10,0,60,1,professional,'06-RTS-P18','For the whole head.'),choice('clips','Clips while drying',['No','Yes'],1,professional,'06-RTS-P17')]),
 kind('Care','interlock','Interlock','The tip of the loc is pulled through its own root.',[choice('pattern','Pattern',['2-point','3-point','4-point'],2,professional,'06-RTS-I04, I07'),number('passes','Passes','',0,0,20,1,professional,'06-RTS-I12','0 = until the tool no longer passes.')]),
 kind('Care','crochet','Crochet','A fine hook pulls loose hair into the loc.',[number('passes','Passes per strand','',3,1,20,1,professional,'06-RTS-I09')]),
 kind('Care','separate','Separate roots','Hair that crosses a part is drawn out, broken or left. The result is a list.',[
  choice('tool','With',['Fingers','Steel comb tail','Hook'],0,professional,'06-RTS-S02, S21'),choice('damp','Hair',['Dry','Damp'],1,professional,'06-RTS-S11, S12'),number('liftMm','Height above the skin','mm',2,0,60,.5,professional,'06-RTS-S02'),number('speed','Speed','mm/s',20,1,300,1,assumption,'no measurement found')]),
 kind('Care','trimfuzz','Trim loose ends','Cuts hair that stands out from the loc.',[number('mm','Shorter than','mm',2,.5,20,.5,professional,'free choice')]),
 kind('Changes','start','Start locs','Makes locs out of loose hair.',[choice('how','How',['Comb coils','Two strand twists','Palm roll','Braids','Interlock','Freeform','Backcomb'],0,professional,'05-stages'),number('count','Number of locs','',134,5,800,1,professional,'05-stages')],{where:'head'}),
 kind('Changes','combine','Combine locs','Two or more locs become one from now on.',[number('fromMm','From the skin up to','mm',30,0,1500,1,professional,'06-RTS-J20')],{where:'locs'}),
 kind('Changes','split','Split a loc','One loc is torn or cut into two along its length.',[number('upToMm','From the skin up to','mm',30,0,1500,1,professional,'06-RTS-S09')],{where:'locs'}),
 kind('Changes','cut','Cut','Takes the ends off.',[number('fromTipMm','Off the end','mm',10,1,1500,1,professional,'free choice')]),
 kind('Changes','newpart','New parts','Hair is sorted to a new grid.',[number('count','Number of locs','',134,5,800,1,professional,'06-RTS-R03')],{where:'head'}),
 kind('Changes','addhair','Add hair','Hair from outside is worked into the ends.',[number('mm','Length','mm',150,10,900,5,professional,'05-stages')],{where:'locs'}),
 kind('Changes','repair','Repair a thin place','Loose hair is hooked in where the loc is thin.',[number('atMm','At','mm',10,0,1500,1,professional,'06-RTS')],{where:'locs'}),
 kind('Changes','closetip','Close the end','The end is hooked or curled shut.',[],{where:'any'}),
 kind('Changes','combout','Comb out','Opens locs with conditioner and a comb.',[number('minutes','Per loc','min',20,1,240,1,professional,'05-stages')]),
 kind('Hair and body','pluck','Pull out single hairs','They come out with the root and grow back by their own clock.',[number('hairs','Hairs','',1,1,100000,1,'input','free choice')],{where:'any',ready:true}),
 kind('Hair and body','cutloose','Cut loose hair','All loose hair is cut to one length.',[number('mm','To','mm',10,1,3000,1,'input','free choice')],{ready:true}),
 kind('Hair and body','shed','Sudden shedding','A share of the growing hairs goes to rest at once and falls 2 to 3 months later.',[number('share','Share','%',20,1,100,1,measured,'01-I07')],{where:'head',ready:true}),
 kind('Hair and body','childbirth','Birth of a child','More hairs than usual go to rest, seen about four months later.',[number('share','Extra share at rest','%',3,0,40,.5,measured,'01-I07')],{where:'head',ready:true}),
 kind('Hair and body','medicine','Medicine that stops growth','Growing hairs break off or fall within weeks.',[number('share','Share','%',90,1,100,1,professional,'08-wear')],{where:'head'}),
 kind('Hair and body','heat','Heat','Flat iron or hot dryer. Weakens hair and loosens the curl.',[number('degrees','Heat','°C',180,60,240,5,measured,'08-wear'),number('seconds','For','s',10,1,600,1,professional,'free choice')]),
 kind('Hair and body','colour','Bleach or colour','Weakens hair and roughens it.',[choice('what','What',['Bleach','Permanent colour','Henna'],0,measured,'08-wear')]),
 kind('Hair and body','snag','Snag','A loc is caught and pulled.',[number('force','Pull','N',20,1,300,1,assumption,'no measurement found')],{where:'locs'}),
])
/** The same list by name. */
export const eventKind=Object.freeze(Object.fromEntries(eventKinds.map(k=>[k.kind,k])))

/** Checks a list of events, fills in what was left out and sorts it by day. Never changes the list that is given.
 * @param {object[]} list - events as described above
 * @param {{anything?:boolean}} [o] - anything: accept kinds the engine cannot do yet (for saved files that are only shown)
 * @returns {object[]} new list: each with id, day, order, kind, where and all options
 * @throws {Error} with the first thing that is wrong, in a sentence for the person in front of the screen
 */
export function checkEvents(list,{anything=false}={}){
 if(!Array.isArray(list))throw new Error('Events have to be a list.')
 const ids=new Set(list.map(e=>e?.id).filter(id=>id!==undefined));if(ids.size!==list.filter(e=>e?.id!==undefined).length)throw new Error('Two events have the same number.')
 let next=1;const out=list.map((e,k)=>{
  if(!e||typeof e!=='object')throw new Error(`Event ${k+1} is empty.`)
  const {id,day,order,kind,where,...given}=e,K=eventKind[kind];if(!K)throw new Error(`Event ${k+1}: "${kind}" is not known.`)
  if(!K.ready&&!anything)throw new Error(`"${K.label}" is planned, but the engine cannot do it yet.`)
  if(!Number.isInteger(day)||day<0)throw new Error(`${K.label}: the day has to be a whole number from 0 on.`)
  let place;if(where!==undefined&&where!==null){
   if(K.where==='head')throw new Error(`${K.label} always concerns the whole head.`)
   const {locs,region}=where;if((locs===undefined)===(region===undefined))throw new Error(`${K.label}: give either locs or a part of the head.`)
   if(region!==undefined&&!regions.includes(region))throw new Error(`${K.label}: there is no part called "${region}".`)
   if(locs!==undefined&&(!Array.isArray(locs)||!locs.length||new Set(locs).size!==locs.length))throw new Error(`${K.label}: the list of locs is empty or names one twice.`)
   if(region!==undefined&&K.where==='locs')throw new Error(`${K.label} needs the names of the locs.`)
   place=region!==undefined?{region}:{locs:[...locs]}
  }else if(K.where==='locs')throw new Error(`${K.label} needs the names of the locs.`)
  if(kind==='combine'&&place.locs.length<2)throw new Error('Combine locs: name at least two.')
  const options={};for(const o of K.options){
   const x=given[o.key]??o.value;delete given[o.key]
   if(o.options?!(Number.isInteger(x)&&x>=0&&x<o.options.length):!(typeof x==='number'&&x>=o.min&&x<=o.max))throw new Error(`${K.label}: ${o.label} ${o.options?`has the choices 0 to ${o.options.length-1}`:`goes from ${o.min} to ${o.max}${o.unit?' '+o.unit:''}`}, not ${x}.`)
   options[o.key]=x
  }
  const extra=Object.keys(given)[0];if(extra)throw new Error(`${K.label} has no "${extra}".`)
  while(id===undefined&&ids.has(next))next++;if(id===undefined)ids.add(next)
  return {id:id??next,day,order:k,kind,...(place&&{where:place}),...options}
 })
 return out.sort((a,b)=>a.day-b.day||a.order-b.order).map((e,k)=>({...e,order:k}))
}
