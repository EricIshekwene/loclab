# LocLab

Explore how tightly coiled hair gathers into locs, from the whole head down to a single hair at the root. Switch to a curved two-loc crop to compare a part before and after maintenance, then follow the same two sections back onto the head.

**[Download the simulator](https://github.com/EricIshekwene/loclab/raw/refs/heads/main/LocLab.html)** · [Growth video](media/growth.mp4) · [Motion video](media/motion.mp4) · [Blender workflow](CASE_RENDER.md)

![The standard mature preset with a center part and 134 independently identified locs](media/portrait.png)

## Two roots over 90 days

The crown pair stays **L01.06** and **R01.06** throughout. Watch the open part between the two sections as the loose fibres lengthen and spread. The last shot applies a modeled retwist on the same day. Both states retain the same amount of hair produced.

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

Save **LocLab.html** to disk and open it in a recent desktop browser with WebGL 2 and hardware acceleration. The file includes the model, controls and dependencies. Full head builds the densest geometry and can take time. For a small first scene, append `#pair` to the local file URL. Use `#series` to start at the day 90 close-up.

1. Start at **Standard mature** with 134 sections, 8 mm nominal diameter and seed 2026. Choose Starter, Budding, Teen, Mature or Rooted. Stage and days since maintenance are independent.
2. Choose **Crown**, then **Roots** to inspect the parting. Select **Two locs** for the corresponding crop. The standard head represents 101,056 root hairs. The crown pair has 704 on the left and 700 on the right.
3. Open **Growth**. Compare days 0, 30, 60 and 90, then retwist on day 90. **Randomize growth** changes individual production rates and paused hairs while preserving the starting head and settings. **Randomize unlocked** has a broader effect.
4. **Static pose** restores the separated, downward groom. **Earth gravity** starts live motion at 9.81 m/s². Orbit then turns the model under gravity. For a camera move, enable **Camera only during playback** in Inspect. Use **R** to reset orientation or **F** to fit. For a zero-gravity experiment set gravity to 0 and use Play.
5. Compare **Pull loc** with **Pull hair**. The latter moves an identified exposed hair. Use **Save case** to keep the configuration and pose. Try loading [a day 90 case](examples/day90-draw1.json) or inspect its [670-row comparison table](examples/day90-draw1.csv).

## Rebuild and test

Use Node.js 24 and npm from the repository root. Installing dependencies requires network access on the first run.

```sh
npm ci
npm run build
npm test
```

The build writes `LocLab.html`. For local HTTP access run `python3 -m http.server 8080 --bind 127.0.0.1` and open [the crown study](http://127.0.0.1:8080/LocLab.html#series).

[![Cycles render exported from the saved two-loc case](media/blender.png)](CASE_RENDER.md)

[Rebuild this Blender scene](CASE_RENDER.md) · [Read the solver and growth assumptions](DYNAMICS.md)

## What the results mean

LocLab is a research prototype. It combines modeled fibre production, a synthetic grooming rule and guide-based motion. A visible gap can still contain a crossing. **X01 stays unresolved** until separately verified. The solver does not certify a completed part, predict forces or reproduce biological growth for an individual. The example rates, retwist and motion have no longitudinal validation for maintained locs.

## Sources and credits

- [Mint African Man Head](https://mint.gg/free-3d-models/african-man-head), CC0, scaled by 0.155 in Blender. [Three.js](lab/THREE-LICENSE.txt) under MIT and [DM Sans](lab/DM-OFL.txt) under the SIL Open Font License.
- [Dr Locs](https://drlocs.com/blogs/articles/the-5-stages-of-locs) supplies the descriptive stage names. [Loussouarn, 2001](https://doi.org/10.1046/j.1365-2133.2001.04350.x) supplies the baseline cohort rate. [Lifted Curls](https://www.tkim.graphics/LIFTED/) discusses tightly coiled fibre mechanics.
- Related projects include [Tuft's moving scalp demo](https://github.com/britonbaker/tuft-three/blob/main/examples/braids.mjs), [Digital Salon](https://digital-salon.github.io/) and the [Code My Crown Natural Locs tutorial](https://assets.unileversolutions.com/v1/117113827.pdf#page=63). Their examples are separate from the LocLab recordings above.
