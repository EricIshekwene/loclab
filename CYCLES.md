# Scalp follicle cycles

With **Follicle cycles** on, each pore keeps its section and hair ID as hairs grow, pause and shed. A generation counter distinguishes successive hairs at that address. Attached growth can decrease at renewal even as cumulative production increases. Day 90 has no special role. A retwist can gather existing material, but does not start a new biological cycle.

## What informs the model

- [Oh et al., 2016](https://pmc.ncbi.nlm.nih.gov/articles/PMC4785090/) describe asynchronous human scalp follicles, growth, regression, rest and shedding. A follicle can also remain empty after shedding.
- [Natarelli et al., 2023](https://pmc.ncbi.nlm.nih.gov/articles/PMC9917549/) summarize scalp growth phases of about 2–8 years, regression of about two weeks and rest of about 2–3 months.
- [Loussouarn, 2001](https://doi.org/10.1046/j.1365-2133.2001.04350.x) reports a mean of 256 µm/day in 38 young adults from Central and West Africa. [Loussouarn et al., 2016](https://doi.org/10.1684/ejd.2015.2726) compared scalp growth in 2,249 young adults. Group means provide reference rates. Neither study establishes a time series for a particular follicle.

## Simulation choices

These are synthetic scenarios. The distributions, drift, cap, shedding date and projection onto a loc have no individual or longitudinal calibration.

| Event | Rule in the simulator |
| --- | --- |
| Start | The paused percentage sets each pore's probability of starting in regression or rest. Place the starting clock uniformly within those combined days, or within growth for other pores. |
| Anagen, growth | Draw 730–1,826 days, approximately 2–5 years within the wider published range. |
| Catagen, regression | Draw 12–16 days. New contour stops at the start of regression. |
| Telogen, rest | Draw 61–91 days. The existing contour stays attached. |
| Exogen, shedding | At the end of rest, detach the old hair and start a replacement with zero new contour. This simplifies the timing of shedding and omits any empty interval. |
| Zero controls | A 100% pause setting or a zero section rate holds the pore still for the entire case, including renewal. |

Durations use separate seeded uniform integer draws for every pore and generation. The starting percentage does not force the later population share. For example, mean phase durations of 1,278, 14 and 76 days imply about 6.6% of cycle time outside growth. Clinical phase proportions can differ. Long horizons repeat the same process without aging, disease, breakage or changes to the follicle population.

The section rate and a fixed, uniform within-section variation give each pore a base rate. Each generation draws a spacing of 84–140 days for rate changes. At each spacing boundary the simulator draws an independent level from 92–108% of the pore's base rate. It interpolates linearly between levels. The rate for day `d` uses the midpoint of the interval from `d` to `d + 1`, capped at 0.600 mm/day. A sufficiently high base rate can stay at the cap throughout growth. The spacing determines only the pace of drift. It never removes material.

## Reading the ledger

[production](lab/follicles.js) returns measurements at the beginning of the requested whole day. All millimetres below count new contour since the start of the case. The original groom has its own starting geometry. A hair already resting on day zero can shed with zero recorded new contour.

| Field | Meaning |
| --- | --- |
| `phase`, `paused` | Current phase and whether growth is stopped. The phase `paused` identifies a zero control. |
| `rate`, `clipped` | Current day's mm/day and whether its uncapped rate exceeds the limit. Multiplying this rate by elapsed days generally gives the wrong total. |
| `generation` | Number of renewal events since day zero, initially zero. |
| `generationDay`, `phaseDay` | Elapsed days in this generation or phase observed since the case began. |
| `nextPhaseDay` | Absolute day of the next transition, or `null` under a zero control. |
| `activeMm` | Current generation's new contour, including during regression and rest. |
| `shedMm` | Cumulative detached new contour. The natural locking model estimates the portion retained by the bundle separately. |
| `produced` | `activeMm + shedMm`. A renewal moves the previous attached amount into the detached total exactly once. |
| `serviceMm` | Current generation's new contour at the retwist date, before applying the capture fraction. Zero for absent, future or earlier-generation service. |

Section totals count renewal **events**, so a single pore may contribute more than one. Current rates average either all pores or those growing now. With [natural locking](NATURAL-LOCKING.md) enabled, the guide uses the projected mean of attached growth plus new contour that was already caught at shedding. Retained material stays in the bulk estimate. The replacement strand starts at zero. With natural locking off, only attached growth contributes to the cycling guide. With cycles off, older cases keep the same fixed rates and pause draws for their entire duration.

## Replay and checks

[The integrator](lab/cycles.js) visits phase and rate boundaries. It sums each linear ramp as an arithmetic series and counts any days at the cap separately. It stores no daily arrays. Seeds depend on the section, pore, production settings and generation, independently of the crop, playback direction and order of queries.

Run `node lab/cycles.test.cjs` from the repository root. The tests compare direct queries through day 43,829 against compensated sums of individual daily rates. They cover phase transitions, day 89–91, identity across replays, capped and zero rates, current and earlier-generation service, section totals and fixed-rate compatibility. These are numerical checks. Human growth and the fate of shed fibres in a maintained loc remain unvalidated.
