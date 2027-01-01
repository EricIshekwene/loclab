# From a saved case to Blender

Use the repository root on Linux with Node.js 24 and Python 3.11. The head and example cases are included. Prepare a separate Python environment.

```sh
npm ci
python3.11 -m venv .venv
.venv/bin/python -m pip install bpy==4.5.9 'numpy<2'
.venv/bin/python render_case.py examples/crown-730.json --name Crown730 --size 1220 --samples 12 --blend
```

Open `checks/case-Crown730.blend` with Blender 4.5 LTS or inspect `checks/case-Crown730.png`. The example represents the two crown sections after 730 days with neither separation nor a retwist. To render another pose, replace the JSON path with a file of your own: in LocLab open the menu and choose **Save this case**. Choose a different name to retain previous results. Add `--roots-only` to isolate the roots and crossing.

The exporter reads the saved guides, head transform and camera. Node regenerates the detailed root and winding paths and their radii. Blender converts millimetres to metres and creates editable curve data. Tip detail, halo, shaders, light and shadows can differ from the browser. The resulting scene is a static snapshot. Return to the browser to change growth or run motion, then export another case.

In a two-section natural-locking export the **Compacted** objects show short intervals of fibre emerging from the compressed shaft surface. The surface follows the actual deformed rings and both ends of each interval are embedded. Their coverage, curl and radii are illustrative. They are excluded from follicle counts, growth, load transfer and contact measurements. Use **Gather** to inspect a tracked hair and **Winding** for the surface curves imported from the browser. The roots-only export excludes this extra shaft layer.

For current cases, the exporter recomputes the follicle history, checks the guide ledger and reads any saved continuation paths at the matching rest pose. Each imported root curve carries its original zero-based serial and, with cycles enabled, its zero-based generation. Look up hair H0001 using serial 0. A newly shed pore with zero length is counted under `empty_pores` and has no curve until its replacement grows. The file size limit is 256 MiB. The Blender scene preserves the selected pose. It does not solve further growth.

[Natural locking](NATURAL-LOCKING.md) adds a retained-portion ledger and shared guide constraints. Use the same source revision that saved the case. The exporter reconstructs the seeded growth and association model, checks the saved link identities and station summaries and imports the resting or hand-posed geometry. The live browser dynamics are not baked into a static Blender export.

## Original head and crop fixtures

Run these commands in order for the editable baseline fixtures. They use the 0.155 asset scale and the same two crown IDs. Existing generated files with the same names will be replaced.

```sh
.venv/bin/python smoke.py
.venv/bin/python build.py
```

Inspect `ref0.jpg` and `Base-Only.blend` for the bare head. Open `LocLab-Head.blend` or `LocLab-Patch.blend` for the baseline fixtures. Their embedded LocLab.py text can be run manually in Blender's Text Editor to enable rebuild controls. Rebuilding replaces generated collections. Save a copy before editing them.

The baseline fixtures use the earlier Blender groom. For the browser's detailed day-specific growth use the case exporter above. The root pins, exposed fibres and free ends remain study geometry. A rendered part alone gives no proof that every crossing has been removed.
