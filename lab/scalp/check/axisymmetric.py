"""Second solver for the skin sheet: the same laws as lab/scalp/skin.js, solved ring by ring round one axis.

What this file does
  It pulls and presses a flat, endless scalp straight up and down: by a patch as wide as the roots of one loc, by one
  hair, by a glued 5 mm plate, by flat tips and by suction in a 6 mm opening. It shares no code with skin.js, so the
  two can be compared. The numbers go to ../fixtures/reference-axisymmetric.json, where skin.test.mjs reads them.

  EVERY NUMBER IT PRINTS IS A MODEL RESULT, NOT A MEASUREMENT. Nothing here says anything about people being hurt or not.

Units: mm, N, MPa (= N/mm2). 1 kPa = 1e-3 MPa.
Axes: R = distance from the axis at rest. Unknowns at each ring: r = movement outwards, w = height above rest.

Laws (PLAN.md L1 to L5, the same as skinLaws in skin.js)
  sheet    W = A/(2B) (exp(B (I - 3)) - 1), I = l1^2 + l2^2 + 1/(l1 l2)^2, stretches counted from the slack skin, l0 at rest
  shear    S / 2 (dw/dR)^2
  bed      p = kn w (1 + c3 (w/h)^2) when lifted; kn w - kc max(0, -w/h - 0.1)^1.5 when pressed; q = ks r (1 + c3 (r/h)^2) sideways
  Everything at once: no easing, no sliding of the scalp on the skull, no wrinkles (none form in these cases).

Run
  python axisymmetric.py            prints all cases and the change with rings half as wide
  python axisymmetric.py write      also writes the fixture
"""
import json
import os
import sys

import numpy as np
from scipy.linalg import solve_banded

PI = np.pi
# The skin of the crown with the default settings of evidence.js: tension, lock, stretch at rest, shear, bed, lift lock,
# side spring, press spring, thickness. Units: N/mm, -, -, N/mm, N/mm3, -, N/mm3, N/mm2, mm.
SKIN = dict(A=0.0166, B=13.9, l0=1.05, S=0.003, kn=1.5e-3, c3=4.0, ks=8e-4, kc=2.5, h=5.76)
PULLS = [0.1, 0.3, 1.0, 3.0, 6.3, 14.8, 30.0, 50.0]    # pulls on the roots of one loc [N]
HAIRS = [0.006, 0.02, 0.05, 0.1, 0.22, 0.5]           # pulls on one hair [N]
WIDTH = 1.3                                            # the pull of one hair spreads as a bell curve of this SD [mm]; half of `choices.spread` in site.js


class Sheet:
    """A flat scalp cut into rings, fine at the axis and at chosen distances, held at its outer edge.

    Inputs of the maker: p = table like SKIN; far = where the skin is held [mm]; marks = distances that must be a ring [mm];
    first = width of the innermost rings [mm]; fine = 2 halves every ring.
    """

    def __init__(self, p, far=75.0, marks=(), first=0.1, fine=1):
        self.p = p
        R, d = [0.0], first
        while R[-1] < far:
            R += [R[-1] + d * (i + 1) for i in range(6)]
            d = min(1.5, 1.25 * d)
        R = np.array(R) * far / R[-1]
        for m in marks: R[1 + np.argmin(np.abs(R[1:-1] - m))] = m
        R = np.unique(R)
        for _ in range(fine - 1): R = np.unique(np.concatenate([R, 0.5 * (R[1:] + R[:-1])]))
        self.R, self.n, self.dR, self.Rm = R, len(R) - 1, np.diff(R), 0.5 * (R[1:] + R[:-1])
        ring = 0.5 * (R[1:] ** 2 - R[:-1] ** 2)
        self.inner = np.concatenate([[0.0], ring / 2])                                  # the part of each ring that lies inside its own line, over 2 pi [mm2]
        self.area = self.inner + np.concatenate([ring / 2, [0.0]])                      # all of it

    def forces(self, r, w):
        """Force that the skin puts up at every ring, over 2 pi. Inputs: r, w [mm]. Returns outwards, upwards [N]."""
        p, R, Rm, dR = self.p, self.R, self.Rm, self.dR
        rp, wp, rm = np.diff(r) / dR, np.diff(w) / dR, 0.5 * (r[1:] + r[:-1])
        l1, l2 = p['l0'] * np.sqrt((1 + rp) ** 2 + wp ** 2), np.maximum(p['l0'] * (1 + rm / Rm), 0.05)
        g = p['A'] / 2 * np.exp(np.minimum(p['B'] * (l1 ** 2 + l2 ** 2 + 1 / (l1 * l2) ** 2 - 3), 40))
        t1, t2 = g * (2 * l1 - 2 / (l1 ** 3 * l2 ** 2)), g * (2 * l2 - 2 / (l2 ** 3 * l1 ** 2))
        l = p['l0']; t0 = p['A'] / 2 * np.exp(p['B'] * (2 * l * l + l ** -4 - 3)) * (2 * l - 2 / l ** 5)      # tension at rest, balanced by a constant force
        up, down = np.maximum(w, 0), np.maximum(-w / p['h'] - 0.1, 0)
        out = self.area * p['ks'] * r * (1 + p['c3'] * (r / p['h']) ** 2)
        high = self.area * (p['kn'] * w * (1 + p['c3'] * (up / p['h']) ** 2) - p['kc'] * down ** 1.5)
        a = Rm * (t1 * l * l * (1 + rp) / l1 - t0 * l); out[1:] += a; out[:-1] -= a
        b = Rm * (t1 * l * l / l1 + p['S']) * wp; high[1:] += b; high[:-1] -= b
        c = dR * (t2 - t0) * l * 0.5; out[1:] += c; out[:-1] += c
        return out, high

    def solve(self, load=None, plate=None, ring=None, start=None):
        """Finds the shape in balance by Newton steps.

        Inputs: load = upward push at every ring over 2 pi [N]; plate = (radius, height) of a glued disc [mm]; ring = (inner, outer)
        edge of a foot that keeps the skin at its rest height [mm]; start = shape to begin with. Returns [r, w] per ring [mm].
        """
        n = self.n; load = np.zeros(n + 1) if load is None else load
        fixed = np.zeros((n + 1, 2), bool); fixed[0, 0] = fixed[n] = True
        x = np.zeros((n + 1, 2)) if start is None else start.copy()
        if plate: on = self.R <= plate[0] + 1e-9; fixed[on] = True; x[on] = [0, plate[1]]
        if ring: on = (self.R >= ring[0] - 1e-9) & (self.R <= ring[1] + 1e-9); fixed[on, 1] = True; x[on, 1] = 0
        hold = fixed.ravel()

        def left(x):
            """Force that is still missing at every free unknown [N / 2 pi]."""
            out, high = self.forces(x[:, 0], x[:, 1]); f = np.stack([out, high - load], 1).ravel(); f[hold] = 0
            return f
        f = left(x)
        for _ in range(300):
            if np.abs(f).max() < 1e-10: break
            band, e = np.zeros((7, 2 * n + 2)), 1e-6
            for c in range(3):                                  # rings three apart do not feel each other: 6 trial moves give every slope
                for k in range(2):
                    d = np.zeros((n + 1, 2)); d[c::3, k] = e; J = (left(x + d) - left(x - d)) / (2 * e)
                    for off in (-1, 0, 1):
                        col = np.arange(c, n + 1, 3); row = col + off; ok = (row >= 0) & (row <= n)
                        for m in range(2):
                            i, j = 2 * row[ok] + m, 2 * col[ok] + k; band[3 + i - j, j] = J[i]
            band[:, hold] = 0; band[3, hold] = 1
            d = solve_banded((3, 3), band, -f).reshape(n + 1, 2)
            step, size = min(1.0, 0.5 / max(np.abs(d).max(), 1e-12)), np.linalg.norm(f)
            for _ in range(14):
                g = left(x + step * d)
                if np.linalg.norm(g) < size * (1 - 1e-4 * step) or np.linalg.norm(g) < 1e-10: break
                step *= 0.5
            x, f = x + step * d, g
        if np.abs(f).max() > 1e-8: raise RuntimeError('no balance: %.1e N left' % np.abs(f).max())
        self.high = self.forces(x[:, 0], x[:, 1])[1]
        return x

    def climb(self, share, pulls):
        """Shapes at growing pulls. Inputs: share = spread of the pull, any scale [mm2]; pulls [N]. Yields (pull, [r, w])."""
        share = share / (2 * PI * share.sum()); x, last = None, 0.0
        for F in pulls:
            for u in np.linspace(last, F, 7)[1:]: x = self.solve(share * u, start=x)
            last = F
            yield F, x


def loc(p, fine=1, radius=10.7):
    """All roots of one loc pulled up evenly. Returns lift at the middle, mean, edge, 15 and 20 mm out per pull [mm]."""
    s = Sheet(p, marks=(radius,), first=0.4, fine=fine); share = np.where(s.R < radius - 1e-9, s.area, s.inner * (s.R <= radius + 1e-9)); out = []
    for F, x in s.climb(share, PULLS):
        at = lambda r: round(float(np.interp(r, s.R, x[:, 1])), 4)
        out.append(dict(F=F, centre=at(0), mean=round(float(share @ x[:, 1] / share.sum()), 4), edge=at(radius), at15=at(15), at20=at(20)))
    return out


def hair(p, fine=1):
    """One hair pulled up, its pull spread as a bell curve of SD WIDTH. Returns lift 0, 1, 2, 3 and 5 mm from it per pull [mm]."""
    s = Sheet(p, fine=fine)
    return [[F] + [round(float(np.interp(r, s.R, x[:, 1])), 4) for r in (0, 1, 2, 3, 5)] for F, x in s.climb(s.area * np.exp(-s.R ** 2 / (2 * WIDTH ** 2)), HAIRS)]


def glued(p, radius, heights, fine=1):
    """A flat round tip glued to the skin. Inputs: radius [mm], heights [mm], negative = pressed in. Returns [height, force] [mm, N]."""
    s, x, out = Sheet(p, far=60.0, marks=(radius,), fine=fine), None, []
    for d in heights:
        x = s.solve(plate=(radius, d), start=x)
        out.append([abs(d), round(abs(2 * PI * float(s.high[s.R <= radius + 1e-9].sum())), 6)])
    return out


def plate_lift(p, force=0.0245, radius=2.52, fine=1):
    """Lift of a glued 5 mm plate at the pull of Dikstein 1984 (02-P01), at once [mm]."""
    heights = np.linspace(0.02, 1.0, 50)
    return float(np.interp(force, [f for _, f in glued(p, radius, heights, fine)], heights))


def suction(p, pressures=(3.28e-3, 40e-3), opening=3.0, foot=5.0, fine=1):
    """Dome in a round opening under suction, at once, the foot round it flat and without friction (02-P03, 02-P05).

    Inputs: pressures [MPa], opening and foot = inner and outer radius of the foot [mm]. Returns heights [mm].
    """
    s, x, out, last = Sheet(p, far=60.0, marks=(opening, foot), fine=fine), None, [], 0.0
    inside = s.area * (s.R < opening + 1e-9)
    for q in pressures:
        for u in np.linspace(last, q, 7)[1:]: x = s.solve(inside * u, ring=(opening, foot), start=x)
        last = q; out.append(round(float(x[0, 1]), 4))
    return out


def everything(p, fine=1):
    """All cases for the fixture, as a table of names and numbers."""
    return dict(patch=loc(p, fine), hair=hair(p, fine), spot=glued(p, 2.5, (.05, .1, .2, .3, .5, .8), fine),
                tip3=glued(p, 1.5, (-.25, -.5, -1, -1.5, -2), fine), tip10=glued(p, 5, (-.25, -.5, -1, -1.5, -2), fine),
                tip16=glued(p, 8, (-.25, -.5, -1, -1.5, -2), fine), plate=round(plate_lift(p, fine=fine), 4), suction=suction(p, fine=fine))


def flat(x):
    """All numbers of a nested table in one list. Bookkeeping."""
    if isinstance(x, dict): x = list(x.values())
    return [z for y in x for z in flat(y)] if isinstance(x, (list, tuple)) else [float(x)]


if __name__ == '__main__':
    coarse, fine = everything(SKIN), everything(SKIN, 2)
    for k, v in fine.items(): print(k, v)
    pairs = [(a, b) for a, b in zip(flat(coarse), flat(fine)) if abs(b) > 0.02]
    print('largest change with rings half as wide: %.2f %%' % max(100 * abs(a / b - 1) for a, b in pairs))
    if 'write' in sys.argv:
        path = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'fixtures', 'reference-axisymmetric.json')
        note = 'Made by check/axisymmetric.py. Flat endless sheet, everything at once, no slide of the scalp. patch: lifts per pull; hair: [pull, lift 0, 1, 2, 3, 5 mm away]; spot and tips: [height or dent, force]; plate at 0.0245 N; suction at 3.28 and 40 kPa.'
        with open(path, 'w') as f: json.dump(dict(parameters=dict(SKIN, width=WIDTH), units='mm, N', note=note, cases=fine), f, indent=1); f.write('\n')
        print('written', os.path.normpath(path))
