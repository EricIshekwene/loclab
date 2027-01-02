# Work of others in LocLab

Everything listed here stays under its own license. The rest of LocLab is under the [Apache License 2.0](LICENSE).

## In this repository

| What | Where | License |
| --- | --- | --- |
| [African Man Head](https://mint.gg/free-3d-models/african-man-head) by Mint, made with its model generator | `mint.glb`, and everything worked out from its shape or its pictures: `sim-engine.js`, and in `lab/` `data.js`, `skin.cjs`, `skin-correction.js`, `fuzz.js`, `previous-engine.cjs`, `head/color.webp`, `head/normal.webp`, `scalp/head-radii.js`, `shape/template-data.js`. A few other files hold single measurements of it | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| Components from [shadcn/ui](https://ui.shadcn.com/), changed | `src/components/ui/` | MIT, [text below](#shadcnui) |
| Means, spreads and correlations of head sizes from [ANSUR II](https://apps.dtic.mil/sti/pdfs/ADA611869.pdf), a survey of US Army personnel (NATICK/TR-15/007). No values of single people | `lab/shape/population-data.js` | Approved for public release, distribution unlimited |
| MurmurHash3 by Austin Appleby, in JavaScript and C | `lab/hair/random.js`, `lab/hair/checksum.js`, `lab/hair/days.c`, `lab/shape/population.js`, its last step in `lab/section-key.js` | Public domain |
| Other short published formulas for mixing numbers: PCG 3D (Jarzynski and Olano, [Hash Functions for GPU Rendering](https://jcgt.org/published/0009/03/02/), 2020), FNV-1a (Fowler, Noll and Vo), mulberry32 | `lab/scalp/shader-chunks.js`, `lab/scalp/evidence.js`, `lab/scalp/ledger.js`. mulberry32 is in several files, such as `sim-engine.js` and `lab/design.js` | A few lines each, written from the published formulas |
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

## shadcn/ui

MIT License

Copyright (c) 2023 shadcn

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
