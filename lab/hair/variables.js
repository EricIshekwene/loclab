// Every quantity of a grown head in one list: what it is, how it varies, where the number comes from.
//
//   kind    chance      differs from person to person and is drawn, unless somebody locks it
//           input       somebody chooses it (day of the year, length on day 0)
//   level   who or what gets a value of its own: person, area, loc, hair, along (the hair), day
//   spread  how it is drawn: bell (sd), logbell (sd of the natural logarithm), even (low, high), mix (share, low, high, else), or `given`, a function of
//           the values drawn before it. All draws stay inside min and max: a value outside is drawn again.
//   evidence  measured     a published measurement
//             derived      calculated from measurements, `help` or `source` says how
//             professional experience of people who wear or make locs
//             assumption   a choice nobody has measured; it is drawn over the whole range that is possible, never fixed at a nice number
//   source  ids like 01-J01 stand in docs/sources.md with paper, number of people and DOI
//
// The interface builds its cards from `card` and `common`, the check of saved files uses min and max.
import {rise} from './mathx.js'

const measured='measured',derived='derived',professional='professional',assumption='assumption',chance='chance',input='input'
const row=(card,key,label,unit,value,[min,max,step],more)=>Object.freeze({card,key,label,unit,value,min,max,step,kind:chance,level:'person',...more})

/** @type {object[]} order matters: a row may use the rows before it */
export const variables=Object.freeze([
 row('Head','sex','Sex','',0,[0,1,1],{options:['Woman','Man'],spread:{law:'even',low:0,high:1},evidence:'input',source:'free choice',
  help:'Head size, hairline and the length of the growing phase differ on average.'}),
 row('Head','age','Age','years',30,[4,100,1],{spread:{law:'even',low:18,high:65},evidence:'input',source:'free choice; people with locs of any age',
  help:'On day 0. Hair grows a little slower with age and turns white.'}),
 // ------------------------------------------------------------ hair
 row('Hair','turnMm','Hair in one coil','mm',6.34,[3,400,.1],{common:true,spread:{law:'even',low:6.3,high:9.2},evidence:derived,source:'02-COI-001, 002; CHECK-1 correction 2',
  help:'Length of hair that makes one turn. 4C 6 to 9, 4B 9, 4A 10, 3C about 13, waves 50 and more, straight 400. Two readings of one 4C sample differ, so 4C is drawn over both.'}),
 row('Hair','coilRise','Height of a coil','share',.386,[.05,.95,.01],{spread:{law:'even',low:.26,high:.39},evidence:derived,source:'02-COI-001 to 006; CHECK-1 correction 2',
  help:'Height of one free turn over the hair in it: 0.386 means that a coil stands 39 % as high as its hair is long.'}),
 row('Hair','curlSpread','Curl from hair to hair','share',.13,[0,.6,.01],{level:'hair',spread:{law:'mix',share:.1,low:.3,high:.45,else:[.06,.16]},evidence:derived,source:'02-COI-034, 035',
  help:'SD of the logarithm of the curvature. One head in ten has clearly mixed hair.'}),
 row('Hair','curlAlong','Curl along one hair','share',.12,[0,.4,.01],{level:'along',spread:{law:'even',low:.1,high:.3},evidence:derived,source:'02-COI-034, 040',
  help:'SD of the logarithm of the curvature from place to place, over about 8 mm.'}),
 row('Hair','flipChance','Coil changes direction','per turn',.3,[0,1,.05],{level:'along',spread:{law:'even',low:.1,high:.7},evidence:assumption,source:'02-COI-016, 060, 093; CHECK-1',
  help:'Chance per turn that the coil goes on winding the other way. 0 gives long springs, 1 a zigzag.'}),
 row('Hair','density','Hairs per cm²','/cm²',167,[40,340,1],{common:true,spread:{law:'bell',sd:41},evidence:measured,source:'01-A09 to A12, J04',
  help:'Visible hairs, mean over the head, 427 people of African descent. Holes without a hair at the moment come on top. The crown has 1.25 times as many, the temples 0.73.'}),
 row('Hair','newHairMm','New hair reaches full thickness after','mm',70,[0,120,1],{level:'along',spread:{law:'even',low:50,high:80},evidence:measured,source:'01-F01',
  help:'The first centimetres of every new hair are finer. Measured on long hair of white women.'}),
 row('Hair','thinning','Thinner towards the end of growth','share',.2,[0,.5,.01],{level:'along',spread:{law:'even',low:.1,high:.3},evidence:measured,source:'01-F02',
  help:'Loss of cross-section through the growing phase of one hair.'}),
 row('Hair','whiteShare','White hair','share',0,[0,1,.01],{spread:{law:'given',of:(v,draw)=>{const onset=43.9+10.3*draw.bell();return rise(v.age,onset,onset+35)}},evidence:assumption,source:'01-I06, 01-A33',
  help:'Drawn from age: starts in the mid-forties on average and takes decades. White hairs grow 10 % faster.'}),
 // ------------------------------------------------------------ growth
 row('Growth','growthSpeed','Growth speed','µm/day',298,[120,480,1],{common:true,spread:{law:'bell',sd:49},evidence:measured,source:'01-J01',
  help:'Mean over the head, 427 people of African descent. 298 is 0.9 cm a month.'}),
 row('Growth','growMonths','A hair grows for','months',18,[4,84,.5],{common:true,spread:{law:'logbell',sd:.4,given:v=>v.sex===1?.89:1.11},evidence:derived,source:'01-J08, J15, C04',
  help:'Mean of all growing phases. Calculated from the 12 % of hairs that rest in people of African descent; men about 20 % shorter than women.'}),
 row('Growth','growSpread','Growing time from hair to hair','share',.92,[.3,1.3,.01],{level:'hair',spread:{law:'even',low:.75,high:1.11},evidence:derived,source:'01-B02, J05; CHECK-1',
  help:'SD of the logarithm. Some hairs grow for months, a few for many years.'}),
 row('Growth','shortShare','Growing phases under 4 months','share',.1,[0,.4,.01],{level:'hair',spread:{law:'even',low:0,high:.3},evidence:assumption,source:'CHECK-1 correction 1',
  help:'Extra share of very short growing phases. One of three men in the source had about 30 %.'}),
 row('Growth','restMonths','A hair rests for','months',2.5,[1,6,.1],{level:'hair',spread:{law:'even',low:1.8,high:3},evidence:measured,source:'01-B03, B06, B09, C01',
  help:'From the end of growth until the hair is ready to fall. Ten men, none of African descent.'}),
 row('Growth','restSpread','Rest from hair to hair','months',1.1,[0,3,.1],{level:'hair',spread:{law:'even',low:.8,high:1.4},evidence:measured,source:'01-B06',help:'SD.'}),
 row('Growth','fallDays','A ready hair waits for','days',14,[1,60,1],{level:'hair',spread:{law:'even',low:8,high:25},evidence:derived,source:'01-J13',
  help:'Mean time until it slips out when nothing pulls. Washing and combing take it earlier. In a loc it stays among the others.'}),
 row('Growth','gapChance','Hole stays empty for a while','chance',.8,[0,1,.05],{level:'hair',spread:{law:'even',low:.6,high:.95},evidence:measured,source:'01-C06',help:'Per cycle.'}),
 row('Growth','gapMonths','Empty for','months',2.8,[0,12,.1],{level:'hair',spread:{law:'even',low:2,high:5.2},evidence:derived,source:'01-C07, C09, C11, B07',
  help:'Mean time without a hair. The higher values come from men with thinning hair.'}),
 row('Growth','gapSpread','Empty time from hole to hole','share',1.1,[0,2,.1],{level:'hair',spread:{law:'even',low:1,high:1.2},evidence:derived,source:'01-C07',help:'SD over mean.'}),
 row('Growth','speedSpread','Speed from hair to hair','share',.075,[0,.25,.005],{level:'hair',spread:{law:'even',low:.04,high:.12},evidence:derived,source:'01-A23, A25; CHECK-1',
  help:'What is left after thickness is taken into account: thicker hairs grow faster.'}),
 row('Growth','speedThickness','Thicker hair grows faster','exponent',.33,[0,.6,.01],{spread:{law:'even',low:.32,high:.43},evidence:derived,source:'01-J14',help:'Speed goes with (thickness / mean thickness) to this power.'}),
 row('Growth','season','Season','share',.25,[0,.5,.01],{spread:{law:'even',low:0,high:.35},evidence:derived,source:'01-J16',
  help:'How much more hairs stop growing in summer than on average, so more fall in autumn. 0 in the tropics. Measured in the north of Europe and America.'}),
 row('Growth','startDayOfYear','Day 0 is day','of the year',1,[1,365,1],{kind:input,spread:{law:'even',low:1,high:365},evidence:'input',source:'free choice',help:'1 is the first of January.'}),
 row('Growth','oldSlowing','Slower with age','% a year',.2,[0,1,.05],{spread:{law:'even',low:0,high:.4},evidence:assumption,source:'01-A16 for the direction',help:'From 50 on.'}),
 row('Growth','holeLoss','Holes lost for good','% a year',.22,[0,3,.01],{spread:{law:'even',low:0,high:.3},evidence:measured,source:'01-I01',
  help:'Women with thinning hair. The authors call age a very weak predictor.'}),
 row('Growth','startMm','Hair cut on day 0 to','mm',80,[0,3000,1],{kind:input,spread:{law:'even',low:25,high:200},evidence:'input',source:'free choice',
  help:'No hair is longer than this on day 0. Set it to the end for hair that was never cut.'}),
 row('Growth','startUneven','Broken ends on day 0','share',1.25,[0,1.5,.01],{spread:{law:'even',low:.5,high:1.5},evidence:assumption,source:'the ends of uncut 4C hair are broken ends (02-COI, sources 110, 111) and combed 4C hair stops at 50 to 70 mm because it breaks (01-CLO, G01, G02); how the lengths spread was never measured. Hair that grows and breaks at random places spreads about as much as 1 does (calculated: standard deviation 0.52 of the mean, against 0.58), and a layered cut spreads it more. The one dated 4C head that sets the laws of a loc fits with 1.2 to 1.5',
  help:'0: every hair is as long as the cut. 0.5: half of the hairs are shorter than 0.7 of it. 1: all lengths are equally common. It decides how the ends of new locs taper.'}),
 // ------------------------------------------------------------ life
 row('Life','washEvery','Washed every','days',14,[1,365,1],{common:true,spread:{law:'logbell',sd:.45},evidence:professional,source:'07-D01, W01 to W10',
  help:'Ten advice pages for locs: 7 to 30 days. More than a third of women with 4C hair wait 14 days or longer.'}),
 row('Life','firstWash','First wash after','days',28,[1,365,1],{spread:{law:'even',low:7,high:42},evidence:professional,source:'07-W11 to W14',help:'After the locs were started. The advice differs widely.'}),
 row('Life','washRubs','Rubs per place in a wash','',20,[0,200,1],{spread:{law:'logbell',sd:.7},evidence:derived,source:'07-D13',
  help:'Two rounds of 90 seconds, twice a second, spread over the scalp. Frequency and stroke are assumed.'}),
 row('Life','washHand','Force of each hand','N',5,[1,20,.5],{spread:{law:'even',low:3,high:10},evidence:assumption,source:'07-X07, D14',help:'5 N press with 4.7 kPa under the fingertips.'}),
 row('Life','nightCover','Sleeps on','',1,[0,2,1],{common:true,options:['Cotton','Satin or silk','Satin bonnet'],spread:{law:'even',low:0,high:2},evidence:'input',source:'free choice',
  help:'Cotton grips hair about 1.7 times as well as hair grips hair, satin about 1.1 times (one seller\'s test).'}),
 row('Life','nightMoves','Small head movements a night','',600,[0,3000,10],{spread:{law:'even',low:300,high:1000},evidence:derived,source:'07-D09, S06',help:'Nine people; may count breathing.'}),
 row('Life','nightSlip','Share of them that moves hair','share',.5,[0,1,.05],{spread:{law:'even',low:.1,high:.9},evidence:assumption,source:'07-X03',help:'The rest only rolls the head with the pillow.'}),
 row('Life','sideShare','Night on the side','share',.54,[0,1,.01],{spread:{law:'bell',sd:.18},evidence:measured,source:'07-S01 to S03',help:'Back 37 % and front 7 % on average; the back takes what the side leaves.'}),
 row('Life','touches','Touches an hour','',12.7,[0,200,.1],{spread:{law:'logbell',sd:.6},evidence:measured,source:'07-T01',help:'Hands in the hair, awake. One group of students.'}),
 // ------------------------------------------------------------ care
 row('Care','start','Started as','',0,[0,5,1],{common:true,options:['Comb coils','Two-strand twists','Braids','Palm rolled','Interlocked','Left alone'],spread:{law:'even',low:0,high:5},evidence:'input',source:'free choice',help:'How the first locs were made on day 0.'}),
 row('Care','retwistEvery','Retwisted every','weeks',5,[0,520,1],{common:true,spread:{law:'logbell',sd:.5},evidence:professional,source:'06-P10, P12, P19',help:'0 = never. A retwist looks neat for about 10 days.'}),
 row('Care','retwistBy','Retwisted by','',0,[0,2,1],{options:['Palm roll','Comb twist','Interlock'],spread:{law:'even',low:0,high:2},evidence:'input',source:'free choice',help:'What is done with the new growth.'}),
])
/** The same list by name. */
export const variable=Object.freeze(Object.fromEntries(variables.map(v=>[v.key,v])))
/** Values of the usual person: the middle of every row. */
export const usual=Object.freeze(Object.fromEntries(variables.map(v=>[v.key,v.value])))
/** Parts of the head against its mean: speed and density. @source 01-J03, J04 (427 people of African descent: crown, back at ear height, temple); front, side and nape are assumptions between their neighbours */
export const areas=Object.freeze({
 crown:{speed:1.03,density:1.25,evidence:measured},back:{speed:.955,density:1.02,evidence:measured},temple:{speed:1.012,density:.73,evidence:measured},
 front:{speed:1.02,density:1.1,evidence:assumption},side:{speed:1,density:.87,evidence:assumption},nape:{speed:.955,density:.95,evidence:assumption}})
