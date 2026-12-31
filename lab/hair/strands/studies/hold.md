# Study "hold": does hair lock through loops, or only through loose ends?

**Status: pass marks fixed on 31 December 2026, before the first full run. No result yet.**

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

## What it cannot say

The patch is 6 mm wide and lives for 300 rubs, not for years. Hair does not grow in it, does not break and carries no sebum or lint. All numbers are for these inputs; none of them is a measured property of a person's hair, and none says what a scalp can bear.
