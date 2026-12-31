// What several tests of this folder need.

/** Length of every hair of every hole [mm], from the clock on one side and from the lists of the loc on the other.
 * @returns {{far:number,made:number}} far = largest difference of one hole, made = all hair that ever grew
 */
export function books(l){
 const c=l.clock,G=c.growth;let far=0,made=0;const held=new Float64Array(l.count);for(const f of l.fallen)held[f.k]+=(f.old?Math.max(0,Math.min(f.root,l.run[f.k])-f.tip):0)+f.speed*Math.max(0,f.root-Math.max(f.tip,f.born+l.run[f.k]))
 for(let k=0;k<l.count;k++){
  let ever=0;for(const h of c.life(k,l.day)){const from=h.generation===0&&l.first[k]>0?0:Math.max(0,h.born),to=Math.min(h.stops,l.day);ever+=(h.generation===0&&l.first[k]>0?l.first[k]:0)+h.speed*Math.max(0,G.at(Math.max(from,to))-G.at(from))}
  const r=l.run[k],tip=l.tipOf(k),top=l.rootOf(k),old=c.generation[k]===0&&l.first[k]>0,stands=!l.out[k]&&c.generation[k]>=0&&c.born[k]<=l.day?(old?Math.max(0,Math.min(r,top)-tip):0)+c.speed[k]*Math.max(0,top-Math.max(tip,old?r:0)):0
  far=Math.max(far,Math.abs(ever-stands-held[k]-l.gone[k]-l.cutOff[k]));made+=ever
 }
 return {far,made}
}
