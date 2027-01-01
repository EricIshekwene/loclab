// What lies on hair, and what changes hair for good: water that dries slowly, gel, oil, wax, old product, hard water, bleach,
// colour, relaxer, heat, pool water. The laws that use these numbers are in days.c. Every list of a loc that belongs to them starts
// at "clean, healthy hair": `rough`, `curled`, `dark`, `sound` = 1, `oil`, `gel`, `residue`, `flat`, `gap`, `mould` = 0.
//
// Hardly any of this was measured on locs. Each number says where it comes from and what is assumed.
import {exp,log,rise} from './mathx.js'
const {max,min}=Math

/** Hours until a loc 8 mm thick is dry. It dries through its surface, so the time goes with its thickness. `bed` = hours between the wash and the night, `soft` = wet hair gives way so many times more.
 * `rubs` = strokes of the towel on each place: 30 s, twice a second, two hands (assumption, 07-LIF-X05: 0 to 60 s). `pulls` = share of its coil that loose hair loses under the dryer and the comb in front of it until it gets wet again.
 * @source air 03-FRI-088 (calculated from the drying of a bundle: 10 h) and FRI-084, 085 (people who make locs: 4 to 24 h); hood FRI-086 (45 to 75 min); a towel takes about a third of the water (assumption), a blow dryer half an hour (07-LIF-W19, surface); washed in the early afternoon: assumption */
export const drying={ways:[{name:'In the air',hours:10},{name:'Towel, then air',hours:6.5,rubs:15},{name:'Hood dryer',hours:1},{name:'Blow dryer',hours:.5,pulls:.5}],bed:8.5,soft:1/.45}
/** Stiffness of hair in air of some humidity, against the usual 50 %: measured points, and straight lines between them [%, GPa].
 * @source 06-fibre FIB-057, textured hair of one person, read from a figure to .1 GPa. The point at 40 % (3.7) is left out, because it lies below its neighbours by no more than that */
const stiffIn=[[20,4.2],[30,4],[50,3.8],[60,3.8],[71,3.25],[82,2.9],[96,2.1],[100,1.65]]
const read=(points,x)=>{const i=max(1,points.findIndex(([at],i)=>i&&at>=x)),[a,p]=points[i-1],[b,q]=points[i]??points.at(-1);return p+(q-p)*min(1,max(0,(x-a)/(b-a)))}
export const airStiff=humidity=>read(stiffIn,humidity)/stiffIn[2][1]
/** Hair keeps the shape in which it dries. Share of it that is left after a day in air of some humidity [%, share].
 * @source 03-FRI-091, calculated from the law that Wortmann, Stapels and Chandra (2010) measured on single untreated hairs in air of 15 to 82 %. Water takes all of it (FRI-092), and so does air from which hair takes up a quarter of its weight: about 98 % (derived) */
const keptIn=[[15,.76],[45,.74],[65,.66],[74,.55],[82,.49],[98,0],[100,0]]
/** How fast strokes open a twist in air of some humidity, against the usual 50 %: hair springs back with the part of its bend that has not set.
 * @source that it opens in proportion to this part is an assumption. Professionals say that humid air shortens the time between two retwists (06-C08) */
export const loosens=humidity=>(1-read(keptIn,humidity))/(1-read(keptIn,50))
/** Hair on a head [hairs], to share out what somebody puts on all of it: 650 cm2 of scalp. */
const area=650,perMm=4.47e-3*1.3e-3
/** Weight of product on hair, as a share of the weight of that hair. @param {number} grams - for the whole head @param {number} mm - hair of each hair that gets it @param {number} density - hairs per cm2 */
export const filmOf=(grams,mm,density)=>grams/(area*density*max(1,mm)*perMm)
/** What products do. `oil` = how much of the full effect of grease they have; `gel` = hold when they are dry; `solid` = share of the product that is no water; `stays` = share of that which the next washes do not get out; `grams` = what the full hold takes; `at` = product against the weight of the hair that gives 63 % of the effect of grease; `wets` = how far the usual amount wets the hair.
 * @source grease takes a quarter of the friction away: 03-FRI-039 (.75), conditioner FRI-032 (.71). Gel: a film between hairs that holds until it breaks or gets wet (FRI-095, 096). Wax does not wash out (advice of people who make locs). The shares that stay are assumptions: nobody weighed them */
export const products=[{name:'Gel',gel:1,solid:.05,stays:.05,grams:10,wets:.2},{name:'Oil',oil:1,solid:1,stays:.1,grams:4,at:.01},{name:'Wax',gel:.7,oil:.3,solid:1,stays:.8,grams:8,at:.01},{name:'Leave-in conditioner',oil:1,solid:.15,stays:.1,grams:8,at:.003,wets:.2},{name:'Spray',oil:.2,solid:.01,stays:.05,grams:20,at:.001,wets:.5}]
/** Numbers of the laws in days.c. `oils`, `films` = share of the friction that grease and old product take away; `filmAt` = old product at which half of it is reached; `gels` = share of a stroke that dried gel keeps off; `gelLasts` = strokes over cotton after which it holds e times less;
 * `flattens` = how flat a soft loc gets that lies under the head while it dries (1 - thickness / width), `flatAt` = strokes until then; `rinses` = share of the old product that a shampoo takes out; `sticks` = how many times more lint a fully coated loc catches; `curlDrag` = how the drag of hair on hair falls with its curl (exponent)
 * @source `oils` measured (03-FRI-039). Old product makes hair slide and locks it later: 08-G04, no number. Gel: a retwist stays neat for about 10 days (06-P19), in which an average place of the head feels about 400 strokes at night, and hands, hats and sport come on top. Flat: "drying while pressed" (05-F06), no number. The rest are assumptions, except for those of the curl:
 * `curlDrag` = how what a tangle holds falls with the curl (exponent; curl = curvature of the hair against that of the usual 4C hair), down to the share `curlLeast` of straight hair. Strand physics (strands/studies/hold.md): a 3C hair (.51 of the curvature) takes .42 times the force of a 4C hair for each mm, straight hair in a tangled patch .01 to .06
 * `curlTouch` = share of the touching places that straight hair has: 2.6 to 3.6 for a hair against 9.5 to 13 in 4C, and as many as in 4C for 4A and 3C. `curlHooks` = how the hooking of two coils falls with the curl (exponent): chosen so that a lifted loc of 3C and 4A hair gets the share of the force that strand physics gives it (.25 and .38)
 * `curlLasts` = how the pull of a stroke falls with the curl (exponent): it reaches a hair through the coils of its neighbours, and the stiffness of a coil goes with the square of its curvature. With it ends of 4A, 3C and straight hair wind as often as in strand physics within 30 %. What the fast engine leaves out: coils of 3C hair lie in each other 1.7 times for each hair even where both ends are held. That holds little (a third of what 4C hair holds)
 * `curlSprings` = share of the force with which hair springs open again that does not come from its own curl, but from being bent at all. Chosen, not measured (.05 to .3): with it 4B and 4A lock about twice as late as 4C, and 3C later still, as people who make locs say (05-T22, T37 to T39: 4 to 6 months for 4C, 8 to 12 for 4A and 4B, 12 to 18 and more for 3C). One seed of strand physics for each of the other curls */
export const surface={oils:.25,films:.2,filmAt:.05,gels:.9,gelLasts:400,flattens:.5,flatAt:100,rinses:.1,sticks:3,curlDrag:1.3,curlLeast:.05,curlTouch:.27,curlHooks:2.7,curlLasts:2,curlSprings:.1}
/** Lime of hard water: share of the weight of the hair that one wash leaves with water of `hardWater` 1. With `rinses` it settles at .8 %. @source 03-FRI-112, calcium on hair after washing in hard water. It does not change the friction (FRI-113) beyond what any film does */
export const lime=.0008
/** What a wash takes out of hair, and leaves on it: `soap` = share of the grease that goes, `leaves` = shampoo that stays, against the weight of the hair; `oil` = share of the full effect of grease that conditioner leaves.
 * @source `leaves` 07-LIF-W31, W33: 11.8 g, of which 1 % stays, on about 150 g of hair. The others are assumptions: shampoo is made to take grease out, water alone takes little */
export const washes=[{name:'Water',soap:.2,leaves:0},{name:'Shampoo',soap:.9,leaves:.0008},{name:'Shampoo and conditioner',soap:.9,leaves:.0012,oil:.3}]
/** Friction of wet hair with conditioner against wet hair without it. @source 03-FRI-032, 0.67 to 0.75, three hairs of one head; 0.61 for a cream rinse on bleached hair (03-FRI-037) */
export const conditioned=.71
/** Grease of the scalp: share of its full effect that it gains each day beside the skin, and way along the loc over which that fades [mm]. @source 03-FRI-111: in straight, groomed hair the root is full after a day and grease reaches 60 to 150 mm in two days. How far it creeps in tight coils was never measured: both numbers are assumptions, much smaller */
export const sebum={perDay:.25,reach:10}
/** Specks of skin that an itchy, flaking scalp leaves in each cm of a loc beside it in a day. @source assumption: nobody counted them in a loc. 1 = a usual scalp, which sheds about 25 mg a day, 2 = dandruff (twice as many cells, J Soc Cosmet Chem 39, 1988) */
export const flaking=.004
/** What treatments do to hair: share of its strength that is left, outside and inside of a loc; friction against before; scale layers that they take; share of the curl and of the dark colour that is left.
 * @source bleach 08-C05 (-7.5 %, mild), C09 (.64, 30 minutes of strong cream), C17 (no scales left); its friction 03-FRI-036, where waving was part of it, so 1.5 is an assumption (1.2 to 2). Dye C05 (-6.4 %). Relaxer: strength of permed hair C06 (-43.8 % wet), friction FRI-028 (1.2), curl: assumption.
 *  How much of it gets inside a loc is an assumption: half. Henna: nothing was measured that says it takes strength */
const made={
 bleach:strong=>({adds:true,sound:.925-.285*strong,rough:1+.5*strong,layers:1+4*strong,curled:1,dark:.5-.4*strong}),
 dye:()=>({adds:true,sound:.936,rough:1.1,layers:.5,curled:1,dark:1,tint:1}),
 henna:()=>({sound:1,rough:1.05,layers:0,curled:1,dark:1,tint:2}),
 relaxer:()=>({adds:true,sound:.562,rough:1.2,layers:2,curled:.05,dark:1})}
/** The same in the order of the choices of the event `colour`: mild or strong (0 or 1) only makes a difference for bleach. `tint` = number of the colour that is on the hair, 0 = its own. */
export const treatments=[made.bleach,made.dye,made.henna,made.relaxer]
/** Treated before day 0, in the order of the choices of the variable `before`; what heat does is that of ten passes of a hot iron. */
export const earlier=[null,made.dye,()=>made.bleach(1),made.relaxer,()=>heated(200,40)]
const inside=.5
/** Hot iron or hot air. The curl goes where the keratin comes loose: at about 177 degrees in hair at 58 % humidity, 163 in damp hair.
 * @equation lost = smooth step of the temperature from 140 to 210 degrees x (1 - e^(-seconds / 10)); strength left = 1 - .3 lost
 * @source the temperatures were measured on afro hair (Lam, J Cosmet Sci 64, 2013, tables of page 122); that repeated heat straightens type 4 hair for good: 02-COI-085. The width of the step, the 10 seconds and the .3 are assumptions; 30 hot-air cycles left .72 of the work to break (08-C18) */
export const heated=(degrees,seconds)=>{const lost=rise(degrees,140,210)*(1-exp(-seconds/10));return {sound:1-.3*lost,rough:1+.2*lost,layers:lost,curled:1-.9*lost,dark:1}}
/** Hot air of a dryer, once. @source 08-C18: .72 of the work to break after 30 cycles of washing and hot air */
export const hotAir=()=>({sound:exp(-.011),rough:1,layers:0,curled:1,dark:1})
/** Pool water for so many hours. @source 08-C01, C02: friction 2.1 times after 30 hours, most of it in the first 10; C04: -19.2 % of the wet force after 30 hours, here evenly (measured: 4.0 after 10, 7.8 after 20). Layers: assumption */
export const pool=hours=>({sound:max(.37,1-.0064*hours),adds:true,towards:{rough:2.1,share:1-exp(-hours/8)},rough:1,layers:.05*hours,curled:1,dark:exp(-.02*hours)})

/** Strength that is left after one more treatment. Losses of chemicals add up: each takes its share of the healthy strength, whatever came before.
 * @param {number} now - share that was left before @param {number} left - share that the treatment leaves of healthy hair @param {boolean} [adds] - false: it takes its share of what is left
 * @source Fair and Gupta 1988: hair that was permed first and then lay in chlorinated water for 30 hours lost 62.5 % (43.8 + 19.2 = 63.0), bleached 27.7 (26.7), dyed 33.8 (25.6), "appeared to be additive"; 08-C05 to C07. Nobody measured more than that, so below .37 a treatment takes its share of what is left */
export function weakened(now,left,adds){
 const loss=1-left;if(!adds||now<=.37)return now*left;if(now-loss>=.37)return now-loss
 return .37*exp(log(left)*(1-(now-.37)/loss))
}
/** Treats the pieces of a loc from one place to another. @param {object} loc - its lists, see loc.js @param {object} t - one of the treatments above @param {number} from @param {number} to - pieces @param {{depth?:number,tint?:number}} [o] - how much of it gets inside */
export function treat(loc,t,from,to,{depth=inside}={}){
 for(let i=from;i<to;i++){
  loc.sound[i]=weakened(loc.sound[i],t.sound,t.adds);loc.soundIn[i]=weakened(loc.soundIn[i],1-depth*(1-t.sound),t.adds);loc.worn[i]=min(7,loc.worn[i]+t.layers);loc.wornIn[i]=min(7,loc.wornIn[i]+depth*t.layers);loc.rough[i]*=t.rough;if(t.towards)loc.rough[i]+=max(0,t.towards.rough-loc.rough[i])*t.towards.share;loc.dark[i]*=t.dark
  if(t.curled<1){const k=1-(1-t.curled)*(.3+.7*depth),less=x=>1+(x-1)*k;loc.curled[i]*=k;loc.contour[i]=less(loc.contour[i]);loc.ownCoil[i]=less(loc.ownCoil[i])}
 }
}

/** What the roots stand. A root that is pulled hard and often goes to rest early, and some holes never grow a hair again: thin roots and a hairline that goes back.
 * Every pull adds up with what is left of those before it, which fades with `fades` days. The unit is a usual retwist. Each hole stands another sum: middle `stands`, spread `spread` (SD of the natural logarithm). Above it its hair goes to rest at once, and with the chance `lost` the hole closes for good. `pull` [N] = pull on one loc for a day that counts as much as one retwist; `least` = a sum below which no hole gives way.
 * @source nobody measured a dose. That retwists every two weeks thin the roots within 6 to 12 months and those every four to six weeks do not is experience (06-W01 to W04, 08-D01 to D04); that hair styles that pull cost hair for good is measured (08-I01, I03: 32 % of 874 women, 23 % of those with locs or twists). All numbers are assumptions that give that: with a retwist every two weeks 16 of 100 holes stand less than the sum, with one every five weeks fewer than 1 in 500.
 *  They say nothing about what is safe for a person */
export const tension={fades:42,stands:5,spread:.35,lost:.15,pull:1,least:1.2}
/** Pull that draws a hair out of the skin with its root [N]: growing, resting, ready to fall. @source a page on hair roots that names no study: 50 to 100 g for growing and 20 to 50 g for resting hairs; the third is an assumption */
export const rootPull={growing:.7,resting:.35,ready:.03}
