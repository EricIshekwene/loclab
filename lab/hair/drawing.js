// The drawing of a grown loc at a chosen level of detail, in the form of lab/section.js.
//
// Every line on screen is a hair of the simulation, at its place and with its thickness of today. Levels differ in what they
// leave out, never in what they show:
//
//   draft  only the outer shape of the loc
//   far    hairs of the outer layer, and the first millimetres of every hair on the scalp; fewer points where a line is nearly straight
//   near   the same with more points
//   mid    every hair
//   full   every hair, twice as many points, exact numbers
//   core   only the dark inside
//
// `stats.hairs` counts what the loc has, `strands.hairs` what is drawn.
import {openingsOf} from '../scalp/openings.js'
import {Hairs,packHairs,root,wound} from '../strands.js'
import {thickness} from './fibre.js'
import {hairsAlong,grownTo} from './grown.js'
import {cos,rise,sin} from './mathx.js'
import {draw,purposes as P} from './random.js'
import {bent} from './way.js'
const {PI,ceil,floor,hypot,max,min,round,sqrt}=Math

/** `shell` = hairs whose place lies further out than this share of the half width are drawn along the whole loc, the others only near the scalp. */
export const levels={draft:{shape:true,sides:28,rings:.8},far:{slack:.09,shell:.62,sides:14,rings:.8,every:.6},near:{slack:.05,shell:.5,sides:21,rings:.6,every:.5},mid:{slack:.02,shell:0,split:true,sides:21,rings:.5,every:.4},full:{slack:0,shell:0,split:true,exact:true,sides:28,rings:.3,every:.25},core:{bare:true,exact:true,sides:28,rings:.3}}
/** Pieces of the loc that are drawn only when they are in view. */
const pieces=8
/** Hair near the scalp that is always drawn [mm along the loc above the place where the loc begins]. */
const near=5
/** Steps on the first millimetres of every hair, for the skin: openings and shade. */
const first={steps:12,mm:4.8}
const hairs=new Hairs()

/** Colour of a hair as the drawing wants it: 0 to 255 for red, green, blue, before the drawing darkens them.
 * @source the range of the shades of lab/groom.js, which were matched to photos of 4C hair; a white hair is fifteen times as light
 */
function ink(seed,who,generation,white){
 if(white)return [255,240,218];const a=draw(seed,P.look,who,generation,31),b=draw(seed,P.look,who,generation,32),l=2.8+5.4*a*a+4.8*b*b*b;return [1.04*l,.84*l,.73*l]
}

/** The drawing of one grown loc.
 * @param {object} h - guide of the loc @param {object} s - settings of the case @param {string} level @param {object} o
 * @param {object} o.block - solved hair, see inside.js @param {number} o.count - holes of the section @param {Function} o.shade - `scalpShade` of lab/section.js
 */
export function drawGrown(h,s,level,{block,count,shade}){
 const plan=levels[level],started=performance.now(),joints=h.radii.length-1,time={},v=grownTo(h,s,count),{shape:S,loc,records,axes}=v,values=loc.values,seed=s.seed,c=loc.clock
 const joint=z=>min(joints-.0001,max(0,z/h.L*joints)),batchOf=plan.split?z=>1+min(pieces-1,floor(z/h.L*pieces)):()=>0
 time.grow=performance.now()-started
 hairs.clear();let generated=0,all=0,longest=0,freeEnds=0,held=0
 const steps=first.steps,roots=new Float32Array(3*(steps+1)*count),lengths=new Float32Array(count),widths=new Float32Array(count);for(let k=0;k<count;k++){for(let i=0;i<=steps;i++)for(let q=0;q<3;q++)roots[3*((steps+1)*k+i)+q]=records.position[3*k+q];widths[k]=sqrt(records.wide[k]*records.thin[k])/1000}
 if(!plan.shape&&!plan.bare){
  const mark=performance.now(),low=S.height+near
  hairsAlong(h,s,count,{block,every:plan.every},x=>{
   const k=x.hole,{points,places,count:n,mm,cut}=x,step=mm/(n-1),who=loc.who[k],white=draw(seed,P.look,who)<values.whiteShare,[r,g,b]=ink(seed,who,x.generation,white),thick=widths[k],kind=x.standing?root:wound,deep=x.height<plan.shell
   // Hairs that stand in the skin have the number of their hole, the others are counted in the order in which they come.
   const name=x.standing?k:held++;all++;generated+=n-1;longest=max(longest,mm)
   if(x.standing){lengths[k]=mm;for(let i=0;i<=steps;i++){const at=min(n-1.001,i*first.mm/steps/step),a=floor(at),f=at-a;for(let q=0;q<3;q++)roots[3*((steps+1)*k+i)+q]=points[3*a+q]+f*(points[3*a+3+q]-points[3*a+q])}}
   if(x.height>.3)freeEnds++
   // A hair from the inside of the loc is only seen where it runs over the scalp into it.
   let from=0,to=n;if(deep){if(x.standing){to=0;while(to<n&&places[to]<low)to++}else{from=n;for(let i=0;i<n;i++)if(places[i]<low){from=min(from,i);to=i+1}if(from===n)return}}
   if(to-from<2)return
   const share=x.standing&&c.stops[k]>c.born[k]?min(1,max(0,(loc.day-c.born[k])/(c.stops[k]-c.born[k]))):.5
   hairs.reserve(to-from+2*pieces+2);let batch=x.standing?0:batchOf(places[from]);hairs.begin(kind,batch,name)
   for(let i=from;i<to;i++){
    const j=3*i,at=joint(places[i]),m=cut+(n-1-i)*step,w=thick*(m>values.newHairMm&&!values.thinning?1:thickness(values,m,share)),light=.86+.28*draw(seed,P.look,who,floor(m/3),33),R=min(255,round(r*light)),G=min(255,round(g*light)),B=min(255,round(b*light))
    if(!x.standing&&plan.split){const here=batchOf(places[i]);if(here!==batch){hairs.add(points[j],points[j+1],points[j+2],at,w,R,G,B);hairs.end();batch=here;hairs.begin(kind,batch,name)}}
    hairs.add(points[j],points[j+1],points[j+2],at,w,R,G,B)
   }
   hairs.end()
  });time.hairs=performance.now()-mark
 }
 const mark=performance.now(),strands=packHairs(hairs,joints,{slack:plan.slack,exact:plan.exact,batches:plan.split?1+pieces:1});time.pack=performance.now()-mark
 const core=tube(h,S,axes,plan,joint);time.core=performance.now()-mark-time.pack
 const drawn=!plan.shape&&!plan.bare,normals=records.normal
 return {id:h.id,level,strands,core,picture:null,shade:drawn?shade({points:roots,stride:3,steps,count,normals,widths,lengths},s):null,
  openings:openingsOf({points:roots,stride:3,steps,count,normals,widths,lengths,width:s.width,depth:s.depth}),
  stats:{time,ms:performance.now()-started,hairs:all,generated,drawn:strands.points-strands.hairs,freeEnds,longest,day:loc.day}}
}

/** Outer shape of the loc at a place and a direction, against its half width there: round, or the strands of a rope that lie round each other.
 * @equation strand j at angle d from the direction: out + thick sqrt(1 - (d out / wide)^2), wide = thick x flat / up; the outermost one counts
 */
function outline(S,i,f,a){
 const o=max(0,min(1,S.ord[i]+f*(S.ord[min(S.n-1,i+1)]-S.ord[i]))),w=S.styleAt(i);if(o<.02||!w.strands||w.cross)return 1
 const turn=S.phase[i]+f*(S.phase[i+1]-S.phase[i]),part=2*PI/w.strands;let d=(a-turn)%part;if(d<0)d+=part;if(d>part/2)d=part-d
 const half=PI*w.out/w.strands,wide=max(half*1.05,w.thick*1.6),q=min(1,d*w.out/wide);return (1-o)+o*(w.out+w.thick*sqrt(1-q*q))
}
/** The closed body under the hairs. In a draft it is as wide as the loc, under drawn hairs it only fills what no eye reaches. */
function tube(h,S,axes,plan,joint){
 const rings=max(3,ceil(h.L/plan.rings)+1),sides=plan.sides,total=rings*(sides+1),place=new Float32Array(4*total),normal=new Int8Array(4*total),at=new Float32Array(2*total),colour=new Uint8Array(4*total),index=new (total>65535?Uint32Array:Uint16Array)(6*sides*(rings-1)),way=bent(h.line,h.L,axes.side,axes.out),A=new Float64Array(12)
 const flat=new Float32Array(3*total);let i=S.n,e=0,t=0
 for(let r=0;r<rings;r++){
  const z=min(h.L,r*h.L/(rings-1));while(i>0&&S.s[i-1]<z)i--;const j=max(0,min(S.n-1,i-1)),span=S.s[j]-S.s[j+1],f=span>1e-9?1-(z-S.s[j+1])/span:0,wide=z<S.height?S.base*2:S.wide[j],o=max(0,min(1,S.ord[j]))
  // Below the place where the loc begins, only a thin stem: the hairs that come together there are drawn one by one.
  const stem=plan.shape?1:z<S.height?.35*z/max(.01,S.height):1,tip=min(1,(plan.shape?.25:0)+(h.L-z)/max(.5,wide)),
   // Where few hairs or loose hairs lie, one sees through them, so nothing closed may stand there.
   closed=plan.shape?1:rise(S.loc.hairs[j],40,250)*rise(S.pack[j],.03,.1),R=wide/2*(plan.shape?1:(1-o)*.68+o*.5)*stem*tip*closed
  way.at(z,A)
  for(let q=0;q<=sides;q++,t++){
   const a=2*PI*q/sides,ca=cos(a),sa=sin(a),rr=R*outline(S,j,f,a);for(let c=0;c<3;c++){place[4*t+c]=A[c]+rr*(ca*A[3+c]+sa*A[6+c]);flat[3*t+c]=ca*A[3+c]+sa*A[6+c]}
   place[4*t+3]=joint(z);at[2*t]=q/sides;at[2*t+1]=z/h.L;colour[4*t]=colour[4*t+1]=colour[4*t+2]=plan.shape?110:80;colour[4*t+3]=255
   if(r&&q){const w=sides+1;index[e++]=t-w-1;index[e++]=t-w;index[e++]=t;index[e++]=t-w-1;index[e++]=t;index[e++]=t-1}
  }
 }
 // Normals from the real surface, so that the ridges of a rope show in the light.
 const n=new Float32Array(3*total);for(let q=0;q<e;q+=3){const [a,b,c]=[index[q],index[q+1],index[q+2]],p=k=>4*k,u=[0,1,2].map(k=>place[p(b)+k]-place[p(a)+k]),w=[0,1,2].map(k=>place[p(c)+k]-place[p(a)+k]),x=u[1]*w[2]-u[2]*w[1],y=u[2]*w[0]-u[0]*w[2],z=u[0]*w[1]-u[1]*w[0];for(const k of [a,b,c]){n[3*k]+=x;n[3*k+1]+=y;n[3*k+2]+=z}}
 for(let r=0;r<rings;r++){const a=3*r*(sides+1),b=a+3*sides;for(let c=0;c<3;c++)n[a+c]=n[b+c]=n[a+c]+n[b+c]}
 for(let k=0;k<total;k++){let x=n[3*k],y=n[3*k+1],z=n[3*k+2],l=hypot(x,y,z);if(!(l>1e-9)){x=flat[3*k];y=flat[3*k+1];z=flat[3*k+2];l=1}const s=x*flat[3*k]+y*flat[3*k+1]+z*flat[3*k+2]<0?-1:1;normal[4*k]=round(127*s*x/l);normal[4*k+1]=round(127*s*y/l);normal[4*k+2]=round(127*s*z/l)}
 return {place,normal,at,colour,index}
}
