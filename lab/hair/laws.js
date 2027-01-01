// The free numbers of the laws of a loc, in one list: what each one means, how sure it is, and where it is to come from.
// They are the only numbers of loc.js that are not a measurement or a definition. `now` says what the value rests on today.
//
// How they were set (31 December 2026): on 16 dated marks of two heads whose diaries give them (05-D23 to D27, B06, F03 and the
// photos of month 5 and 14 of one 4C head with 141 comb coils; the photos of day 20 and week 4 of a second head).
// 1. A search judged about 1,100 sets of numbers on 24 random heads with 168 locs together (heads 11 to 34), because a set that was fitted to one
//    random head failed on others.
// 2. 111 sets lie within 1 of the best one, so the diaries can't tell them apart: `fits` is the range of each number in these 111. A set from the
//    middle of them stands here, rounded. It misses the marks by 3.5 (sum over 16 marks of the square of miss over tolerance).
// 3. Only then it was judged once on 24 heads that nothing had seen (83 to 106): 4.8. No mark is missed by more than 1.4 tolerances. The largest
//    misses: 11 of 100 locs are finished by day 101 instead of 4, and the first buds sit .67 instead of .55 of the way from the tip, so too near the scalp.
// Judging on few heads misleads: heads differ so much (0 to 43 % of the locs finished by day 101) that six heads alone gave 12 to 18 for sets that are fine.
// `startUneven` (variables.js) belongs to the head and not to the laws. The diary does not give it, so the search left it free: 1.05 to 1.5 all fit.
// Set anew on the evening of the same day, because the form of the laws had a fault: a twist that was put on hair which already lay in its own
// coil was never washed out. Now the order of a place has two parts, see `added` in days.c. The new form fits better (3.5 instead of 5.3).
// Five numbers stand at the end of their allowed range (wind, windShare, loss, bundleDry, luckPiece). That means the laws do not
// have the right form yet, or a range is too narrow. More dated heads and the runs named in `goal` have to settle it.
// What this is not: a proof. The two heads were used to set the numbers. The heads that are kept aside for the test stand in the plan, not here.
const law=(key,label,unit,value,[low,high],fits,now,goal)=>Object.freeze({key,label,unit,value,low,high,fits,now,goal})
export const lawList=Object.freeze([
 law('wind','Possible windings that a loose end makes per stroke','share',.19,[.02,.5],[.027,.03],'strand physics, first results: loose 4C hairs of 5 to 19 mm went from 1.1 to 2.3 windings in 30 wet rubs and to 3.4 in 100; the dated heads want the upper end','study "hold" and winding runs'),
 law('windShare','Touching places that can become a winding','share',.95,[.3,1],[.72,.8],'the same runs: about 5 windings at the end of the curve against 10.9 touching places by count, of which half are real (04-FEL-043)','winding runs at four packings'),
 law('loops','Holds that loops add without a loose end, against loose ends','share',.022,[.01,.4],[.067,.13],'the study "hold" (two seeds each, 300 wet rubs): .13 when a patch is pulled apart, .45 when it is lifted; the dated heads want .067 to .13','patches of other curls, dry hair'),
 law('loss','Tangles that slip open per stroke on each loose side of a hair when nothing lies beyond them','share',.44,[.02,.7],null,'the dated heads took the lower end for the law before this one: they lose almost no holds','runs in which a tangled patch is washed open'),
 law('tail','Tangles on the loose side of a hair after which it slides e times less often','',1.2,[.4,6],null,'the dated heads want few: one or two tangles are enough. Order of size from the rule of a rope round a post: with friction 0.18 one turn carries 3 times the pull (04-FEL rows on capstan)','the same runs, tangles near ends against tangles far from them'),
 law('knots','Windings of a loose end that pull themselves into a knot','share',.0013,[.0003,.005],null,'13 % of the hairs of two people of African descent had knots (04-FEL-069). A loose end winds and comes free again about twice a week, so a hair of a year has made about 100 windings: 0.13 knots in 100 (estimate)','winding runs under a microscope'),
 law('twistHolds','Grip of a coil or twist in full order on a hair that lies in it, against that of a tangle','1/mm',.1,[0,.3],null,'assumption: hairs that lie side by side in a twist carry each other by friction although none is wound round another; one tangle per 10 mm, the free length at which hair starts to count as half locked','runs with a coiled bundle from which single hairs are drawn'),
 law('hookHolds','Tangles beyond it that a hook of two coils is worth','',4.9,[1,20],null,'the study "hold": patches without any loose end still gain hold between 100 and 300 wet rubs, so a hook opens less than once in 300 rubs, while a winding with nothing beyond it opens after about 30','patches with every end held, dry and with other curls'),
 law('stir','Order of a coil or twist that a stroke undoes','share',.064,[.002,.1],[.059,.088],'the dated heads','runs with a coiled bundle'),
 law('bundleWet','Part of a wet stroke that moves hairs inside a coil or twist','share',.1,[.05,1],[.21,.95],'the dated heads: hairs side by side slide along each other, and water takes the dried-in shape away','runs with a coiled bundle'),
 law('bundleDry','The same, dry','share',.28,[.02,.4],[.17,.2],'the dated heads want the upper end; that the dried-in shape brings most hairs back is an assumption','runs with a coiled bundle'),
 law('squash','Squeeze at which half of a stroke counts','share',.6,[.1,.6],[.1,.2],'the dated heads take the lower part; a rub of 3 mm over 7 mm of loose hair (0.4) works in the strand physics','runs with 1, 3 and 8 mm'),
 law('endFree','Loc at the free end over which a stroke builds up its full work','mm',14,[0,15],[8,14],'the dated heads: ends keep their coil for five months. The reason is an assumption: a free end goes along with what rubs it, so its hairs move less against each other','runs with a bundle that is rubbed at its end and in its middle'),
 law('soft','Coiled hair against straight rods when it is squeezed','share',.3,[.05,1],null,'assumption; straight rods 04-FEL-044, 046','pressing a patch'),
 law('pack','Way to the final packing per stroke','share',.11,[.02,.3],[.02,.3],'the dated heads','runs with a free bundle'),
 law('packLoose','Hair in loose hair','share',.03,[.02,.05],null,'counted from hairs per area and their height','loose patches'),
 law('packCoil','Hair in a fresh coil or twist','share',.18,[.1,.35],null,'assumption: hairs side by side lie closer than in a felt; twisted cotton yarn 0.38 to 0.6 (04-FEL-077)','photos of fresh coils with a known number of hairs'),
 law('packLocked','Hair in a locked loc','share',.17,[.09,.2],null,'three other fibres under random stirring (04-FEL-016, 042, 045)','a loc that is weighed and measured'),
 law('packHold','Holds per mm of hair at which half of the packing is reached','1/mm',.091,[.05,.3],[.052,.1],'the dated heads','runs with a free bundle'),
 law('stiffen','Holds per mm of hair that keep half of the shortening away','1/mm',.1,[.03,.3],null,'assumption','runs with a free bundle in water'),
 law('shrink','Way back to the free coil in one wash','share',.8,[.2,1],null,'assumption, near the upper end: wet hair loses its dried-in shape at once (02-COI-084), only its neighbours can keep it','dated photos of fresh coils and of roots after a wash'),
 law('untwist','Twist of straightened hair that is gone when the hair is back in its own coil','share',1,[0,1],null,'"When your palm-rolled locs get wet, your roots may unravel" (06-P09, a hair care site); how much is an assumption. Photo of month 5 of the 4C head: retwisted within that month, and no twist is seen at the root; photo of month 14: none either','dated photos of roots in the days and weeks after a retwist'),
 law('drawIn','Shortening per stroke of a held piece','share',.000015,[0,.003],[.000015,.000027],'the dated heads say it is small; felting shortens every felt (04-FEL-003)','dated lengths'),
 law('luckPiece','Difference from place to place along a loc','SD of ln',.85,[.1,1],[.6,.7],'the dated heads want a large one: buds show on some places weeks before others','counts of buds per loc'),
 law('luckLoc','Difference from loc to loc','SD of ln',.068,[.05,.5],[.05,.1],'the dated heads take the lower end: the locs of one head finished close together','dated heads'),
])
export const laws=Object.freeze(Object.fromEntries(lawList.map(l=>[l.key,l.value])))
/** Free length of a hair between two holds that divides loose, half locked and locked hair [mm]. Fixed on 31 December 2026 (PLAN 3.5). */
export const stagesOf={halfLocked:10,locked:4}
