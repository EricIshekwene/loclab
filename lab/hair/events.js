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
// Where a number comes from: `who`, `source`, `url` in words (sources.js), `ids` = rows of the research files behind it. `fact` = what is
// known about hair before and after such a thing, with its source; `evidence` "assumption" says that nobody knows it.
import {sources as S} from './sources.js'
import {variables} from './variables.js'
const measured='measured',established='established',derived='derived',professional='professional',assumption='assumption'
const from=([source,ids])=>({...source,...(ids&&{ids})})
const number=(key,label,unit,value,min,max,step,evidence,source,help='',ready=true)=>({key,label,unit,value,min,max,step,evidence,...from(source),help,ready})
const choice=(key,label,options,value,evidence,source,help='',ready=true)=>({key,label,options,value,evidence,...from(source),help,ready})
const later=false
const kind=(group,kind,label,help,options,more={})=>Object.freeze({group,kind,label,help,options:Object.freeze(options),where:'any',ready:false,...more})

/** Parts of the head that `where.region` knows. */
export const regions=Object.freeze(['front','crown','left side','right side','back','nape'])

/** What a hand takes away with a hair that it pulls out or breaks. */
const comesAway=choice('away','Comes away',['What the loc does not hold','All of it','Nothing at first'],0,'input',[S.choice],'"Nothing at first": it lies in the loc like a hair that fell by itself, and drops out within two weeks if nothing holds it.')
/** Options that many kinds share. */
const starts=variables.find(v=>v.key==='start').options
const part=choice('part','Part of the loc',['All of it','New growth','All but the new growth','The ends'],0,'input',[S.choice],'New growth = the 40 mm beside the skin, ends = the last 50 mm.')
const again=[number('every','Again every','days',0,0,3650,1,'input',[S.choice],'0 = only once.'),number('times','How often','',0,0,10000,1,'input',[S.choice],'0 = for ever. Only counts when it comes again.')]
/** What is known about a loc before and after such a thing, or that nobody knows it. */
const fact=(text,evidence,source)=>({fact:Object.freeze({text,evidence,...from(source)})}),unknown=text=>fact(text,assumption,[S.nobody])

/** @type {object[]} {kind, label, group, help, options, where: 'any' | 'locs' | 'head', ready, fact: {text, evidence, who, source, url}} */
export const eventKinds=Object.freeze([
 kind('Washing','wash','Wash','Wet, soapy hair is rubbed with the fingers. The strongest strokes that hair gets. Water also opens a twist.',[
  number('minutes','Rubbing','min',3,0,20,.5,professional,[S.washRubs,'07-LIF-D13, W15, W24'],'All rounds together. About 20 rubs per place in 3 minutes.'),
  number('pressure','Hand','N',5,1,15,.5,assumption,[S.washHand,'07-LIF-X07, D14'],'3 is gentle, 5 normal, 10 hard.'),
  choice('product','With',['Water','Shampoo','Shampoo and conditioner'],1,measured,[S.knots,'03-FRI-032'],'Shampoo takes nine tenths of the grease out, water a fifth (assumptions). Conditioner takes about 30 % of the friction between wet hairs away, so holds slip open more easily.')],{ready:true,...fact('A palm-rolled root may come undone when it gets wet.',professional,[S.rolling,'06-P09'])}),
 kind('Washing','dry','Dry','What the last wash left wet dries in another way. Hair keeps the shape in which it dries until it gets wet again.',[
  choice('how','How',['In the air','Towel, then air','Hood dryer','Blow dryer'],0,professional,[S.drying,'03-FRI-084, 086, 088'],'A towel rubs, a blow dryer draws loose hair straight until the next wash.'),number('minutes','For','min',0,0,600,5,professional,[S.drying,'03-FRI-088'],'0 = until it is dry.')],{ready:true,...fact('A loc takes 4 to 24 hours to dry in the air and about one hour under a hood.',professional,[S.drying,'03-FRI-084, 086'])}),
 kind('Washing','deepclean','Deep clean','A long bath that takes old product, lint and mould out of the locs.',[number('minutes','Bath','min',30,5,120,5,assumption,[S.nobody],'Half an hour takes four fifths of the old product and half of the lint out (assumption).'),...again],{ready:true,...unknown('How much a bath takes out was never weighed.')}),
 kind('Products','product','Put on product','Gel holds until it is washed out. Oil makes hair slide. What the washes do not get out stays in the loc as old product.',[
  choice('what','What',['Gel','Oil','Wax','Leave-in conditioner','Spray'],0,professional,[S.advice,'03-FRI-024 to 029, 095, 096']),number('grams','Amount','g',4,.5,50,.5,professional,[S.advice,'07-LIF-W34'],'For the whole head.'),part,...again],{ready:true,...fact('Hair with grease on it rubs at least a quarter less than hair whose grease was washed out.',measured,[S.grease,'03-FRI-039'])}),
 kind('Life','sleep','Night','About 600 small movements a night, shared between the sides and the back.',[
  choice('cover','Hair lies on',['Cotton pillow','Satin or silk pillow','Satin bonnet'],0,assumption,[S.silk,'07-LIF-S15, X04'],'Cotton grips hair about 1.7 times as well as hair grips hair, silk about 1.1 times. A bonnet goes along with half of the movements (assumption).'),
  number('hours','In bed','h',7.5,0,14,.5,measured,[S.sleep,'07-LIF-S05']),
  choice('side','Mostly on',['Left side','Right side','Back','Front','Changing'],4,measured,[S.sleep,'07-LIF-S01 to S03'],'Mostly = 80 % of the night (assumption).')],{where:'head',ready:true,first:1,...fact('Cotton brakes hair one and a half times as much as silk does.',measured,[S.silk,'07-LIF-S15'])}),
 kind('Life','move','Sport or movement','Sweat wets the roots. Hanging locs swing and knock against each other.',[number('minutes','For','min',45,1,600,1,measured,[S.moving,'07-LIF-M15']),choice('what','What',['Walking','Running','Dancing'],1,measured,[S.moving,'07-LIF-M08 to M11']),...again],{where:'head',ready:true,...fact('Every running step shakes the head with 1.35 times the pull of the earth.',measured,[S.running,'07-LIF-M11'])}),
 kind('Life','style','Wear a hairstyle','Holds locs together and pulls at the roots. Where a band sits it rubs and presses the loc flat.',[choice('what','What',['Ponytail','Bun','Barrel twist','Two strand twist'],0,professional,[S.advice,'06']),
  number('tightness','Pull per loc','N',1,0,10,.1,assumption,[S.nobody],'1 N is the weight of 100 g.'),number('hours','For','h',10,.5,2000,.5,'input',[S.choice]),...again],{ready:true,...fact('Of women who mostly wear locs or twists 23 % had lost hair at places that are pulled.',measured,[S.traction,'08-I03'])}),
 kind('Life','hat','Hat, scarf or helmet','Presses hair and rubs it a little with every turn of the head.',[number('hours','For','h',4,.5,24,.5,'input',[S.choice]),choice('what','What',['Cap','Wool hat','Helmet','Satin scarf','Cotton turban'],0,measured,[S.helmet,'07-LIF-H01']),...again],{ready:true,...fact('A helmet presses with about 3 kPa on average, nearly as much as a head presses on a pillow.',measured,[S.helmet,'07-LIF-H01'])}),
 kind('Life','swim','Swim','Water pulls at the locs. Chlorine roughens and weakens the hair, salt makes it rub more until fresh water comes.',[number('minutes','For','min',45,5,300,5,'input',[S.choice]),choice('water','Water',['Pool','Sea','Lake'],0,measured,[S.pool,'07-LIF-D18, A02']),...again],{where:'head',ready:true,...fact('After thirty hours in chlorinated water hair rubbed 2.1 times as hard on hair.',measured,[S.chlorine,'08-C01, C02'])}),
 kind('Life','rain','Rain','Wets the hair and opens twists. Nothing rubs.',[number('minutes','For','min',10,1,240,1,derived,[S.rain],'Moderate rain. Ten minutes bring about as much water as the hair of a head can take up.'),...again],{where:'head',ready:true,...fact('Two weeks old two-strand twists were almost half as long after rain.',professional,[S.diary,'05-D17'])}),
 kind('Life','lice','Lice','The scalp itches, so nails rub over it many times a day.',[number('weeks','For','weeks',4,1,104,1,'input',[S.choice],'Twenty scratches a day (assumption).')],{where:'head',ready:true,...unknown('How much more people scratch was never counted.')}),
 kind('Care','retwist','Retwist','Loose hair is gathered to its own loc, turned and dried. The first inch of the loc is turned with it.',[
  choice('how','How',['Palm roll','Comb','Fingers'],0,professional,[S.retwisting,'06-P01 to P04']),number('turns','Turns','',5,1,20,1,professional,[S.retwisting,'06-P01, P02'],'Fewer turns leave it looser.'),number('gel','Gel','g',10,0,60,1,professional,[S.retwisting,'06-P18'],'For the whole head.'),choice('clips','Clips while drying',['No','Yes'],1,professional,[S.retwisting,'06-P17'],'Without them a fifth of the twist opens before it is dry (assumption).')],{ready:true,...fact('Fourteen people wrote how long it stayed neat: about 10 days, from 3 to 35.',derived,[S.retwist,'06-P19'])}),
 kind('Care','interlock','Interlock','The tip of the loc is pulled through its own root. Water does not open it.',[choice('pattern','Pattern',['2-point','3-point','4-point'],2,professional,[S.interlocking,'06-I04, I05, I07'],'Two ways in turn split the root into two strands.'),number('passes','Passes','',0,0,20,1,professional,[S.interlocking,'06-I01, I12'],'0 = until the tool no longer passes.')],{ready:true,...fact('One person wrote that it lasts 6 to 8 weeks, where a palm roll lasted one to one and a half.',professional,[S.retwist,'06-I11'])}),
 kind('Care','crochet','Crochet','A fine hook pulls loose hair into the loc. Near the skin it now and then catches a hair of the next loc.',[number('passes','Passes per strand','',3,1,20,1,professional,[S.crochet,'06-I09']),part,...again],{ready:true,...fact('Hooks often grasp hairs of the next loc, which then grow together.',professional,[S.hook,'06-J20'])}),
 kind('Care','separate','Separate roots','A hand goes along the parts, from the skin outward. Each hair that crosses slides out or breaks. Where they hold together more than the hand pulls, the locs stay joined. A part is open when no hair crosses it any more.',[
  number('force','Hand','N',6,.5,40,.5,derived,[S.separatePull,'06-S, D'],'6 is an easy pull with two fingers, 15 a hard one.'),number('liftMm','Height above the skin','mm',2,0,60,.5,professional,[S.separating,'06-S02'],'Where the finger goes in. What crosses below stays.'),
  choice('tool','With',['Fingers','Steel comb tail','Hook','Scissors'],0,assumption,[S.separating,'06-S02, S05, S21'],'Fingers load a stretch of 25 mm at once, the tail of a comb opens it strand by strand (5 mm), a hook takes a few hairs (2 mm). The three lengths are assumptions. Scissors cut every hair that crosses.'),choice('damp','Hair',['Dry','Damp'],0,professional,[S.separating,'06-S11, S12'],'Damp hair slides out at 0.54 of the force and breaks at 0.8 of it, so more of it comes out whole. Locticians do not agree on which is better.'),number('speed','Speed','mm/s',20,1,300,1,measured,[S.fast],'Hair that is loaded ten times as fast bears 15 % more before it breaks. Friction hardly depends on the speed.'),...again],{ready:true,...fact('Locs that had grown together over 3 to 10 cm after one or two years could only be cut apart.',professional,[S.crochet,'06-J10'])}),
 kind('Care','trimfuzz','Trim loose ends','Cuts hair that stands out from the loc.',[number('mm','Shorter than','mm',2,.5,20,.5,'input',[S.choice]),...again],{ready:true,...unknown('How much hair it takes was never measured.')}),
 kind('Care','closetip','Close the end','The end is hooked through itself until it is round.',[],{ready:true,...unknown('How firm such an end is was never measured.')}),
 kind('Care','brush','Brush or comb over the locs','Takes lint off and roughens the surface. Loose hair is combed, locked hair is not.',[number('strokes','Strokes','',30,1,1000,1,'input',[S.choice]),...again],{ready:true,...fact('Hair of this kind that is combed every day breaks about once in four months.',derived,[S.combed,'08-B05, B06'])}),
 kind('Changes','habits','New habits','From this day on the head is cared for in another way.',[
  number('washEvery','Washed every','days',14,1,3650,1,professional,[S.washing,'07-D01, W01 to W10']),number('retwistEvery','Retwisted every','weeks',5,0,520,1,professional,[S.retwist,'06-P10, P12, P19'],'0 = never again.'),
  choice('retwistBy','Retwisted by',['Palm roll','Comb twist','Interlock'],0,'input',[S.choice]),choice('nightCover','Sleeps on',['Cotton','Satin or silk','Satin bonnet'],1,'input',[S.choice]),
  choice('separateBy','Roots separated',['Never','With a retwist','After every wash too','Every day'],1,'input',[S.separateHabit,'06-S16, S17'])],{where:'head',ready:true,...fact('Somebody who separated the roots after every wash had single locs after six months without a retwist.',professional,[S.separateHabit,'06-T16'])}),
 kind('Changes','start','Start locs','Makes locs out of loose hair. What is locked already stays as it is.',[choice('how','How',starts,0,professional,[S.starting,'05-L01 to L05']),number('count','Number of locs','',0,0,800,1,professional,[S.advice,'05-stages'],'0 = as many as now.',later)],{ready:true,...fact('Backcombing takes 20 to 30 % of the length, a start with a hook 10 to 20 %.',professional,[S.starting,'05-L01, L03'])}),
 kind('Changes','combine','Combine locs','Two or more locs that stand side by side become one from now on. Each keeps its name and its hairs.',[choice('how','How',['With a hook','Twisted round each other'],0,professional,[S.joining,'06-J14'],'A hook draws hair of one through the other at once. Without it they only grow together, as far as they find loose ends.'),number('upToMm','From the skin up to','mm',0,0,1500,1,professional,[S.joining,'06-J13, J14, J16'],'0 = all along. A short stretch makes one root with two locs on it.')],{where:'locs',ready:true,...fact('Left to itself a pair needs 12 to 18 months until it is one; twisted together, 6 to 12; with a hook it is one at once.',professional,[S.joining,'06-J14'])}),
 kind('Changes','split','Split a loc','One loc becomes two along its length. Each half keeps the hairs of its own half of the root. What holds the halves together slides out, breaks or is cut. Locs that somebody combined come apart where they met.',[
  choice('tool','With',['Fingers','Steel comb tail','Hook','Scissors'],3,professional,[S.splitting,'06-S02, S09'],'Scissors cut every hair that crosses from one half to the other. By hand it only works as far as the loc gives way.'),number('force','Hand','N',60,1,300,1,assumption,[S.nobody],'What two hands pull with. Does not count for scissors.'),
  choice('damp','Hair',['Dry','Damp'],0,professional,[S.separating,'06-S11, S12']),number('upToMm','From the skin up to','mm',0,0,1500,1,professional,[S.splitting],'0 = all along. Otherwise it becomes a fork: two roots that carry one loc.')],{where:'locs',ready:true,...fact('When a loc is torn in two, both halves come out thinner and weaker at the split.',professional,[S.splitting,'06-S09'])}),
 kind('Changes','cut','Cut','Takes the ends off. Every hair that is cut has a blunt end there.',[number('fromTipMm','Off the end','mm',10,1,1500,1,'input',[S.choice],'More than the loc is long leaves only stubble.')],{ready:true,...fact('What is cut off is off: this follows from counting the hair.',derived,[S.counted])}),
 kind('Changes','shave','Clippers','Cuts every standing hair to one length over the skin. What was a loc there is gone.',[number('leftMm','Left on the scalp','mm',10,0,100,.5,'input',[S.choice]),...again],{ready:true,...fact('What is cut off is off: this follows from counting the hair.',derived,[S.counted])}),
 kind('Changes','newpart','New parts','Hair is sorted to a new grid.',[number('count','Number of locs','',134,5,800,1,professional,[S.advice,'06-R03'])],{where:'head',...fact('Parts can be drawn anew once the locs have grown out by 8 to 10 cm.',professional,[S.crochet,'06-R03'])}),
 kind('Changes','addhair','Add hair','Hair from outside is worked into the ends.',[number('mm','Length','mm',150,10,900,5,professional,[S.advice,'05-stages'])],{where:'locs',...unknown('How long it holds was never measured.')}),
 kind('Changes','repair','Repair a thin place','Loose hair is hooked in where the loc is thin.',[number('atMm','At','mm',10,0,1500,1,professional,[S.repairing,'08-D08'])],{where:'locs',...fact('A broken loc is put back with a hook, a braid or a wrap. How long that holds was never measured.',professional,[S.repairing,'08-D08'])}),
 kind('Changes','combout','Comb out','Opens locs from their end on, with water, conditioner and a comb.',[number('minutes','Per loc','min',20,1,240,1,professional,[S.combing,'08-E01 to E05'],'About 8 mm of loc in a minute (assumption).')],{ready:true,...fact('One loc takes 15 to 60 minutes at home.',professional,[S.combing,'08-E01'])}),
 kind('Changes','beads','Beads, cuffs or rings','They hang on the loc where they were put, move away from the skin with it and rub.',[number('grams','Weight for each loc','g',2,.1,50,.1,'input',[S.choice]),number('atMm','From the end','mm',20,0,1500,1,'input',[S.choice]),number('forDays','For','days',30,0,10000,1,'input',[S.choice],'0 = for ever.')],{ready:true,...fact('A rubber band that stays on for long makes a loc thin there.',professional,[S.band,'08-D06'])}),
 kind('Hair and body','pluck','Pull out single hairs','They come out with the root and grow back by their own clock.',[number('hairs','Hairs','',1,1,100000,1,'input',[S.choice]),comesAway],{ready:true,...fact('Nine of ten hairs that were pulled out were followed by a new one within 129 days.',measured,[S.plucked])}),
 kind('Hair and body','snap','Break single hairs','The end comes off. The rest stands in the scalp and grows on.',[number('hairs','Hairs','',1,1,100000,1,'input',[S.choice],'Which ones is chance.'),number('leftMm','Left on the scalp','mm',10,0,3000,.5,'input',[S.choice],'Measured along the hair. Hairs that are shorter stay as they are.'),comesAway],{ready:true,...fact('What is broken off is off: this follows from counting the hair.',derived,[S.counted])}),
 kind('Hair and body','cutloose','Cut loose hair','All hair that belongs to no loc is cut to one length.',[number('mm','To','mm',10,1,3000,1,'input',[S.choice])],{ready:true,...fact('What is cut off is off: this follows from counting the hair.',derived,[S.counted])}),
 kind('Hair and body','shed','Sudden shedding','A share of the growing hairs goes to rest at once and falls 2 to 3 months later.',[number('share','Share','%',20,1,100,1,'input',[S.choice])],{where:'head',ready:true,...fact('A hair that stops growing rests for about three months, give or take one, and then falls.',established,[S.shock,'01-C01'])}),
 kind('Hair and body','childbirth','Birth of a child','More hairs than usual go to rest, seen about four months later.',[number('share','More hairs at rest','%',3,0,40,.5,measured,[S.birth,'01-I07'],'Points on top of the usual share, four months after the birth. Small on average, large in a few women.')],{where:'head',ready:true,...fact('Four months after a birth a few hairs in a hundred more were at rest than before it.',measured,[S.birth,'01-I07'])}),
 kind('Hair and body','medicine','Medicine that stops growth','Growing hairs become thin and come off within weeks. They grow back when the treatment is over.',[number('share','Share','%',90,1,100,1,professional,[S.chemo]),number('weeks','For','weeks',16,1,104,1,'input',[S.choice])],{where:'head',ready:true,...fact('Up to 90 % of the hair is lost, from 2 to 4 weeks after the start on. It is back 3 to 6 months after the end.',professional,[S.chemo])}),
 kind('Hair and body','bald','Bald patch','Holes stop growing hair, one after the other. They stay empty for months or for good.',[number('share','Share','%',80,1,100,1,'input',[S.choice]),number('months','Within','months',6,1,240,1,'input',[S.choice])],{ready:true,...unknown('How fast a patch spreads differs too much for one number.')}),
 kind('Hair and body','fungus','Fungus of the scalp','Hair breaks off right above the skin, every two weeks some, until it is healed.',[number('share','Share','%',20,1,100,1,'input',[S.choice]),number('weeks','For','weeks',6,1,104,1,'input',[S.choice])],{ready:true,...fact('Ringworm of the scalp breaks hairs at the skin, which leaves black dots.',professional,[S.ringworm])}),
 kind('Hair and body','heat','Heat','Hot iron or hot dryer. Weakens hair and loosens its curl for good.',[number('degrees','Heat','°C',180,60,240,5,'input',[S.choice]),number('seconds','For','s',10,1,600,1,'input',[S.choice]),part,...again],{ready:true,...fact('The curl of Afro hair gives way for good from about 163 to 177 °C on.',measured,[S.heat])}),
 kind('Hair and body','colour','Bleach, colour or relax','Changes the hair that gets it for good. New growth is as before.',[choice('what','What',['Bleach','Permanent colour','Henna','Relaxer or perm'],0,'input',[S.choice]),choice('strength','Strength',['Mild','Strong'],0,'input',[S.choice],'Only makes a difference for bleach.'),part,...again],{ready:true,...fact('Wet hair lost 7.5 % of its strength through mild bleach, 6.4 % through dye and 44 % through a perm.',measured,[S.bleach,'08-C05, C06'])}),
 kind('Hair and body','singe','Close the end with a flame','The last 3 mm burn off and the hair behind them melts together.',[],{ready:true,...unknown('What a flame does to the end of a loc was never measured.')}),
 kind('Hair and body','stuck','Something sticks to it','Gum, glue or paint holds a stretch together until it has worn off.',[number('atMm','From the end','mm',30,0,1500,1,'input',[S.choice]),number('mm','Length','mm',15,2,500,1,'input',[S.choice])],{ready:true,...unknown('How long it stays was never measured.')}),
 kind('Hair and body','snag','Snag','A loc is caught in a belt, a zip or a machine and pulled. Where it bears less than that it tears, otherwise single hairs come out of the skin.',[number('force','Pull','N',20,1,300,1,assumption,[S.nobody]),number('atMm','From the end','mm',30,0,1500,1,'input',[S.choice])],{where:'locs',ready:true,...fact('A growing hair comes out of the skin at a pull of 50 to 100 g.',professional,[S.roots])}),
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
