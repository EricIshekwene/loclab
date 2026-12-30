# How the model moves and grows

## Two clocks

The motion solver advances in seconds. Growth compares regenerated states in days. Changing the day returns to the same starting material and care dates. Playing the motion solver leaves the calendar unchanged.

A section tracks a representative guide, anchored hairs and outer winding curves. The guide carries the bundle and controls its centerline. Each root hair has a stable ID, a modelled growing or paused state and a length budget. The exposed segment can be selected. Inside a shaft, the winding curves represent the visible surface. The solver does not resolve every internal fibre moving against its neighbors.

## Current preset

The default nominal rate is 0.339 mm/day, an example from [Loussouarn et al., 2016](https://doi.org/10.1684/ejd.2015.2726). At that rate a growing hair produces 30.51 mm of contour in 90 days. A coiled hair can gain much less visible height. The default simulation uses 194 hairs per cm², synthetic grouping, individual rate variation and a paused subset. A measured group average cannot predict an individual's growth or loc formation.

After 90 days the ledger shifts older production to the shaft. The cutoff, twist capture and section spread are modeling choices. A scan measures intersections in a generated pose. Optional grips constrain pairs of material points in a separate experiment. Neither a projected crossing nor an imposed grip establishes spontaneous locking.

## Legacy example cases

The earlier base rate of 0.256 mm/day comes from the mean of a [38-person study](https://doi.org/10.1046/j.1365-2133.2001.04350.x). At day 90 a representative growing fibre has produced 23.04 mm. With an assumed 60% axial projection, the guide gains 13.824 mm. A 9 mm loose starting region then reaches 22.824 mm.

One day 90 retwist gathers 75% of the loose length above a 3 mm remainder. That transfers 14.868 mm into the bundle, leaving 7.956 mm loose. The fibre produced does not change. Separation adjusts lateral spread. Neither operation marks a crossing resolved.

The projection, retwist fraction, remainder, 12% paused fraction, ±24% individual rate spread, synthetic root density and stage dimensions are scenario parameters. The model compares constant production rates. It does not infer actual follicle cycles, matting kinetics, breakage, washing or a schedule for maintenance. The series CSV separates the guide from the mean across all hairs, including paused hairs.

## Guide dynamics

- Coordinates use millimetres, seconds and world Z up. Gravity is entered in m/s². Each 90 Hz tick uses two 1/180 s substeps. The predictor adds −1000 × gravity × dt² in Z. The head transform is prescribed. Roots stay fixed to the moving scalp.
- A distance projection controls segment length. Alternating second-difference constraints preserve bend memory. In the free hanging mode the attachment influence falls with distance from the root. The solver damps relative motion between adjacent samples. It also bounds input speed and limits catch-up on slow hardware.
- A sampled signed distance field represents the full head at 1.25 mm spacing. The crop uses a finite curved shell. Neighbor searches, repeated separation, approximate friction and repeated length corrections reduce guide overlap. Thin fibres can still pass through one another. A guide clearance reading cannot rule out crossings in the detailed groom.
- A live pull uses a compliant target with velocity feedback distributed across nearby samples. A selected individual hair has a separate deformation model. No actuator geometry, force sensor, fracture law or product test is implied.

## Reproducibility

Keep the head seed, initial length draws, growth draw, care dates, section edits and solver version with any reported result. Save case stores these settings. A moving crop can settle differently after the neighboring locs and supporting head surface are removed. Static pose is a fixed construction. A live zero-gravity trial can still move through elasticity, collision response and inertia.

See [sim-engine.js](sim-engine.js), [growth.js](lab/growth.js), [follicles.js](lab/follicles.js) and [series.js](lab/series.js) for implementation. A deterministic check establishes repeatability for the tested inputs. Physical validity needs independent observations of the same roots, motions and maintenance events.
