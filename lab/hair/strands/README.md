# Strands: hairs as elastic rods that touch and rub

Computes how single hairs bend, twist, touch, rub and wind round each other, for a small patch of coils under a tool. One C file, `strands.c`, is built twice: natively with threads for long runs, and as `strands.wasm` with one thread for Node and the browser. Both give the same numbers bit for bit, for any number of threads.

Everything here is simulation. No number was measured on a head, and friction was never measured on 4C hair.

## Use

```js
import {strandSolver} from './solver.js'
const {open,reopen}=await strandSolver()
const s=open({hairs:[{length:20,nodes:81,along:[.92,0,.392],second:[0,1,0],curvature:[.91,0],twist:.388}],
  gravity:[0,0,-9810],tools:[{kind:'cylinder',from:[-9,0,10],to:[9,0,10],radius:2,friction:.3,velocity:[0,0,-20]}]})
s.hold(0).hold(1).holdSpin(0)      // the root is held
s.advance(.1,1e-3)                 // .1 s in steps of at most 1 ms: the roller comes down 2 mm on the coil
s.x; s.pull(0); s.contactsNow(); s.linksNow(); s.energies(); s.save()
```

Long runs: `nativeRun(s.save(),{seconds:10,step:1e-3,threads:4})` in `native.mjs` gives back bytes for `reopen`. The program itself: `.cache/strands run in.strands out.strands --seconds 10 --step 1e-3 --threads 4 [--every .1 --frames file | --log file --watch 0,81]`. `--log` writes one line per `--every`: time, number of touching places, and the force of the holder (x y z) for each node in `--watch`.

| file | what it does |
|---|---|
| `strands.c` | the solver |
| `strands.wasm` | the same, built for Node and browser (checked in) |
| `solver.js` | arrays, names, checks of the input, `limits` |
| `cli.c`, `native.mjs` | command line program and how Node calls it |
| `build.mjs` | `node lab/hair/strands/build.mjs` builds both (needs clang 18 and wasm-ld); `--native` only the program |
| `scenes.mjs`, `timing.mjs` | rubbed patch of coils; the timing table below |
| `studies/hold.mjs`, `studies/hold.md` | study: does hair lock through loops or only through loose ends? Question and pass marks first, then the results |
| `studies/loose.mjs` | study: how loose hair lies above the scalp, as a patch whose borders join up |
| `strands.test.mjs` | `node --test lab/hair/strands/strands.test.mjs`, half a minute; `SHOW=1` prints every measured number |

## Units

mm, N, s. So stress in MPa, energy in N mm, mass in tonnes (N s2/mm). Density is given in g/cm3. Gravity is 9810 mm/s2. Node 0 is the root end of a hair.

## Rod

Each node has a place x, each edge a turn about its own axis. Edge e, length l, rest length L, direction t, two material axes m1, m2; V = half the rest lengths of both edges at a node; a bar marks the natural value of that node [11-R32].

- c = 2 t⁻ × t / (1 + t⁻·t), k1 = ½(m2⁻ + m2)·c, k2 = −½(m1⁻ + m1)·c, w = change of the turn + twist of the carried frame
- E = ½ Σ EA (l/L − 1)² L + ½ Σ [EI1 (k1 − k̄1)² + EI2 (k2 − k̄2)² + GJ (w − w̄)²] / V
- ellipse with half axes a (wide), b (thin): EA = E π a b, EI = E π a³b/4 and E π a b³/4, GJ = G π a³b³/(a² + b²)
- curvature k and twist w per mm are turned into the values of the formulas above, 2 tan(k V/2) cos(w V/2) and w V, so that a coil has its true radius at any node distance

The axes are carried along with the hair in every round, never set back to a start direction. The slopes of E and all second slopes are written out (`stiffness`), and checked against differences.

## Time step

Implicit Euler. With q the speeds, M the mass (times `inertia`), D = `drag` · mass, K the second slopes of E:

- (M + dt D + dt² K) q = M v + dt F + dt² K q₀, with F the forces at the present guess and q₀ its speed; up to `newtonSteps` rounds, until nothing moves by more than `newtonTolerance`
- unknowns in the order x y z turn per node: a band of 4 × 4 blocks, two to each side. One direct LDLᵀ per hair and round, cost in proportion to the nodes
- `advance(seconds, dt)` never takes a longer step than dt. After a step it looks at the largest way of any place in units of `moveLimit`: above 0.65 the next step is shortened so that it aims at 0.85, else it may grow by 1.3. So a scene rarely runs into a refused step
- if that matrix is not positive for a hair, the part of K from the change of direction is left out for this round (`softened` counts this). Without this rule two straight hairs forced into a tight pair of helices blew up

**Slow mode for rubbing:** `inertia` small or 0 and `drag` above 0. Then a hair creeps to rest at a speed set by the drag, and long steps are allowed. Forces at rest are right; speeds of snapping hairs are not.

**Brake (`brake: 1`, only for scenes on their way to rest):** where two hairs come free of each other, a stretch of hair springs away at once. In the slow mode its spring is far stronger than its drag, so it goes the same way in one step however short the step is, until the step is some ten millionths of a second long. In a dense block with ten thousand touching places there is always such a place, and it sets the step for all. With the brake a pair that went further than allowed does not shorten the step. Its nodes get a drag of their own, c = (way / 0.65 of the allowed way − 1) / (give of the node · dt), the step is done again (up to 8 times), and the drag goes down by itself as the place slows down. So a spring that is let loose takes several steps instead of one; everything else goes on. If more than 6 % of all nodes are on the brake, the whole scene is moving, and then the step does get shorter. A brake acts only while something moves: the shape at rest and its forces are the same without it (checked below). Paths and heat in between are not, so leave it off where a tool works on the hair and its work counts. `state().braked` and `state().again` count.

It pays where something always jumps: one press of 1 % and 8 ms of a block with 56 hairs, 21,504 nodes and 8 % hair takes 14 s, before the brake and the new pair list about 50 minutes. In a block of 16 hairs it costs more than it saves (329 tries against 151).

## Contact

Pairs of near edges come from a grid. Every edge looks ahead for itself: three of its present steps, at least half of `margin` and at most five times `margin`. The list is renewed when a node has used up most of its own look. (Before, the fastest place of the whole scene set the look for all: a dense block then carried 5.7 million near pairs for 11,000 places that touch, now 0.13 million, with the same steps.) For each pair: nearest points at a and d on the edges, direction n from B to A, gap g = distance − half width of A towards n − half width of B towards n. Tools: plane, cylinder, sphere, capsule, with speed, turning and a swing. A `mover` touches nothing and only carries held nodes; every other tool can hold nodes too. `through: h` lets hair h pass through a tool that stops all others.

**Borders that wrap round:** with `wrap: [Px, Py]` the scene repeats every Px mm along x and Py mm along y, for ever; with a third width also along z (a block from the middle of an endless loc, see `studies/inside.mjs`). A hair then also touches the copy of a hair from the other side; no hair is copied in memory. So a small patch stands like a piece cut from a wide scalp, and results can be laid side by side. The distance to a neighbour is always the one to its nearest copy, so Px and Py must be more than twice the reach of an edge (they are checked), and one hair must not lie across itself over more than half of Px. `winding(i0,i1,j0,j1,[x,y])` takes the shift to the copy that is meant. Tools do not repeat: use only planes that lie flat across z in such a scene.

Friction is exact Coulomb at each place [11-R22, R24]. u = relative speed at the place (with the turn about the hair axis), r = kept impulse:

1. u = Σ b p + g n/dt; u* = u − r
2. u*·n ≥ 0: open. Else u'·n = 0 and the sideways part shrinks by max(0, 1 + μ u*·n/|u*side|)
3. p and r take the change

The outer loop between hairs and places solves each hair with (A + W) q = f + h + W p, then the places, until both agree within `tolerance` (mm of motion in one step) or `rounds` is used up. Own change against the source: W is a 3 × 3 weight for each node, stiff along n, and across it near friction × push / sliding speed. With one number per node a thread with two turns round a cylinder took a minute instead of under a second, and did not settle.

Friction against the scales: μ = middle (1 ± scales), with the cosine between the slip and the hair axis. For two hairs both directions count. Default dry 0.18 with and 0.378 against the scales; `wetFriction` gives 1.45 times that and a wider scale effect.

`contactsNow()` gives push and rub of every place, `tool(k).force` the sum on a tool, `pull(node)` the force of the holder.

## No passing

After each step every near pair is checked: the way of the two edges against each other must be at most `moveLimit` × hair width (default half, counted on the thin side) if they could have met, and never more than 0.9 of the distance they started from. A step that fails is thrown away and `advance` tries a shorter one. As both edges are straight between nodes, two hairs cannot have crossed in a step that counts [11-R93, R94, R99].

## Links

`linksNow(reach)` joins touching places of two hairs to stretches, adds `reach` mm of hair on both sides, and gives the turns from the Gauss integral (exact for straight pieces), the summed force and the number of places. `linked` means touching and more than half a turn [11-R55]. The half turn was found with worms, not with hair.

## Settings

| name | default | meaning |
|---|---|---|
| `gravity` | 0 0 0 | mm/s2 |
| `inertia` | 1 | share of the mass that resists a change of speed |
| `drag` | 0 | 1/s, force = drag × mass × speed |
| `newtonSteps`, `newtonTolerance` | 3, 1e-6 mm | rounds for the bent shape |
| `rounds`, `tolerance` | 200, 1e-5 mm | outer loop of the contacts |
| `sweeps`, `overRelax` | 2, 1.6 | passes over the places per round; how far a round goes |
| `moveLimit` | 0.5 | hair widths, see "No passing" |
| `margin` | 0.1 mm | how far the pair list looks ahead for two slow edges; fast ones look further |
| `brake` | 0 | 1: places that jump are held back alone, see "Brake" |
| `pushOut` | 0.3 | share of an overlap that a step takes back |
| `contacts`, `selfSkip` | 1, 3 | contact on; edges of one hair closer than this do not touch, −1: a hair never touches itself |
| `sliding`, `lightLoad`, `adhesion`, `spinRub` | 1, 0, 0, 1 | friction when moving over friction at rest; exponent p of a rise at light load: below 1 mN of push friction is multiplied by (1 mN / push)^p, 0 = none; sticking force per place [N]; friction also turns the hair |

## Checks

Tolerances were written down before the runs and not changed; only the row on the sum of the pushes came later and took the 5 % of the row above it. All rows marked "set" in 11-compute.md, and own checks.

| check | wanted | got | tolerance | |
|---|---|---|---|---|
| force and stiffness against differences | 0 | about 1e-9 | 1e-6 | pass |
| beam under its own weight, load 1, 10, 100 [R47] | 0.1246, 1.067, 5.888 | 0.1246, 1.0667, 5.884 | 0.5 % | pass |
| coil pulled along its axis, force 0.137, 0.397, 0.862, 1.5 [R39] | stretch 0.2, 0.5, 0.8, 1 | 0.2006, 0.5004, 0.8004, 1.0001 | 1 % | pass |
| twisted ring [R41] | 15.236 rad | 15.205 | 1 % | pass |
| twisted straight rod, 2π EI/L [R46] | 2.962e-3 N mm | 2.955e-3 | 1 % | pass |
| the same between fixed ends, 8.987 EI/L (own) | 4.237e-3 N mm | 4.215e-3 | 1 % | pass |
| strip on a rough plate, buckling load [R34] | 20.2 EI/L² | 20.25 | 1 % | pass |
| triple point: compression, friction [R35] | 0.33, 0.36 | 0.331, 0.355 | 0.01 | pass |
| slip begins at compression, friction 0.34 and 0.2 (own shooting) | 0.314, 0.155 | 0.316, 0.156 | 0.01 | pass |
| thread round a cylinder, ½, 1, 2 turns [R42] | 1.87, 3.51, 12.3 | 1.873, 3.506, 12.315 | 1 % | pass |
| overhand knot, no friction: work of the pull over energy gained (own) | 1 | 0.989 | 5 % | pass |
| the same: sum of all pushes over slope of the energy with the hair width (own) | 1 | 0.986 | 5 % | pass |
| **overhand knot, friction 0.1, e 0.15, 0.20, 0.25 [R44]** | 4.2e-4, 1.19e-3, 2.72e-3 | 7.2e-4, 2.28e-3, 4.6e-3 | 15 % | **does not pass** |
| hair on a sliding plate, with and against the scales | 0.180, 0.378 | 0.180, 0.378 | 1 % | pass |
| momentum of two coils that hit each other | kept | 6e-8 of the start | 1e-4 | pass |
| turning momentum of the same | kept | 2e-4 of mass × speed × 5 mm | 1e-2 | pass |
| energy of the same | never grows | never grew | 1e-6 a step | pass |
| swinging beam: beat; loss when the step doubles | 5.821 ms; 2 | 5.823 ms; 1.95 | 1 %; 10 % | pass |
| no jump at 500, 5000, 50000 mm/s and in a rubbed patch | winding changes < ½ a step | held | – | pass |
| two hairs wound three times, at rest and springing open: turns, force of the link | 3; sum of its places | 3.00; same | 6 %; 1e-9 | pass |
| two coils that touch across a wrapped border against the same two side by side, along each axis | same places | 1e-6 mm across, 2.5e-5 mm along z, as much as when the plain scene is moved by 1e-13 mm | 1e-6 mm or 5 times what rounding does | pass |
| hook that slips off a hair, with and without `brake`: places at rest | same | 1e-14 mm | 1e-6 mm | pass |
| dense block of 16 hairs, pressed by 12 % per side: nearest place of two hairs, in parts of their width | as near as without the brake | 0.92, without 0.86 | 0.95 of it | pass |
| 1, 3, 4 threads and WebAssembly; going on = reopening | same bytes | same bytes | 0 | pass |

## Speed

`node lab/hair/strands/timing.mjs`: patch of 20 mm coils, nodes every 0.25 mm, 0.72 mm apart, under a rubbing roller of 2 mm radius, tried steps of 1 ms, outer loop to 1e-4 mm or 100 rounds, two rounds for the shape. Tried steps per second on a shared machine with 4 cores, 31 Dec 2026:

| hairs | nodes | contacts | loop rounds per step | refused steps | native, 1 thread | native, 4 threads | WebAssembly | 1 s of rubbing, 4 threads |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 16 | 1,296 | 43 | 30 | 0 of 154 | 441 | 414 | 268 | 2 s |
| 25 | 2,025 | 71 | 24 | 0 of 99 | 347 | 480 | 237 | 2 s |
| 100 | 8,100 | 305 | 105 | 11 of 25 | 35 | 75 | 27 | 18 s |
| 225 | 18,225 | 562 | 104 | 3 of 20 | 15 | 30 | 11 | 94 s |
| 400 | 32,400 | 705 | 90 | 10 of 20 | 9 | 14 | 7 | 61 s |

The last column counts the shorter steps that follow a refused one. It comes from a second run while other programs were busy; four threads then reached only 11 steps per second at 225 and at 400 hairs. One thread and WebAssembly moved by less than a fifth between the runs. By this, 300 rubs at 2 a second take about 3 to 4 hours for a few hundred hairs; that was not run. Four threads bring about a factor 2 at best: from 3,000 nodes on the outer loop runs in parallel, below that only the building of the equations.

## File

`save()` and the program use one format, little endian, every item filled up to 8 bytes: int32 × 8 {`STR1`, version 2, hairs, nodes, tools, pairs, 0, 0}; first node of each hair and the end, int32 × (hairs + 1); settings 32, counters 32, energies 32, list state 4; then per node (N nodes, 64-bit numbers unless said otherwise) places 3N, speeds 3N, spin N, second axis 3N, twist N, rest lengths N, half widths N, half thicknesses N, natural curvature and twist 3N, the same as used in the formula 3N; material 6 per hair, loop weight 1 per hair; holds int32 N, spin holds int32 N, loads 3N, guides N, aims 3N; tools 40 each, tool places at the last list 6 each, places at the last list 3N, tension N, holder forces 4N; reach of an edge and look of the tools, look of every edge N, look of every node N, brake N (version 1 has none of these five, and its list is made anew); and if there are pairs: first edge, second edge, state (int32 each) and force 3 each.

## Limits

`limits` in `solver.js` lists them by name. The ones that matter most:

- Elastic without end: no flow, no break, no memory of a set. Water changes friction and nothing else.
- Friction and scale effect come from straight or wavy hair. Shear stiffness 1.0 GPa and density 1.3 g/cm3 are assumptions.
- Friction acts at the surface for the turn about the hair axis, but its small bending moment along the hair (force × half width) is left out.
- Sections of any direction touch by their half widths towards each other: exact for crossed hairs, near for parallel ones.
- Implicit Euler takes energy out of swinging hair. Use short steps where swinging matters.
- Coils of 1 mm radius need nodes every 0.25 mm, tight knots every 0.05 to 0.1 mm [11-R91].

## What is open

- **Knot with friction does not pass.** At friction 0.1 the solver needs 1.6 to 1.9 times the pull of the formula. What speaks for the solver: without friction the pull and the sum of all pushes in the crossing are the slopes of the energy to 1.1 % and 1.4 % (exact law, test 8), and a loop that settles fully (3,000 rounds, 1e-7 mm) or nodes at 0.04 mm give the same at e 0.127 (1.60 to 1.63). The formula is the first term for small e. In the solver the push over EI e³/h² falls from 0.90 at e 0.136 to 0.64 at e 0.067; the formula has 0.492 at every e. What speaks against it: the source shows its own simulation close to the formula from e 0.15 to 0.30. It does not say how it measured the loop radius; with the radius from the shortening of the ends the factor here is still 1.4 to 1.8. From e 0.2 on the answer also moves with the node distance (1.90 at 0.07 mm, 1.64 at 0.05 mm). Until this is settled: do not use pulls of tight knots.
- **The outer loop does not always settle.** In knots nearly every step ends at the round limit, in large patches many do (`unsettled`, `left`). Such a step still cannot let hairs pass.
- **Hairs overlap for a moment when they snap.** In a rubbed patch of 16 hairs two came as near as 0.70 of the distance at which they touch (0.81 with 1,000 rounds and 1e-5 mm); a few steps later the overlap is gone. In quiet steps the overlap is 0.001 mm or less. `closest` and `gap` report it.
- **Not run, kept aside by the research file:** hanging coil [R37], combing a wound pair [R59, R60], 20 tumbled threads [R56, R57], nest of 460 rods [R51, R52]. They must stay untouched until the solver is final.
- Not run: 300 rubs in one go, more than 400 hairs, a browser (only Node 22 so far).
- Not built: breaking, flow, swelling, sebum as a liquid, growth at the pore (the caller can move held nodes and change `natural`).

## Sources

Rows of `research/11-compute.md`: rod formulas, buckling strip, beam R32, R34, R35, R47 (doi 10.1145/3450626.3459931); friction step, contact tolerance, way per step R22, R24, R99 (doi 10.1145/3386569.3392439); coil spring R39 (doi 10.1103/PhysRevLett.112.068103); ring R41 (Discrete Elastic Rods, 2008); cylinder and twisted rod R42, R46 (arXiv 2204.11542); knot R44 (arXiv 2205.10309); links R55 (arXiv 2210.03384); passing checks R93, R94 (arXiv 2106.12655); node distance R91 (doi 10.1145/3606920). Friction: `research/03-friction.md` rows 030, 031, 034, 035, 046, 047. Own work: directional weights, the no-passing rule as a hard test of every step, all numbers under "got".
