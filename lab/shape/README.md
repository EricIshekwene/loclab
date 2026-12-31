# Head shapes

Today's head turned into any head: long, round, small, high hairline, average man or woman, or a random person.
Everything is in mm. x to the wearer's left, y to the back, z up. The format of `headShape` is agreed with the scalp
and the interface (growth plan, `INTERFACE.md`, section 1).

```js
import {headShape,readTemplate,drawHead,partition} from './head.js'
const template=readTemplate({head,face,volume:await readVolume(scalp)})   // head.bin, face.bin, scalp.bin
const today=headShape({},template)                                         // today's numbers, bit for bit
const round=headShape({preset:'round',sex:'female'},template)
const someone=headShape(drawHead(7,{sex:'male',length:205}),template)      // length locked, the rest drawn
```

## How it works

1. **One factor per direction** (`field.js`). A point moves along its ray from the middle `[0, 8, 53]`:
   `p = middle + s (p0 - middle)`, `s = exp(h)`, `h` = 28 smooth waves over the ball (spherical harmonics up to degree 6,
   both sides alike). `s` is always positive, so nothing can fold. The way back is a division.
2. **Measuring** (`measure.js`). The finished mesh is measured as in the army survey ANSUR II: length from the brow to the
   back, breadth above the ears, tape above brows and ears as a tight thread, heights from the ear notch. The mesh stands
   upright: the line from the ear notch to the hollow under the eye is tilted by 2.0 degrees, the brow by 0. No turn was
   applied; 2 degrees would change the height by 0.1 mm and ear to back by 1.3 mm.
3. **Fitting** (`fit.js`). Of all fields that give the wanted numbers the smoothest one is taken: least bending, with a
   weight on uneven stretching that is higher in ears and face. Nine unknowns, about 7 steps.
4. **People** (`population.js`). Twelve numbers with all links from ANSUR II, eight more from other sources, one joint
   normal distribution. Locked numbers are kept and the rest is drawn as it should be once they are known.
5. **Lines** (`lines.js`), **sections** (`partition.js`), **body** (`body.js`). Lines in mm are looked up on the finished
   head and become angles. The body is a rounded block with sloping shoulders and a collar that melts into the neck.
6. **Distance** (`gap`). Today's volume, asked at the place the point came from, times the stretching there. The direction is
   the slope of today's distance, `D`, less its part that comes from the change of `s`: `D - (d . D) g`, `g` = slope of `h`.

| File | What |
|---|---|
| `head.js` | `headShape`, limits of the settings (`accepted`), re-exports |
| `template.js`, `template-data.js` | today's head, wide radius map (v -1.50 to 2.54 instead of -1.12 to 2.20), landmarks |
| `population-data.js` | means, SDs and correlations of 10 groups. No row of a single person |
| `tables.mjs` | makes both data files again: `node lab/shape/tables.mjs [PATH/heads-data]` |
| `heads.html`, `heads.mjs` | pictures: `node lab/shape/heads.mjs FOLDER` (Playwright installed globally) |
| `shape.test.mjs` | `node --test lab/shape/shape.test.mjs`, about 50 s |

Tests and pictures need `src/generated/*.bin`; `node lab/assets.mjs` makes them.

## What the tests showed

Fifteen tests, all passing (Node 24, shared machine with 4 cores):

| Question | Result |
|---|---|
| Without settings: scalp at 404,000 places, coarse shell, 200,000 distances, three section layouts, mesh | equal to today's, bit for bit |
| There and back with `warp` and `unwarp` | 2e-13 mm |
| Nine shape measures on 240 heads (22 presets, 200 drawn, 18 extremes) | missed by at most 0.02 mm |
| Same heads: factor, flipped triangles, dents, scalp against the skin | 0.69 to 1.29, none, 0.8 mm deeper than today, within 0.13 mm |
| Unevenness over one ear | 2.4 % for the middle head, 14.5 % at most |
| Distance against the moved mesh, up to 10 mm away (3 heads, 480 places) | off by at most 0.15 mm, direction by 2 degrees (4 in 95 of 100) |
| 10,000 drawn people in each of 4 groups | means within 1.3 standard errors, SDs within 1.5 %, correlations within 0.026 (hairline height, width and recession left out, see below) |
| Neck to body (62 heads) | step at most 0.1 mm; the skin turns by less than 32 degrees between corners 4 to 7 mm apart in 99 of 100, by 60 at most |
| Time for one head, median of 40 | shape 40 to 60 ms, mesh 2 ms, lines and area 50 to 65 ms, body 60 to 90 ms; one distance 0.3 thousandths of a ms. Once at the start about 100 ms |

## Added to the agreed format

Nothing was changed. Added: `missed` (wishes that cannot be met on one head, with what came out), `field` (28 numbers or
null), `lines.nearEar(u, v)` and `lines.outer`, `measures.hairlineForward`, `measures.shoulderPoint`, ear notches in `marks`, and two more optional settings,
`faceBreadth` and `earToShoulder`, which otherwise follow from the rest. `measures.arcTop` and `measures.arcHairline`
are worked out only when they are read, and are not listed by `Object.keys`.

`usual` heads have no body, as the app has none today.

## Sources

- Means, SDs, correlations: ANSUR II, 4,082 men and 1,986 women, public release (NATICK/TR-15/007); how to measure:
  NATICK/TR-11/017. 1988 survey for ear to back, ear to ear, shoulder slope: NATICK/TR-89/044.
- Bulge of the back: Howells' skulls. Hairline: numbers F07, F08, F20 to F23 in the head study (`09-heads`).
- Mesh: `mint.glb`, "Mint African Man Head", CC0.

## Limits

Every guess is an entry in the `limits` list of its file, with effect and evidence. The ones that matter most:

- **Soldiers, adults only.** Necks and shoulders are trained. No children.
- **Hairline width.** The magazine widths (137 and 136 mm) do not fit on the narrower army heads. 27 % of men and 44 % of
  women get a new draw, so the mean falls to 132 and 130 mm. About 4 % of drawn heads still cannot take their width or recession; `missed` says so.
- **Nape line and the border round the ear** were never measured. They are today's, or an assumption (24 mm below the ear, SD 8; 5 mm).
- **Ears** move with the skin next to them. Their own length and distance from the head are drawn but not used.
- **The neck has no length of its own.** A wider neck gets longer too. People with a high ear over a low shoulder get a
  soft bulge at the base of the neck. For about one drawn head in six slope and height of the shoulder contradict each other
  by more than 1 degree, 13 at most; the height wins and `missed` says so.
- **Women's circumference** may be 10 mm too large, because hair was under the tape.
- **Two of the 999 building seeds miss their neck**: 544 (a very thin neck) by 5 mm, 554 by 0.6 mm. The search does not settle there.
  `missed` says so.
- **Between the measured places** the smoothest shape is assumed. Real heads differ from it by 1 to 2 mm.

## Kept aside

The rows "Heads" of the held-out list (share of narrow heads, tapes over the head, the 1965 airmen) were not computed and
nothing was tuned to them. The tape function was tried on a ball only. Seeds 9001 to 9112 are reserved for that check and were not drawn; tests and
pictures use seeds 1 to 999 and 2026.
