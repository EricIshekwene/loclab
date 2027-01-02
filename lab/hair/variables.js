// Every quantity of a grown head in one list: what it is, how it varies, where the number comes from.
//
//   kind    chance      differs from person to person and is drawn, unless somebody locks it
//           input       somebody chooses it (day of the year, length on day 0)
//   level   who or what gets a value of its own: person, area, loc, hair, along (the hair), day
//   spread  how it is drawn: bell (sd), logbell (sd of the natural logarithm), even (low, high), mix (share, low, high, else), shares (of every choice), or `given`, a function of
//           the values drawn before it. All draws stay inside min and max: a value outside is drawn again.
//   evidence  measured     a published measurement
//             derived      calculated from measurements, `help` or `source` says how
//             professional experience of people who wear or make locs
//             assumption   a choice nobody has measured; it is drawn over the whole range that is possible, never fixed at a nice number
//   who, source, url  on whom it was measured, who measured it, a page to open: sources.js. `ids` = rows of the research files behind it
//
// The first sentence of `help` says in at most nine words what a value does, see events.js. That alone is shown at first.
// The interface builds its cards from `card` and `common`, the check of saved files uses min and max.
import {rise} from './mathx.js'
import {sources} from './sources.js'

const measured='measured',derived='derived',professional='professional',assumption='assumption',chance='chance',input='input'
const row=(card,key,label,unit,value,[min,max,step],more)=>Object.freeze({card,key,label,unit,value,min,max,step,kind:chance,level:'person',...more})

/** @type {object[]} order matters: a row may use the rows before it */
export const variables=Object.freeze([
 row('Head','sex','Sex','',0,[0,1,1],{options:['Woman','Man'],spread:{law:'even',low:0,high:1},evidence:'input',...sources.choice,
  help:'Random draws follow what is usual for this sex. How long a hair grows differs between women and men on average. What is already set stays as it is.'}),
 row('Head','age','Age','years',30,[4,100,1],{spread:{law:'even',low:18,high:65},evidence:'input',...sources.choice,
  help:'Hair grows slower and whiter with age. This is the age on day 0. People get older while time passes here too. See White hair begins at and Slower with age.'}),
 // ------------------------------------------------------------ hair
 row('Hair','turnMm','Hair in one coil','mm',6.34,[3,400,.1],{common:true,spread:{law:'even',low:6.3,high:9.2},evidence:derived,ids:'02-COI-001, 002; CHECK-1 correction 2',...sources.gaines,
  help:'How much hair one coil takes. 4C 6 to 9 mm, 4B 9, 4A 10, 3C about 13, waves 50 and more, straight 400. Two readings of one 4C sample differ, so 4C is drawn over both.'}),
 row('Hair','coilRise','Height of a coil','share',.386,[.05,.95,.01],{spread:{law:'even',low:.26,high:.39},evidence:derived,ids:'02-COI-001 to 006; CHECK-1 correction 2',...sources.gaines,
  help:'How tall a coil stands for its hair. Height of one free turn over the hair in it: 0.386 means that a coil stands 39 % as high as its hair is long.'}),
 row('Hair','curlSpread','Curl from hair to hair','share',.13,[0,.6,.01],{level:'hair',spread:{law:'mix',share:.1,low:.3,high:.45,else:[.06,.16]},evidence:derived,ids:'02-COI-034, 035',...sources.photos,
  help:'How much curls differ from hair to hair. SD of the logarithm of the curvature. One head in ten has clearly mixed hair.'}),
 row('Hair','curlAlong','Curl along one hair','share',.12,[0,.4,.01],{level:'along',spread:{law:'even',low:.1,high:.3},evidence:derived,ids:'02-COI-034, 040',...sources.lasisi,
  help:'How much the curl changes along one hair. SD of the logarithm of the curvature from place to place, over about 8 mm.'}),
 row('Hair','flipChance','Coil changes direction','per turn',.3,[0,1,.05],{level:'along',spread:{law:'even',low:.1,high:.7},evidence:assumption,ids:'02-COI-016, 060, 093; CHECK-1',...sources.kamath,
  help:'How often a coil turns the other way. Chance per turn. 0 gives long springs, 1 a zigzag.'}),
 row('Hair','friction','Friction between hairs','x clean hair',1,[0,3,.05],{spread:{law:'logbell',sd:.12},evidence:assumption,ids:'03-FRI-028, 030, 032, 033, 036, 039',...sources.knots,
  help:'How hard hair rubs on hair. Against clean, dry, untreated hair, whose friction is 0.18 with the scales and 0.38 against them. Natural grease or conditioner about 0.7, relaxed 1.2, bleached 1.5 to 2, after strong alkali 2.5. How much it differs between people was never measured, so that is an assumption. Without friction nothing holds.'}),
 row('Hair','density','Hairs per cm²','/cm²',167,[40,340,1],{common:true,spread:{law:'bell',sd:41},evidence:measured,ids:'01-A09 to A12, J04',...sources.loussouarn,
  help:'Visible hairs, mean over the head. Holes without a hair at the moment come on top. The crown has 1.25 times as many, the temples 0.73.'}),
 row('Hair','newHairMm','New hair reaches full thickness after','mm',70,[0,120,1],{level:'along',spread:{law:'even',low:50,high:80},evidence:measured,ids:'01-F01',...sources.hutchinson,
  help:'Every new hair starts finer. It is thinner over its first centimetres.'}),
 row('Hair','thinning','Thinner towards the end of growth','share',.2,[0,.5,.01],{level:'along',spread:{law:'even',low:.1,high:.3},evidence:measured,ids:'01-F02',...sources.hutchinson,
  help:'Hairs get thinner before they stop growing. This is the cross-section that one hair loses through its growing phase. The widths that people measured are means over hairs of any age. So a young hair is thicker than they say and an old one thinner, and the weight of a whole loc changes by only a few percent.'}),
 row('Hair','whiteFrom','White hair begins at','years',44,[10,120,1],{spread:{law:'bell',sd:10},evidence:measured,ids:'08-H03 to H07; 01-A33',...sources.anaba,
  help:'The age at which the first hairs turn white. From then on more holes make white hair every year, and after 35 years all of them. White hair grows 10 % faster. Hair that is there keeps its color, so a long loc turns white from the root.'}),
 row('Hair','waterUptake','Takes up water','x usual hair',1,[.2,3,.05],{spread:{law:'even',low:.6,high:1.5},evidence:assumption,ids:'03-FRI-073, 076, 081',...sources.nobody,
  help:'How much water the hair takes up. Often called porosity. Hair that takes up more water dries more slowly, and rain, sweat and damp air wet it further.'}),
 row('Hair','before','Treated before day 0','',0,[0,4,1],{options:['Never','Coloured','Bleached','Relaxed or permed','Straightened with heat'],spread:{law:'shares',shares:[.6,.12,.06,.14,.08]},evidence:assumption,ids:'08-C05, C06, C09; 03-FRI-028, 036; 02-COI-085',...sources.treated,
  help:'What the hair went through before day 0. Such hair is weaker and rougher, and after a relaxer or much heat its curl is gone. How many people start that way was never counted, so the shares are assumptions.'}),
 row('Hair','beforeMm','Untouched hair since then','mm',60,[0,500,1],{spread:{law:'even',low:10,high:200},evidence:'input',...sources.choice,
  help:'New growth since that treatment, on day 0. It lies between the skin and the treated part. Only counts when the hair was treated.'}),
 // ------------------------------------------------------------ growth
 row('Growth','growthSpeed','Growth speed','µm/day',298,[120,480,1],{common:true,spread:{law:'bell',sd:49},evidence:measured,ids:'01-J01',...sources.loussouarn,
  help:'How fast hair grows, mean over the head. 0.298 mm a day is 0.9 cm a month. This is the speed at the age of 30.'}),
 row('Growth','growMonths','A hair grows for','months',18,[4,84,.5],{common:true,spread:{law:'logbell',sd:.6,given:v=>1.31*(v.sex===1?.89:1.11)},evidence:derived,ids:'01-J08, J15, A05 to A08, C04',...sources.loussouarnPhase,
  help:'How long a hair grows before it rests. Mean of all growing phases. Calculated from the 12 % of hairs that rest in people of African descent and from how much that share differs between them (SD 7 points); men about 20 % shorter than women. On the crown hair grows 20 % longer than on the whole head, at the temples 14 % shorter.'}),
 row('Growth','growSpread','Growing time from hair to hair','share',.92,[.3,1.3,.01],{level:'hair',spread:{law:'even',low:.75,high:1.11},evidence:derived,ids:'01-B02, J05; CHECK-1',...sources.halloy,
  help:'How much growing times differ between hairs. SD of the logarithm. Some hairs grow for months, a few for many years.'}),
 row('Growth','shortShare','Growing phases under 4 months','share',.1,[0,.4,.01],{level:'hair',spread:{law:'even',low:0,high:.3},evidence:assumption,ids:'CHECK-1 correction 1',...sources.halloyOne,
  help:'Extra hairs that stop growing very early. Share of growing phases under 4 months that comes on top. One of three men in the source had about 30 %.'}),
 row('Growth','restMonths','A hair rests for','months',2.5,[1,6,.1],{level:'hair',spread:{law:'even',low:2,high:3},evidence:measured,ids:'01-B03, B06, B09, C01',...sources.halloy,
  help:'From the end of growth until it falls. Also the days in which it only waits for that. Three men whose hairs were followed for years had 1.8 to 2.2 months, clinics say 3.'}),
 row('Growth','restSpread','Rest from hair to hair','months',1.1,[0,3,.1],{level:'hair',spread:{law:'even',low:.8,high:1.4},evidence:measured,ids:'01-B06',...sources.halloy,help:'How much resting times differ between hairs. SD, the days of waiting included.'}),
 row('Growth','fallDays','A ready hair waits for','days',9,[1,60,1],{level:'hair',spread:{law:'even',low:6,high:14},evidence:derived,ids:'01-C03, J12, J13',...sources.waiting,
  help:'Days until a loosened hair slips out. The last part of the rest: the root has let go, the hair slips out by itself. Calculated from 2 to 3 ready hairs per cm2 and the number of hairs that fall. In a loc it stays among the others.'}),
 row('Growth','gapChance','Hole stays empty for a while','chance',.8,[0,1,.05],{level:'hair',spread:{law:'even',low:.65,high:.95},evidence:measured,ids:'01-C06',...sources.bernard,help:'Chance that no new hair follows at once. For every cycle of a hole.'}),
 row('Growth','gapMonths','Empty for','months',2.8,[0,12,.1],{level:'hair',spread:{law:'even',low:2,high:3.6},evidence:derived,ids:'01-C07, C09, C11, B04, B07',...sources.bernard,
  help:'How long such a hole stays empty. Mean time without a hair. With these values 10 % of the holes are empty at a time, as counted on healthy heads. Men with thinning hair have 3.5 to 5 months, one man without had 5.2.'}),
 row('Growth','gapSpread','Empty time from hole to hole','share',1.1,[0,2,.1],{level:'hair',spread:{law:'even',low:1,high:1.2},evidence:derived,ids:'01-C07',...sources.halloy,help:'How much empty times differ between holes. SD over mean.'}),
 row('Growth','speedSpread','Speed from hair to hair','share',.09,[0,.25,.005],{level:'hair',spread:{law:'even',low:.05,high:.13},evidence:derived,ids:'01-A23, A25; CHECK-1',...sources.miyazawa,
  help:'How much growth speeds differ between hairs. What is left after thickness is taken into account: thicker hairs grow faster. Together with it the hairs of one place differ by 10 %, as measured.'}),
 row('Growth','speedThickness','Thicker hair grows faster','exponent',.33,[0,.6,.01],{spread:{law:'even',low:.32,high:.43},evidence:derived,ids:'01-J14',...sources.thickness,help:'How much faster thick hairs grow. Speed goes with (thickness / mean thickness) to this power.'}),
 row('Growth','season','Season','share',.25,[0,.5,.01],{spread:{law:'even',low:0,high:.35},evidence:derived,ids:'01-J16',...sources.season,
  help:'More hairs fall in autumn. How much more hairs stop growing in summer than on average. 0 in the tropics. Measured in the north of Europe and America.'}),
 row('Growth','startDayOfYear','Day 0 is day','of the year',1,[1,365,1],{kind:input,spread:{law:'even',low:1,high:365},evidence:'input',...sources.choice,help:'Day of the year on which locs start. 1 is the first of January.'}),
 row('Growth','oldSlowing','Slower with age','% a year',.2,[0,1,.05],{spread:{law:'even',low:0,high:.4},evidence:assumption,ids:'01-A16 for the direction',...sources.loussouarnAge,help:'Growth slows from age 50 on.'}),
 row('Growth','holeLoss','Holes lost for good','% a year',.22,[0,3,.01],{spread:{law:'even',low:0,high:.3},evidence:measured,ids:'01-I01',...sources.sinclair,
  help:'Holes that never grow a hair again. The authors call age a very weak predictor.'}),
 row('Growth','startMm','Hair cut on day 0 to','mm',80,[0,3000,1],{kind:input,spread:{law:'even',low:25,high:200},evidence:'input',...sources.choice,
  help:'No hair is longer than this on day 0. Set it to the end for hair that was never cut.'}),
 // The ends of uncut 4C hair are broken ends, and combed 4C hair stops at 50 to 70 mm because it breaks. How the lengths spread was never measured. Hair that grows and breaks at
 // random places spreads about as much as 1 does (calculated: standard deviation 0.52 of the mean, against 0.58), and a layered cut spreads it more. Heads that are started with comb coils differ widely: the coils of one dated 4C head
 // end in a point, as with 1.25, those of another keep their width to a blunt end, as with 0.1, and two more lie between them (0.1 and 0.5). Read off photos by eye, so the spread is a guess.
 row('Growth','startUneven','Broken ends on day 0','share',.3,[0,1.5,.01],{spread:{law:'logbell',sd:1},evidence:assumption,ids:'02-COI-110, 111; 01-G01, G02; PICTURES new growth 14, 15, 25, starting methods 01',...sources.khumalo,
  help:'How unevenly the hair ends on day 0. 0: every hair is as long as the cut. 0.5: half of the hairs are shorter than 0.7 of it. 1: all lengths are equally common. It decides how the ends of new locs taper.'}),
 // The lengths of a few combed heads spread by 17 to 35 % of their mean (01-G01). With 0.3 in both the hairs of a head here spread by 25 %: 23 % from hair to hair in one place, 10 % from place to place. How much is which was never measured.
 row('Growth','startAreas','Shorter places on day 0','share',.3,[0,.8,.01],{spread:{law:'even',low:0,high:.6},evidence:assumption,ids:'01-G01',...sources.khumalo,
  help:'Some places start with shorter hair. Hair breaks more in some places of a head than in others. 0.3: the shortest places have 30 % less than the longest. 0: cut to one length all over.'}),
 // Counted from above, 15 mm leave about 25 % of the skin bare after three weeks and 20 % after five, before the coils themselves lie over it, most of it at the edges of the squares. The photos of one dated 4C head show 12 and 6 %, and two heads whose squares are closed after three days and after two weeks show still less: they had more loose hair, or hair that stands further out.
 row('Growth','startAbove','Loose hair under a new loc','mm',15,[0,40,1],{spread:{law:'even',low:4,high:26},evidence:assumption,ids:'PICTURES new growth 14, 15, starting methods 01, 02',...sources.nobody,
  help:'Loose pad of hair under each new loc. A comb or a finger begins to turn the hair some way over the skin, so a pad of curls stays under each new coil. 0: turned from the skin on. Twists and palm rolls leave less, braids, hooks and interlocking nothing.'}),
 // ------------------------------------------------------------ life
 row('Life','washEvery','Washed every','days',14,[1,365,1],{common:true,spread:{law:'logbell',sd:.45},evidence:professional,ids:'07-D01, W01 to W10',...sources.washing,
  help:'Days from one wash to the next. The hair is also washed right before every retwist. Ten advice pages for locs: 7 to 30 days. More than a third of women with 4C hair wait 14 days or longer.'}),
 row('Life','firstWash','First wash after','days',28,[1,365,1],{spread:{law:'even',low:7,high:42},evidence:professional,ids:'07-W11 to W14',...sources.firstWash,help:'Days until the new locs are washed. The advice differs widely.'}),
 row('Life','washRubs','Rubs per place in a wash','',20,[0,200,1],{spread:{law:'logbell',sd:.7},evidence:derived,ids:'07-D13',...sources.washRubs,
  help:'Strokes of the fingers at each place. Two rounds of 90 seconds, twice a second, spread over the scalp. Frequency and stroke are assumed.'}),
 row('Life','washHand','Force of each hand','N',5,[1,20,.5],{spread:{law:'even',low:3,high:10},evidence:assumption,ids:'07-X07, D14',...sources.washHand,help:'How hard the hands press while washing. 5 N press with 4.7 kPa under the fingertips.'}),
 row('Life','nightCover','Sleeps on','',1,[0,2,1],{common:true,options:['Cotton','Satin or silk','Satin bonnet'],spread:{law:'even',low:0,high:2},evidence:'input',...sources.choice,
  help:'What the hair rubs on at night. Cotton grips hair about 1.7 times as well as hair grips hair, satin about 1.1 times (one seller\'s test).'}),
 row('Life','nightMoves','Small head movements a night','',600,[0,3000,10],{spread:{law:'even',low:300,high:1000},evidence:derived,ids:'07-D09, S06',...sources.nightMoves,help:'How often the head moves in sleep. The count may hold breathing too.'}),
 // No trait of a person but a number that nobody knows, the same for everybody. The laws of growth were set with it, so random heads don't draw it apart from them.
 row('Life','nightSlip','Share of them that moves hair','share',.25,[0,1,.05],{spread:{law:'even',low:.25,high:.25},evidence:assumption,ids:'07-X03',...sources.nobody,help:'Part of the moves that rubs the hair. The rest only rolls the head with the pillow. Nobody measured it. The dated heads that set the laws of growth fit with 0.24 to 0.35.'}),
 row('Life','sideShare','Night on the side','share',.54,[0,1,.01],{spread:{law:'bell',sd:.18},evidence:measured,ids:'07-S01 to S03',...sources.sleep,help:'Time spent lying on the sides. Back 37 % and front 7 % on average; the back takes what the side leaves.'}),
 row('Life','touches','Touches an hour','',12.7,[0,200,.1],{spread:{law:'logbell',sd:.6},evidence:measured,ids:'07-T01',...sources.touch,help:'How often hands touch the hair. While awake.'}),
 row('Life','sportHours','Sport','h a week',1,[0,40,.5],{spread:{law:'mix',share:.4,low:0,high:0,else:[.5,7]},evidence:assumption,ids:'07-LIF-D20, M08 to M11',...sources.moving,
  help:'Sweat wets the roots and locs swing. On two days of the week. How much sport people do is an assumption; sweat and steps are measured.'}),
 row('Life','coverHours','Hat, helmet or scarf','h a day',0,[0,24,.5],{spread:{law:'mix',share:.3,low:1,high:10,else:[0,0]},evidence:assumption,ids:'07-LIF-H01, M04',...sources.helmet,
  help:'It presses the hair and rubs the roots. It drags over them when it is put on, pushed into place or taken off, and now and then when the head turns: 5 times an hour (assumption). Only the pressure of a helmet was measured.'}),
 row('Life','coverWhat','What is worn','',0,[0,4,1],{options:['Cap','Wool hat','Helmet','Satin scarf','Cotton turban'],spread:{law:'even',low:0,high:4},evidence:'input',...sources.choice,help:'Wool grips hair best, satin least.'}),
 row('Life','headrest','Head on a headrest','h a day',1,[0,16,.25],{spread:{law:'even',low:0,high:3},evidence:assumption,ids:'07-LIF-S06',...sources.nobody,help:'Rubs the back of the head. Car, sofa, office chair.'}),
 row('Life','flakes','Flaking, itchy scalp','x usual',1,[0,10,.1],{spread:{law:'logbell',sd:.5},evidence:assumption,ids:'07-LIF-T01',...sources.dandruff,
  help:'Flakes stay in the hair, and itching is scratched. 1 = a usual scalp, 2 = dandruff: twice as many flakes come off. They stay beside the skin.'}),
 row('Life','sunHours','Outdoors a day','h',1.8,[0,16,.1],{spread:{law:'logbell',sd:.6},evidence:measured,ids:'08-C13 for what it does',...sources.outdoors,
  help:'Sun weakens and bleaches the outer hairs. People in the United States spend 7.6 % of the day outdoors on average; how much that differs between people is an assumption.'}),
 // ------------------------------------------------------------ what surrounds the head
 row('Surroundings','humidity','Humidity of the air','%',50,[5,100,1],{spread:{law:'bell',sd:12},evidence:assumption,ids:'03-FRI-093, 02-COI-081, FIB-057',...sources.damp,
  help:'Damp air slowly opens twists. Above about 60 % hair takes up so much water from the air that a twist slowly goes back into its own coil. That is measured on free hair; how little a loc feels of it is an assumption. Hair is a tenth stiffer in air of 20 % than at 50 %, and a fifth softer at 80 %. A retwist opens twice as fast at 85 %, because hair keeps less of the shape in which it has dried.'}),
 row('Surroundings','hardWater','Hard water','share',.3,[0,1,.05],{spread:{law:'even',low:0,high:1},evidence:measured,ids:'03-FRI-112, 113',...sources.hardWater,
  help:'Lime makes locs dull and heavier. 1 = very hard: each wash leaves lime, up to 0.8 % of the weight of the hair. It holds lint. It was not seen to change how much force combing takes.'}),
 row('Surroundings','dust','Lint and dust','x usual',1,[0,50,.1],{spread:{law:'logbell',sd:.7},evidence:assumption,ids:'08-G01, G05',...sources.nobody,help:'How much lint gets into the locs. Work with wool, towels, wood or plaster brings many times more.'}),
 row('Surroundings','gravity','Gravity while it grows','x Earth',1,[0,3,.05],{kind:input,spread:{law:'even',low:1,high:1},evidence:'input',...sources.choice,help:'How strongly the locs hang down while growing. The weight of a loc pulls the wet coils of its new growth open. 1 = on Earth.'}),
 // ------------------------------------------------------------ care
 row('Care','start','Started as','',0,[0,9,1],{common:true,options:['Comb coils','Two-strand twists','Braids','Palm rolled','Interlocked','Left alone','Finger coils','Sponge coils','Backcombed','Crocheted'],spread:{law:'shares',shares:[.3,.25,.1,.08,.07,.07,.05,.02,.02,.04]},evidence:'input',...sources.choice,help:'How the locs were made on day 0. How often each is chosen was never counted: the shares for random heads are assumptions.'}),
 row('Care','partStray','Irregular parts','share',0,[0,1,.05],{spread:{law:'even',low:0,high:.6},evidence:assumption,...sources.nobody,
  help:'0 = clean. How far the parts stray from straight lines. At 1 a part can lie almost a third of a section beside its place, so some locs get more hair than others. Every head strays in its own way.'}),
 row('Care','area','Locs on','',0,[0,4,1],{options:['The whole head','All but the nape','All but the sides','Only on top','All but one side'],spread:{law:'shares',shares:[.8,.04,.06,.06,.04]},evidence:'input',...sources.faded,
  help:'Where the head has locs. The other hair is kept short by clippers. They cut along the parts, all of it to one length, so a fade from short to long is not made. How many people wear it like that was never counted: the shares for random heads are assumptions.'}),
 row('Care','restMm','Rest of the hair','mm',3,[.5,25,.5],{spread:{law:'even',low:.5,high:13},evidence:professional,ids:'05-U03, U04',...sources.faded,
  help:'How long the hair without locs is kept. Clippers cut it again every 17 days. A number 1 guard leaves 3 mm, and a barber is seen every two to three weeks.'}),
 row('Care','startGel','Gel for the start','g',20,[0,80,1],{spread:{law:'even',low:0,high:40},evidence:assumption,ids:'05-T40; 06-P18; 03-FRI-095, 096',...sources.startGel,
  help:'Gel that holds fresh coils and twists. For the whole head. It holds until it breaks or gets wet. That a little is used is the advice of makers of locs, how many grams is an assumption. Not for braids, interlocking, a hook, backcombing or hair that is left alone.'}),
 row('Care','washWith','Washed with','',1,[0,2,1],{options:['Water','Shampoo','Shampoo and conditioner'],spread:{law:'shares',shares:[.05,.65,.3]},evidence:assumption,ids:'03-FRI-032, 037; 07-LIF-W31, W33',...sources.knots,
  help:'Shampoo gives grip, conditioner lets hair slide. Shampoo takes the grease out, so clean hair grips better. Conditioner takes about 30 % of the friction between wet hairs away, and a part of it stays. How many people use what is an assumption.'}),
 row('Care','dryHow','Dried','',0,[0,3,1],{options:['In the air','Towel, then air','Hood dryer','Blow dryer'],spread:{law:'shares',shares:[.45,.35,.1,.1]},evidence:assumption,ids:'03-FRI-084 to 088; 08-C18',...sources.drying,
  help:'How the locs dry after a wash. A loc of 8 mm takes about 10 hours in the air, so it is often still damp at night. Then it felts more, and where the head lies on it, it gets flat. A blow dryer pulls loose hair straight and weakens it a little each time.'}),
 row('Care','oilWeekly','Oil','g a week',2,[0,60,.5],{spread:{law:'mix',share:.35,low:0,high:0,else:[1,8]},evidence:assumption,ids:'03-FRI-039, 08-G04',...sources.grease,
  help:'Oil lets hair slide, so it locks later. Grease takes a quarter of the friction away. How much people use was never counted.'}),
 row('Care','retwistEvery','Retwisted every','weeks',5,[0,520,1],{common:true,spread:{law:'logbell',sd:.5},evidence:professional,ids:'06-P10, P12, P19',...sources.retwist,help:'0 = never. Weeks from one retwist to the next. A retwist looks neat for about 10 days.'}),
 row('Care','retwistBy','Retwisted by','',0,[0,2,1],{options:['Palm roll','Comb twist','Interlock'],spread:{law:'even',low:0,high:2},evidence:'input',...sources.choice,help:'How new growth is worked into the locs.'}),
 row('Care','retwistGel','Gel for a retwist','g',10,[0,80,1],{spread:{law:'even',low:0,high:20},evidence:assumption,ids:'06-P18; 03-FRI-095, 096',...sources.gel,
  help:'Gel that holds the retwisted roots. For the whole head. It holds until it breaks or gets wet. Not used with an interlock.'}),
 row('Care','retwistPull','Tightness of a retwist','x usual',1,[0,3,.05],{spread:{law:'logbell',sd:.3},evidence:assumption,ids:'06-W01 to W04; 08-I01, I03',...sources.traction,
  help:'How hard each retwist pulls at the roots. When tight ones follow each other too soon, hairs go to rest early and some holes close for good. No dose was ever measured, so this is no advice about what is safe.'}),
 row('Care','rootHold','Roots stand pulling','x usual',1,[.2,3,.05],{spread:{law:'logbell',sd:.3},evidence:assumption,ids:'08-I01, I03',...sources.traction,help:'How much pulling these roots stand. Before hair is lost. It differs a lot between people; how much is an assumption.'}),
 row('Care','separateBy','Roots separated','',1,[0,3,1],{options:['Never','With a retwist','After every wash too','Every day'],spread:{law:'even',low:0,high:3},evidence:'input',...sources.separateHabit,help:'How often neighbouring roots are drawn apart. Loose hair of neighbouring locs winds together. A hand draws it apart again, as long as it is not stronger than the hand. Never: locs grow together at the root, even when somebody retwists them.'}),
])
/** The same list by name. */
export const variable=Object.freeze(Object.fromEntries(variables.map(v=>[v.key,v])))
/** Number of the start in which nobody does anything, in the options of `start`. */
export const alone=variable.start.options.indexOf('Left alone')
/** Values of the usual person: the middle of every row. */
export const usual=Object.freeze(Object.fromEntries(variables.map(v=>[v.key,v.value])))
/** Parts of the head against its mean: speed, density of visible hair, and growing time. @source 01-J03, J04 (427 people of African descent: crown, back at ear height, temple); growing time from the hairs at rest there, 10.1, 12.5 and 13.5 % (01-A05 to A08),
 * with the same resting time everywhere; front, side and nape are assumptions between their neighbours */
export const areas=Object.freeze({
 crown:{speed:1.03,density:1.25,time:1.2,evidence:measured},back:{speed:.955,density:1.02,time:.94,evidence:measured},temple:{speed:1.012,density:.73,time:.86,evidence:measured},
 front:{speed:1.02,density:1.1,time:1,evidence:assumption},side:{speed:1,density:.87,time:.89,evidence:assumption},nape:{speed:.955,density:.95,time:.94,evidence:assumption}})
