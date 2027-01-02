// Every input that the simulator was asked to have, where it has it, and which tests show what it does.
//
// It was asked for in two lists: what shall be adjustable in the simulator, and what a reviewer found missing in the first plan. Nothing of
// either list is left out without a word: what is not simulated stands in `left`, with the reason. `inputs.test.mjs` checks that every place
// and every test exists, so this list can't say more than the program does.
//
// at      where it is:  ['value', key]                        a value of the person, variables.js: set it, lock it or let it be drawn
//                       ['setting', key]                      a setting of the head, ../settings.js
//                       ['scalp', key]                        a setting of skin and hair, ../scalp/settings.js
//                       ['result', key]                       a result: ask for it and a head that comes out that way is looked for, search.js
//                       ['event', kind, option?, choice?]     something that happens on a day, events.js
// tests   [file, title] of tests in this folder that show what it does
// note    what somebody has to know who looks for it here

const values=['effects','every value of a person changes what becomes of a loc'],acts=['effects','every event does something to a loc, and so does every choice it offers; no hair is lost in the books'],facts=['effects','what is known about a loc before and after comes out']
const row=(list,what,at,tests,note)=>Object.freeze({list,what,at:Object.freeze(at),tests:Object.freeze(tests),...(note&&{note})})
const asked='What shall be adjustable',people='People',hair='Hair',begin='Ways to start',life='Ways to live',products='Products',tools='Tools',body='Health',years='Age and climate',accidents='Accidents',work='What makers of locs do',wrong='What goes wrong'

export const inputs=Object.freeze([
 // ---------------------------------------------------------------- what shall be adjustable
 row(asked,'Number of locs',[['setting','count'],['event','newpart','count'],['event','start','count']],[['sizes','from 5 to 800 locs in every parting, and from 2 to more than 40 mm wide'],['sizes','random people wear 5 to 800 locs, some on a part of the head or without parts, and who locks the number gets that many locs'],['newparts','few and very many locs, and a hole that stood outside the old parts'],['newparts','loose hair can be started again with another number of locs']]),
 row(asked,'Width of a loc',[['result','width'],['setting','count'],['setting','pattern']],[['sizes','from 5 to 800 locs in every parting, and from 2 to more than 40 mm wide'],['search','locs of 8 mm on a head of 120: the person is moved, what is locked stays, and the same number gives the same head'],['even','another head gets other borders, and a loc that shall have more hair gets it']],'A width is a result: it comes from the hairs in the loc. Ask for one and the simulator looks for heads that have it, or give a loc a larger share of the hair.'),
 row(asked,'Length of a loc',[['value','startMm'],['result','length'],['event','cut','fromTipMm'],['event','addhair','mm']],[values,['sizes','from 10 mm of coils to a loc of more than 1,500 mm that hangs and moves'],['care','a cut takes so many millimetres off the end, leaves blunt ends, and every hair is accounted for'],['added','an extension makes a loc as much longer as was asked, as wide as it was in its middle, and no own hair moves']]),
 row(asked,'Density of the roots',[['value','density'],['scalp','unitDensity'],['value','gapChance'],['value','holeLoss']],[['grown','the holes of all sections together make the density of the person'],['inputs','hair of another build, and hairs that stand in other groups, grow into another loc']]),
 row(asked,'Density of the hair',[['value','density'],['value','gapMonths'],['value','restMonths']],[values,['clock','share of resting hair and shedding meet the measured values (01-J02, 01-J11, 01-J18)']]),
 row(asked,'Thickness of a hair',[['scalp','hairWide'],['scalp','hairThin'],['scalp','hairSpread'],['value','newHairMm'],['value','thinning']],[['inputs','hair of another build, and hairs that stand in other groups, grow into another loc'],['fibre','thickness: fine start, full after 70 mm, a fifth less section at the end of growth, and the measured section in the mean'],['seen','hair that gets thinner on the way to the end of its growth weighs what it looks like']]),
 row(asked,'Tightness of the curl',[['value','turnMm'],['value','coilRise'],['value','curlSpread'],['value','curlAlong']],[values,['curl','looser hair locks later: 4B and 4A up to three times as late as 4C, 3C later still, and straight hair not within a year'],['fibre','coil of 4C: 6.34 mm of hair per turn, pitch 2.45, radius 0.93 (02-COI-001 to 006), the same numbers as in the strand solver'],['fibre','chance: spread between hairs and along a hair, flips per turn, both hands alike']]),
 row(asked,'Direction of the curl',[['value','flipChance']],[['fibre','chance: spread between hairs and along a hair, flips per turn, both hands alike']],'Every hair turns to one side and changes it now and then. How often is the value; the side is chance.'),
 row(asked,'Elasticity of the hair',[['scalp','hairModulus'],['value','before'],['event','heat'],['event','colour']],[['inputs','hair of another build, and hairs that stand in other groups, grow into another loc'],facts]),
 row(asked,'Stiffness of the hair',[['scalp','hairModulus'],['scalp','hairWide'],['scalp','hairThin'],['value','humidity']],[['inputs','hair of another build, and hairs that stand in other groups, grow into another loc'],['bending','a coil bends as the spring that it is: the formula against the energy of a wound hair, added up piece by piece']]),
 row(asked,'Friction',[['value','friction'],['value','oilWeekly'],['value','washWith'],['event','product','what']],[values,acts,['tangles','without friction, or without movement, no loc forms']]),
 row(asked,'Moisture',[['value','waterUptake'],['value','humidity'],['value','dryHow'],['event','wash'],['event','dry','how'],['event','rain']],[values,acts,facts,['ties','wet hair slides more easily and breaks more easily'],['bending','a soaked loc weighs as many times what it weighs dry here as where it is pulled and swings']]),
 row(asked,'Products',[['event','product','what'],['value','startGel'],['value','retwistGel'],['value','oilWeekly'],['value','washWith']],[values,acts,facts]),
 row(asked,'Shape of the scalp',[['setting','width'],['setting','depth']],[['inputs','a wider or deeper head has more scalp, and hair on it']]),
 row(asked,'Pattern of the parts',[['setting','pattern'],['setting','pattern',4],['event','newpart','pattern']],[['sizes','without parts the pieces of scalp are of very different size, fill the whole head, and are others on every head'],['newparts','the form offers the patterns of the grid, and number and pattern both count'],['even','every loc gets the same number of hair holes, and the other partings stay as they were']]),
 row(asked,'Irregular parts',[['value','partStray'],['setting','pattern',2]],[['stray','the more the parts stray, the more the locs of a head differ in their hair, and each head strays in its own way'],['stray','parts that stray keep every loc and fill the same scalp without a gap or an overlap']]),
 row(asked,'Distance between the roots',[['setting','count'],['setting','pattern']],[['inputs','fewer locs stand further apart, as the area of the scalp says']]),
 row(asked,'Maturity',[['result','stage']],[['search','mature locs 60 days after the last retwist: the day moves, and the retwists end when this person does not wait that long'],['stages','a loc goes through the five stages in their order, and every word keeps to its rule'],['stages','reading a stage changes nothing']]),
 row(asked,'Time since the last retwist',[['result','since'],['value','retwistEvery'],['event','retwist']],[['search','mature locs 60 days after the last retwist: the day moves, and the retwists end when this person does not wait that long'],['grown','growth since the last retwist starts again with every one, by habit or asked for'],['stages','age and time since the last retwist are two things: two locs of four years, one retwisted yesterday and one left alone for two years']]),
 row(asked,'Amount of new growth',[['result','root'],['value','growthSpeed'],['value','retwistEvery']],[values,['loc','new growth at the skin is loose, and an old loc is not'],['grown','growth since the last retwist starts again with every one, by habit or asked for']]),
 row(asked,'Number of loose hairs',[['value','startAbove'],['value','startUneven'],['event','trimfuzz'],['event','cutloose']],[values,acts,['seen','trimming cuts loose ends short, closing draws them in, a flame takes them off']]),
 row(asked,'How much is tangled',[['result','stage'],['value','nightMoves'],['value','washRubs'],['value','touches']],[values,['loc','hair that is never washed, slept on or touched never locks'],['tangles','every hair of a loc can be asked what it is tangled with, and the other hair says the same']]),
 row(asked,'Amount of frizz',[['result','frizz'],['value','nightCover'],['event','trimfuzz']],[['frizz','a young coil has more frizz than an old loc, and a loc that nobody retwists has more than one that is retwisted'],acts]),
 row(asked,'Shape of a loc and its taper',[['value','startUneven'],['value','start'],['event','addhair','wideMm'],['event','repair','what',0]],[values,acts,['added','a place that got thin during an illness becomes as thick as the loc beside it, and bears more'],['seen','an interlock makes the root tight and narrow, and it widens evenly into the loc']]),
 row(asked,'Direction in which hair grows',[['scalp','exitBlend'],['scalp','exitScatter'],['scalp','directionScatter']],[['inputs','hair that leaves the skin in another direction stands in another direction']]),
 row(asked,'Damage that is there already',[['value','before'],['value','beforeMm']],[values,['curl','hair that heat or a relaxer has straightened holds less where that happened'],['wear','a comb breaks as many hairs as the lengths of combed hair tell, more of weakened hair, and none where nothing is loose']]),
 row(asked,'Gravity and surroundings',[['value','gravity'],['value','humidity'],['value','sunHours'],['value','hardWater'],['value','dust'],['event','surroundings']],[values,acts,['life','other air, sun and water count from their day on, and the habits stay as they are'],['one','locs that were made one hang by their common weight: a short pair that was just hooked stands like a wick, a softer one leans over, a long one hangs down']]),
 // ---------------------------------------------------------------- what the review of the plan missed
 row(people,'Sex',[['value','sex']],[['inputs','hair of men is drawn with shorter growing times than that of women, and the rest alike']],'It only changes what is usual when a person is drawn at random.'),
 row(people,'Age',[['value','age'],['value','oldSlowing'],['value','holeLoss']],[values,['seen','people get older: their hair grows slower, and a loc turns white from the root']]),
 row(people,'Locs on a part of the head only, with faded or shaved sides',[['value','area',1],['value','area',2],['value','area',3],['value','area',4],['value','restMm'],['event','shave','leftMm'],['event','shave','every']],[['sizes','locs on a part of the head only: clippers keep the rest short for years, and nothing that is done to locs reaches it'],['sizes','new parts, a split and a combined pair on a head with locs on top only'],['inputs','clippers that go over the sides every two weeks leave locs on top of the head']],'The rest of the hair is cut to one length. A fade, which gets shorter towards the neck, is not made.'),
 row(people,'Bald patches',[['event','bald','share'],['event','bald','backMonths']],[acts,['inputs','a scar stays bare, and a bald patch that heals gets its hair back']]),
 row(people,'Scars',[['event','bald','backMonths',0]],[acts,['inputs','a scar stays bare, and a bald patch that heals gets its hair back']],'A patch whose hair never comes back.'),
 row(hair,'Whorl and the way the hair lies',[['scalp','exitBlend']],[['inputs','hair that leaves the skin in another direction stands in another direction']],'Every head has one whorl at the crown, as most people have.'),
 row(hair,'Relaxed or permed ends with natural roots',[['value','before',3],['value','beforeMm'],['event','colour','what',3]],[values,acts,facts]),
 row(hair,'Ends damaged by heat',[['value','before',4],['value','beforeMm'],['event','heat']],[values,acts,facts]),
 row(hair,'How fast it takes up water',[['value','waterUptake']],[values]),
 row(begin,'Comb coils',[['value','start',0],['event','start','how',0]],[['inputs','each of the ten ways to start gives a loc of its own'],acts]),
 row(begin,'Finger coils',[['value','start',6],['event','start','how',6]],[['inputs','each of the ten ways to start gives a loc of its own'],acts]),
 row(begin,'Sponge coils',[['value','start',7],['event','start','how',7]],[['inputs','each of the ten ways to start gives a loc of its own'],acts]),
 row(begin,'Two-strand twists',[['value','start',1],['event','start','how',1]],[['inputs','each of the ten ways to start gives a loc of its own'],acts,facts]),
 row(begin,'Plaits',[['value','start',2],['event','start','how',2]],[['inputs','each of the ten ways to start gives a loc of its own'],acts]),
 row(begin,'Interlocked',[['value','start',4],['event','start','how',4]],[['inputs','each of the ten ways to start gives a loc of its own'],acts]),
 row(begin,'Backcombed',[['value','start',8],['event','start','how',8]],[['inputs','each of the ten ways to start gives a loc of its own'],acts]),
 row(begin,'Crocheted',[['value','start',9],['event','start','how',9]],[['inputs','each of the ten ways to start gives a loc of its own'],acts]),
 row(begin,'Freeform, left alone',[['value','start',5],['value','retwistEvery'],['value','separateBy',0],['setting','pattern',4]],[['sizes','hair that nobody has gathered stands above its own hole until tangles draw it into a loc, and so does what clippers leave'],['inputs','each of the ten ways to start gives a loc of its own'],['roots','two locs that nobody separates grow together, first single hairs, later so that a hand cannot pass']],'Start "Left alone", no parts, retwisted never, roots separated never.'),
 row(begin,'Microlocs',[['setting','count'],['value','start',4],['value','retwistBy',2]],[['newparts','few and very many locs, and a hole that stood outside the old parts'],['loc','a rolled root opens in the next wash, an interlocked one mostly stays']],'Many locs, interlocked from the start.'),
 row(begin,'Wicks',[['setting','count'],['event','combine']],[['newparts','few and very many locs, and a hole that stood outside the old parts'],['one','locs that were made one hang by their common weight: a short pair that was just hooked stands like a wick, a softer one leans over, a long one hangs down']],'Few thick locs, or several that are made one.'),
 row(begin,'With added hair, human or synthetic',[['event','addhair','hair'],['event','addhair','how']],[['added','a hook ties smooth hair better than a braid does, and for longer; a rough fibre holds better than a slick one'],['seen','straight hair that is braided in looks like a braid, not like a brush, and the curls beside it stay curls']]),
 row(begin,'Again after a cut',[['event','shave'],['event','start']],[acts,['newparts','loose hair can be started again with another number of locs']]),
 row(life,'Washing and drying',[['value','washEvery'],['value','firstWash'],['value','washRubs'],['value','washHand'],['value','dryHow'],['event','wash'],['event','dry']],[values,acts,['care','a longer and harder wash moves more, conditioner lets more holds go, rain only opens a twist']]),
 row(life,'Sleep',[['value','nightCover'],['value','nightMoves'],['value','sideShare'],['event','sleep','cover'],['event','sleep','side']],[values,acts,['care','a night on cotton moves more than one in a bonnet; the side that is lain on gets most of it']]),
 row(life,'Sport and sweat',[['value','sportHours'],['event','move','what']],[values,acts,['seen','an hour of sport a week does little to locs, a walk next to nothing, five hours a day a lot']]),
 row(life,'Swimming',[['event','swim','water']],[acts,facts]),
 row(life,'Hats, scarf or turban',[['value','coverHours'],['value','coverWhat'],['event','hat','what']],[values,acts]),
 row(life,'Hairstyles: how tight and how long',[['event','style','what'],['event','style','tightness'],['event','style','hours']],[acts,['life','a hairstyle holds a loc where the style has it']]),
 row(life,'Beads and cuffs',[['event','beads','grams'],['event','beads','forDays']],[acts,['seen','beads weigh what was asked, sit where they were put, hang the loc down, and are gone with the hair that they sat on']]),
 row(life,'Hands that play with the hair',[['value','touches']],[values,['curl','hands that touch twice as often pull at a loc twice as often, and a loc that nobody touches is never pulled at']]),
 row(life,'Dusty work',[['value','dust'],['event','surroundings','dust']],[values,acts]),
 row(life,'Headrest',[['value','headrest']],[values]),
 row(products,'Residue, and how it is washed out',[['event','product','grams'],['event','deepclean'],['value','oilWeekly']],[acts,facts]),
 row(products,'Hard water',[['value','hardWater'],['event','surroundings','hardWater']],[values,acts]),
 row(tools,'Hook',[['event','crochet','passes'],['event','separate','tool',2],['event','interlock','pattern']],[acts,facts]),
 row(tools,'Clips',[['event','retwist','clips']],[acts]),
 row(tools,'Dryer',[['value','dryHow',2],['value','dryHow',3],['event','dry','how',2],['event','dry','how',3]],[values,acts,facts]),
 row(tools,'Steel comb tail',[['event','separate','tool',1]],[acts]),
 row(tools,'Brush',[['event','brush','strokes']],[acts]),
 row(tools,'Clippers',[['event','shave','leftMm']],[acts,facts,['ties','clippers at a loc free the locs beside it, and only on that side']]),
 row(body,'Pattern hair loss',[['event','bald','months'],['value','holeLoss']],[values,acts],'A part of the head whose holes close one after the other over years.'),
 row(body,'Birth of a child',[['event','childbirth','share']],[acts,['care','sudden shedding falls two to three months later; after a birth three points more rest at four months']]),
 row(body,'Illness and sudden shedding',[['event','shed','share']],[acts,['care','sudden shedding falls two to three months later; after a birth three points more rest at four months']]),
 row(body,'Medicine',[['event','medicine','share'],['event','medicine','weeks']],[acts,facts]),
 row(body,'Pull at the roots',[['value','retwistPull'],['value','rootHold'],['event','style','tightness'],['event','beads','grams']],[values,acts,['inputs','tight retwists every two weeks cost hairs, those of every seven weeks do not']]),
 row(body,'Flakes and scratching',[['value','flakes'],['event','lice','weeks']],[values,acts]),
 row(body,'Fungus',[['event','fungus','share'],['event','fungus','weeks']],[acts,facts]),
 row(body,'Lice',[['event','lice','weeks']],[acts]),
 row(years,'Decades',[],[['loc','there is no last day: twenty years run through and the loc keeps growing'],['clock','any day: 200 years are calculated, no limit anywhere']],'The day can be any number.'),
 row(years,'White hair',[['value','whiteFrom'],['value','age']],[['clock','hair turns white with age: hole by hole, from the root, never back, and no hair changes its colour'],['seen','people get older: their hair grows slower, and a loc turns white from the root']]),
 row(years,'Rain, damp air and dry heating',[['event','rain','minutes'],['event','surroundings','humidity'],['value','humidity']],[values,acts,facts]),
 row(accidents,'Hair that is ripped out or off',[['event','pluck','hairs'],['event','snap','leftMm']],[acts,['care','hairs that are pulled out leave empty holes, stay in the loc where something holds them, and come back by their clock'],['care','a hair that breaks leaves the asked length on the scalp and grows on; what comes away is chosen, and nothing gets lost in the books']]),
 row(accidents,'Singed hair',[['event','singe'],['event','heat','degrees']],[acts]),
 row(accidents,'Caught in a zip, a belt or a machine',[['event','snag','force']],[acts,facts]),
 row(accidents,'Gum, glue or paint',[['event','stuck','mm']],[acts]),
 row(work,'Retwist',[['value','retwistBy'],['event','retwist','how'],['event','retwist','turns']],[values,acts,['loc','a retwist also rolls about the first inch of the loc, and leaves what is locked and what is still in order as it is']]),
 row(work,'Interlock',[['value','retwistBy',2],['event','interlock','pattern'],['event','interlock','passes']],[values,acts,['care','an interlock stays in the wash where a palm roll opens, on the same head']]),
 row(work,'Separate the roots',[['value','separateBy'],['event','separate','tool'],['event','separate','force']],[values,acts,['roots','after a hand has opened a part, nothing holds the two there, and it closes again from the skin on']]),
 row(work,'Make two locs one',[['event','combine','how'],['event','combine','upToMm']],[acts,['one','both halves fill one round body as evenly as a loc by itself, each on its own side']]),
 row(work,'Split a loc',[['event','split','tool'],['event','split','upToMm']],[acts,['seen','a repair, added hair or a split leaves the roots as the last retwist laid them']]),
 row(work,'Cut',[['event','cut','fromTipMm']],[acts,['grown','a cut loc ends blunt: every hair that ran past the cut ends at it, and in the drawing nothing hangs below']]),
 row(work,'New parts',[['event','newpart','count'],['event','newpart','pattern']],[['newparts','every hair goes to the section of its root or stays with the loc that it lies in, and none is lost']]),
 row(work,'Put a broken loc back',[['event','repair','what',1]],[acts,['added','an end that was cut off comes back hair by hair, and the hair that stayed does not notice']]),
 row(work,'Make a thin place stronger',[['event','repair','what',0],['event','repair','atMm']],[acts,['added','a place that got thin during an illness becomes as thick as the loc beside it, and bears more']]),
 row(work,'Trim what stands off',[['event','trimfuzz','mm']],[acts,['seen','trimming cuts loose ends short, closing draws them in, a flame takes them off']]),
 row(work,'Close the ends',[['event','closetip'],['event','singe']],[acts,['seen','trimming cuts loose ends short, closing draws them in, a flame takes them off']]),
 row(work,'Comb locs out again',[['event','combout','minutes']],[acts,facts]),
 row(work,'Deep cleaning',[['event','deepclean','minutes']],[acts,facts]),
 row(wrong,'Coils that open in the wash',[['value','startGel'],['value','firstWash']],[values,facts,['loc','a rolled root opens in the next wash, an interlocked one mostly stays']],'It happens by itself as long as little holds the coil.'),
 row(wrong,'Roots that get thin',[['value','retwistEvery'],['value','retwistPull'],['value','rootHold']],[['inputs','tight retwists every two weeks cost hairs, those of every seven weeks do not']]),
 row(wrong,'Flat places',[['value','dryHow'],['event','style','what',0]],[['inputs','a loc that dries under the head gets flat, one that is dry at night stays round']]),
 row(wrong,'Roots split by interlocking, and holes',[['event','interlock','pattern',0],['event','separate','force']],[['inputs','an interlock that always goes the same way splits the root, one that goes round does not']]),
 row(wrong,'Lumps',[['value','startUneven'],['event','stuck'],['event','addhair','overlapMm']],[acts,['stages','a loc goes through the five stages in their order, and every word keeps to its rule']],'Buds come at uneven places by themselves.'),
 row(wrong,'Mould',[['value','dryHow'],['value','washEvery'],['event','deepclean']],[['inputs','a loc that stays wet for more than a day begins to go mouldy, and a dryer or a deep clean helps']]),
 row(wrong,'Lint',[['value','dust'],['value','nightCover']],[values,['wear','lint gathers with the years, less under a bonnet, and weighs nothing in the books']]),
 row(wrong,'Broken hairs and torn locs',[['event','snag'],['value','touches'],['value','before']],[['wear','hairs break at the surface, under the comb and in a tear, and no hair gets lost in the books'],['wear','where a strong pull meets a weak place, what lies beyond it goes, hairs in the skin stay, and the loc grows on'],['seen','a loc falls off when nothing bears it any more, and hangs on where it was made one with its neighbour']]),
 row(wrong,'Joined roots',[['value','separateBy',0],['value','retwistEvery']],[['roots','two locs that nobody separates grow together, first single hairs, later so that a hand cannot pass']])
])

/** What was asked for and is not simulated. The reason stands beside it. */
export const left=Object.freeze([
 {what:'A beard with locs',why:'The head of the simulator has no hair holes on the face, and no map of beard hair of people of African descent was found.'},
 {what:'A head with two whorls, or one that turns the other way',why:'About 2 and 31 of 100 people have one. The place of the whorl is fixed, because nobody measured how locs at a whorl differ.'},
 {what:'Hair that is sewn or glued on',why:'Only hooks, braids and wraps are simulated; a thread or glue does not come from the hairs.'}
].map(Object.freeze))
/** What is still to be built. */
export const open=Object.freeze([
 {what:'Ancestry, other shapes of head and hairline',why:'Measured heads and a natural hairline are built by themselves, but the head of the simulator still has one shape.'},
 {what:'Children, and a head that grows',why:'Comes with the other shapes of head.'}
].map(Object.freeze))
