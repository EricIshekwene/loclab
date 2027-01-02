# Contributing to LocLab

Thank you for looking in. LocLab simulates locs on tightly coiled hair, so help is welcome from people who write code, who study hair, and who wear or care for locs.

## Ways to help without writing code

- **Say where it looks or moves wrong.** Open an [issue](https://github.com/EricIshekwene/loclab/issues), say what real locs do instead, and how you know: from your own locs, from work in a salon, or from a study. Attach the file from **Save this case** in the menu. It brings back the same head.
- **Point to a measurement.** Many numbers in LocLab are estimates because nobody has published a better one. They carry the mark "est." in the app. A study that measured one is worth a lot, above all on locs or on 4C hair.
- **Report a fault.** Name the browser and the device, what you did, and what you expected. Look at the [known faults](README.md#known-faults) first.

Issues and everything attached to them are public. Don't post pictures of other people without their permission, and leave out anything about somebody's health.

## Set up

You need [Node.js](https://nodejs.org/) 24 or newer. A full copy of the repository with its history is about 100 MB to download, and `--depth 1` leaves the history out.

```sh
git clone --depth 1 https://github.com/EricIshekwene/loclab.git
cd loclab
npm ci
npm run dev        # http://localhost:5173
```

| Where | What is there |
| --- | --- |
| [lab/](lab) | The simulator in plain JavaScript and C. It knows nothing of the page. |
| [lab/hair/](lab/hair) | Locs made of their own hairs: growth, care, tangles, laws and their sources |
| [lab/scalp/](lab/scalp) | Skin, roots, pulls and cuts |
| [src/sim/](src/sim), [src/viewer/](src/viewer) | Workers that run the simulator, and the drawing |
| [src/panels/](src/panels), [src/components/](src/components) | Cards, menus and controls |
| [e2e/](e2e) | Tests in a real browser |

Three files are made from C and are included, so you only need a compiler if you change the C source:

| Made file | From | Command | Needs |
| --- | --- | --- | --- |
| `lab/field/field.wasm` | `lab/field/field.c` | `python3 lab/field/compile.py` | `python3 -m pip install ziglang==0.13.0` |
| `lab/hair/days.js` | `lab/hair/days.c` | `node lab/hair/build.mjs` | clang 18 with wasm-ld |
| `lab/hair/strands/strands.wasm` | `lab/hair/strands/strands.c` | `node lab/hair/strands/build.mjs` | clang 18 with wasm-ld |

`LocLab.html` and `TwoLocs.html` are built files too. Leave them out of a pull request. They are made anew for a release.

## Test

```sh
npm run typecheck
npm test                              # about 15 minutes
npx playwright install chromium       # once. On Linux add --with-deps if the browser doesn't start
npm run build                         # the browser tests run on the built app
npm run e2e                           # every control, more than an hour on 4 cores
```

While you work, run only what your change touches, for example `node --test lab/hair/care.test.mjs` or `npm run e2e -- e2e/care.spec.mjs`. `npm run typecheck` doesn't read the files in `lab/`, so a wrong name there shows only when a test runs it.

## Pull requests

- Keep one change to one pull request, and open an issue first if it is large.
- Say what was wrong, what is different now, and which tests you ran. Add pictures from before and after when the look changes.
- Add a test for what you fixed or built.
- What you send is released under the [Apache License 2.0](LICENSE), like the rest of LocLab. Only send what you may give away under it.
- Saved cases must still open. If a change makes an old case look different, say so.

## Numbers and claims

People may one day rely on what is learned here, so LocLab is strict about what it claims.

- Every number names where it comes from and what kind of number it is: measured, reported by people who work with locs, worked out, or assumed. An assumption is fine. An assumption that looks like a measurement is not.
- Say on whom or what a value was measured. Most hair studies used straight hair, and a value for straight hair is not a value for 4C hair.
- Never add a limit for what is safe or harmful to a person unless a study measured it, and never present a result of the simulator as proof that something is safe.
- Codes in comments such as `03-FRI-091` are numbers from the project's working notes, which are not in this repository. The same goes for a few files that comments name, such as `INTERFACE.md` or a folder `docs/`. New code should name the study itself, with a link or DOI.

## Work of others

Only bring in code, pictures, models, fonts or data that you made yourself or whose license allows it, and add them to [THIRD-PARTY.md](THIRD-PARTY.md). Link to papers, photos and videos instead of copying them.

## Each other

Be kind and talk about the work, not the person. Hair is personal, and for many people locs are more than a style. Insults, harassment and mockery of anybody's hair are not welcome and will be removed.
