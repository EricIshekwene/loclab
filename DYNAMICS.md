# How the model moves and grows

## Two clocks

The motion solver advances in seconds. Growth integrates production in whole days. Changing the calendar preserves the seed and care dates. Moving forward can also carry the selected pair’s material paths between dates. Playing the motion solver leaves the calendar unchanged.

A section tracks a representative guide, anchored hairs and outer winding curves. The guide carries the bundle and controls its centerline. Each root hair has a stable ID, a modelled growing or paused state and a length budget. The exposed segment can be selected. Inside a shaft, the winding curves represent the visible surface. The solver does not resolve every internal fibre moving against its neighbors.

## Current preset

The default nominal rate is 0.339 mm/day, an example from [Loussouarn et al., 2016](https://doi.org/10.1684/ejd.2015.2726). Holding that rate constant for 90 days gives 30.51 mm of contour. Current presets instead integrate each follicle’s rate history. A coiled hair can gain much less visible height. The default simulation uses 194 hairs per cm², synthetic grouping, individual rate variation and a paused subset. A measured group average cannot predict an individual's growth or loc formation.

The [cycle model](CYCLES.md) separates active and detached contour. New contour enters at the pore. For a surviving original fibre the target is its measured day-zero contour plus attached new growth. A replacement starts at zero. The [natural locking calculation](NATURAL-LOCKING.md) estimates how much active contour has joined a bundle and how much already gathered contour survives shedding. A retwist acts on the remainder above the 3 mm starting allowance. The original shaft remains a support even as pores renew.

Activity across a part is evaluated at three scales. The contact field preserves tuft encounters, the two-section solver checks individual hair contacts, and guide constraints transmit motion along eligible joined regions. The parameters for these three mechanisms have no empirical calibration to one another. The probe X01 remains an independent, unresolved demonstration.

## Moving between dates

The guide and fibre builder creates a target pose for the requested date. It follows each tuft’s seeded pitch, physical distance from the pore, lateral reach and maintenance history. A portion of the bend follows the hanging guide as contour increases. Bend length is a geometric parameter in millimetres, independent of the material ledger.

In the current preset, advance from a still **Hair** or **Roots** pose with all hairs regrouped. [The continuation solver](lab/transport.js) follows both selected sections in the head or the independent crop. It measures arclength on each previous path. Subtracting the production increment from a new arclength locates surviving material, including across changes of sample count. Newly emerged material and replacements have no inherited motion. The predictor blends previous positions toward the generated pose, attenuating abrupt shape changes. The endpoint constraints remain fixed at the new target.

The solver checks tapered segment contacts across the part. With natural locking it iterates until no contacts remain, peak estimated overlap falls to 0.0001 mm, the sum of squared overlaps improves by less than 0.5% on two successive passes or 256 passes run. The tolerance and limit are numerical choices. For older cases without natural locking it preserves the two-pass limit. The solver stores the exit reason and overlap measurements. A conservative neighbour list inflates each radius by 0.05501 mm for candidate lookup. Rebuilds occur if either endpoint has moved by more than 0.055 mm. Each candidate uses the original radii in the contact test. A separate uninflated scan verifies the final pair count, edge count and peak witness depth. Even a tolerance exit leaves the part unresolved.

Tangential correction is bounded by 0.28 times the normal correction. The 9-day relaxation time, displacement damping and friction factor are illustrative. The solver restores each fibre’s total length after projection. It checks the radial scalp at mobile samples within the modeled scalp area. Residual overlaps, sharp local bends, surface intrusion and passage through other hairs are possible. The test **Press two roots together** in the card Tests separately solves within-section, self and cross-section contacts in short physical time steps.

There is one continuation step per forward date applied, with no collision sampling inside skipped intervals. A jump from 0 to 180 days and a sequence of daily steps have the same production for the same settings. Geometry can differ. Other head sections use the generated target. Going back, changing growth settings or advancing from Guides, a live pose or individually released hairs rebuilds the target without that step. **Save case** includes the continued paths in Float32 millimetres, alongside the guide pose. The worker checks endpoints and contour on replay. The Blender case exporter reads these paths on the corresponding rest pose. The test **Hairs that touch over time** saves the contact history in a file of its own. Contact sites can become separated or shed without becoming a completed part.

## Legacy example cases

The earlier base rate of 0.256 mm/day comes from the mean of a [38-person study](https://doi.org/10.1046/j.1365-2133.2001.04350.x). At day 90 a representative growing fibre has produced 23.04 mm. With an assumed 60% axial projection, the guide gains 13.824 mm. A 9 mm loose starting region then reaches 22.824 mm.

One day 90 retwist gathers 75% of the loose length above a 3 mm remainder. That transfers 14.868 mm into the bundle, leaving 7.956 mm loose. The fibre produced does not change. Separation adjusts lateral spread. Neither operation marks a crossing resolved.

The projection, retwist fraction, remainder, 12% paused fraction, ±24% individual rate spread, synthetic root density and stage dimensions are scenario parameters. Earlier cases compare constant production rates and retain fixed pause draws. Existing saved poses made after day 90 with the former rule can have incompatible lengths. Recreate those from their settings. The current model has no measured matting kinetics, breakage, washing or schedule for maintenance. The series CSV separates the guide from the mean across all hairs, including paused hairs.

## Guide dynamics

- Coordinates use millimetres, seconds and world Z up. Gravity is entered in m/s². Each 90 Hz tick uses two 1/180 s substeps. The predictor adds −1000 × gravity × dt² in Z. The head transform is prescribed. Roots stay fixed to the moving scalp.
- A distance projection controls segment length. Alternating second-difference constraints preserve bend memory. In the free hanging mode the attachment influence falls with distance from the root. The solver damps relative motion between adjacent samples. It also bounds input speed and limits catch-up on slow hardware.
- A sampled signed distance field represents the full head at 1.25 mm spacing. The crop uses a finite curved shell. Neighbor searches, repeated separation, approximate friction and repeated length corrections reduce guide overlap. Thin fibres can still pass through one another. A guide clearance reading cannot rule out crossings in the detailed groom.
- A live pull uses a compliant target with velocity feedback distributed across nearby samples. A selected individual hair has a separate deformation model. No actuator geometry, force sensor, fracture law or product test is implied.

## Reproducibility

Keep the head seed, initial length draws, growth draw, care dates, section edits and solver version with any reported result. Save case stores these settings. A moving crop can settle differently after the neighboring locs and supporting head surface are removed. Static pose is a fixed construction. A live zero-gravity trial can still move through elasticity, collision response and inertia.

See [sim-engine.js](sim-engine.js), [growth.js](lab/growth.js), [follicles.js](lab/follicles.js) and [series.js](lab/series.js) for implementation. A deterministic check establishes repeatability for the tested inputs. Physical validity needs independent observations of the same roots, motions and maintenance events.
