// The free numbers of the laws of a loc, in one list: what each one means, how sure it is, and where it is to come from.
// They are the only numbers of loc.js that are not a measurement or a definition. `now` says what the value rests on today.
//
// How they were set (31 December 2026): on 16 dated marks of two heads whose diaries give them (05-D23 to D27, B06, F03 and the
// photos of month 5 and 14 of one 4C head with 141 comb coils; the photos of day 20 and week 4 of a second head). Every set of
// numbers was judged on 12 random heads with 84 locs together, because a set that was fitted to one random head failed on others.
// `startUneven` (variables.js) belongs to the head and not to the laws, but the diary does not give it, so the search left it free: from
// 1.2 to 1.5 all fit. Of the sets near 1.25 the best one stands here, rounded. It misses the marks by 6.7 (sum over 16 marks of the square of
// miss over tolerance), and by 12 on six more random heads that the search never saw; the largest miss there is the share of locs
// that are finished by day 101, 17 % instead of 4 %.
// `fits` = range in which this number lies in the 60 best of about 1,260 sets. They all fit about equally well, so the diaries leave it open within that range.
// Seven numbers stand at the end of their allowed range (wind, loss, tail, bundleDry, squash, luckPiece, luckLoc). That means the laws do not
// have the right form yet, or a range is too narrow. More dated heads and the runs named in `goal` have to settle it.
const law=(key,label,unit,value,[low,high],fits,now,goal)=>Object.freeze({key,label,unit,value,low,high,fits,now,goal})
export const lawList=Object.freeze([
 law('wind','Possible windings that a loose end makes per stroke','share',.03,[.003,.03],[.021,.03],'strand physics, first results: loose 4C hairs of 5 to 19 mm went from 1.1 to 2.3 windings in 30 wet rubs and to 3.4 in 100; the dated heads take the upper end','study "hold" and winding runs'),
 law('windShare','Touching places that can become a winding','share',.64,[.2,.8],[.59,.8],'the same runs: about 5 windings at the end of the curve against 10.9 touching places by count, of which half are real (04-FEL-043)','winding runs at four packings'),
 law('loops','Holds that loops add without a loose end, against loose ends','share',.12,[0,1],[.11,.18],'the dated heads; the study "hold" gives about .085 after its first 100 of 300 rubs','study "hold"'),
 law('loss','Holds that slip open per stroke when nothing holds the hair behind them','share',.003,[.003,.3],[.003,.0065],'the dated heads take the lower end: they lose almost no holds','runs in which a tangled patch is washed open'),
 law('tail','Holds on the loose side of a hair after which a hold slips e times less often','',.45,[.4,3],[.4,.54],'the dated heads take the lower end: one or two holds behind it are enough. Order of size from the rule of a rope round a post: with friction 0.18 one turn carries 3 times the pull (04-FEL rows on capstan)','the same runs, holds near ends against holds far from them'),
 law('stir','Order of a coil or twist that a stroke undoes','share',.059,[.002,.1],[.052,.081],'the dated heads','runs with a coiled bundle'),
 law('bundleWet','Part of a wet stroke that moves hairs inside a coil or twist','share',.78,[.05,1],[.68,1],'the dated heads: hairs side by side slide along each other, and water takes the dried-in shape away','runs with a coiled bundle'),
 law('bundleDry','The same, dry','share',.2,[0,.2],[.16,.2],'the dated heads take the upper end; that the dried-in shape brings most hairs back is an assumption','runs with a coiled bundle'),
 law('squash','Squeeze at which half of a stroke counts','share',.1,[.1,.6],[.1,.2],'the dated heads take the lower end; a rub of 3 mm over 7 mm of loose hair (0.4) works in the strand physics','runs with 1, 3 and 8 mm'),
 law('endFree','Loc at the free end over which a stroke builds up its full work','mm',12,[0,15],[10,15],'the dated heads: ends keep their coil for five months. The reason is an assumption: a free end goes along with what rubs it, so its hairs move less against each other','runs with a bundle that is rubbed at its end and in its middle'),
 law('soft','Coiled hair against straight rods when it is squeezed','share',.3,[.05,1],null,'assumption; straight rods 04-FEL-044, 046','pressing a patch'),
 law('pack','Way to the final packing per stroke','share',.023,[.02,.3],[.02,.058],'the dated heads','runs with a free bundle'),
 law('packLoose','Hair in loose hair','share',.03,[.02,.05],null,'counted from hairs per area and their height','loose patches'),
 law('packCoil','Hair in a fresh coil or twist','share',.18,[.1,.35],null,'assumption: hairs side by side lie closer than in a felt; twisted cotton yarn 0.38 to 0.6 (04-FEL-077)','photos of fresh coils with a known number of hairs'),
 law('packLocked','Hair in a locked loc','share',.17,[.09,.2],null,'three other fibres under random stirring (04-FEL-016, 042, 045)','a loc that is weighed and measured'),
 law('packHold','Holds per mm of hair at which half of the packing is reached','1/mm',.05,[.05,.3],[.05,.063],'the dated heads','runs with a free bundle'),
 law('stiffen','Holds per mm of hair that keep half of the shortening away','1/mm',.1,[.03,.3],null,'assumption','runs with a free bundle in water'),
 law('shrink','Way back to the free coil in one wash','share',.5,[.2,.9],null,'assumption; wet hair loses its dried-in shape at once (02-COI-084)','dated photos of fresh coils'),
 law('drawIn','Shortening per stroke of a held piece','share',.000016,[0,.003],[.000015,.000023],'the dated heads say it is small; felting shortens every felt (04-FEL-003)','dated lengths'),
 law('luckPiece','Difference from place to place along a loc','SD of ln',.7,[.1,.7],[.68,.7],'the dated heads take the upper end: buds show on some places weeks before others','counts of buds per loc'),
 law('luckLoc','Difference from loc to loc','SD of ln',.05,[.05,.5],[.05,.059],'the dated heads take the lower end: the locs of one head finished close together','dated heads'),
])
export const laws=Object.freeze(Object.fromEntries(lawList.map(l=>[l.key,l.value])))
/** Free length of a hair between two holds that divides loose, half locked and locked hair [mm]. Fixed on 31 December 2026 (PLAN 3.5). */
export const stagesOf={halfLocked:10,locked:4}
