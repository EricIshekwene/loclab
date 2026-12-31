// Small sums with directions, three numbers each.
const {hypot,sqrt}=Math
export const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
export const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
/** Makes a direction one long, in place. */
export const unit=a=>{const l=sqrt(a[0]*a[0]+a[1]*a[1]+a[2]*a[2]);a[0]/=l;a[1]/=l;a[2]/=l;return a}
/** Part of direction a that lies flat on the skin with the normal n; null when nothing is left. */
export const across=(a,n)=>{const d=a[0]*n[0]+a[1]*n[1]+a[2]*n[2],v=[a[0]-d*n[0],a[1]-d*n[1],a[2]-d*n[2]],l=hypot(...v);return l<1e-6?null:v.map(x=>x/l)}
