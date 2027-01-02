# Work of others in LocLab

Everything listed here stays under its own license, whatever license the rest of LocLab has.

## In this repository

| What | Where | License |
| --- | --- | --- |
| [African Man Head](https://mint.gg/free-3d-models/african-man-head) by Mint, made with its model generator | `mint.glb`. Scaled, and turned into data in `lab/data.js`, `lab/skin.cjs` and `lab/fuzz.js` | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| Components from [shadcn/ui](https://ui.shadcn.com/), changed | `src/components/ui/` | MIT |
| MurmurHash3 by Austin Appleby, in JavaScript and C | `lab/hair/random.js`, `lab/hair/checksum.js`, `lab/hair/days.c`, `lab/shape/population.js` | Public domain |
| Everything that is built into the two offline files | `LocLab.html`, `TwoLocs.html` | See the next part |

The pictures and films in `media/` were made with LocLab and with Blender.

## In the built app

The build collects the full license texts of all packages whose code or fonts end up in the app. In the app, open the menu, choose **What the model can and can’t tell you** and follow the link at its end, or read them at [/licences.txt](https://loclab-iota.vercel.app/licences.txt). The offline files carry the same texts inside.

| Package | License |
| --- | --- |
| React, three.js, Base UI, Radix UI, Tailwind CSS, tw-animate-css, cmdk, sonner and their small helpers | MIT |
| class-variance-authority | Apache 2.0 |
| Lucide icons | ISC, some icons MIT |
| tslib | 0BSD |
| [Figtree](https://github.com/erikdkennedy/figtree), the typeface | SIL Open Font License 1.1 |

## Only for building and testing

`npm ci` also installs tools that are not part of the app, such as Vite, TypeScript, Playwright, axe-core and Lightning CSS. Each carries its own license in `node_modules/`.

## Studies and pages

LocLab uses facts and equations from published studies and from people who work with locs. They are named in the app, in the code and in [NATURAL-LOCKING.md](NATURAL-LOCKING.md), [CYCLES.md](CYCLES.md) and [DYNAMICS.md](DYNAMICS.md). Apart from short quotes, their texts and pictures are not in this repository.
