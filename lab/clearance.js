// One frame of guide geometry in mm. Each segment is a union of balls
// whose centres and radii both vary linearly. This does not check motion
// between frames, self-contact, display fibres or contact with the head.
const band = 2
const {sqrt, abs, min, max, floor} = Math
const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const sub = (a,b) => [a[0]-b[0],a[1]-b[1],a[2]-b[2]]
const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const scale = (a,k) => [a[0]*k,a[1]*k,a[2]*k]
const add = (a,b) => [a[0]+b[0],a[1]+b[1],a[2]+b[2]]
const norm = a => sqrt(dot(a,a))

// Minimum on an edge of the parameter square, with one ball fixed.
// If the taper exceeds the centre speed the larger end contains all
// other balls. Otherwise differentiate sqrt(h² + x²) - x * dr / length
// along the line, where h is its perpendicular distance from the ball.
function edge(a,p,r) {
  const w = sub(a.p,p)
  let s
  if (abs(a.dr) >= a.length) s = a.dr>0 ? 1 : 0
  else {
    const projection = -dot(w,a.d)/a.dd
    const h = norm(add(w,scale(a.d,projection)))
    s = min(1,max(0,projection + h*a.dr/(a.length*sqrt(a.dd-a.dr*a.dr))))
  }
  return norm(add(w,scale(a.d,s))) - (a.r+s*a.dr+r)
}

function pairGap(a,b) {
  const boundary = min(edge(a,b.p,b.r),edge(a,b.q,b.end),
                       edge(b,a.p,a.r),edge(b,a.q,a.end))
  // Minimise |D| - rA(s) - rB(t) for D = w + s*dA - t*dB.
  // For parallel or collapsed segments the minimum reaches an edge
  // (move at constant D towards the larger radius sum).
  const normal = cross(a.d,b.d), area = norm(normal)
  if (!area) return boundary
  const n = scale(normal,1/area)
  // Reciprocal vectors recover changes in s and t from changes in D.
  const u = scale(cross(b.d,n),1/area), v = scale(cross(a.d,n),1/area)
  const g = add(scale(u,a.dr),scale(v,b.dr)) // gradient of radius sum
  const k = 1-dot(g,g)
  if (k<=0) return boundary // moving towards g cannot increase the gap

  // At an interior minimum the in-plane component of D is |D| * g.
  // Its normal component is fixed. This also gives D=0 at a crossing.
  const w = sub(a.p,b.p), distance = abs(dot(n,w))/sqrt(k)
  const delta = sub(scale(g,distance),w)
  const s = dot(u,delta), t = dot(v,delta)
  if (!(s>0 && s<1 && t>0 && t<1)) return boundary
  const d = add(w,sub(scale(a.d,s),scale(b.d,t)))
  return min(boundary,norm(d)-(a.r+s*a.dr+b.r+t*b.dr))
}

// Locs that somebody combined lie in each other on purpose where they are one
// body (`part`, see `unite` in sim-engine.js), and on the last way to it. A loc
// is not compared with itself, and so not with a part that was cut off it.
const locOf = guide => guide._whole ?? guide
const oneBody = (a,b) => locOf(a.guide)===locOf(b.guide) || a.one && b.one && a.guide.part.with.includes(locOf(b.guide).id)

// Hash collisions can only add candidates. Every segment fits within
// its midpoint ball of radius cover. Two balls within band must occupy
// the same or neighbouring cells on all three axes.
const hash = (x,y,z) => (x&31) | ((y&31)<<5) | ((z&31)<<10)

export function clearance(ss) {
  let strain = 0, largest = 0, best = Infinity, ids = []
  const segments = []
  for (const guide of ss) {
    // The first and the last piece of a part that was cut off a loc reach beyond the cuts: see `ends` in lab/scalp/cut.js. Its bodies with other locs are counted along the whole loc.
    const {line,radii,r,L,part,skip=0,ends:[head,tail]=[0,1]} = guide, last = line.length-1, rest = L/last
    for (let i=1;i<=last;i++) {
      const from = i===1 ? head : 0, to = i===last ? tail : 1, whole = sub(line[i],line[i-1])
      const p = from ? add(line[i-1],scale(whole,from)) : line[i-1], q = to<1 ? add(line[i-1],scale(whole,to)) : line[i]
      const d = sub(q,p), dd = dot(d,d), length = sqrt(dd)
      const a = (radii?.[i-1] ?? r)*(part?.wide[i-1+skip] ?? 1), b = (radii?.[i] ?? r)*(part?.wide[i+skip] ?? 1), start = from ? a+from*(b-a) : a, end = to<1 ? a+to*(b-a) : b
      const mid = scale(add(p,q),.5), cover = length*.5+max(start,end)
      segments.push({guide,p,q,d,dd,length,r:start,end,dr:end-start,mid,cover,one:!!part && i+skip>=part.pieces[0] && i+skip<=part.pieces[1],next:null})
      largest = max(largest,cover)
      strain = max(strain,abs(norm(whole)/rest-1))
    }
  }
  const cells = new Array(32768), size = 2*largest+band+1e-10
  for (const a of segments) {
    const X = floor(a.mid[0]/size), Y = floor(a.mid[1]/size), Z = floor(a.mid[2]/size)
    for (let z=Z-1;z<=Z+1;z++) for (let y=Y-1;y<=Y+1;y++) for (let x=X-1;x<=X+1;x++) {
      for (let b=cells[hash(x,y,z)];b;b=b.next) {
        if (oneBody(a,b)) continue
        const cutoff = min(band,best)+1e-10, range = a.cover+b.cover+cutoff
        const dx = a.mid[0]-b.mid[0], dy = a.mid[1]-b.mid[1], dz = a.mid[2]-b.mid[2]
        const squared = dx*dx+dy*dy+dz*dz
        if (range<=0 || squared>range*range) continue
        // Project onto the midpoint axis. Since projected gap is affine
        // in both parameters, its minimum is the midpoint value less
        // half the absolute change along each segment. It bounds gap below.
        if (squared>0) {
          const distance = sqrt(squared)
          const da = (dx*a.d[0]+dy*a.d[1]+dz*a.d[2])/distance
          const db = (dx*b.d[0]+dy*b.d[1]+dz*b.d[2])/distance
          if (distance-.5*(a.r+a.end+b.r+b.end+abs(da-a.dr)+abs(db+b.dr))>cutoff) continue
        }
        const gap = pairGap(a,b)
        if (gap<=band && gap<best) {
          best = gap
          ids = [b.guide.id,a.guide.id]
        }
      }
    }
    const key = hash(X,Y,Z)
    a.next = cells[key]
    cells[key] = a
  }
  return {gap:best===Infinity ? null : best,overlap:max(0,-best),ids,strain}
}
