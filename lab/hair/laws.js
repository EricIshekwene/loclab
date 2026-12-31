// The free numbers of the laws of a loc, in one list: what each one means, how sure it is, and where it is to come from.
// They are the only numbers of loc.js that are not a measurement or a definition. `now` says what the value rests on today.
const law=(key,label,unit,value,[low,high],now,goal)=>Object.freeze({key,label,unit,value,low,high,now,goal})
export const lawList=Object.freeze([
 law('wind','Possible windings that a loose end makes per stroke','share',.03,[.003,.03],'strand physics, first results: loose 4C hairs of 5 to 19 mm went from 1.1 to 2.3 windings in 30 wet rubs and to 3.4 in 100','study "hold" and winding runs'),
 law('windShare','Touching places that can become a winding','share',.8,[.2,.8],'the same runs: about 5 windings at the end of the curve against 10.9 touching places by count, of which half are real (04-FEL-043)','winding runs at four packings'),
 law('loops','Holds that loops add without a loose end, against loose ends','share',.005,[0,1],'open; the study "hold" decides it','study "hold"'),
 law('loss','Holds that slip open per stroke when nothing holds the hair behind them','share',.24,[.003,.3],'set on one dated 4C head (05-D23 to D26, B06, F03)','runs in which a tangled patch is washed open'),
 law('tail','Holds on the loose side of a hair after which a hold slips e times less often','',.42,[.4,3],'order of size from the rule of a rope round a post: with friction 0.18 one turn carries 3 times the pull (04-FEL rows on capstan)','the same runs, holds near ends against holds far from them'),
 law('stir','Order of a coil or twist that a stroke undoes','share',.022,[.002,.1],'set on the same head','runs with a coiled bundle'),
 law('bundleWet','Part of a wet stroke that moves hairs inside a coil or twist','share',.39,[.05,1],'assumption: hairs side by side slide along each other, and water takes the dried-in shape away','runs with a coiled bundle'),
 law('bundleDry','The same, dry','share',.2,[0,.2],'assumption: the dried-in shape brings every hair back','runs with a coiled bundle'),
 law('squash','Squeeze at which half of a stroke counts','share',.15,[.1,.6],'assumption; a rub of 3 mm over 7 mm of loose hair (0.4) works in the strand physics','runs with 1, 3 and 8 mm'),
 law('endFree','Loc at the free end over which a stroke builds up its full work','mm',.2,[0,15],'assumption: a free end goes along with what rubs it, so its hairs move less against each other','runs with a bundle that is rubbed at its end and in its middle'),
 law('soft','Coiled hair against straight rods when it is squeezed','share',.3,[.05,1],'assumption; straight rods 04-FEL-044, 046','pressing a patch'),
 law('pack','Way to the final packing per stroke','share',.021,[.02,.3],'assumption: holds pull the hairs together at once, so the packing follows them within some ten strokes','runs with a free bundle'),
 law('packLoose','Hair in loose hair','share',.03,[.02,.05],'counted from hairs per area and their height','loose patches'),
 law('packCoil','Hair in a fresh coil or twist','share',.18,[.1,.35],'assumption: hairs side by side lie closer than in a felt; twisted cotton yarn 0.38 to 0.6 (04-FEL-077)','photos of fresh coils with a known number of hairs'),
 law('packLocked','Hair in a locked loc','share',.17,[.09,.2],'three other fibres under random stirring (04-FEL-016, 042, 045)','a loc that is weighed and measured'),
 law('packHold','Holds per mm of hair at which half of the packing is reached','1/mm',.3,[.05,.3],'assumption','runs with a free bundle'),
 law('stiffen','Holds per mm of hair that keep half of the shortening away','1/mm',.1,[.03,.3],'assumption','runs with a free bundle in water'),
 law('shrink','Way back to the free coil in one wash','share',.5,[.2,.9],'assumption; wet hair loses its dried-in shape at once (02-COI-084)','dated photos of fresh coils'),
 law('drawIn','Shortening per stroke of a held piece','share',.000015,[0,.003],'assumption; felting shortens every felt (04-FEL-003)','dated lengths'),
 law('luckPiece','Difference from place to place along a loc','SD of ln',.15,[.1,.7],'assumption','counts of buds per loc'),
 law('luckLoc','Difference from loc to loc','SD of ln',.13,[.05,.5],'set on the same head: how far apart its locs finished','dated heads'),
])
export const laws=Object.freeze(Object.fromEntries(lawList.map(l=>[l.key,l.value])))
/** Free length of a hair between two holds that divides loose, half locked and locked hair [mm]. Fixed on 31 December 2026 (PLAN 3.5). */
export const stagesOf={halfLocked:10,locked:4}
