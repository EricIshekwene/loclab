# Study "hold": does hair lock through loops, or only through loose ends?

**Status: finished for wet 4C hair on 31 December 2026, two seeds each. Loops are a second source of hold beside loose ends. The pass marks were fixed before the first full run and not changed.**

## Why

The growth engine has to know which hairs can lock. Two pictures are possible:

- **Loops.** Coils of neighbouring hairs hook into each other. Then every pair of hairs that touches can lock, from the first day.
- **Loose ends.** A hair that is held at both ends (in the skin and in the loc) cannot be wound round another one that is held at both ends, whatever moves between them. Only a hair with a loose end can: a young hair with its tip, or a fallen hair with its root end.

For hairs held at both ends, mathematics forbids lasting turns (the linking number of two closed curves only changes when one passes through the other). It does not forbid friction: loops could still jam. So it is measured.

## The patch

`side` x `side` hairs, 0.72 mm apart (190 hairs per cm²), between the scalp and the underside of a loc. It starts pulled straight, as after a retwist, and shrinks by itself into coils about 7 mm high. The curl differs from hair to hair (SD of ln 0.13) and along each hair (0.12). Of the loose hairs, half are young (5 mm up to the full length, tip loose), half have fallen (root end loose).

Smooth walls stand just behind the held ends. Without them, coils slipped round the cut end of a neighbour, which a real hair cannot do because it goes on into the skin and into the loc. That mistake looked exactly like locking (23 N instead of 0.9 mN for the same patch).

One block of rubbing: the loc comes down by 35 % of the height, moves 3 mm to and fro ten times in 5 s, and goes up again. The direction changes from block to block by the golden angle. Everything is wet (Young's modulus x 0.45, shear modulus x 0.246, friction x 1.45) unless `--water 0`.

| Number | Value | Source |
| --- | --- | --- |
| coil 4C | curvature 0.914/mm, twist 0.383/mm | one sample (02-COI-005) |
| coil "4C wide" | 0.66/mm, 0.18/mm | read again from the picture (CHECK-1) |
| friction dry | 0.18 with the scales, 0.38 against | 03-FRI, middle of clean hair |
| wet | friction x 1.45; E x 0.45; G x 0.246 | 03-FRI-031, 04-FIB |
| rubs per wash and place | about 20 | assumption from washing videos (07-LIF) |

## The tests

At 0, 30, 100 and 300 rubs a copy is dried and tested, always at 20 mm/s:

1. **Halves.** The right half moves away sideways with everything that holds it.
2. **Lift.** Every second held hair is let go at the skin, the others at the loc. Then the loc goes up. Only rubbing and windings still carry it. This is how a real loc carries load from hair to hair.
3. **Single hairs** are drawn out along their own length: held ones both ways, fallen ones upwards, young ones downwards.

`passed` lists pairs of hairs that are held at both ends and wound round each other. It must be empty at every moment: anything else is a fault of the solver or of the patch.

## Pass marks

`gain` = force after 300 rubs minus force before the first rub, mean over the first 10 mm, for halves and lift.

- **Loops do not lock** if the gain with every end held is at most 10 % of the gain with 30 % loose ends, in both tests, over at least two seeds each. The engine then makes lasting windings only from loose ends.
- **Loops are a second source** between 10 % and 50 %: the engine needs its own term for them.
- **Loops count as much** above 50 %: the plan is wrong and is rewritten.
- If loose ends give no gain either (less than twice the spread between seeds), the experiment says nothing about locking. Then the way of rubbing is changed, not the mark.

Also reported, without a mark: turns per loose hair against rubs, the order of the curls, wet against dry, little against much friction.

## Result

Four runs of `hold.mjs --curl 4C --water 1 --rubs 300 --side 8 --length 20 --reach 3 --press .35 --beat 2 --friction .18`, seeds 1 and 2, once with `--free .3` and once with `--free 0`. Pull in mN, mean over the first 10 mm:

| | rubs | halves, seed 1 | seed 2 | lift, seed 1 | seed 2 | windings per held hair | per young / fallen hair |
|---|---:|---:|---:|---:|---:|---:|---:|
| 30 % loose ends | 0 | 2.7 | 2.7 | 17.5 | 30.9 | 0.4 | 1.0 / 1.8 |
| | 30 | 8.0 | 9.1 | 24.8 | 38.0 | 0.6 | 1.7 / 2.4 |
| | 100 | 13.4 | 12.9 | 58.3 | 59.0 | 0.85 | 1.7 / 4.1 |
| | 300 | 30.8 | 41.0 | 65.4 | 84.5 | 1.05 | 2.3 / 4.7 |
| every end held | 0 | 1.3 | 1.8 | 23.1 | 30.8 | 0.03 | |
| | 30 | 1.7 | 1.8 | 25.9 | 50.3 | 0.08 | |
| | 100 | 2.8 | 2.1 | 38.6 | 52.8 | 0.13 | |
| | 300 | 9.6 | 6.3 | 38.7 | 62.2 | 0.15 | |

- **Gain with every end held against the gain with loose ends: 19 % for the halves (30 and 12 %), 46 % for the lift (33 and 59 %).** Both means lie between 10 and 50 %, so by the marks loops are a second source and the engine needs its own term for them. It has one (`loops` in `laws.js`). For the lift one of the two seeds lies above 50 %, so this mark is met narrowly.
- The runs do speak: loose ends gain 33 and 51 mN, and the two seeds differ by 10 and 6 mN.
- Hair that is held at both ends hardly winds round its neighbours (0.15 windings per hair against 1.05 beside loose ends, 2.3 round the tip of a young hair and 4.7 round the root end of a fallen one). `passed` was empty at every moment. What it gains comes from coils that hook and jam, not from turns.
- What it means for the engine: with loose ends the patch has 0.124 holds per mm of hair after 300 rubs (two for each winding). If loops add X, X / (0.124 + X) is the share above, so X = 0.030 (halves) or 0.107 per mm (lift). Of the 0.237 touching places per mm that can hold at this packing (`windShare` / hair width x 0.022) that is **0.13 (halves) or 0.45 (lift)**. The dated heads want 0.067 to 0.13. The value stands at 0.1.
- Eleven of the 120 pieces of ten rubs had to be tried a second time with steps a quarter as long (`retries`: 2, 2, 2 and 5 in the four runs). Nothing was left out.

Still to do: dry hair, small movements, other curls, more friction and less (13 kinds of patch in all).

## What it cannot say

The patch is 6 mm wide and lives for 300 rubs, not for years. Hair does not grow in it, does not break and carries no sebum or lint. All numbers are for these inputs; none of them is a measured property of a person's hair, and none says what a scalp can bear.
