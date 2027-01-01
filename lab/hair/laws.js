// The free numbers of the laws of a loc, in one list: what each one means, how sure it is, and where it is to come from.
// They are the only numbers of loc.js that are not a measurement or a definition. `now` says what the value rests on today.
//
// How they were set (1 January 2027). Two kinds of facts have to come out of the same numbers:
//  - strand physics: in the study "hold" 64 coils of wet 4C hair were rubbed 300 times, and every winding was counted (strands/studies/hold.md);
//  - 16 dated marks of two heads whose diaries give them (05-D23 to D27, B06, F03, and photos of day 20, week 4, month 5 and month 14; both 4C with comb coils).
// The first of the two heads was given its own habits: gel on day 0, a scarf at night, a wash every ten days, a retwist every month, the first ones on day 31. Its starting ends (`startUneven`) and
// the loose hair under its coils (`startAbove`, both in variables.js) are in no diary, so the search left them free. They belong to that head and not to the laws: .8 and 12 mm.
// 1. A search judged 962 sets of numbers on 24 random heads (heads 11 to 34) with seven locs each, one from each seventh of a head, sorted by how much of
//    the night they carry. Everyday life was on: washes, nights, hands, sport, headrest, grease, damp air, and a wash before every retwist.
// 2. The best of so many is partly the lucky one. So the twelve best that are not nearly the same were judged again on 24 other heads (35 to 58). The winner of the first round (miss 12.0) missed by 17.0 there. The
//    third (12.4) had the smallest miss of the twelve on them (14.8), and also on all 48 heads (15.0). That is the set that stands here. In `squash`, `endFree`, `bundleDry` and `pack` it lies near the end of the twelve.
//    The facts can't tell most of the twelve apart: `fits` is the range of each number in them.
// 3. Only then it was judged once on 24 heads that nothing had seen (213 to 236): 14.6, and 16.2 when it is rounded to three figures (sum of the square of miss over tolerance, 18 marks). So differences below 2 mean nothing. The numbers
//    that stood here before miss by 18.8 on them. 8.7 of the 16.2 is strand physics, where the windings of held hairs come out within 10 %, those of loose tips within 46 % and those of loose root ends within 19 % at every count.
//    One dated mark misses by more than its tolerance: 13 of 100 locs are finished by day 101, where the diary of one head says 4. 86 of 100 have their first bud by day 35, where it says all of them.
// Judging on few heads misleads: heads differ so much (0 to 43 % of the locs finished by day 101) that six heads alone gave 12 to 18 for a set that missed by 5 on 24.
// Earlier numbers of this list: those of 31 December 2026 were set on locs of the top of the head alone, where a loc carries a tenth of the night of one at the side or the back, so they made those lock
// too fast. Those of the morning of 1 January belonged to coils that were packed half as tight as in photos and stood without a pad of loose hair. Those of noon counted hairs that lie side by side in a
// twist as felt: a loc into which smooth hair had just been braided then bore 68 N, where a bundle of straight hairs lets single ones go for less than a thousandth of a newton per centimetre (03-FRI-001).
// Those of the afternoon read "completed" in the diary as "can't come undone in the wash" alone. It also says that no coil is left at the end of such a loc, and the coils of its day 0 were made with gel.
// Loose hair under a coil is no bud: it holds after a few washes, long before the coil does. Buds are only looked for on the coil itself (`startAbove` in variables.js).
// `windShare` stands at its natural end, 1.
// What this is not: a proof. The two heads and the study were used to set the numbers. The heads that are kept aside for the test stand in the plan, not here.
const law=(key,label,unit,value,[low,high],fits,now,goal)=>Object.freeze({key,label,unit,value,low,high,fits,now,goal})
export const lawList=Object.freeze([
 law('wind','Possible windings that a loose end makes per stroke','share',.113,[.02,.5],[.11,.145],'strand physics: loose 4C hairs of 5 to 19 mm went from 1.1 to 2.3 windings for a tip and from 1.8 to 4.7 for a root end in 300 wet rubs','the same study, dry and with other curls'),
 law('windShare','Touching places that can become a winding','share',1,[.3,1],[.92,1],'strand physics and the dated heads together take all of them','winding runs at four packings'),
 law('loops','Holds that loops add without a loose end, against loose ends','share',.0176,[.01,.4],[.015,.023],'the study "hold" with both ends of every hair held: .03 (pulled apart) to .107 (lifted) holds per mm after 300 wet rubs','patches of other curls, dry hair'),
 law('loss','Tangles that slip open per stroke on each loose side of a hair when nothing lies beyond them','share',.529,[.02,1],[.51,.67],'strand physics: the windings of loose ends level off within 300 rubs, so as many come free as are made','runs in which a tangled patch is washed open'),
 law('tail','Tangles on the loose side of a hair after which it slides e times less often','',.832,[.4,6],[.81,.87],'the same: one tangle beyond it is enough to hold a winding for weeks. Order of size from the rule of a rope round a post: with friction 0.18 one turn carries 3 times the pull (04-FEL rows on capstan)','the same runs, tangles near ends against tangles far from them'),
 law('knots','Windings of a loose end that pull themselves into a knot','share',.0013,[.0003,.005],null,'13 % of the hairs of two people of African descent had knots (04-FEL-069). A loose end winds and comes free again about twice a week, so a hair of a year has made about 100 windings: 0.13 knots in 100 (estimate)','winding runs under a microscope'),
 law('twistHolds','Grip of a coil or twist in full order on a hair that lies in it, against that of a tangle','1/mm',.1,[0,.3],null,'assumption: hairs that lie side by side in a twist carry each other by friction although none is wound round another; one tangle per 10 mm, the free length at which hair starts to count as half locked','runs with a coiled bundle from which single hairs are drawn'),
 law('hookHolds','Tangles beyond it that a hook of two coils is worth','',5.11,[1,20],[4.4,5.6],'the study "hold": patches without any loose end still gain hold between 100 and 300 wet rubs, so a hook opens less than once in 300 rubs, while a winding with nothing beyond it opens after about 30','patches with every end held, dry and with other curls'),
 law('stir','Order of a coil or twist that a stroke undoes','share',.0907,[.002,.2],[.081,.11],'the dated heads','runs with a coiled bundle'),
 law('bundleWet','Part of a wet stroke that moves hairs inside a coil or twist','share',.743,[.02,1],[.53,.97],'the dated heads: hairs side by side slide along each other, and water takes the dried-in shape away','runs with a coiled bundle'),
 law('bundleDry','The same, dry','share',.113,[.005,.4],[.074,.114],'the dated heads; that the dried-in shape brings most hairs back is an assumption','runs with a coiled bundle'),
 law('squash','Squeeze at which half of a stroke counts','share',1.19,[.1,3],[.47,1.2],'a rub of 3 mm over 7 mm of loose hair (0.4) works in the strand physics, and the dated heads want about that or a little more','runs with 1, 3 and 8 mm'),
 law('knead','Shear of the hairs inside a loc each time it is bent','share',.12,[0,.3],null,'geometry: half the width of a loc (2 to 4 mm) over the radius round which it is bent between head and pillow or in a hand (15 to 40 mm, assumption). Without it a firm loc hardly felts any more, because a pillow squeezes it by a few per cent only','a loc that is bent between two plates, filmed'),
 law('endFree','Loc at the free end over which a stroke builds up its full work','mm',22.1,[3,40],[13,23],'the dated heads: ends keep their coil for five months. The reason is an assumption: a free end goes along with what rubs it, so its hairs move less against each other','runs with a bundle that is rubbed at its end and in its middle'),
 law('soft','Coiled hair against straight rods when it is squeezed','share',.3,[.05,1],null,'assumption; straight rods 04-FEL-044, 046','pressing a patch'),
 law('pack','Way to the final packing per stroke','share',.0129,[.01,.3],[.011,.039],'the dated heads','runs with a free bundle'),
 law('packLoose','Hair in loose hair','share',.03,[.02,.05],null,'counted from hairs per area and their height','loose patches'),
 law('packCoil','Hair in a fresh coil or twist','share',.4,[.25,.6],null,'read off photos of comb coils of three weeks: they are about a sixth as wide as they stand apart (research/PICTURES.md, new growth 14; starting methods 01), which with the hairs that grow on that square gives 0.3 to 0.6; twisted cotton yarn 0.38 to 0.6 (04-FEL-077)','width of fresh coils with a known number of hairs'),
 law('packLocked','Hair in a locked loc','share',.17,[.09,.2],null,'three other fibres under random stirring (04-FEL-016, 042, 045)','a loc that is weighed and measured'),
 law('packHold','Holds per mm of hair at which half of the packing is reached','1/mm',.2,[.05,.3],[.14,.26],'the dated heads','runs with a free bundle'),
 law('stiffen','Holds per mm of hair that keep half of the shortening away','1/mm',.1,[.03,.3],null,'assumption','runs with a free bundle in water'),
 law('shrink','Way back to the free coil in one wash','share',.8,[.2,1],null,'assumption, near the upper end: wet hair loses its dried-in shape at once (02-COI-084), only its neighbours can keep it','dated photos of fresh coils and of roots after a wash'),
 law('untwist','Twist of straightened hair that is gone when the hair is back in its own coil','share',1,[0,1],null,'"When your palm-rolled locs get wet, your roots may unravel" (06-P09, a hair care site); how much is an assumption. Photo of month 5 of the 4C head: retwisted within that month, and no twist is seen at the root; photo of month 14: none either','dated photos of roots in the days and weeks after a retwist'),
 law('drawIn','Shortening per stroke of a held piece','share',.0000246,[0,.003],[.000018,.000035],'the dated heads say it is small; felting shortens every felt (04-FEL-003)','dated lengths'),
 law('luckPiece','Difference from place to place along a loc','SD of ln',1.1,[.1,1.5],[.92,1.13],'the dated heads want a large one: buds show on some places weeks before others','counts of buds per loc'),
 law('luckLasts','Days after which the chance of a place along a loc is another one','days',180,[60,720],null,'assumption. Mature locs have an even width (05-T19), and about six months after somebody let the locs grow thicker nobody could tell any more where that began (05-F22)','the same places of locs photographed month after month'),
 law('luckLoc','Difference from loc to loc','SD of ln',.0409,[.03,.5],[.03,.062],'the dated heads: the locs of one head finished close together','dated heads'),
])
export const laws=Object.freeze(Object.fromEntries(lawList.map(l=>[l.key,l.value])))
/** Free length of a hair between two holds that divides loose, half locked and locked hair [mm]. Fixed on 31 December 2026 (PLAN 3.5). */
export const stagesOf={halfLocked:10,locked:4}
