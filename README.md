# LocLab

**[Open Full head](https://loclab-iota.vercel.app/)** · **[Open Two locs](https://loclab-iota.vercel.app/two-locs)**

Explore how tightly coiled hair gathers into locs, from the whole head down to a single hair at the root. Switch to a curved two-loc crop to compare a part before and after maintenance, then follow the same two sections back onto the head.

**[Download Full head](https://github.com/EricIshekwene/loclab/raw/refs/heads/main/LocLab.html)** · **[Download Two locs](https://github.com/EricIshekwene/loclab/raw/refs/heads/main/TwoLocs.html)** · [Growth video](media/growth.mp4) · [Motion video](media/motion.mp4) · [Blender workflow](CASE_RENDER.md)

![The standard mature preset with a center part and 134 independently identified locs](media/portrait.png)

## Choose a workspace

Both downloads run offline. Keep both in the same folder under their original names to switch between them. Each works on its own. Save the HTML file, then open it in a current browser with WebGL 2, WebAssembly and hardware acceleration. **Two locs** is the quickest place to start. The standalone patch builds just two sections. You can run it without ever opening Full head.

| Full head · 83 staggered sections | Two locs · standard crown pair |
| --- | --- |
| [![Custom full head with the parting grid visible](media/staggered.png)](media/staggered.png) | [![Independent curved patch with the Growth controls](media/two-locs.png)](media/two-locs.png) |

**Full head** starts with 134 aligned sections and 101,056 modeled root hairs. Set a count from 24 to 134. Use **Inspect → Crop selected pair** for a close-up that keeps the rest of the guides in memory. **Two locs** starts with 704 hairs in L01.06 and 700 in R01.06. It retains their IDs, pore locations and nominal measurements, then settles them on the curved patch without the neighboring guides. Expect the two poses to differ. Save and reload cases in their original workspace.

## Edit several settings at once

Choose **Hair → Edit together**. Enter the diameter, start length, loose length, grid size, pattern, gravity or head proportions. Changed fields light up. Select **Apply once** for one render. **Undo** restores the previous settings together. Use **Cancel** or Escape to discard a draft. Only a count or pattern change clears individual overrides. [See the grid warning on a small screen](media/edit-mobile.png).

[![React editor with three pending changes to the same two locs](media/edit-together.png)](media/edit-together.png)

Use the arrow keys on a slider for precise steps. Wait for the render to finish between steps. Keyboard focus returns to the slider or to **Edit together** after a batch.

React manages the Hair and Vary fields. The existing Three.js scene and physics stay outside the React update cycle. In a Chromium test, applying 9.4 mm diameter, 154 mm start length and 10.5 mm loose length together produced the same serialized guides as three separate edits. Rendering work dropped from three builds to one. The hair density and growth calculations were unchanged.

## Two roots over 90 days

These earlier recordings use the legacy growth settings. The crown pair stays **L01.06** and **R01.06** throughout. Watch the open part between the two sections as the loose fibres lengthen and spread. The last shot applies a modeled retwist on the same day. Both states retain the same amount of hair produced.

[![Animation of the same roots at three-day intervals followed by a day 90 retwist](media/growth.gif)](https://github.com/EricIshekwene/loclab/raw/refs/heads/main/media/growth.mp4)

[Watch the 15-second MP4 at full resolution](https://github.com/EricIshekwene/loclab/raw/refs/heads/main/media/growth.mp4). The time-lapse samples generated states at three-day intervals.

| Day 0 | Day 90 | Retwisted on day 90 |
| --- | --- | --- |
| [![Day 0](media/day-00.png)](media/day-00.png) | [![Day 90 before maintenance](media/day-90.png)](media/day-90.png) | [![Day 90 after retwisting](media/retwisted.png)](media/retwisted.png) |

## Motion and inspection

[![The separated crop settles under gravity, turns and responds to a pull on one loc](media/motion.gif)](https://github.com/EricIshekwene/loclab/raw/refs/heads/main/media/motion.mp4)

[Watch the 720p motion recording](https://github.com/EricIshekwene/loclab/raw/refs/heads/main/media/motion.mp4). After a half-second opening hold, four simulated seconds play over six seconds. The roots move with the scalp while the free ends swing under gravity.

| Crown and parting grid | Inspect one hair |
| --- | --- |
| [![Overhead view of the section layout](media/crown.png)](media/crown.png) | [![Selected individual root hair in the two-loc crop](media/single-hair.png)](media/single-hair.png) |

## Try it

While a new frame builds, the old frame stays visible. The progress indicator follows geometry generation, upload and drawing. A full head can require several gigabytes of memory. No density reduction is applied during loading.

1. Start at **Standard mature** with 134 sections, 8 mm nominal diameter and seed 2026. Choose Starter, Budding, Teen, Mature or Rooted. Stage and days since maintenance are independent.
2. Choose **Crown**, then **Roots** to inspect the parting. Choose **Two locs** for an independent experiment. The standard head represents 101,056 root hairs. The crown pair has 704 on the left and 700 on the right.
3. Open **Growth**. Enter days, weeks, months or years and choose **Apply**. Try a 90-day comparison before and after a retwist. **Randomize growth** changes individual production rates and paused hairs while preserving the starting head and settings. **Randomize unlocked** has a broader effect.
4. **Static pose** restores the separated, downward groom. **Earth gravity** starts live motion at 9.81 m/s². Orbit then turns the model under gravity. For a camera move, enable **Camera only during playback** in Inspect. Use **R** to reset orientation or **F** to fit. For a zero-gravity experiment set gravity to 0 and use Play.
5. Compare **Pull loc** with **Pull hair**. The latter moves an identified exposed hair. Use **Save case** to keep the configuration and pose. Try loading [a day 90 case](examples/day90-draw1.json) or inspect its [670-row comparison table](examples/day90-draw1.csv).

## Test growth and contact

A mean year is 365.2425 days and a month is one twelfth of a year. The model rounds the duration to a whole day between 0 and 43,829. The latest 90 days contribute to the exposed root layer. Older production contributes to the shaft. Long timelines extrapolate the selected rates and can produce overlaps.

- In **Growth → Test a strand across the part**, scan contacts and pick an individual hair. **Stress test a stuck bundle** can impose grips on the contacts. Pull one hair, release a grip, advance a day and scan again. Save trial data separately. New contacts never automatically become knots. Every crossing remains unresolved.
- In **Trials → Trial plans**, compare six development cases and six reserved cases. Opening a reserved case requires confirmation. Export the plan after testing to retain its opened IDs. Use the same workspace when reloading it.
- In **Trials → Root contact**, compare a simulated press and release with an unpressed control. Legacy cases such as the examples above open in Full head. Apply a current preset before running a contact study on a new groom.

## Rebuild and test

Use Node.js 24 and npm from the repository root. Installing dependencies requires network access on the first run.

```sh
npm ci
npm run build
npm test
```

The build writes `LocLab.html` and `TwoLocs.html`. It uses the included WebAssembly contact solver. To rebuild that solver from the included C source, install `ziglang==0.13.0` in an isolated Python environment and run `python lab/field/compile.py` before the build. For local HTTP access run `python3 -m http.server 8080 --bind 127.0.0.1` and open [the crown study](http://127.0.0.1:8080/LocLab.html#series).

[![Cycles render exported from the saved two-loc case](media/blender.png)](CASE_RENDER.md)

[Rebuild this Blender scene](CASE_RENDER.md) · [Read the solver and growth assumptions](DYNAMICS.md)

## Website deployment

Vercel builds from `main` with the configuration in [vercel.json](vercel.json). The build copies the two self-contained pages into `dist/`, serves Full head at `/` and `/head`, and exposes the standalone patch at `/two-locs`. Both original HTML paths still work. No database or hosted simulation service is needed.

The [release manifest](https://loclab-iota.vercel.app/release.json) records the commit and the SHA-256 hash of each document. After a deployment succeeds, run `npm run verify:live -- "$(git rev-parse HEAD)"` on a clean checkout to compare all five routes with the local pages.

## What the results mean

LocLab is a research prototype. It combines modeled fibre production, a synthetic grooming rule and guide-based motion. A visible gap can still contain a crossing. **X01 stays unresolved** until separately verified. The solver does not certify a completed part, predict forces or reproduce biological growth for an individual. The example rates, retwist and motion have no longitudinal validation for maintained locs.

## Sources and credits

- [Mint African Man Head](https://mint.gg/free-3d-models/african-man-head), CC0, scaled by 0.155 in Blender. [Three.js](lab/THREE-LICENSE.txt) and [React](lab/REACT-LICENSE.txt) under MIT and [DM Sans](lab/DM-OFL.txt) under the SIL Open Font License.
- [Dr Locs](https://drlocs.com/blogs/articles/the-5-stages-of-locs) supplies the descriptive stage names. [Loussouarn, 2001](https://doi.org/10.1046/j.1365-2133.2001.04350.x) supplies the older example rate. The current 0.339 mm/day setting uses the Brazilian VI–VIII group in [Loussouarn et al., 2016](https://doi.org/10.1684/ejd.2015.2726). [Lifted Curls](https://www.tkim.graphics/LIFTED/) discusses tightly coiled fibre mechanics.
- Related projects include [Tuft's moving scalp demo](https://github.com/britonbaker/tuft-three/blob/main/examples/braids.mjs), [Digital Salon](https://digital-salon.github.io/) and the [Code My Crown Natural Locs tutorial](https://assets.unileversolutions.com/v1/117113827.pdf#page=63). Their examples are separate from the LocLab recordings above.
