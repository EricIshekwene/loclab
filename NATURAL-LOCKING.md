# Natural locking and shared roots

## Reproduce the comparison

Open [Two locs at day 730](https://loclab-iota.vercel.app/two-locs#growth-730). The starting groom is Mature, nominal diameter 8 mm, seed 2026. The selected roots are **L01.06** and **R01.06**. Both care dates are unset. Growth accepts days, weeks, months or years. The fragment `#growth-180` works with any valid whole day in the browser or either offline file.

The switches are in the card Growth, under **Locking and loosening**.

- **Natural locking** lets new contour gather through repeated encounters with neighbouring tufts. Disable it to replay the earlier model in which only service gathers material. Older saved cases retain their original setting. In new cases both comparison arms use the same gravitational load calculation for unsupported ends.
- **Neighbours can marry** permits a lasting connection across a section boundary. Turn it off to test the same hair production without these bonds. Loose hairs can still stray into the next section.
- **Separate roots on day** acts on lateral spread and weakens bonds on one chosen date. A strong connection may resist that attempt. **Retwist on day** takes up a fraction of mobile material at the selected date. Neither action certifies a clean part.
- **Locking strength** scales the assumed resistance to slip. Repeating a case at several settings is more informative than relying on one estimate. A value of 1 is a modeling choice.
- When links carry load, the same place lists the pairs that hold each other. The number is the largest dimensionless coupling weight across the sampled resting guides. Open a pair in Two locs, pull one of them and watch the base of the other. Use the card **Tests** for individual contacts. A projected entry, measured hair contact, shared guide load and resolved part are four different observations.

The independent patch has a finite edge. It starts with the same two section addresses and pores, without the other 132 guides. The crop inside Full head preserves the original head's neighbourhood and pose until you edit it. Neighbours compete for the same material, so a pair can join in isolation while each loc connects to a different neighbour on the head.

## Evidence and limits

| Observation | Consequence in this model |
| --- | --- |
| [Thibaut et al.](https://pubmed.ncbi.nlm.nih.gov/15840091/) examined intrinsic curvature. [Mkentane et al.](https://pubmed.ncbi.nlm.nih.gov/28570555/) found within-person variation. | Fixed pores emit individually varying curled paths, with shared tendencies within a tuft. |
| [Khumalo et al.](https://pubmed.ncbi.nlm.nih.gov/11050586/) described interlocking in situ and knots in comb-collected samples. | Coils can catch on other coils. A knot frequency in combed hair cannot supply a probability that two locs marry. |
| [Weiand et al.](https://pubmed.ncbi.nlm.nih.gov/40782659/) discuss directional friction and cuticle interactions. [Plumb-Reyes et al.](https://pubmed.ncbi.nlm.nih.gov/35315468/) show winding can move or escape from two filaments. | Require multiple encounters before assigning a guide connection. Leave unresolved crossings visible. |
| [Dr Locs on detangling](https://drlocs.com/blogs/articles/how-to-properly-detangle-locs), [freeforming](https://drlocs.com/blogs/articles/starting-freeform-locs) and [Jocelyn Reneé on semi-freeforming](https://digitalloctician.com/how-to-semi-freeform-locs/) distinguish separating roots from retwisting them. | Model no service, a separation attempt and a retwist independently. A duration alone cannot determine a hairstyle. |
| [Lifted Curls](https://www.cs.yale.edu/homes/wu-haomiao/publication/liftedcurls/paper.pdf) describes geometric representation of curly hair. | A geometric precedent for clumping and curl variation. It supplies no biological timing for locs. |

**Visual reference checks.** The screening criterion is evidence of distinct loc sections and parting. Images of freeform starts without a documented parting were excluded. A visible grid during service helps interpret the handling view. It cannot establish how often the roots were separated beforehand. The reference material stays with its creators.

| Elapsed interval | What the available views can check |
| --- | --- |
| 25 and 52 days | [Start of no-retwist diary](https://digitalloctician.com/no-retwist-32-month-loc-update/), [week four](https://digitalloctician.com/no-retwisting-week-4-update/) and [end](https://digitalloctician.com/no-retwist-challenge-over/). The last retwist date and photo dates give two unusually useful anchors. Visible parts soften unevenly while established lengths remain traceable. |
| Around three to six months | [Nearly three months](https://www.pinterest.com/pin/jasmine-on-instagram-almost-3-months-without-a-retwist-i-used-to-wonder-how-people-could-go-so-long-without-one-when-i-first-started-i-get-it-now-w--262686590760777328/) and [six months](https://youtube.com/watch?v=NDtHNwpHu6k). Handling and newly worked areas can reveal a part. They do not establish a fixed unattended part width. |
| Nine months | [Retwist and interlocking in progress](https://www.pinterest.com/pin/after-9-months-of-new-growth-this-retwistinterlocking-was-95-hours-of-work-my-son-has-now-had-locs-for-over-two-years--602567625154072960/). Newly exposed sections do not show the unattended width of the part. |
| One year | [One-year service example](https://www.youtube.com/watch?v=pzGcptpjzFk). The prior shafts enter broad, directional root regions. The evidence is a preview during handling. |
| 548 days | Simulation checkpoint only. The available 18-month claims did not establish time since maintenance and prior sections together. |
| Two years | Public salon previews by [Loc God Salon](https://www.tiktok.com/@niathelocgodproducts/video/7336767123936709934) and [Locs by Jas](https://www.tiktok.com/@locsbyjas/video/7621344930757184799) show irregular ridges or broad webbing and distinct older shafts when lifted. A [serviced grid](https://www.tiktok.com/@destinysstyle/video/7689102095663893774) was excluded from untreated appearance checks. None documents the exact prior grid and separation history for the whole interval. |

The dates come from creator accounts, captions and available image metadata. These are different people, poses, lighting and treatments. The comparisons are qualitative. Neither the evidence nor the simulation establishes an individual growth rate, a typical day of joining or the number of hairs a real separation would have to release.

## What is computed

1. [Follicle cycles](CYCLES.md) integrate contour at each pore and identify shedding and replacement. Stages describe the starting groom. Days elapsed, the last separation and the last retwist have separate controls.
2. [The contact field](lab/felting.js) derives four-pore packet centres from the [same seeded draws](lab/tuft-seed.js) used for visible hairs. It samples nearby helical paths across a proximal 12.8 mm trajectory at 0.4 mm intervals. Overlap of packet envelopes and transverse sliding determine a per-contour capture coefficient, varied by pore and scaled by cohesion. This is a coarse model of frictional capture. Packet size, helix pitch, interaction radii and rate constants are synthetic. Encounters are spatial observations on representative paths. They are neither a count of repeated days of contact nor a collision scan of the final displayed fibres.
3. With open contour F and new feed m, the model integrates `dF/dm = 1 − kF`. After a feed increment x, the open amount becomes `F exp(−kx) + (1 − exp(−kx)) / k`. At k = 0 it becomes `F + x`. Previously captured contour remains captured. A retwist acts on the open amount at its date. A new generation starts at zero. At shedding, caught new contour remains in the bulk estimate and unbound new contour leaves. The released old fibre is no longer a separately selectable live hair. The bulk model retains caught shed material indefinitely. The original shaft persists and the initial 9 mm loose allowance changes only with service. These assumptions matter over years.
4. [The path solver](lab/lock-path.js) carries individual active fibres toward their bundle, with winding phase, variable loose span and repeated encounters across the part. It restores contour after bending and surface correction. Both direct and continued solutions centre the correction on the local path of a held hair, averaging at ±0.36 nominal curl pitch. This avoids scaling the entire bend when smoothing loses arclength. A chord is the fallback for an infeasible local path. The 0.07 mm bend guard and this averaging window are synthetic. A direct date query recomputes a seeded state. An eligible forward step in Hair or Roots also applies the [two-section continuation solver](lab/transport.js) to the dates actually visited. Its friction step can change the pose and measured contacts. A two-year jump does not simulate two years of washing, sleep or every intervening collision.
5. Across each adjacent part, the contact field compares sampled 3D paths of edge tufts on the curved scalp. The cross-part samples run to a height of 14.08 mm at 0.32 mm intervals. At each encounter, at least one current member on each side must have enough contour to span its sampled path from its pore. An original member receives credit for its starting loose length. A replacement receives no such credit. The field keeps contributing family IDs and paths. At least three encounters and two distinct participating families on each side are required for a candidate. The candidate strength reflects transverse motion, natural incorporation, wear and separation. A fourth-power normalized share distributes competition among boundaries. Weak candidates under the 0.01 solver threshold receive no guide constraint.
6. [The guide solver](sim-engine.js) brings eligible guides together within fixed-length, support and contact constraints. A candidate can bias the initial pose before there is any settled link. The solver then measures the guide surface gaps at 2.5 mm intervals in the rest pose. A weak station may span a gap bridged only by the modeled reach of loose hair. Only stations within the reach of loose material resist relative shear during a pull or live movement. The independent cutout also balances the additional gravitational moment of unsupported growth and transferred load against curvature and original lay. In the full head, extra length and effective stiffness change the bend distance and the original sweep relaxes. Effective flexural rigidity, station weights, density and memory length are assumptions. The force law has no calibration against real locs.

There is no date threshold for incorporating hair. The solution for a continuing feed can approach a steady loose length. Changing the coefficient, maintenance, rate or cycle changes that length. The older shaft remains a guide with a textured surface and winding fibres. The solver does not track every shed strand in its interior or solve topological entanglement, wetting, damage and breakage.

## Read the numbers

All values below are example outputs for L01.06 in the starting comparison. Contour is in mm per pore. The remaining columns are mm along the guide and use the selected 60% projection. Loose includes the 9 mm starting root. Rounding accounts for small differences.

| Day | Produced contour | Guide gain | Naturally gathered | Loose |
| ---: | ---: | ---: | ---: | ---: |
| 25 | 7.52 | 4.51 | 0.69 | 12.83 |
| 52 | 15.69 | 9.42 | 2.61 | 15.81 |
| 90 | 27.46 | 16.48 | 6.70 | 18.78 |
| 180 | 55.65 | 32.94 | 19.65 | 22.28 |
| 270 | 83.96 | 48.81 | 34.49 | 23.32 |
| 365 | 113.57 | 65.57 | 50.65 | 23.92 |
| 548 | 171.25 | 97.68 | 82.41 | 24.26 |
| 730 | 229.44 | 130.61 | 115.20 | 24.41 |

At day 730, simulated averages per pore in L01.06 of 177.75 mm attached and 39.94 mm retained from shed contour contribute to the gain. Retained is a subset of shed. Turning off natural locking gave 115.65 mm loose. At 0.45× and 1.7× cohesion, the two estimates were 39.85 and 18.34 mm loose. A 75% retwist on day 730 at the baseline setting gathered another 16.06 mm and left 8.35 mm loose. These differences are sensitivity tests.

The ledger checks `produced = attached + shed`, `added = projection × (attached + retained)` and `baseLoose + added = loose + natural + bound`. Only `bound` represents the retwist. The growth JSON separates encounter scores, candidate strength and measured resting stations under `links[].loading`. Matched-case CSV link columns are proposals for each care schedule, before checking load transfer. Crossing evidence remains separate from these quantities.

Use `npm test` for the regression suite or `node --no-warnings lab/felting.test.cjs` for the contact, mass balance, renewal, pore position, path length and replay checks. Browser screenshots show what the renderer displayed. They cannot establish that a strand is knotted or that a part has been completed.

## Contact and motion checks

Use Node 24 and `npm ci` in the repository. Run either command for a custom case by replacing the JSON path. Supply ascending whole days after the file to change the sampling schedule.

```sh
node --no-warnings lab/locking-audit.cjs examples/crown-730.json
node --no-warnings lab/locking-audit.cjs examples/crown-730.json --continue
```

The first command measures independently rebuilt dates. The second advances the two material paths through the specified sequence. Both inspect the complete rendered root paths, account for changes of generation and revisit the same material coordinates. A pair can touch elsewhere after two marked locations separate. One contact can generate several nearby marks on adjacent segments. A marker shed during the interval can never be assigned to its replacement hair.

The [growth snapshots](media/locking-timeline.png) use the same seed as the [stored case](examples/crown-730.json). The independent static scan at day 730 measured 4,212 distinct inter-section hair pairs with intersecting tapered volumes. Of those, 125 pairs from the same generations were also touching at day 548. At day 730, 28 paired groups used by the contact-field approximation also had at least one visibly modeled hair from each family in contact. The coarse and fine counts answer different questions. No overlap certifies entanglement.

In the independent poses none of the 3,876 previously touching witness sites was still touching at exactly the same pair of material coordinates six months later. Of these markers, 3,090 were apart and 786 involved a shed hair. Site identity is stricter than hair identity. This run gives no evidence of a knot persisting at a fixed material point. The model can represent load transfer through the shared region without that evidence.

A separate 547-to-548 step inherited 1,403 paths and replaced one generation. Node and Chromium both took 95 sweeps and stopped at the 0.0001 mm tolerance. The largest residual witness depths were 0.00009745 and 0.00009788 mm respectively. At this scale runtime rounding affected contact classification. Node counted 599 pairs and Chromium counted 596 pairs. Both scans left the part unresolved. The [continuation method](DYNAMICS.md) records the reason it stopped. Uncorrected snapshots, corrected continuations and short mechanical trials have separate contact states.

In a day-730 pull test, the left guide's sixth point was targeted 7 mm toward negative X. The corresponding right point moved 4.29 mm. Repeating the pull on the same rest geometry with the link removed gave less than 0.000001 mm displacement on the right. A 280-frame run at 60 frames per second held the pull for frames 20–79. No further guide motion was detected over the final 40 frames. These are checks of force transfer in the model. They do not measure human hair stiffness.

The 134-section model at two years had 209 proposed neighbouring pairs, 62 with at least one station transmitting load. L01.06 connected to L02.06. In isolation, L01.06 and R01.06 were coupled at 12 stations. A result on the two-section fixture cannot be copied to the full head. The full-head visual review still found more regular radial lay than in salon views, and the paired base can form an unusually even arch.

## Repeat the sensitivity experiment

Run `node --no-warnings lab/locking-compare.cjs > comparison.json` to reproduce the pull, motion, full-head loading, control cases and 20-seed comparison. The script starts with the included case. The design seeds 2026–2045 give different pore layouts and guides, while the two section IDs, maintenance schedule, nominal diameter and growth settings stay fixed.

| Days | Isolated pairs carrying load out of 20 | L01.06 projected loose range in mm | Full head pairs carrying load, seed 2026 |
| ---: | ---: | ---: | ---: |
| 25 | 0 | 12.39–12.96 | 0 |
| 52 | 0 | 14.60–16.11 | 0 |
| 90 | 0 | 16.46–19.19 | 0 |
| 180 | 0 | 17.98–22.70 | 1 |
| 270 | 0 | 18.30–23.87 | 22 |
| 365 | 4 | 18.35–24.43 | 35 |
| 548 | 19 | 18.37–24.74 | 54 |
| 730 | 20 | 18.26–24.80 | 62 |

The isolated fixture tends to join at this setting. It has no competing neighbours, and the two-year L01.06/R01.06 link disappears on the full head for seed 2026. Reducing cohesion to 0.45 also removed the two-year connection from that patch. These simulations have no population interpretation. The photographs cannot resolve how often the two-loc fixture should join.
