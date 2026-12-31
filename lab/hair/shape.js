// The hairs of one loc as lines in space: the picture of what loc.js knows.
//
// Nothing is decided here. Which hairs a piece of loc holds, how long it is, how wide, how dense and how orderly comes from
// loc.js. How coiled hairs lie beside each other comes from blocks that were solved hair by hair (inside.js). This file puts
// both together. Every hole of the section keeps one place in the cross section of the loc for ever. Seen from the skin, its
// hair first spans the way to the place where the loc begins to hold it (new growth), then runs through that place of the
// cross section, and moves about it by the solved ways.
//
// Everything is made along a straight loc: x y on the flat skin, z away from it. `shape.guide` says how long it is; the
// caller lays it along the real, bent loc.
import {curl,line} from './fibre.js'
import {between} from './inside.js'
import {piece} from './loc.js'
import {draw,purposes as P} from './random.js'
import {cos,rise,sin} from './mathx.js'
const {PI,abs,ceil,floor,hypot,max,min,round,sqrt}=Math

/** Loc on which one window of a solved block is used before the next one takes over, and the way on which they change over [mm of hair]. The windows are turned and moved at random, so no pattern comes back. */
const windowMm=30,change=6
/** How strands lie in a start or a retwist: number of strands that wind round each other (0 = loose hair), how far from the middle they run and how thick they are [share of the half width of the loc].
 * Strands that touch each other round the middle: m strands of half width s run at s/sin(pi/m), and that plus s is the half width of the loc. `cross` = a braid, whose strands swap sides.
 * @source geometry; that a comb coil shows three ridges per turn is read off a photo one month after the start (a highlight every 0.3 widths, research/PICTURES.md 17); that an interlocked root looks like two crossing strands is an assumption
 */
const rope=m=>{const s=1/(1+1/sin(PI/m));return {strands:m,out:1-s,thick:s}}
const windings=[rope(3),rope(2),{strands:3,out:.6,thick:.4,cross:true},rope(3),rope(2),{strands:0,out:0,thick:1}]
/** The same for the new growth, by the way it is retwisted: palms, comb, interlocking. */
const retwisted=[rope(3),rope(3),rope(2)]

/** Honeycomb places round the middle, nearest first: row, column, y, z, distance, in units of the distance of neighbours. */
export function places(count){
 const n=ceil(sqrt(count))+2,all=[];for(let r=-n;r<=n;r++)for(let c=-n;c<=n;c++){const y=c+(r&1)/2,z=r*sqrt(3)/2;all.push([r,c,y,z,hypot(y,z)])}
 return all.sort((a,b)=>a[4]-b[4]||a[0]-b[0]||a[1]-b[1]).slice(0,count)
}
/** Gives every hole the place in the cross section that lies on its side: holes and places are cut into the same strips and paired in order. @param {ArrayLike<number>} at - x y of every hole [mm] */
export function placed(at,count){
 const own=places(count),rows=max(1,round(sqrt(count))),byX=Array.from({length:count},(_,k)=>k).sort((a,b)=>at[2*a]-at[2*b]||a-b),mine=own.map((_,k)=>k).sort((a,b)=>own[a][2]-own[b][2]||a-b),out=new Array(count),each=ceil(count/rows)
 for(let r=0;r<rows;r++){
  const h=byX.slice(r*each,(r+1)*each).sort((a,b)=>at[2*a+1]-at[2*b+1]||a-b),p=mine.slice(r*each,(r+1)*each).sort((a,b)=>own[a][3]-own[b][3]||a-b)
  h.forEach((k,i)=>{out[k]=own[p[i]]})
 }
 return out
}
/** Way of every hair over the scalp until it stands beside its loc [mm]. @param {ArrayLike<number>} at - x y of every hole against the middle of the section [mm] @param {number} loc - half width of the loc [mm] @param {number} pulled - 1: gathered flat on the scalp at every retwist, 0: never gathered */
export const runs=(at,count,loc,pulled)=>Float64Array.from({length:count},(_,k)=>pulled*max(0,hypot(at[2*k],at[2*k+1])-loc))

/** The loc of today, ready to be asked for its hairs.
 * @param {import('./loc.js').Loc} loc @param {object} o
 * @param {ArrayLike<number>} o.at - x y of every hole against the middle of the section, on the flat skin [mm] @param {ArrayLike<number>} [o.exit] - x y z of the direction in which every hair leaves the skin @param {object} o.block - result of `readInside`
 */
export function shapeOf(loc,{at,exit,block}){
 const n=loc.size,skin=loc.skin,begun=windings[loc.values.start]??windings[5],kept=retwisted[loc.values.retwistBy]??retwisted[0],site=placed(at,loc.count),outer=site.reduce((m,p)=>max(m,p[4]),0)+.5,inside=new Map([begun,kept].map(w=>[w,strandsOf(w,at,loc.count)]))
 const styleAt=i=>loc.at(i)<-piece/2?begun:kept
 // Numbers at the borders of the pieces, evened out over about one half width of the loc, because hair cannot follow a sudden change.
 const raw=[loc.packing,loc.order,loc.contour],mean=raw.map(()=>new Float64Array(n)),reach=2
 for(let i=0;i<n;i++)for(let q=0;q<3;q++){let s=0,w=0;for(let j=max(0,i-reach);j<=min(n-1,i+reach);j++){if(!(loc.hairs[j]>.5))continue;const g=reach+1-abs(i-j);s+=g*raw[q][j];w+=g}mean[q][i]=w?s/w:raw[q][i]}
 const [pack,ord,cont]=mean,volume=loc.volume,wide=new Float64Array(n);for(let i=0;i<n;i++)wide[i]=loc.hairs[i]>.5?sqrt(4*volume[i]/(PI*pack[i]*piece/cont[i])):0
 // Where the loc begins to hold its hairs, seen from the skin: free length under 10 mm, or laid in order by hand.
 let top=min(n-1,floor(skin/piece)-floor(loc.at(0)/piece)),held=top;while(held>0&&loc.holds[held]<.1&&ord[held]<.5)held--
 const boundary=min(skin,loc.at(held)+(held===top?0:piece)),fresh=skin-boundary
 let above=0;for(let x=boundary;x<skin-1e-9;){const i=min(n-1,floor(x/piece+1e-9)-floor(loc.at(0)/piece)),end=min(skin,loc.at(i)+piece);above+=(end-x)/cont[i];x=end}
 const base=max(wide[held]/2,.5),height=max(above,.35*base)
 // Way from the skin to every border, and the turning of the strands that the start laid.
 const s=new Float64Array(n+1),phase=new Float64Array(n+1),first=loc.at(0)/piece;{
  let z=height;const from=boundary/piece-first;for(let i=n;i>=0;i--){if(i>=from){s[i]=z-(i-from)*piece/cont[min(n-1,i)];phase[i]=0;continue}const part=min(1,from-i),l=loc.hairs[i]>.5?part*piece/cont[i]:0;z+=l;s[i]=z
   const w=styleAt(i);phase[i]=phase[i+1]+(w.strands?l*2*PI/pitch(w,wide[i]/2,cont[i]):0)}
 }
 return {loc,at,exit,block,site,outer,inside,styleAt,n,skin,boundary,fresh,height,base,held,s,phase,wide,pack,ord,cont,first,length:s[0],
  windows:new Map(),lib:1-1/block.about.along**2}
}
/** Loc on which the strands go once round [mm]: so that their hairs are as long as the contour says. @equation (2 pi r / pitch)^2 = contour^2 - 1, r^2 = mean square distance of the hairs from the middle */
const pitch=(w,R,contour)=>2*PI*R*(w.cross?sqrt(w.out*w.out*5/8+w.thick*w.thick/4):sqrt(w.out*w.out+w.thick*w.thick/4))/sqrt(max(1.02,contour)**2-1)
/** Shares the holes among the strands, each strand gets the holes on its side, and gives every hole its place in its strand [share of the half width of the strand]. */
function strandsOf(w,at,count){
 const m=max(1,w.strands),of=new Int8Array(count),y=new Float64Array(count),z=new Float64Array(count),turn=Array.from({length:count},(_,k)=>k).sort((a,b)=>angle(at,a)-angle(at,b)||a-b)
 for(let j=0;j<m;j++){const own=turn.slice(round(j*count/m),round((j+1)*count/m)),p=placed(own.flatMap(k=>[at[2*k],at[2*k+1]]),own.length),far=p.reduce((s,q)=>max(s,q[4]),0)+.5;own.forEach((k,i)=>{of[k]=j;y[k]=p[i][2]/far;z[k]=p[i][3]/far})}
 return {of,y,z}
}
/** Place of a hole round the middle, 0 to 4 in quarter turns; no arc functions, because they differ between computers. */
const angle=(at,k)=>{const x=at[2*k],y=at[2*k+1],l=abs(x)+abs(y)||1;return y>=0?(x>=0?y/l:1-x/l):(x<0?2-y/l:3+x/l)}
const of=(list,i,f)=>list[i]+f*(list[min(list.length-1,i+1)]-list[i])
/** Guide of the loc for the motion engine: length from the skin and half width at even places. */
export function guideOf(S,count){
 const radii=[],step=S.length/count;let i=S.n;for(let q=0;q<=count;q++){const z=q*step;while(i>0&&S.s[i-1]<z)i--;const j=max(0,min(S.n-1,i-1));radii.push(z<S.height?S.base:S.wide[j]/2)}
 return {length:S.length,radii}
}

/** Lines of the hairs of a loc.
 * @param {object} S - result of `shapeOf` @param {object} o @param {number} [o.every] - distance of the points along a hair [mm] @param {(k:number)=>boolean} [o.want] - which holes to draw
 * @param {(hair:{hole:number,generation:number,points:Float32Array,count:number,standing:boolean,height:number})=>void} take - gets every hair, from its root end to its tip; `points` is used again for the next one
 */
export function hairsOf(S,{every=.5,want=()=>true},take){
 const {loc,at,exit,block,site,outer,inside,styleAt,n,skin,s,phase,wide,pack,ord,cont,lib}=S,v=loc.values,c=loc.clock,G=c.growth,own=block.about,rows=own.rows,sites=own.sites,period=own.periodMm*own.along,total=own.places
 const windowOf=q=>{let w=S.windows.get(q);if(!w){const d=t=>draw(loc.seed,P.place,loc.id,q,t),a=2*PI*d(11);w={c:cos(a),s:sin(a),row:2*floor(rows*d(12)),col:sites*d(13),flip:d(14)<.5?-1:1};S.windows.set(q,w)}return w}
 const way=[0,0,0],two=[0,0,0],one=[0,0,0]
 /** Solved way of the hair at place p of the cross section, at the hair number g, for a share of hair. */
 const look=(p,g,phi,q,add)=>{
  const w=windowOf(q),y=w.c*p[2]+w.s*p[3],z=(w.c*p[3]-w.s*p[2])*w.flip,r=round(z/(sqrt(3)/2)),col=round(y-(r&1)/2),row=((r+w.row)%rows+rows)%rows,f=(((col+w.col+g/period)%sites)+sites)%sites*total/sites,i=min(total-1,floor(f)),j=(i+1)%total,t=f-i,[a,b]=between(block.shares,phi)
  one[0]=one[1]=one[2]=0
  for(let h=0;h<2;h++){const part=h?b:1-b;if(!(part>0))continue;const d=block.ways[a+h],o=3*(row*total+i),e=3*(row*total+j);for(let k=0;k<3;k++)one[k]+=part*(d[o+k]*(1-t)+d[e+k]*t)}
  const Z=one[2]*w.flip;add[0]=one[0];add[1]=w.c*one[1]-w.s*Z;add[2]=w.s*one[1]+w.c*Z
 }
 const solved=(p,g,phi)=>{
  const q=(g+1e4)/windowMm,a=floor(q),f=(q-a)*windowMm;look(p,g,phi,a,way)
  if(f>windowMm-change){const w=(f-windowMm+change)/change,e=1/sqrt((1-w)*(1-w)+w*w);look(p,g,phi,a+1,two);for(let j=0;j<3;j++)way[j]=((1-w)*way[j]+w*two[j])*e}
 }
 let points=new Float32Array(3*1024)
 const place=[0,0,0]
 /** Place of hair k in the strands at the border i of a piece, at the height z. */
 const inStrand=(k,i,R,turn,to)=>{
  const w=styleAt(i),own=inside.get(w);if(!w.strands){to[0]=to[1]=to[2]=NaN;return}
  const c=cont[min(n-1,i)],t=turn+2*PI*own.of[k]/w.strands,ct=cos(t),st=sin(t),out=w.out*R,s=w.thick*R,p=pitch(w,R,c)
  if(w.cross){to[0]=out*st+s*own.y[k];to[1]=.5*out*2*st*ct+s*own.z[k];to[2]=0;return}
  // Across the strand: away from the middle, and square to that and to its path. Steep strands are pressed flat by their neighbours.
  const l=hypot(2*PI*out,p),up=p/l,round1=2*PI*out/l,flat=min(1,.5*p/w.strands*round1/s),u=out+s*own.y[k],v1=s*flat*own.z[k]
  to[0]=u*ct-v1*up*st;to[1]=u*st+v1*up*ct;to[2]=-v1*round1
 }
 const s1=[0,0,0],s2=[0,0,0]
 /** Which hairs have left the strands: those near the surface first, on some way along the hair. @source assumption; the share that has left is 1 - order */
 const left=(k,x,o)=>{
  if(o<=0)return 0;const q=(x+1e4)/11,a=floor(q),f=rise(q-a,0,1),d=site[k][4]/outer,r=(1-f)*draw(loc.seed,P.place,loc.who[k],a,21)+f*draw(loc.seed,P.place,loc.who[k],a+1,21),t=.5*d*d+.5*r,u=t<.5?2*t*t:1-2*(1-t)*(1-t);return rise(o-u,-.08,.08)
 }
 /** Place in the body of the loc: hair k at the hair number x. `lead` 0 = without its waves. */
 const inBody=(k,x,speed,lead)=>{
  const p=site[k],q=max(0,min(n-1e-6,x/piece-S.first)),i=floor(q),f=q-i,z=of(s,i,f),R=.5*(wide[min(n-1,i)]*(1-f)+wide[min(n-1,i+1)]*f),o=left(k,x,min(1,max(0,of(ord,min(n-1,i),f)))),cc=of(cont,min(n-1,i),f)
  let px=p[2]/outer*R,py=p[3]/outer*R,pz=0,h=o
  if(o>.005){
   const turn=phase[i]+f*(phase[i+1]-phase[i]);inStrand(k,i,R,turn,s1);inStrand(k,min(n-1,i+1),R,turn,s2);if(!(s1[0]<=1e9)){s1[0]=s2[0];s1[1]=s2[1];s1[2]=s2[2]}if(!(s2[0]<=1e9)){s2[0]=s1[0];s2[1]=s1[1];s2[2]=s1[2]}
   if(s1[0]<=1e9){px+=(s1[0]*(1-f)+s2[0]*f-px)*o;py+=(s1[1]*(1-f)+s2[1]*f-py)*o;pz=(s1[2]*(1-f)+s2[2]*f)*o}else h=0
  }
  solved(p,x,pack[min(n-1,i)]);const free=sqrt(max(0,1-h*h))*lead,g=sqrt(max(0,speed*speed-1/(cc*cc))/lib)*free
  place[0]=px+way[1]*g;place[1]=py+way[2]*g;place[2]=max(.05,z+pz+way[0]*min(1.3,own.along/cc)*free)
 }
 const one1=(k,gen,tip,root,speed,standing,cut)=>{
  // Way along the hair from the skin, in hair numbers: 0 at the skin of today, `reach` where the loc takes the hair.
  const p=site[k],who=loc.who[k],run=loc.run[k],zero=skin+run,x0=at[2*k],y0=at[2*k+1],count=max(3,ceil((root-tip)*speed/every)+1),stands=zero-root,length=zero-tip
  if(points.length<3*count+6)points=new Float32Array(6*count+12)
  inBody(k,S.boundary-.01,speed,0);const ex=place[0],ey=place[1],ez=S.height,dx=ex-x0,dy=ey-y0,chord=hypot(dx,dy,ez)
  // A resting hair makes no more hair, so it has less to span with. When that is too little it slides through the loc.
  let give=S.fresh+run;const own1=max(.01,give-(standing?stands:0)),slip=standing?max(0,1.03*chord-own1):0;give+=slip
  const slack=max(1,(give-(standing?stands:0))/chord),bow=min(1,(slack-1)/.35),e0=exit?exit[3*k]:0,e1=exit?exit[3*k+1]:0,e2=exit?exit[3*k+2]:1,t0=chord*(.25+.75*bow),t1=chord*(.35+.65*bow),amp=sqrt(max(0,1-1/(slack*slack))/lib)
  // A hair that does not reach the loc stands by itself.
  const alone=1-rise(length-(standing?stands:0),.6*give,1.1*give)
  let lone=null;if(standing&&alone>0){const m=ceil((root-tip)*speed/every)+1,{curvature,twist}=curl(v,loc.seed,who,gen,cut+(root-tip)*speed,-every,m),a=2*PI*draw(loc.seed,P.look,who,gen,7);lone=line(curvature,twist,every,[e0,e1,e2],[cos(a),sin(a),.2])}
  for(let i=0;i<count;i++){
   const a=stands+(root-tip)*i/(count-1),x=zero-a
   let X=0,Y=0,Z=0
   if(a<give+1.5){
    const f=standing?(a-stands)/max(.01,give-stands):a/max(.01,give),q=min(1,max(0,f)),q2=q*q,q3=q2*q,h00=2*q3-3*q2+1,h10=q3-2*q2+q,h01=3*q2-2*q3,h11=q3-q2
    solved(p,x,min(.03,pack[S.held]));const w=amp*min(1,(a-(standing?stands:0))/2.5)
    X=h00*x0+h10*t0*e0+h01*ex+way[1]*w;Y=h00*y0+h10*t0*e1+h01*ey+way[2]*w;Z=max(standing&&!i?0:.06,h10*t0*e2+h01*ez+h11*t1+way[0]*w*.8*min(1,a/3))
   }
   if(a>give-1.5){const w=rise(a,give-1.5,give+1.5);inBody(k,x+slip,speed,1);X+=(place[0]-X)*w;Y+=(place[1]-Y)*w;Z+=(place[2]-Z)*w}
   if(lone){const j=3*min(i,lone.length/3-1);X+=(x0+lone[j]-X)*alone;Y+=(y0+lone[j+1]-Y)*alone;Z+=(max(i?.06:0,lone[j+2])-Z)*alone}
   points[3*i]=X;points[3*i+1]=Y;points[3*i+2]=Z
  }
  // A loose tip has its own free shape from the last hold on, and stands off from the loc when it lies near the surface.
  const q=max(0,min(n-1,floor(tip/piece-S.first))),loose=min(22,1/max(.01,loc.holds[q]))*(1-left(k,tip+1,ord[q])),end=min(.45*(root-tip)*speed,loose*draw(loc.seed,P.hold,who,gen,3)),far=p[4]/outer
  if(alone<.5&&end>1.5&&far>.3+.6*draw(loc.seed,P.hold,who,gen,4)){
   const back=max(2,round(end/every)),e=count-1-back
   if(e>2){
    const {curvature,twist}=curl(v,loc.seed,who,gen,cut+back*every,-every,back+1),ax=points[3*e]-points[3*e-6],ay=points[3*e+1]-points[3*e-5],az=points[3*e+2]-points[3*e-4],l=hypot(ax,ay,az)||1,ang=2*PI*draw(loc.seed,P.hold,who,gen,5),rr=hypot(points[3*e],points[3*e+1])||1
    const ux=points[3*e]/rr,uy=points[3*e+1]/rr,own2=line(curvature,twist,every,[ax/l+.9*ux,ay/l+.9*uy,az/l],[cos(ang),sin(ang),.3])
    for(let i=1;i<=back;i++){points[3*(e+i)]=points[3*e]+own2[3*i];points[3*(e+i)+1]=points[3*e+1]+own2[3*i+1];points[3*(e+i)+2]=max(.06,points[3*e+2]+own2[3*i+2])}
   }
  }
  take({hole:k,generation:gen,points,count,standing,height:far})
 }
 for(let k=0;k<loc.count;k++){
  if(!want(k)||loc.out[k]||c.generation[k]<0||c.born[k]>loc.day)continue
  const old=c.generation[k]===0&&loc.first[k]>0,run=loc.run[k],tip=(old?-loc.first[k]:G.at(c.born[k]))+run,root=(c.stops[k]<=0?0:G.at(min(loc.day,c.stops[k])))+run;if(root-tip<.3)continue
  one1(k,c.generation[k],tip,root,old?1:c.speed[k],true,old?max(0,c.made(k)-loc.first[k]-c.speed[k]*max(0,root-run)):0)
 }
 for(const f of loc.fallen)if(want(f.k)&&f.root-f.tip>.5)one1(f.k,f.gen,f.tip,f.root,f.old?1:f.speed,false,0)
}
