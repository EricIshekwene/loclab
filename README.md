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

## Growth without retwisting

[Day 25](https://loclab-iota.vercel.app/two-locs#growth-25) · [Day 52](https://loclab-iota.vercel.app/two-locs#growth-52) · [Day 90](https://loclab-iota.vercel.app/two-locs#growth-90) · [Day 180](https://loclab-iota.vercel.app/two-locs#growth-180) · [Day 270](https://loclab-iota.vercel.app/two-locs#growth-270) · [One year](https://loclab-iota.vercel.app/two-locs#growth-365) · [18 months](https://loclab-iota.vercel.app/two-locs#growth-548) · [Two years](https://loclab-iota.vercel.app/two-locs#growth-730)

**Natural locking** lets coiled growth collect into an established loc between services. **Allow shared roots** lets neighbouring sections form a connection that can transmit a pull. Select a pair under **Growth** to inspect its shared base. Compare the same time and seed with shared roots disabled, a one-time separation, or a retwist.

[See the evidence, reference links, equations and limitations](NATURAL-LOCKING.md). In the two-year example the L01.06 loose region falls from 115.65 mm in the earlier model to 24.41 mm with natural locking. Its follicles produce the same amount in both runs. These outputs describe a simulation with assumed friction and retention. No duration guarantees that two actual locs will marry.

[![Crown pair at nine dates between day 0 and day 730](media/locking-timeline.png)](media/locking-timeline.png)

[![Day 180 with no service, one root separation or one retwist](media/care-day180.png)](media/care-day180.png)

| [Full head at two years](https://loclab-iota.vercel.app/head#growth-730) | Crown of the same head |
| --- | --- |
| [![134 locs at two years without service](media/head-730.png)](media/head-730.png) | [![Two-year crown with partial obscuration of the grid](media/crown-730.png)](media/crown-730.png) |

The independent [two-loc case](examples/crown-730.json) contains the original crown addresses. Download the JSON and use **Load** in Two locs. The full head includes 132 additional guides. A neighbour can take up material that would have crossed the central part on the isolated patch. Long full-head views require substantial memory. Use Two locs for a quick inspection.

The nine frames are direct queries at the labeled days. Advancing a pair in **Hair** or **Roots** can also carry the material between visits. The solver reports residual overlap and leaves the part unresolved. [Check physical contacts and track the same points along both hairs](NATURAL-LOCKING.md#contact-and-motion-checks).

### Earlier comparison with natural locking off

[![Day 91 in the earlier cycling model with material transport and unresolved contacts](media/continued-growth.png)](media/continued-growth.png)

The earlier no-service cycling model kept new growth loose until a retwist. This screenshot records its day-91 continuation test. The measured contacts remain unresolved.

## Earlier comparison through day 90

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
4. **Static pose** restores the settled groom with its current root connections. **Earth gravity** starts live motion at 9.81 m/s². Orbit then turns the model under gravity. For a camera move, enable **Camera only during playback** in Inspect. Use **R** to reset orientation or **F** to fit. For a zero-gravity experiment set gravity to 0 and use Play.
5. Compare **Pull loc** with **Pull hair**. The latter moves an identified exposed hair. Use **Save case** to keep the configuration and pose. Try loading [a day 90 case](examples/day90-draw1.json) or inspect its [670-row comparison table](examples/day90-draw1.csv).

## Test growth and contact

Enter days, weeks, months or years. The simulator uses a mean year of 365.2425 days, divides that year into twelve months and rounds once to a whole day between 0 and 43,829. **No calendar date transfers hair into the shaft.**

- **Follicle cycles** is on for new cases. Rates drift during growth, pause through regression and rest, then restart with a new generation at the same pore. The ledger separates total production, currently attached growth and shed material. Turn cycles off to compare constant rates. [See the source studies and assumptions](CYCLES.md).
- **Retwist once** gathers a fraction of the loose material on the chosen day. A replacement starts a new contour. **Separate roots once** changes lateral spread and can weaken shared roots. Neither action certifies a clean part.
- **Growth → Scan contacts across the part** follows specific material sites through coil changes, gaps and shedding. Try scanning on day 89, then apply days 90 and 91 and scan each. From a still Hair or Roots view with no released hairs, advancing time applies a contact and friction step across the selected pair. Save the case to retain the resulting paths. Export scan history separately before changing pairs or going backwards.
- **Stress test a stuck bundle** tests imposed grips. A contact or grip does not establish that hairs have knotted. The underlying loc shaft remains a modeled support, even when original hairs have shed. Real-world timing, strength and retention remain uncalibrated.
- Full heads with long growth can require several GB. The memory prompt offers the selected pair, guide paths, or the full fibres when array limits allow. No fibre samples are silently removed. The separate contact trial supports at most 42 million root points.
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
