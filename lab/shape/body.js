// A plain body under the head: neck base, shoulders, upper back and chest, for long locs to lie on.
//
// It is built from round shapes that melt into each other: a collar round the cut end of the neck,
// the sloping muscle from neck to shoulder, shoulder balls, upper arms, a rib cage and an upper back.
// Where it meets the neck of the head mesh both surfaces melt as well, so there is no step.
const {PI,abs,atan2,cos,exp,hypot,max,min,sin,sqrt}=Math

/** Every cap, guess and simplification in this file.
 * @returns {object[]} entries {id, where, what, why, effect, evidence} [none]
 * @equation none, bookkeeping
 * @source written with the code, see each entry
 * @limits a reviewer should find nothing missing here
 */
export const limits=[
 {id:'body-plain',where:'createBody',what:'Only shoulder breadth, shoulder slope, height of the ear above the shoulder point and the neck of the head come from measurements. Rib cage, back, arms and all roundings are plain shapes placed by eye.',
  why:'Locs need something to lie on. Nothing else was asked for.',effect:'No collar bones, shoulder blades, breasts or clothes. The back can be off by 20 mm.',evidence:'assumption'},
 {id:'body-stands',where:'createBody',what:'The shoulder point lies level with the middle of the neck base, about 60 mm in front of the bony point of the neck.',why:'People who stand upright.',effect:'Depends on posture, off by up to 20 mm.',evidence:'assumption'},
 {id:'body-slope',where:'createBody',what:'Slope is the angle of the line from the shoulder point to the ridge half way to the middle. Where slope and height of the shoulder do not fit the length of the neck, the height wins and the slope comes out steeper or flatter than asked.',
  why:'Three numbers for one line.',effect:'The slope that came out is in `measures`.',evidence:'assumption'},
 {id:'body-crease',where:'createBody',what:'Neck and body melt over 13 mm only, because the distance to the head is not known further out than 15.9 mm.',why:'See gap in head.js.',effect:'High shoulders on a short wide neck leave a crease: the skin turns by up to 60 degrees within 7 mm. A high ear over a low shoulder leaves a soft bulge at the base of the neck.',evidence:'derived'},
 {id:'body-cut',where:'low',what:'The body ends 300 mm below the shoulder point in a flat cut.',why:'Enough for locs of about 600 mm.',effect:'Longer locs hang free below it.',evidence:'assumption'},
 {id:'body-distance',where:'gap',what:'The distance is the value of the melted shape divided by its slope: exact at the skin, a few mm off at 30 mm from it, up to about 10 mm too small in the hollow between neck and shoulder.',
  why:'Fast, and safe for contact.',effect:'None at contact.',evidence:'derived'}
]

/** Roundings.
 * @type {object} neck: reach of the melting between neck and body; collar: the same between collar and trunk; edge: radius of shoulders, chest and back; middle: rounding of the roof over the spine [mm]
 * @equation see `melt` and `createBody`
 * @source chosen by looking at pictures; edge near half the depth of an upper arm; neck stays below 15.9 mm, where the distance to the head is cut off
 * @limits see limits: body-plain
 */
const soft=Object.freeze({neck:13,collar:60,edge:62,middle:30})

/** Melts two distances into one.
 * @param {number} a - distance to the first shape [mm]
 * @param {number} b - distance to the second shape [mm]
 * @param {number} k - reach of the rounding [mm]
 * @returns {number} the smaller one, less up to k / 4 where both are alike [mm]
 * @equation min(a, b) - max(k - |a - b|, 0)^2 / (4 k)
 * @source polynomial smooth minimum, I. Quilez
 * @limits its slope has no jump, its bend has
 */
const melt=(a,b,k)=>{const h=k-abs(a-b);return min(a,b)-(h>0?h*h/(4*k):0)}

/** Makes the body of a head.
 * @param {object} head - {positions, spot, notch, gap, level}: finished mesh, corner numbers of the landmarks, ear notch, distance to the head alone, the same without jumps but less exact [mm]
 * @param {object} person - {shoulder, shoulderSlope, earToShoulder} [mm, degrees]
 * @returns {object} {gap(x, y, z, out), mesh(), top, measures}: distance to head and body together, mesh of the body, height above which only the head counts [mm]
 * @equation shape = melt(head, melt of all parts)
 * @source shoulder point: NATICK/TR-15/007 (biacromial breadth, acromial height); slope 09-B09, B10
 * @limits see limits
 */
export function createBody({positions:P,spot,notch,gap:headGap,level},{shoulder,shoulderSlope,earToShoulder}){
 const at=name=>[P[3*spot[name]],P[3*spot[name]+1],P[3*spot[name]+2]],front=at('rimFront'),back=at('rimBack'),left=at('rimLeft'),right=at('rimRight')
 const half=shoulder/2,sz=notch[2]-earToShoulder,sy=(front[1]+back[1])/2+2,low=sz-300,R=soft.edge
 // The cut end of the neck: centre, half axes, tilt (rise per mm to the back).
 const wide=(left[0]-right[0])/2,deep=(back[1]-front[1])/2,cy=(front[1]+back[1])/2,cz=(front[2]+back[2])/2,tilt=(back[2]-front[2])/(2*deep),flat=1/sqrt(1+tilt*tilt)
 // Collar: comes out of the neck about 10 mm above its cut end, covers that end by 8 mm (3 in front), widens to the sides like the muscle there, and ends in the trunk.
 const far=max(30,cz-sz),down=max(45,far+10),round=min(soft.collar,.8*far),n=2.6
 const collar=(x,y,z)=>{
  const h=z-cz-tilt*(y-cy),rear=y>cy,a=max(20,wide+8+(h<0?.5*far*(1-exp(h/(.65*far))):-1.3*h)),b=max(20,deep+(rear?8:3)+(h<0?.17*far*(1-exp(h/(.4*far))):rear?-1.3*h:-.8*h))
  const p=abs(x)/a,q=abs(y-cy)/b,k=max(1e-6,(p**n+q**n)**(1/n)),m=hypot((p/k)**(n-1)/a,(q/k)**(n-1)/b),side=(k-1)/m
  const A=max(0,side+9),B=max(0,(h-26)*flat+9),C=max(0,(-h-down)*flat+9);return sqrt(A*A+B*B+C*C)-9}
 // Trunk: a block of flat and slightly bent sides whose edges are rounded together: two sloping shoulders, two outer sides, back, upper back, front, upper chest.
 const soften=x=>sqrt(x*x+soft.middle*soft.middle),outer=soften(half*1.224),end=soften(half),bent=40/(half*half),flatter=14/(half*half)
 const rear=back[1]+.17*half,fore=front[1]-.3*half,over=y=>max(0,y+R)
 const sides=(X,y,z)=>{
  const arc=bent*X*X,bow=flatter*X*X,a=over(X-outer),b=over(y+arc-rear),c=over((y+arc-back[1]-22)*.866+(z-sz-75)*.5),d=over(fore+bow-y),e=over((front[1]+bow-y-4)*.906+(z-sz-8)*.423);return a*a+b*b+c*c+d*d+e*e}
 // The slope is moved so that the skin runs through the shoulder point; the search below corrects it for the collar.
 let shift=sqrt(max(R*R-sides(end,sy,sz),(.3*R)**2))-R
 let sn=0,cs=1
 const trunk=(x,y,z)=>{const X=soften(x),a=over((z-sz)*cs+(X-end)*sn+shift);return sqrt(a*a+sides(X,y,z))-R}
 const parts=(x,y,z)=>melt(collar(x,y,z),trunk(x,y,z),round),whole=(x,y,z)=>melt(level(x,y,z),parts(x,y,z),soft.neck)
 // The rounded edge makes the ridge steeper. So the flat side is laid flatter until the line from the shoulder point to half way up to the middle has the wanted slope.
 const slope=()=>{let a=sz-.3*half,b=sz+1.4*half;for(let k=0;k<20;k++){const z=(a+b)/2;if(whole(half/2,sy,z)<0)a=z;else b=z}return atan2(a-sz,half/2)}
 const asked=min(50,max(5,shoulderSlope))*PI/180;let angle=asked,found=0
 for(let k=0;k<20;k++){sn=sin(angle);cs=cos(angle);const off=whole(half,sy,sz);shift-=off;found=slope();if(abs(asked-found)<2e-4&&abs(off)<1e-3)break;if(k<17)angle=min(asked+.1,max(asked-.3,angle+.8*(asked-found)))}
 const top=max(back[2],sz+(end-soft.middle)*sn/cs)+60,near=[0,0,0]
 const gap=(x,y,z,out)=>{
  if(z>top)return headGap(x,y,z,out)
  const h=headGap(x,y,z,near),b=parts(x,y,z)
  if(b>h+soft.neck){if(out){out[0]=near[0];out[1]=near[1];out[2]=near[2]}return h}
  const e=.25,a=whole(x+e,y-e,z-e),c=whole(x-e,y-e,z+e),d=whole(x-e,y+e,z-e),f=whole(x+e,y+e,z+e),gx=(a-c-d+f)/(4*e),gy=(-a-c+d+f)/(4*e),gz=(-a+c-d+f)/(4*e),l=hypot(gx,gy,gz)||1
  if(out){out[0]=gx/l;out[1]=gy/l;out[2]=gz/l}
  return whole(x,y,z)/max(l,.5)}

 /** Mesh of the body, from the line where it leaves the neck down to the flat cut.
  * @returns {object} {positions, normals, index} [mm, none]
  * @equation rays from a point inside the chest, 96 turns, 44 steps from the neck to the cut; the skin is where `whole` is 0
  * @source geometry
  * @limits edges of 6 to 20 mm; the flat bottom is closed
  */
 const mesh=()=>{
  const N=96,M=44,ox=0,oy=sy+4,oz=sz-70,positions=new Float32Array(3*(N*(M+1)+1+N)),normals=new Float32Array(positions.length),index=[],dir=[0,0,0]
  const reach=(turn,tilt)=>{
   const a=sin(tilt)*sin(turn),b=sin(tilt)*cos(turn),c=cos(tilt),value=r=>whole(ox+r*a,oy+r*b,oz+r*c)
   // Walk outwards by the distance itself, then close in between the last two places.
   let r=20,f=value(r),next=r,g=f;while(g<0&&next<700){r=next;f=g;next=r+max(1.5,-f*.8);g=value(next)}
   for(let k=0;k<30&&next-r>1e-4;k++){let m=k%3===2?(r+next)/2:r+(next-r)*f/(f-g);m=min(max(m,r+.02*(next-r)),next-.02*(next-r));const h=value(m);if(abs(h)<1e-4){r=m;break}if(h<0){r=m;f=h}else{next=m;g=h}}
   return [ox+r*a,oy+r*b,oz+r*c]}
  for(let j=0;j<N;j++){
   const turn=2*PI*j/N,free=p=>parts(...p)-level(...p)>soft.neck*.9
   // Start where the melting with the neck begins, end at the height of the cut.
   let from=.12;while(from<1.3&&free(reach(turn,from)))from+=.05
   let lo=max(.05,from-.05),hi=from;for(let k=0;k<9;k++){const m=(lo+hi)/2;if(free(reach(turn,m)))lo=m;else hi=m}
   from=hi
   let end=1.5;while(end<3&&reach(turn,end)[2]>low)end+=.06
   lo=end-.06;hi=end;for(let k=0;k<12;k++){const m=(lo+hi)/2;if(reach(turn,m)[2]>low)lo=m;else hi=m}
   end=lo
   for(let i=0;i<=M;i++){
    // Finer near the neck. The first row lies just under the skin of the neck, so that no edge shows.
    const t=i/M,p=reach(turn,from+(end-from)*(.45*t+.55*t*t)),k=3*(i*N+j);if(i===M)p[2]=low
    gap(p[0],p[1],p[2],dir);if(!i){p[0]-=1.2*dir[0];p[1]-=1.2*dir[1];p[2]-=1.2*dir[2]}positions.set(p,k);normals.set(dir,k)}
  }
  for(let i=0;i<M;i++)for(let j=0;j<N;j++){const a=i*N+j,b=i*N+(j+1)%N,c=a+N,d=b+N;index.push(a,b,c,b,d,c)}
  // The flat bottom has its own corners, so that its light does not blend with the side.
  const base=N*(M+1);positions.set([ox,oy,low],3*base);normals.set([0,0,-1],3*base)
  for(let j=0;j<N;j++){const k=3*(base+1+j);positions.set(positions.subarray(3*(M*N+j),3*(M*N+j)+3),k);positions[k+2]=low;normals.set([0,0,-1],k);index.push(base,base+1+(j+1)%N,base+1+j)}
  return {positions,normals,index:Uint16Array.from(index)}}
 return Object.freeze({gap,mesh,top,low,measures:Object.freeze({shoulder,shoulderSlope:found*180/PI,earToShoulder,shoulderPoint:Object.freeze([half,sy,sz])})})
}
