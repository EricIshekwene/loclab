// One stream for both the contact model and the rendered groom. Each family
// has four pores. Consume every draw, even on renewal or during measurement.
export function fibreSeed(h){
 let x=h.seed^0x6fd8ab
 return ()=>{x=x+0x6D2B79F5|0;let t=Math.imul(x^x>>>15,x|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296}
}
export function family(R,tuft,edge,wave,hand){
 const a=2*((tuft*.618033989+.067*R())%1)-1,c=2*((tuft*.414213562+.062*R())%1)-1,spread=R()
 const u=a*edge*(1-.066*c*c)+.011*Math.sin(9*c+wave)
 const v=c*edge*(1-.065*a*a)+.013*Math.cos(8*a-wave)
 const phase=R()*2*Math.PI,turn=(.82+R()*1.48)*hand,high=.7+R()*1.8,group=R()*2-1,tint=R()**2
 return {u,v,phase,turn,high,group,spread,tint}
}
export function pore(R,u,v,variation,width,height){
 const limit=t=>Math.max(-.487,Math.min(.487,t))
 const fu=limit(u+(R()+R()-1)*variation/Math.max(4,width)),fv=limit(v+(R()+R()-1)*variation/Math.max(4,height))
 return {fu,fv}
}
export const appearanceDraws=11,shadeDraws=27
