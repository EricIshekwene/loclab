"""Second opinion on the scalp model: large-movement finite elements through the real layers.

What this file does
  It computes how a layered human scalp moves when it is pulled straight up: by a 5 mm glued spot, by suction in a
  6 mm opening, and by the roots of one loc (a disc of 10.7 mm radius). It was written without looking at the skin code
  of the simulator, so that the two can be compared.

  EVERY NUMBER IT PRINTS IS A MODEL RESULT, NOT A MEASUREMENT. Nothing here says anything about people being hurt or not.

Units: mm, N, MPa (= N/mm2). 1 kPa = 1e-3 MPa. Angles in radians.
Axes: r = distance from the pull axis, z = height above the skull, both in mm. Everything is the same all the way round.

Method in five lines
  1. Nine-node elements in the (r, z) plane, turned round the axis; positions of the un-pulled scalp as reference.
  2. Volume change is averaged inside each element (three unknowns per element: mean and two slopes). This is the mixed
     displacement-pressure-volume method of Simo, Taylor and Pister (1985). It stops nearly incompressible layers from
     locking up numerically.
  3. Tissue = soft matrix + slack fibres that only work when they are stretched. Forces come from a stored energy, so
     the model can store energy but never create it.
  4. Newton's method with the exact tangent, load steps, and a step-length search on the energy.
  5. The code is first tested on problems with exact answers (file 10 of the research notes).

Run
  python layered_fe.py bench      exact solutions, prints the errors
  python layered_fe.py calib      small published lift tests
  python layered_fe.py predict    loc-sized pull, sensitivity runs and mesh checks
  python layered_fe.py all        everything, and writes layered-results.json next to this file (about 14 minutes, 3 cores)
  python layered_fe.py extra      snap test, comparison with file 10, pull at the surface; adds them to the result file
  python layered_fe.py plot layered-results.json picture.png
"""
import json
import os
import sys
import time

import numpy as np
import scipy.sparse as sp
import scipy.sparse.linalg as spla

KPA = 1e-3   # one kilopascal in MPa
PI = np.pi


# ----------------------------------------------------------------------------------------------------------------------
# 1. Tissue laws
# ----------------------------------------------------------------------------------------------------------------------
def bulk_modulus(shear, poisson):
    """Resistance to volume change that belongs to a shear modulus and a Poisson ratio.

    Inputs: shear [MPa], poisson [-]. Returns the bulk modulus [MPa].
    Equation: K = 2 G (1 + nu) / (3 (1 - 2 nu)).
    Source: standard linear elasticity. Limits: poisson < 0.5; for anisotropic layers it is only a way to name K.
    """
    return 2 * shear * (1 + poisson) / (3 * (1 - 2 * poisson))


def fibre_law(e, k1, k2, dmax, two_sided):
    """Force law of one bundle of collagen: slack, then soft, then locking, then straight.

    Inputs: e = Green strain of the bundle (stretch^2 - 1)/2 [-]; k1 = first stiffness [MPa]; k2 = locking number [-];
      dmax = largest tangent stiffness, that of straightened collagen [MPa]; two_sided = also works when pressed.
    Returns energy [MPa], stress S [MPa], tangent dS/de [MPa].
    Equation: S = k1 e exp(k2 e^2) for e > 0, zero for e < 0; once dS/de reaches dmax the law goes on as a straight line.
    Source: exponential form of Holzapfel and co-workers, used here as an assumption; dmax from tension tests near failure.
    Limits: no memory, no rate, no failure. A bundle never pushes unless two_sided is set (used for hair shafts only).
    """
    ep = e if two_sided else np.maximum(e, 0.0)
    if k2 <= 0:
        s = k1 * ep
        d = np.full_like(ep, k1) if two_sided else np.where(e > 0, k1, 0.0)
        return 0.5 * k1 * ep * ep, s, d
    # strain at which the tangent k1 (1 + 2x) exp(x), x = k2 e^2, reaches dmax
    x = 1.0
    if dmax > k1:
        for _ in range(60):
            g = np.log1p(2 * x) + x - np.log(dmax / k1)
            x = max(x - g / (2 / (1 + 2 * x) + 1), 1e-9)
    else:
        x = 1e-9
    ec = np.sqrt(x / k2)
    en = np.minimum(np.abs(ep), ec)
    ex = np.exp(k2 * en * en)
    w = k1 / (2 * k2) * (ex - 1)
    s = k1 * en * ex
    d = k1 * (1 + 2 * k2 * en * en) * ex
    over = np.abs(ep) - ec
    past = over > 0
    w = np.where(past, w + s * over + 0.5 * dmax * over * over, w)
    s = np.where(past, s + dmax * over, s)
    d = np.where(past, dmax, d)
    if not two_sided:
        d = np.where(e > 0, d, 0.0)
    return w, np.sign(ep) * s, d


def plane_network(k1, k2=0.0, dmax=1e9, prestretch=1.0, n=6):
    """Collagen that lies in the plane of a layer, equally in all directions.

    Inputs: k1 [MPa], k2 [-], dmax [MPa] as in fibre_law; prestretch = natural stretch at rest [-]; n = directions used.
    Returns a list of bundles. Equation: energy = mean over the angle of the bundle energies.
    With k2 = 0 the sheet has a small-strain modulus in its plane of k1/3 and a contraction ratio of 1/3.
    Source: angular integration of fibres, standard. Limits: real scalp has tension lines (directions differ), left out.
    """
    a = (np.arange(n) + 0.5) * PI / (2 * n)
    return [dict(w=1 / n, am=np.cos(t), an=0.0, at=np.sin(t), k1=k1, k2=k2, dmax=dmax, pre=prestretch, two=False) for t in a]


def septa(k1, k2, dmax, prestretch=1.0, tilt=PI / 4, straight_share=1 / 3):
    """Fibrous walls that tie the skin to the galea through the fat.

    Inputs: k1 [MPa], k2 [-], dmax [MPa]; prestretch [-]; tilt = angle of the oblique walls from the normal [rad];
      straight_share = share that runs straight up [-].
    Returns a list of bundles. Source: septa exist and tie the layers (file 01, L103, L104, L106); their stiffness and
    angles were never measured on scalp, so all numbers are assumptions.
    """
    out = [dict(w=straight_share, am=0.0, an=1.0, at=0.0, k1=k1, k2=k2, dmax=dmax, pre=prestretch, two=False)]
    for p in (np.arange(4) + 0.5) * PI / 4:
        out.append(dict(w=(1 - straight_share) / 4, am=np.sin(tilt) * np.cos(p), an=np.cos(tilt), at=np.sin(tilt) * np.sin(p),
                        k1=k1, k2=k2, dmax=dmax, pre=prestretch, two=False))
    return out


def hair_pins(stiffness):
    """Hair shafts and their sheaths as stiff upright pins between the surface and the bulbs.

    Input: stiffness [MPa] averaged over the area. 700 shafts of 0.074 mm take 0.8 % of the disc; at 4 GPa that is 33 MPa.
    5 MPa is used: at 50 N the shafts then shorten by 3 %, and the equations stay well behaved.
    Source: geometry and the fibre modulus of file 10 (test hair). Limits: no slip of a hair in its follicle.
    """
    return [dict(w=1.0, am=0.0, an=1.0, at=0.0, k1=stiffness, k2=0.0, dmax=1e9, pre=1.0, two=True)]


def tissue(shear, bulk, fibres=(), gent=None):
    """Bundle the numbers of one layer.

    Inputs: shear = shear modulus of the soft matrix [MPa]; bulk = resistance to volume change [MPa]; fibres = list of
      bundles; gent = locking number J of the matrix [-], None for a matrix that does not lock.
    """
    return dict(G=shear, K=bulk, fib=list(fibres), Jm=gent)


# ----------------------------------------------------------------------------------------------------------------------
# 2. Finite elements
# ----------------------------------------------------------------------------------------------------------------------
def _line(s):
    """Quadratic shape functions on a line with nodes at -1, 0, 1, and their slopes. Input s [-]. Exact for parabolas."""
    return np.array([0.5 * s * (s - 1), 1 - s * s, 0.5 * s * (s + 1)]), np.array([s - 0.5, -2 * s, s + 0.5])


class Scalp:
    """Mesh, tissue laws and force balance of a round piece of layered scalp."""

    def __init__(self, r_lines, z_lines, material_of, materials, skull_radius=None):
        """Build the mesh.

        Inputs: r_lines, z_lines = element borders [mm], z = 0 at the rigid base; material_of(r, z) = name of the tissue at
          an element centre; materials = {name: tissue(...)}; skull_radius [mm] bends the slab over a ball, None = flat.
        Limits: the borders of layers and loads must lie on element borders. Bending the slab lengthens the outer layers
        by z/skull_radius (up to 7 %); this stretch is treated as natural (stress free).
        """
        gx, gw = np.polynomial.legendre.leggauss(3)
        self.r_lines, self.z_lines = np.asarray(r_lines, float), np.asarray(z_lines, float)
        nr, nz = len(r_lines) - 1, len(z_lines) - 1
        rn = np.empty(2 * nr + 1); rn[0::2] = self.r_lines; rn[1::2] = 0.5 * (self.r_lines[1:] + self.r_lines[:-1])
        zn = np.empty(2 * nz + 1); zn[0::2] = self.z_lines; zn[1::2] = 0.5 * (self.z_lines[1:] + self.z_lines[:-1])
        self.rn, self.zn, self.nr, self.nz, self.Nz = rn, zn, nr, nz, len(zn)
        S, Z = np.meshgrid(rn, zn, indexing='ij')           # S = distance along the skin, Z = height above the base
        self.S, self.Z = S.ravel(), Z.ravel()
        self.curv = skull_radius
        if skull_radius:
            a = S / skull_radius
            X = np.stack([(skull_radius + Z) * np.sin(a), (skull_radius + Z) * np.cos(a) - skull_radius], -1)
        else:
            X = np.stack([S, Z], -1)
        self.X = X.reshape(-1, 2)
        self.nn = len(self.X)
        ie, je = np.meshgrid(np.arange(nr), np.arange(nz), indexing='ij')
        ie, je = ie.ravel(), je.ravel()
        self.conn = np.stack([(2 * ie + p) * self.Nz + 2 * je + q for p in range(3) for q in range(3)], 1)
        self.ne = len(ie)
        N, dNx, dNe, W, psi = [], [], [], [], []
        for i in range(3):
            for j in range(3):
                Lx, dLx = _line(gx[i]); Le, dLe = _line(gx[j])
                N.append(np.outer(Lx, Le).ravel()); dNx.append(np.outer(dLx, Le).ravel()); dNe.append(np.outer(Lx, dLe).ravel())
                W.append(gw[i] * gw[j]); psi.append([1.0, gx[i], gx[j]])
        N, dNx, dNe, W, psi = map(np.array, (N, dNx, dNe, W, psi))
        Xe = self.X[self.conn]                               # element, node, 2
        Jx = np.einsum('gn,enc->egc', dNx, Xe); Je = np.einsum('gn,enc->egc', dNe, Xe)
        det = Jx[..., 0] * Je[..., 1] - Jx[..., 1] * Je[..., 0]
        assert det.min() > 0
        R = np.einsum('gn,en->eg', N, Xe[..., 0])
        dR = (dNx[None] * Je[..., 1:2] - dNe[None] * Jx[..., 1:2]) / det[..., None]
        dZ = (-dNx[None] * Je[..., 0:1] + dNe[None] * Jx[..., 0:1]) / det[..., None]
        self.wg = 2 * PI * R * det * W[None]
        B = np.zeros((self.ne, 9, 5, 18))
        B[:, :, 0, 0::2] = dR; B[:, :, 1, 0::2] = dZ; B[:, :, 2, 1::2] = dR; B[:, :, 3, 1::2] = dZ
        B[:, :, 4, 0::2] = N[None] / R[..., None]
        self.B = B
        self.psi = psi
        M = np.einsum('ga,gb,eg->eab', psi, psi, self.wg)
        self.Minv = np.linalg.inv(M)
        self.edof = np.stack([2 * self.conn, 2 * self.conn + 1], -1).reshape(self.ne, 18)
        self.I = np.repeat(self.edof, 18, axis=1).ravel(); self.Jc = np.tile(self.edof, (1, 18)).ravel()
        if skull_radius:
            sg = np.einsum('gn,en->eg', N, self.S[self.conn]) / skull_radius
            self.mr, self.mz = np.cos(sg), -np.sin(sg)
        else:
            self.mr, self.mz = np.ones_like(R), np.zeros_like(R)
        rc, zc = 0.5 * (self.r_lines[ie] + self.r_lines[ie + 1]), 0.5 * (self.z_lines[je] + self.z_lines[je + 1])
        names = np.array([material_of(a, b) for a, b in zip(rc, zc)])
        self.groups = [(materials[k], np.nonzero(names == k)[0]) for k in dict.fromkeys(names.tolist())]
        self.names, self.rc, self.zc = names, rc, zc
        self.Kb = np.empty(self.ne)
        for m, idx in self.groups:
            self.Kb[idx] = m['K']

    # -- energy, force, stiffness ------------------------------------------------------------------------------------
    def eval(self, u, level=2):
        """Stored energy, nodal forces and stiffness of the tissue for a given movement.

        Inputs: u = movement of all nodes [mm], order (r, z) per node; level 0 energy, 1 + forces, 2 + stiffness.
        Returns energy [N mm], forces [N] (or None), stiffness [N/mm] (or None). Energy is inf if an element turns inside out.
        Equations: matrix W = G/2 (J^(-2/3) I1 - 3) or Gent -G Jm/2 ln(1 - (J^(-2/3) I1 - 3)/Jm);
          volume U = K/2 ((q^2 - 1)/2 - ln q) with q = volume ratio averaged per element (three terms);
          fibres W = fibre_law((pre^2 I4 - 1)/2), I4 = squared stretch along the bundle.
        Source: Simo, Taylor, Pister 1985 for the averaging; hyperelasticity textbooks for the rest.
        """
        ue = u[self.edof]
        f = np.einsum('egai,ei->ega', self.B, ue)
        f[..., 0] += 1; f[..., 3] += 1; f[..., 4] += 1
        f0, f1, f2, f3, f4 = np.moveaxis(f, -1, 0)
        a2 = f0 * f3 - f1 * f2
        J = a2 * f4
        if not np.isfinite(J).all() or J.min() <= 1e-6 or f4.min() <= 0:
            return np.inf, None, None
        w = self.wg
        th_a = np.einsum('eab,gb,eg,eg->ea', self.Minv, self.psi, w, J)
        th = np.einsum('ga,ea->eg', self.psi, th_a)
        if th.min() <= 1e-6:
            return np.inf, None, None
        K = self.Kb[:, None]
        en = float(np.sum(w * K / 2 * ((th * th - 1) / 2 - np.log(th))))
        I1 = np.einsum('ega,ega->eg', f, f)
        c = J ** (-2 / 3)
        if level:
            Jf = np.stack([f3 * f4, -f2 * f4, -f1 * f4, f0 * f4, a2], -1)
            P = np.zeros_like(f)
        if level > 1:
            Jff = np.zeros(f.shape + (5,))
            for i, j, v in ((0, 3, f4), (0, 4, f3), (1, 2, -f4), (1, 4, -f2), (2, 4, -f1), (3, 4, f0)):
                Jff[..., i, j] = v; Jff[..., j, i] = v
            A = np.zeros(f.shape + (5,))
        for m, ix in self.groups:
            G, Jm = m['G'], m['Jm']
            q = c[ix] * I1[ix] - 3
            if Jm is None:
                Wm, W1, W2 = G / 2 * q, np.full_like(q, G / 2), None
            else:
                s = 1 - q / Jm
                if s.min() <= 0:
                    return np.inf, None, None
                Wm, W1, W2 = -G * Jm / 2 * np.log(s), G / 2 / s, G / 2 / (Jm * s * s)
            en += float(np.sum(w[ix] * Wm))
            if level:
                fi, Jfi, Ji, ci, Ii = f[ix], Jf[ix], J[ix], c[ix], I1[ix]
                dq = 2 * ci[..., None] * fi - (2 / 3 * ci * Ii / Ji)[..., None] * Jfi
                P[ix] += W1[..., None] * dq
            if level > 1:
                t = (4 / 3 * ci / Ji)[..., None, None]
                H = -t * (fi[..., None] * Jfi[..., None, :] + Jfi[..., None] * fi[..., None, :])
                H += (10 / 9 * ci * Ii / Ji ** 2)[..., None, None] * Jfi[..., None] * Jfi[..., None, :]
                H -= (2 / 3 * ci * Ii / Ji)[..., None, None] * Jff[ix]
                H[..., range(5), range(5)] += 2 * ci[..., None]
                H *= W1[..., None, None]
                if W2 is not None:
                    H += W2[..., None, None] * dq[..., None] * dq[..., None, :]
                A[ix] += H
            if not m['fib']:
                continue
            g0, g1, g2, g3, g4 = f0[ix], f1[ix], f2[ix], f3[ix], f4[ix]
            mr, mz = self.mr[ix], self.mz[ix]
            for b in m['fib']:
                ar, az, at = b['am'] * mr - b['an'] * mz, b['am'] * mz + b['an'] * mr, b['at']
                x1, x2, x3 = g0 * ar + g1 * az, g2 * ar + g3 * az, g4 * at
                pp = b['pre'] ** 2
                e = (pp * (x1 * x1 + x2 * x2 + x3 * x3) - 1) / 2
                wf, sf, df = fibre_law(e, b['k1'], b['k2'], b['dmax'], b['two'])
                e0 = (pp - 1) / 2
                wr = fibre_law(np.array([e0]), b['k1'], b['k2'], b['dmax'], b['two'])[0][0] if pp != 1 else 0.0
                en += float(b['w'] * np.sum(w[ix] * (wf - wr)))
                if level:
                    v = pp * np.stack([x1 * ar, x1 * az, x2 * ar, x2 * az, x3 * at], -1)
                    P[ix] += (b['w'] * sf)[..., None] * v
                if level > 1:
                    H = (b['w'] * df)[..., None, None] * v[..., None] * v[..., None, :]
                    sp_ = b['w'] * sf * pp
                    H[..., 0, 0] += sp_ * ar * ar; H[..., 0, 1] += sp_ * ar * az; H[..., 1, 0] += sp_ * ar * az; H[..., 1, 1] += sp_ * az * az
                    H[..., 2, 2] += sp_ * ar * ar; H[..., 2, 3] += sp_ * ar * az; H[..., 3, 2] += sp_ * ar * az; H[..., 3, 3] += sp_ * az * az
                    H[..., 4, 4] += sp_ * at * at
                    A[ix] += H
        if not np.isfinite(en):
            return np.inf, None, None
        if not level:
            return en, None, None
        Up = K / 2 * (th - 1 / th)
        p_a = np.einsum('eab,gb,eg,eg->ea', self.Minv, self.psi, w, Up)
        p = np.einsum('ga,ea->eg', self.psi, p_a)
        Pt = P + p[..., None] * Jf
        fe = np.einsum('eg,egai,ega->ei', w, self.B, Pt)
        fint = np.bincount(self.edof.ravel(), fe.ravel(), 2 * self.nn)
        if level < 2:
            return en, fint, None
        A += p[..., None, None] * Jff
        AB = np.matmul(A * w[..., None, None], self.B)
        ke = np.einsum('egai,egaj->eij', self.B, AB)
        g = np.einsum('ga,eg,egbi,egb->eai', self.psi, w, self.B, Jf)
        Upp = K / 2 * (1 + 1 / th ** 2)
        Hm = np.einsum('ga,gb,eg,eg->eab', self.psi, self.psi, w, Upp)
        Mg = np.matmul(self.Minv, g)
        ke += np.einsum('eai,eab,ebj->eij', Mg, Hm, Mg)
        self.last = dict(th=th, p=p, f=f)
        return en, fint, sp.coo_matrix((ke.ravel(), (self.I, self.Jc)), shape=(2 * self.nn,) * 2).tocsr()

    # -- helpers for loads and supports ------------------------------------------------------------------------------
    def node(self, ir, iz):
        """Number of the node in column ir and row iz of the node grid."""
        return ir * self.Nz + iz

    def row(self, z):
        """All node numbers at height z [mm] of the un-pulled scalp, from the axis outwards. z must be an element border."""
        iz = int(np.argmin(abs(self.zn - z)))
        assert abs(self.zn[iz] - z) < 1e-9, z
        return np.arange(len(self.rn)) * self.Nz + iz

    def disc_force(self, radius, z, inner=0.0):
        """Nodal forces of 1 N that is spread evenly over a disc or ring at height z, pointing straight up.

        Inputs: radius, inner, z [mm]. Returns the force vector [N]. Equation: f_a = integral of N_a 2 pi r dr / area.
        Limits: dead load (keeps its direction); r is the position in the un-pulled scalp; borders on element borders.
        """
        rows, out = self.row(z), np.zeros(2 * self.nn)
        gx, gw = np.polynomial.legendre.leggauss(3)
        for e in range(self.nr):
            a, b = self.r_lines[e], self.r_lines[e + 1]
            if a < inner - 1e-9 or b > radius + 1e-9:
                continue
            for x, wt in zip(gx, gw):
                L, _ = _line(x)
                r = 0.5 * (a + b) + 0.5 * (b - a) * x
                out[2 * rows[2 * e:2 * e + 3] + 1] += L * 2 * PI * r * wt * 0.5 * (b - a)
        return out / (PI * (radius ** 2 - inner ** 2))

    def suction(self, u, radius):
        """Volume of the skin dome inside a round opening, with its slopes: this is what a suction of 1 MPa works on.

        Inputs: u [mm], radius of the opening [mm]. Returns volume [mm3], forces [N per MPa], stiffness [N/mm per MPa].
        Equation: V = 2 pi int r (z - z_edge) r' ds on the MOVED surface. Its slope is a pull at right angles to the skin,
        and an equal push of the foot of the device on to the skin at the edge (what lifts the skin presses the device down).
        Limits: the edge of the dome is the skin point that lay under the edge before the pull.
        """
        rows = self.row(self.z_lines[-1])
        x = self.X + u.reshape(-1, 2)
        n_in = int(np.argmin(abs(self.r_lines - radius)))
        edge = rows[2 * n_in]
        f = np.zeros(2 * self.nn); I, J, V = [], [], []
        vol = 0.0
        gx, gw = np.polynomial.legendre.leggauss(3)
        for e in range(n_in):
            nd = rows[2 * e:2 * e + 3]
            for s, wt in zip(gx, gw):
                L, dL = _line(s)
                r, h, dr, k = L @ x[nd, 0], L @ x[nd, 1] - x[edge, 1], dL @ x[nd, 0], 2 * PI * wt
                g = L * dr + r * dL
                vol += k * r * h * dr
                dof = np.concatenate([2 * nd, 2 * nd + 1, [2 * edge + 1]])
                f[2 * nd] += k * h * g; f[2 * nd + 1] += k * r * dr * L; f[2 * edge + 1] -= k * r * dr
                H = np.zeros((7, 7))
                H[:3, :3] = h * (np.outer(L, dL) + np.outer(dL, L)); H[:3, 3:6] = np.outer(g, L); H[3:6, :3] = np.outer(L, g)
                H[:3, 6] = -g; H[6, :3] = -g
                I += list(np.repeat(dof, 7)); J += list(np.tile(dof, 7)); V += list(k * H.ravel())
        return vol, f, sp.csr_matrix((V, (I, J)), shape=(2 * self.nn,) * 2)


def supports(model, fixed=(), rigid=(), tie=()):
    """Turn supports into a table that maps the free unknowns to all node movements.

    Inputs: fixed = unknowns held at zero; rigid = list of groups of unknowns that share one value (a rigid plate);
      tie = pairs (slave, master). Returns the sparse table T (u = T q) and the column of each rigid group.
    Source: standard master-slave elimination. Limits: small list of groups; a group beats a fixed unknown.
    """
    n = 2 * model.nn
    kind = np.arange(n)
    mast = -np.ones(n, int)
    held = np.zeros(n, bool); held[np.asarray(list(fixed), int)] = True
    for k, grp in enumerate(rigid):
        mast[np.asarray(grp, int)] = k; held[np.asarray(grp, int)] = False
    sl = np.zeros(n, bool)
    for a, b in tie:
        kind[a] = b; sl[a] = True
    free = ~held & (mast < 0) & ~sl
    col = -np.ones(n, int); col[free] = np.arange(free.sum())
    nf = free.sum()
    col = np.where(mast >= 0, nf + mast, col)
    col = np.where(sl, col[kind], col)
    ok = col >= 0
    T = sp.csr_matrix((np.ones(ok.sum()), (np.nonzero(ok)[0], col[ok])), shape=(n, nf + len(rigid)))
    return T, [nf + k for k in range(len(rigid))]


def solve(model, T, q, dead, follower=None, tol=1e-8, itmax=60, moved=None):
    """Find the movement at which tissue forces balance the pull (Newton's method).

    Inputs: T = support table; q = starting guess of the unknowns [mm]; dead = pull on every node [N];
      follower = function(u) -> (work, force, stiffness) for suction; moved = movement that is prescribed from outside [mm].
    Returns (q, ok, passes).
    Equation: K dq = -(f_tissue - f_pull); the step is shortened until the total energy (stored energy minus work of the
    pull) falls. If the stiffness is not positive a small multiple of its diagonal is added for that step only.
    Stops when the imbalance is below tol of the applied force.
    Limits: gives one balanced state; it does not search for others.
    """
    fq = T.T @ dead
    lift = (lambda qq: T @ qq) if moved is None else (lambda qq: T @ qq + moved)

    def total(qq, level):
        """Total energy [N mm], imbalance [N] and stiffness [N/mm] for the unknowns qq [mm]."""
        u = lift(qq)
        en, fi, K = model.eval(u, level)
        if not np.isfinite(en):
            return np.inf, None, None, 0.0
        en -= fq @ qq
        size = np.linalg.norm(fq) if moved is None else (np.linalg.norm(fi) if level else 0)
        if follower:
            wk, fs, Ks = follower(u)
            en -= wk
            size += np.linalg.norm(T.T @ fs)
        if not level:
            return en, None, None, size
        r = T.T @ fi - fq - (T.T @ fs if follower else 0)
        return en, r, T.T @ (K - Ks if follower else K) @ T, size
    en, r, Kq, ref = total(q, 2)
    if not np.isfinite(en):
        return q, False, 0
    # below this energy change the energy itself is rounding noise, so a full step is taken
    noise = 1e-13 * float(np.sum(model.wg * model.Kb[:, None])) + 1e-11 * abs(en)
    for it in range(itmax):
        d = Kq.diagonal(); dm = np.abs(d)
        if np.linalg.norm(r) < max(tol * ref, 1e-16 * np.linalg.norm(d) * np.abs(model.X).max()):   # second: rounding noise
            return q, True, it
        shift = 0.0
        for _ in range(9):
            try:
                dq = -spla.splu((Kq + sp.diags(shift * dm)).tocsc(), permc_spec='MMD_AT_PLUS_A', diag_pivot_thresh=0.01,
                                options=dict(SymmetricMode=True)).solve(r)
            except RuntimeError:
                dq = np.full_like(r, np.nan)
            if np.isfinite(dq).all() and r @ dq < 0:
                break
            shift = max(shift * 10, 1e-6)
        else:
            return q, False, it
        slope, s = r @ dq, 1.0
        while True:
            en2 = total(q + s * dq, 0)[0]
            if np.isfinite(en2) and (en2 <= en + 1e-4 * s * slope or abs(slope) < noise):
                break
            s *= 0.5
            if s < 1e-5:
                return q, False, it
        q = q + s * dq
        en, r, Kq, ref = total(q, 2)
    return q, False, itmax


def small_pull(model, T, unit):
    """Movement per unit load while everything is still very small: one linear solve with the stiffness of the un-pulled scalp.

    Inputs: T = support table, unit = pull pattern [N]. Returns the movement of all nodes [mm] for that pattern.
    Equation: u = T (T' K0 T)^-1 T' f. Same elements and tissue laws as the full method. Limits: strains well below 1 %.
    """
    K = T.T @ model.eval(np.zeros(2 * model.nn))[2] @ T
    return T @ spla.splu(K.tocsc()).solve(T.T @ unit)


def climb(model, T, unit, targets, follower_unit=None, first=None, verbose=False, base=0.0, start=None):
    """Raise the pull step by step and note the movement at the wanted values.

    Inputs: unit = pull pattern for a load of 1 (N, or MPa for suction); targets = rising loads; follower_unit(u) gives work,
      force and stiffness of a unit suction; first = first load step; base = constant extra pull [N]; start = unknowns to start from. Returns {load: movement of all nodes [mm]}; stops early if no balance is found.
    Limits: steps are cut in half when Newton fails; it gives up below 1/1000 of the wanted load or after 2500 Newton
    passes, and then returns only the loads it reached.
    """
    q = np.zeros(T.shape[1]) if start is None else start
    prev = None; lam = 0.0; out = {}
    step = first or targets[0] / 4
    passes = 0
    for goal in targets:
        while lam < goal * (1 - 1e-12):
            if passes > 2500:                                    # work cap: the caller sees how far it got ('reached')
                model.passes, model.q = passes, q
                return out
            nxt = min(goal, lam + step)
            guess = q if prev is None else q + (q - prev[0]) * min(1.0, (nxt - lam) / max(lam - prev[1], 1e-30)) * 0.8
            if not np.isfinite(model.eval(T @ guess, 0)[0]):
                guess = q
            fol = (lambda u, a=nxt: tuple(a * v for v in follower_unit(u))) if follower_unit else None
            q2, ok, it = solve(model, T, guess, base + unit * nxt, fol)
            if not ok and guess is not q:
                q2, ok, it = solve(model, T, q, base + unit * nxt, fol)
            passes += it
            if ok:
                prev = (q, lam); q, lam = q2, nxt
                if it < 8: step *= 1.8
                elif it > 15: step *= 0.7
            else:
                step = (nxt - lam) / 2
                if step < 1e-3 * goal:
                    if verbose: print('   no balance found above load', lam)
                    return out
        out[goal] = T @ q
    model.passes, model.q = passes, q
    return out


def carry(model, T, pattern, targets, first):
    """Move a plate by set distances and read the force it takes.

    Inputs: pattern = 1 for every unknown that is moved, 0 elsewhere; targets = rising distances [mm]; first = first step [mm].
    Returns {distance: (force [N], movement of all nodes [mm])}. Equation: force = pattern . tissue forces.
    """
    q, d, step, out, old = np.zeros(T.shape[1]), 0.0, first, {}, None
    zero = np.zeros(2 * model.nn)
    for goal in targets:
        while d < goal * (1 - 1e-12):
            nxt = min(goal, d + step)
            guess = q if old is None else q + (q - old[0]) * (nxt - d) / max(d - old[1], 1e-30)
            q2, ok, it = solve(model, T, guess, zero, moved=pattern * nxt)
            if not ok:
                q2, ok, it = solve(model, T, q, zero, moved=pattern * nxt)
            if ok:
                old = (q, d); q, d = q2, nxt; step *= 1.6 if it < 10 else 1.0
            else:
                step = (nxt - d) / 2
                if step < 1e-6 * goal: return out
        u = T @ q + pattern * d
        out[goal] = (float(pattern @ model.eval(u, 1)[1]), u)
    return out


# ----------------------------------------------------------------------------------------------------------------------
# 3. Meshes
# ----------------------------------------------------------------------------------------------------------------------
def graded(points, sizes, growth=1.35):
    """Element borders that are fine near chosen places and grow in between.

    Inputs: points = places that must be a border [mm]; sizes = wanted element size at each of them [mm]; growth = largest
      ratio between neighbours [-]. Returns the borders [mm].
    """
    out = [points[0]]
    for a, b, ha, hb in zip(points[:-1], points[1:], sizes[:-1], sizes[1:]):
        L = b - a
        left, right, sa, sb = [], [], ha, hb
        while sum(left) + sum(right) < L:
            if sa <= sb: left.append(sa); sa *= growth
            else: right.append(sb); sb *= growth
        w = np.array(left + right[::-1])
        out += list(a + np.cumsum(w * L / w.sum()))
        out[-1] = b
    return np.array(out)


def layered_lines(thick, counts, cuts=()):
    """Element borders through the thickness: counts[i] elements in layer i (from the skull up), plus extra cuts [mm]."""
    z = [0.0]
    for t, n in zip(thick, counts):
        z += list(z[-1] + t * np.arange(1, n + 1) / n)
    z = list(np.round(z, 9))
    for c in cuts:
        c = round(c, 9)
        if min(abs(np.array(z) - c)) > 1e-9:
            k = int(np.argmin(abs(np.array(z) - c)))
            inner = [i for i in range(1, len(z) - 1)]
            borders = np.round(np.cumsum([0] + list(thick)), 9)
            if k in inner and min(abs(borders - z[k])) > 1e-9: z[k] = c      # move an inner border on to the cut
            else: z.append(c)
        z = sorted(z)
    return np.array(z)


# ----------------------------------------------------------------------------------------------------------------------
# 4. Exact solutions
# ----------------------------------------------------------------------------------------------------------------------
def bench(fine=1.0):
    """Compare the code with exact answers from file 10 of the research notes and print the errors.

    Input: fine = 1 for the normal mesh, 2 for elements half as large. Returns a list of {id, what, exact, computed, error}.
    Cases: B01 half-space, B04 one layer on a rigid base, B08 three layers, B22 rigid glued disc, B51 large axial shear of a
    sleeve that locks, S29/B52 clamped membrane at large lift. All with nu as in the source; B04n at nu = 0.4999 checks locking.
    """
    res = []

    def add(i, what, exact, got, unit):
        """Note one comparison (exact and computed in the same unit) and print it with its error in per cent."""
        err = got / exact - 1
        res.append(dict(id=i, what=what, exact=float(exact), computed=float(got), relative_error=float(err), unit=unit))
        print('  %-7s %-66s exact %12.6g  here %12.6g %-3s error %+7.3f %%' % (i, what, exact, got, unit, 100 * err))

    def point_pull(thick, G, nu, radii, exact, ids, title, Rout, counts, h0=0.03, top=None):
        """Small pull of 10 mN on one point of a stack, linear range. thick from the base up [mm], G [kPa]."""
        z = top if top is not None else layered_lines(thick, counts)
        H = float(np.sum(thick))
        if top is None:                                      # refine towards the pulled point
            zt = H - graded([0, thick[-1]], [h0 / fine, thick[-1] / 3], 1 + 0.4 / fine)[::-1]
            z = np.concatenate([z[z < H - thick[-1] - 1e-9], zt])
        r = graded([0, 1, 2, 2.5, 5, 10, 20, Rout], [h0 / fine, .25 / fine, .25 / fine, .3 / fine, .6 / fine, 1.2 / fine, 3 / fine, Rout / 8 / fine], 1 + 0.4 / fine)
        borders = np.cumsum(thick)
        mats = {str(i): tissue(g * KPA, bulk_modulus(g * KPA, nu)) for i, g in enumerate(G)}
        m = Scalp(r, z, lambda a, b: str(int(np.searchsorted(borders, b))), mats)
        fix = [2 * n for n in range(m.Nz)] + list(2 * m.row(0.0)) + list(2 * m.row(0.0) + 1)
        fix += [2 * m.node(2 * m.nr, j) + c for j in range(m.Nz) for c in (0, 1)]
        T, _ = supports(m, fix)
        unit = np.zeros(2 * m.nn); unit[2 * m.node(0, m.Nz - 1) + 1] = 1e-2
        u = small_pull(m, T, unit)
        top_ = m.row(H)
        for rr, ex, i in zip(radii, exact, ids):
            k = int(np.argmin(abs(m.rn - rr)))
            add(i, '%s, lift %.3g mm from the pull, nu %.4g' % (title, rr, nu), ex, u[2 * top_[k] + 1] * 1e3, 'um')
        return m

    print('Exact solutions (file 10), small movement, pull 10 mN')
    big = 3000.0
    zt = big - graded([0, 2, 20, big], [.03 / fine, .3 / fine, 3 / fine, big / 5 / fine], 1 + 0.4 / fine)[::-1]
    point_pull([big], [10], 0.45, [2.0], [43.76761], ['B01a'], 'half-space', big, [1], top=np.abs(np.round(zt, 9)))
    point_pull([5.0], [10], 0.45, [1, 2.5, 5, 10], [59.65353, 9.845249, -1.005224, -0.6236947], ['B04a', 'B04b', 'B04c', 'B04d'], 'one 5 mm layer', 60., [6])
    point_pull([1., 3., 2.], [.5, 2, 50], 0.45, [1, 2, 5, 10, 20], [83.28925, 63.88811, 24.5137, -1.050497, -0.6030744],
               ['B08a', 'B08b', 'B08c', 'B08d', 'B08e'], 'three layers S3', 120., [int(3 * fine), int(5 * fine), 4])
    # nearly incompressible layer: exact value from the closed kernel N(k) of file 10 section 1, integrated here
    from scipy.integrate import quad
    from scipy.special import j0
    nu, G, h = 0.4999, 10 * KPA, 5.0

    def lift_kernel(k):
        """Closed kernel of file 10 (one layer on a rigid base) minus its half-space limit, times k. k in 1/mm."""
        x = 2 * k * h
        if x > 80: return 0.0
        Q = (3 - 4 * nu) * np.cosh(x) + x * x / 2 + 5 - 12 * nu + 8 * nu * nu
        return (1 - nu) / G * (((3 - 4 * nu) * np.sinh(x) - x) / Q - 1)
    ex = [1e-2 / (2 * PI) * ((1 - nu) / (G * r) + quad(lambda k: lift_kernel(k) * j0(k * r), 0, 8, limit=400, epsabs=1e-12)[0]) * 1e3 for r in (1.0, 2.5)]
    point_pull([5.0], [10], nu, [1, 2.5], ex, ['B04n1', 'B04n2'], 'one 5 mm layer, nearly incompressible', 60., [6])

    print('Exact solutions, large movement')
    # B51: sleeve of locking tissue pulled along its inner wall. G 2 kPa, J 4, inner 0.037, outer 5.5, length 4 mm
    r = graded([0.037, 5.5], [0.01 / fine, 0.8 / fine], 1 + 0.3 / fine)
    m = Scalp(r, [0.0, 1.0], lambda a, b: 't', {'t': tissue(2 * KPA, bulk_modulus(2 * KPA, .4999), gent=4.0)})
    fix = [2 * n for n in range(m.nn)] + [2 * m.node(2 * m.nr, j) + 1 for j in range(3)]
    tie = [(2 * m.node(i, j) + 1, 2 * m.node(i, 0) + 1) for i in range(2 * m.nr) for j in (1, 2)]
    T, _ = supports(m, fix, tie=tie)
    unit = np.zeros(2 * m.nn); unit[2 * m.node(0, 0) + 1] = 1.0
    exactF = [0.005546139, 0.01253069, 0.03069617]
    u = climb(m, T, unit / 4.0, exactF, first=exactF[0] / 6)      # one of the four millimetres of length
    for F, d, i in zip(exactF, (.5, 1., 2.), 'abc'):
        add('B51' + i, 'locking sleeve, movement of the inner wall at %.4g mN' % (1e3 * F), d, u[F][1] if F in u else np.nan, 'mm')
    # S29 / B52: clamped sheet, rigid spot 2.5 mm, clamped at 20 mm, E t = 0.2 N/mm, nu = 1/3
    t, Y = 0.004, 0.2
    E = Y / t; G = E / (2 * (1 + 1 / 3))
    r = graded([2.5, 20.0], [.02 / fine, .3 / fine], 1 + 0.25 / fine)
    m = Scalp(r, [0.0, t], lambda a, b: 's', {'s': tissue(G, bulk_modulus(G, 1 / 3))})
    inner = [m.node(0, j) for j in range(3)]; outer = [m.node(2 * m.nr, j) for j in range(3)]
    fix = [2 * n + c for n in inner + outer for c in (0, 1)]
    T, _ = supports(m, fix)
    pat = np.zeros(2 * m.nn); pat[[2 * n + 1 for n in inner]] = 1.0
    got = carry(m, T, pat, [0.5, 1.0, 2.0, 5.0], first=0.004)
    for d in (0.5, 1.0, 2.0, 5.0):
        exF = PI / 3 * (1 - (2.5 / 20) ** (2 / 3)) ** -3 * Y * d ** 3 / 400
        add('B52a' if d == 5 else 'S29', 'clamped membrane, force at a lift of %.3g mm (law for small slopes)' % d, exF * 1e3, got[d][0] * 1e3 if d in got else np.nan, 'mN')
    # locking fibres at large stretch: the same thin sheet, tissue law of the dermis; force balance read from the membrane equations
    G, t, k1, k2, dm = 2 * KPA, 0.01, 0.09, 20.0, 67.5
    r = graded([2.5, 20.0], [.05 / fine, .4 / fine], 1.25)
    m = Scalp(r, [0.0, t], lambda a, b: 's', {'s': tissue(G, bulk_modulus(G, .4999), plane_network(k1, k2, dm))})
    inner = [m.node(0, j) for j in range(3)]; outer = [m.node(2 * m.nr, j) for j in range(3)]
    T, _ = supports(m, [2 * n + c for n in inner + outer for c in (0, 1)])
    pat = np.zeros(2 * m.nn); pat[[2 * n + 1 for n in inner]] = 1.0
    for d, (F, u) in carry(m, T, pat, [10.0, 14.0], first=0.004).items():
        V, st = membrane_force(m, u, t, G, k1, k2)
        add('MEM', 'locking sheet, lift %g mm, stretch up to %.2f: vertical force' % (d, st), F * 1e3, V * 1e3, 'mN')
    return res


def membrane_force(m, u, t, G, k1, k2):
    """Vertical force that a thin sheet carries, worked out from its shape with the membrane equations (second method).

    Inputs: m, u = mesh and movement [mm]; t = sheet thickness [mm]; G, k1 [MPa], k2 [-] = tissue law of the sheet.
    Returns the mean over the radius of F = 2 pi R T1 z'/s1 [N] and the largest stretch [-].
    Equation: T1 = t (G (s1 - 1/(s1^3 s2^2)) + mean over the angle of S cos^2 s1), s1 and s2 = stretch along and across,
    S = k1 e exp(k2 e^2). Limits: no bending, so the first element at the spot is left out.
    """
    ang = (np.arange(6) + .5) * PI / 12
    x = (m.X + u.reshape(-1, 2))[np.arange(2 * m.nr + 1) * m.Nz + 1]
    V, st = [], 0.0
    for e in range(1, m.nr):
        nd, h = slice(2 * e, 2 * e + 3), m.r_lines[e + 1] - m.r_lines[e]
        for g in (-3 ** -.5, 3 ** -.5):
            N, dN = _line(g)
            R, rp, zp = N @ m.rn[nd], dN @ x[nd, 0] * 2 / h, dN @ x[nd, 1] * 2 / h
            s1, s2 = np.hypot(rp, zp), N @ x[nd, 0] / R
            ee = np.maximum((s1 ** 2 * np.cos(ang) ** 2 + s2 ** 2 * np.sin(ang) ** 2 - 1) / 2, 0)
            T1 = t * (G * (s1 - 1 / (s1 ** 3 * s2 ** 2)) + np.mean(k1 * ee * np.exp(k2 * ee * ee) * np.cos(ang) ** 2) * s1)
            V.append(-2 * PI * R * T1 * zp / s1); st = max(st, s1)
    return float(np.mean(V)), float(st)


# ----------------------------------------------------------------------------------------------------------------------
# 5. The scalp and its tests
# ----------------------------------------------------------------------------------------------------------------------
BASE = dict(
    dermis=1.6, fat=2.5, galea=0.5, loose=1.0,    # thickness [mm], file 01 (crown)
    Gz=2.0,           # soft matrix of the dermis: shear through the thickness [kPa]
    Ed=100.0,         # dermis in its plane, small stretch [kPa]
    lock_d=50.0,      # locking number of the dermis [-]
    pre_d=1.0,        # natural stretch of the dermis at rest [-]
    weave=0.0,        # collagen of the dermis that runs through its thickness, as a share of the plane network [-]
    Et_d=22.5,        # dermis with straightened collagen [MPa]
    Gfat=0.75,        # fat [kPa]
    Es=0.0,           # septa, first stiffness averaged over the area [kPa]; 0 = no septa
    lock_s=20.0,      # locking number of the septa [-]
    Et_s=1.0,         # septa pulled straight, averaged over the area [MPa]
    Eg=40.0,          # galea in its plane, first stiffness [kPa]
    lock_g=20.0,      # locking number of the galea [-]
    Et_g=36.0,        # galea pulled straight [MPa]
    pre_g=1.0,        # natural stretch of the galea [-]
    Gg=20.0,          # soft matrix of the galea [kPa]
    Gl=1.6,           # loose layer, shear [kPa]
    nu=0.49, nu_l=None, Kl=None,   # Poisson ratio of all layers; of the loose layer; or its bulk modulus [kPa]
    held=False,       # True: galea fixed to the skull
)


def layers(p, pins=0.0):
    """Tissue laws of all layers from one table of numbers.

    Inputs: p = table like BASE (units there); pins = stiffness of hair shafts in the root disc [MPa].
    Returns {name: tissue}. The dermis is a soft matrix (Gz) plus a plane network (Ed = small-stretch modulus = k1/3).
    The volume stiffness of the dermis is named by nu and Ed/3, the shear modulus in its plane.
    """
    nu = p['nu']
    derm = plane_network(3 * p['Ed'] * KPA, p['lock_d'], 3 * p['Et_d'], p['pre_d'])
    if p.get('weave'):
        derm = derm + septa(p['weave'] * 3 * p['Ed'] * KPA, p['lock_d'], p['weave'] * 3 * p['Et_d'], p['pre_d'])
    sept = septa(p['Es'] * KPA, p['lock_s'], p['Et_s']) if p['Es'] > 0 else []
    gal = plane_network(3 * p['Eg'] * KPA, p['lock_g'], 3 * p['Et_g'], p['pre_g'])
    Kl = p['Kl'] * KPA if p['Kl'] is not None else bulk_modulus(p['Gl'] * KPA, p['nu_l'] or nu)
    Kd, Kf = bulk_modulus(p['Ed'] / 3 * KPA, nu), bulk_modulus(p['Gfat'] * KPA, nu)
    out = dict(dermis=tissue(p['Gz'] * KPA, Kd, derm), fat=tissue(p['Gfat'] * KPA, Kf, sept),
               galea=tissue(p['Gg'] * KPA, bulk_modulus(p['Eg'] / 3 * KPA, nu), gal), loose=tissue(p['Gl'] * KPA, Kl))
    if pins:
        out['dermis_pins'] = tissue(p['Gz'] * KPA, Kd, derm + hair_pins(pins))
        out['fat_pins'] = tissue(p['Gfat'] * KPA, Kf, sept + hair_pins(pins))
    return out


def scalp_mesh(p, r_lines, counts, pin_radius=0.0, pin_depth=0.0, pins=0.0, skull_radius=None):
    """Mesh of the layered scalp from the skull (z = 0) to the surface.

    Inputs: p = table like BASE; r_lines [mm]; counts = elements in loose layer, galea, fat, dermis; pin_radius, pin_depth =
    root disc with hair shafts [mm]; skull_radius [mm] or None. Bone lining (0.15 mm, 60 MPa) counts as part of the skull.
    """
    th = [p['loose'], p['galea'], p['fat'], p['dermis']]
    if p['held']:
        th, counts = th[2:], counts[2:]
    H = sum(th)
    z = layered_lines(th, counts, [H - pin_depth] if pin_depth else [])
    b = np.cumsum(th); names = (['fat', 'dermis'] if p['held'] else ['loose', 'galea', 'fat', 'dermis'])

    def where(r, h):
        """Name of the tissue at distance r and height h [mm]."""
        n = names[int(np.searchsorted(b, h))]
        return n + '_pins' if pins and r < pin_radius and h > H - pin_depth and n in ('fat', 'dermis') else n
    m = Scalp(r_lines, z, where, layers(p, pins), skull_radius)
    m.H = H
    return m


def base_supports(m):
    """Unknowns that stand still: the skull, the outer rim, and sideways movement on the axis. Returns their numbers."""
    fix = [2 * n for n in range(m.Nz)] + list(2 * m.row(0.0)) + list(2 * m.row(0.0) + 1)
    return fix + [2 * m.node(2 * m.nr, j) + c for j in range(m.Nz) for c in (0, 1)]


def spot_test(p, force=0.0245, a=2.52, fine=1, far=60.0, targets=None):
    """A 5 mm plate glued to the skin and pulled straight up.

    Inputs: force [N], a = plate radius [mm] (0.2 cm2), far = where the skin is held [mm]. Returns lift [mm] per force.
    Source of the test: Dikstein 1984, forehead of women, 0.0245 N for 10 s, 0.37 mm at age 20, 0.68 at 70 (02-P01).
    Limits: plate cannot tilt or slip.
    """
    r = graded([0, a, 6, 12, far], [.6 / fine, .2 / fine, .8 / fine, 2 / fine, 10 / fine], 1 + .5 / fine)
    m = scalp_mesh(p, r, [2 * fine, 1, 4 * fine, 4 * fine])
    top = m.row(m.H); on = [int(n) for n in top if m.S[n] <= a + 1e-9]
    T, col = supports(m, base_supports(m) + [2 * n for n in on], rigid=[[2 * n + 1 for n in on]])
    unit = np.zeros(2 * m.nn); unit[2 * on[0] + 1] = 1.0
    u = climb(m, T, unit, targets or [force], first=force / 3)
    return {f: float(v[2 * on[0] + 1]) for f, v in u.items()}


def suction_test(p, pressures, weight=0.034, rim=5.0, a=3.0, fine=1, far=60.0, glued=False):
    """Skin drawn into a 6 mm opening by suction while the light device rests on the skin.

    Inputs: pressures [kPa]; weight of the device [N]; rim = outer radius of its foot [mm]; a = radius of the opening [mm];
      glued = skin cannot slide under the foot. Returns {0: bulge from the weight, pressure: height of the dome above the foot} [mm].
    Balance: the suction that lifts the skin presses the foot down with the same force.
    Source of the test: Junker 2023 (3.28 kPa for 1 mm, 02-P03) and Mueller 2018 (40 kPa, 02-P05). Device sizes from
      Mueller 2018: light one 10 mm wide, 3.5 g, greased foot; heavy one 26 mm wide, 80 g.
    Limits: foot flat, does not tilt; greased foot = no friction at all; skin that slides in keeps its foot support.
    """
    r = graded([0, a, rim, 8 if rim < 7 else rim + 3, 20, far], [.6 / fine, .2 / fine, .3 / fine, .8 / fine, 3 / fine, 12 / fine], 1 + .5 / fine)
    m = scalp_mesh(p, r, [2 * fine, 1, 4 * fine, 4 * fine])
    top = m.row(m.H); foot = [int(n) for n in top if a - 1e-9 <= m.S[n] <= rim + 1e-9]
    T, col = supports(m, base_supports(m) + ([2 * n for n in foot] if glued else []), rigid=[[2 * n + 1 for n in foot]])
    down = np.zeros(2 * m.nn); down[2 * foot[0] + 1] = -1.0
    out, u, q = {}, np.zeros(2 * m.nn), None
    if weight:
        u = climb(m, T, down, [weight], first=weight / 4).get(weight)
        if u is None: return out
        q = m.q
    height = lambda v: float(v[2 * top[0] + 1] - v[2 * foot[0] + 1])
    out[0.0] = height(u)
    res = climb(m, T, 0 * down, [x * KPA for x in pressures], follower_unit=lambda v: m.suction(v, a), first=pressures[0] * KPA / 4,
                base=down * weight, start=q)
    for x in pressures:
        if x * KPA in res: out[float(x)] = height(res[x * KPA])
    return out



LOADS = [0.1, 0.3, 1.0, 3.0, 6.3, 14.8, 30.0, 50.0]      # pulls on one loc [N]
PLACES = [0.0, 10.7, 15.0, 20.0, 30.0]                    # distances from the axis for the report [mm]


def loc_pull(p, loads=LOADS, radius=10.7, depth=2.65, pins=5.0, fine=1, far=100.0, skull_radius=None, band=False, together=False, first=0.02):
    """All roots of one loc pulled straight up together.

    Inputs: loads [N]; radius of the root disc [mm]; depth of the bulbs [mm]; pins = stiffness of the hair shafts averaged
      over the disc [MPa], 0 = none; far = distance at which the whole scalp is held [mm]; skull_radius [mm] or None (flat);
      band = spread the pull evenly over the depth of the roots instead of at the bulbs; together = all bulbs rise by the
      same distance (hairs as stiff and equal as rods) instead of all bulbs carrying the same pull (hairs that give way).
    Returns {load: {place: lift [mm], ...}} with the lift of the skin surface, of the galea, the stretch and the profile.
    Equation: balance of forces in every element; pull spread evenly over the disc (F / 360 mm2) and always straight up.
    Source of radius and depth: the task (file 04 and 03 of the research notes). Limits: hairs do not slip, no hair ring
    effects, no neighbour locs, no time.
    """
    r = graded([0, radius, 15, 20, 30, far], [1.0 / fine, .35 / fine, 1. / fine, 1.6 / fine, 2.5 / fine, 14 / fine], 1 + .45 / fine)
    m = scalp_mesh(p, r, [3 * fine, 1 * fine, 5 * fine, 3 * fine], radius, depth, pins, skull_radius)
    root = [2 * int(n) + 1 for n in m.row(m.H - depth) if m.S[n] <= radius + 1e-9]
    T, _ = supports(m, base_supports(m), rigid=[root] if together else [])
    if together:
        unit = np.zeros(2 * m.nn); unit[root[0]] = 1.0
    elif band:
        zs = [z for z in m.z_lines if z > m.H - depth - 1e-9]
        h = np.diff(zs)                                       # every slice hands half of its share to each of its borders
        w = np.zeros(len(zs)); w[:-1] += h / 2; w[1:] += h / 2; w /= w.sum()
        unit = sum(a * m.disc_force(radius, z) for a, z in zip(w, zs))
    else:
        unit = m.disc_force(radius, m.H - depth)
    t = time.time()
    res = climb(m, T, unit, loads, first=first)
    top = m.row(m.H)
    zg = 0.0 if p['held'] else p['loose'] + p['galea']
    gal = m.row(zg)
    out = {}
    for F, u in res.items():
        x = m.X + u.reshape(-1, 2)
        up, side = u[2 * top + 1], x[top, 0]
        prof = np.interp(PLACES, m.S[top], up)
        ug = u[2 * gal + 1]
        m.eval(u, 1)
        ff = m.last['f']
        rad, hoop, thick = np.hypot(ff[..., 0], ff[..., 2]), ff[..., 4], np.hypot(ff[..., 1], ff[..., 3])
        kind = np.char.replace(m.names.astype(str), '_pins', '')
        big = lambda k, a: round(float(a[kind == k].max()), 3) if (kind == k).any() else None
        rr = x[top, 0]
        vol = float(np.sum(PI * (rr[1:] ** 2 - rr[:-1] ** 2) * 0.5 * (up[1:] + up[:-1]))) / 1000
        inside = m.S[top] <= radius + 1e-9
        ri, zi = m.S[top][inside], up[inside]
        mean = float(np.sum((ri[1:] ** 2 - ri[:-1] ** 2) * 0.5 * (zi[1:] + zi[:-1])) / radius ** 2)
        out[F] = dict(mean_lift_root_disc=round(mean, 4), lift={str(a): round(float(b), 4) for a, b in zip(PLACES, prof)},
                      galea_lift={str(a): round(float(b), 4) for a, b in zip(PLACES, np.interp(PLACES, m.S[gal], ug))},
                      tent_volume_ml=round(vol, 3), stretch_skin=max(big('dermis', rad), big('dermis', hoop)),
                      stretch_galea=None if p['held'] else max(big('galea', rad), big('galea', hoop)), stretch_fat_upwards=big('fat', thick),
                      stretch_loose_layer_upwards=big('loose', thick), inward_slide_at_15mm=round(float(np.interp(15.0, m.S[top], -u[2 * top])), 4),
                      bulb_lift_centre=round(float(u[2 * m.row(m.H - depth)[0] + 1]), 4),
                      profile=dict(r=[round(float(v), 3) for v in side[::2]], z=[round(float(v), 4) for v in up[::2]]))
    out['info'] = dict(elements=m.ne, unknowns=int(T.shape[1]), passes=getattr(m, 'passes', None), seconds=round(time.time() - t, 1),
                       reached=max(res) if res else 0)
    return out


def line(name, res):
    """One printed line per case: lift at the centre / at the edge of the root disc [mm] for each load."""
    vals = ' | '.join('%4.4g N %5.2f/%5.2f' % (F, v['lift']['0.0'], v['lift']['10.7']) for F, v in res.items() if F != 'info')
    return '%-34s %s  (%s el, %.0f s)' % (name, vals, res['info']['elements'], res['info']['seconds'])



MEASURED = dict(spot=(0.37, 0.16, 0.66), light=(1.0, None, None), heavy=(1.39, 1.09, 1.57), rest=(None, 0.36, 0.89))


def small_tests(p, fine=1, detail=False):
    """The three published lift tests on the forehead, with the forehead thickness of file 01 (fat 2.24 mm).

    Input: p = table like BASE. Returns lifts [mm]: spot = 5 mm plate at 0.0245 N; light = dome at 3.28 kPa under the light
    device; rest = bulge from the weight of the heavy device alone; heavy = extra dome height at 40 kPa.
    Measured: spot 0.37 (young women, 95 % range 0.16 to 0.66); light 1.00 (that pressure closed a stop at 1 mm; two other
    people needed 1.55 to 5.05 kPa); heavy 1.39 (1.09 to 1.57); rest 0.36 to 0.89. Rows 02-P01, P03, P04, P05.
    Limits: foot of the heavy device taken as 12 mm in radius (body 26 mm wide), greased, no hold time.
    """
    q = dict(p, fat=p['fat'] - 0.26)
    a = spot_test(q, fine=fine).get(0.0245, np.nan)
    b = suction_test(q, [1.55, 3.28, 5.05] if detail else [3.28], fine=fine)
    c = suction_test(q, [5.0, 10.0, 20.0, 40.0], weight=0.785, rim=12.0, fine=fine)
    out = dict(spot=a, light=b.get(3.28, np.nan), rest=c.get(0.0, np.nan), heavy=c.get(40.0, np.nan) - c.get(0.0, np.nan))
    if detail:
        out.update(light_1_55kPa=b.get(1.55, np.nan), light_5_05kPa=b.get(5.05, np.nan))
    return {k: round(float(v), 4) for k, v in out.items()}


def fit(p, rounds=3, pool=None, want=(0.37, 1.0, 1.39)):
    """Choose Gz, Ed and lock_d so that the three lift tests come out right; every other number stays as given.

    Inputs: p = table like BASE; want = lifts to hit [mm]: spot, light, heavy. Returns (new table, tests before and after).
    Method: Newton on the logarithms with difference slopes, damped, inside Gz 0.5-4 kPa, Ed 10-300 kPa, lock 5-80.
    Limits: three numbers from three tests, so the fit has nothing left over to prove itself with.
    """
    names, lo, hi = ('Gz', 'Ed', 'lock_d'), np.log([.5, 10, 5]), np.log([4, 300, 80])
    run = pool.map if pool else (lambda f, x: list(map(f, x)))
    log = []
    x = np.log([p[k] for k in names])
    for _ in range(rounds):
        xs = [x] + [x + 0.25 * np.eye(3)[i] for i in range(3)]
        ys = run(small_tests, [dict(p, **dict(zip(names, map(float, np.exp(v))))) for v in xs])
        Y = np.log([[y['spot'], y['light'], y['heavy']] for y in ys])
        log.append(dict(zip(names, np.round(np.exp(x), 3).tolist())) | ys[0])
        miss = np.log(want) - Y[0]
        if np.abs(miss).max() < 0.02: break
        S = (Y[1:] - Y[0]).T / 0.25
        dx = np.linalg.solve(S.T @ S + 1e-3 * np.eye(3), S.T @ miss)
        x = np.clip(x + np.clip(dx, -.9, .9), lo, hi)
    p = dict(p, **dict(zip(names, [round(float(v), 3) for v in np.exp(x)])))
    return p, log



# ----------------------------------------------------------------------------------------------------------------------
# 5b. Sideways pull, small movement only
# ----------------------------------------------------------------------------------------------------------------------
def sideways(m, stiff, load, T):
    """Small sideways movement of the layered scalp: one Fourier term round the axis, so no 3D mesh is needed.

    Inputs: m = mesh; stiff = {tissue name: (G, K, C)} with G, K [MPa] and C = extra stiffness of the fibres [MPa] as a
      dictionary with keys 11, 12, 66, 33, 13, 44 (1 and 2 in the plane, 3 through the thickness); load [N]; T = support table
      for the unknowns (U, V, W) per node.
    Movement: u_r = U cos a, u_angle = V sin a, u_z = W cos a. Returns all unknowns [mm].
    Equation: linear elasticity with the volume change averaged per element as in Scalp.eval. The integral of cos^2 round
    the axis is pi. Source: Fourier method for bodies of revolution, standard. Limits: strains below a few per cent, no
    locking, no sliding of the galea as a whole.
    """
    ng, dR, dZ = 9, m.B[:, :, 0, 0::2], m.B[:, :, 1, 0::2]
    NR = m.B[:, :, 4, 0::2]                                   # N / r
    B = np.zeros((m.ne, ng, 6, 27))
    B[:, :, 0, 0::3] = dR
    B[:, :, 1, 0::3] = NR; B[:, :, 1, 1::3] = NR
    B[:, :, 2, 2::3] = dZ
    B[:, :, 3, 0::3] = dZ; B[:, :, 3, 2::3] = dR
    B[:, :, 4, 1::3] = dR - NR; B[:, :, 4, 0::3] = -NR
    B[:, :, 5, 1::3] = dZ; B[:, :, 5, 2::3] = -NR
    D, K = np.zeros((m.ne, 6, 6)), np.zeros(m.ne)
    for name, (G, Kb, C) in stiff.items():
        d = np.zeros((6, 6))
        d[:3, :3] = -2 * G / 3; d[range(3), range(3)] += 2 * G; d[range(3, 6), range(3, 6)] = G
        d[0, 0] += C.get(11, 0); d[1, 1] += C.get(11, 0); d[0, 1] += C.get(12, 0); d[1, 0] += C.get(12, 0); d[4, 4] += C.get(66, 0)
        d[2, 2] += C.get(33, 0); d[3, 3] += C.get(44, 0); d[5, 5] += C.get(44, 0)
        for a in (0, 1): d[a, 2] += C.get(13, 0); d[2, a] += C.get(13, 0)
        D[m.names == name] = d; K[m.names == name] = Kb
    w = 0.5 * m.wg
    ke = np.einsum('eg,egai,eab,egbj->eij', w, B, D, B, optimize=True)
    g = np.einsum('ga,eg,egi->eai', m.psi, w, B[:, :, :3].sum(2), optimize=True)
    ke += np.einsum('e,eai,eab,ebj->eij', K, g, 2 * m.Minv, g, optimize=True)
    dof = np.stack([3 * m.conn, 3 * m.conn + 1, 3 * m.conn + 2], -1).reshape(m.ne, 27)
    A = sp.coo_matrix((ke.ravel(), (np.repeat(dof, 27, axis=1).ravel(), np.tile(dof, (1, 27)).ravel())), shape=(3 * m.nn,) * 2).tocsr()
    return T @ spla.splu((T.T @ A @ T).tocsc()).solve(T.T @ load)


def side_supports(m, rigid=()):
    """Support table for sideways(): skull and outer rim fixed; on the axis V = -U and W = 0.

    Input: rigid = nodes of a glued plate that moves sideways as one and does not tilt (last unknown). Returns the table.
    """
    n = 3 * m.nn
    fixed = np.zeros(n, bool)
    for nd in list(m.row(0.0)) + [m.node(2 * m.nr, j) for j in range(m.Nz)]:
        fixed[3 * nd:3 * nd + 3] = True
    axis = [j for j in range(m.Nz) if not fixed[3 * j]]
    fixed[[3 * j + 2 for j in axis]] = True
    rows, cols, vals, slave = [], [], [], np.zeros(n, bool)
    slave[[3 * j + 1 for j in axis]] = True
    rig = np.zeros(n, bool)
    for nd in rigid: rig[3 * nd:3 * nd + 3] = True
    free = np.nonzero(~fixed & ~slave & ~rig)[0]
    col = -np.ones(n, int); col[free] = np.arange(len(free))
    rows += list(free); cols += list(range(len(free))); vals += [1.0] * len(free)
    for j in axis:
        if not rig[3 * j]: rows.append(3 * j + 1); cols.append(col[3 * j]); vals.append(-1.0)
    for nd in rigid:
        rows += [3 * nd, 3 * nd + 1]; cols += [len(free)] * 2; vals += [1.0, -1.0]
    return sp.csr_matrix((vals, (rows, cols)), shape=(n, len(free) + (1 if len(rigid) else 0)))


def side_bench(fine=1.0):
    """Sideways point pull of 10 mN against file 10: B05/B06 (one layer) and B09/B10 (three layers). Returns the errors."""
    out = []
    for thick, G, ids, radii, ahead, beside, Rout in (
            ([5.0], [10], ('B05', 'B06'), [1, 2.5, 5, 10], [142.2445, 47.79093, 18.34459, 5.468463], [70.57007, 18.88558, 3.741008, -0.2475619], 80.),
            ([1., 3., 2.], [.5, 2, 50], ('B09', 'B10'), [1, 2, 5, 10, 20], [50.25823, 31.99523, 17.39798, 11.48689, 6.848272], [36.32218, 25.7835, 14.58368, 7.448221, 2.844065], 400.)):
        H = sum(thick); b = np.cumsum(thick)
        z = layered_lines(thick, [3, 5, 4][:len(thick)])
        zt = H - graded([0, thick[-1]], [.03 / fine, thick[-1] / 3], 1 + 0.4 / fine)[::-1]
        z = np.concatenate([z[z < H - thick[-1] - 1e-9], zt])
        r = graded([0, 1, 2, 2.5, 5, 10, 20, Rout], [.03 / fine, .25 / fine, .25 / fine, .3 / fine, .6 / fine, 1.2 / fine, 3 / fine, Rout / 8 / fine], 1 + 0.4 / fine)
        mats = {str(i): tissue(x * KPA, bulk_modulus(x * KPA, .45)) for i, x in enumerate(G)}
        m = Scalp(r, z, lambda a, h: str(int(np.searchsorted(b, h))), mats)
        f = np.zeros(3 * m.nn); f[3 * m.node(0, m.Nz - 1)] = 1e-2
        u = sideways(m, {k: (v['G'], v['K'], {}) for k, v in mats.items()}, f, side_supports(m))
        top = m.row(H)
        for rr, ea, eb, s in zip(radii, ahead, beside, 'abcde'):
            n = top[int(np.argmin(abs(m.rn - rr)))]
            for i, ex, got in ((ids[0], ea, u[3 * n] * 1e3), (ids[1], eb, -u[3 * n + 1] * 1e3)):
                out.append(dict(id=i + s, what='sideways pull, slide %s of it at %g mm' % ('ahead' if i == ids[0] else 'beside', rr), exact=ex, computed=float(got),
                                relative_error=float(got / ex - 1), unit='um'))
                print('  %-5s %-52s exact %10.5g  here %10.5g um  error %+.3f %%' % (i + s, out[-1]['what'], ex, got, 100 * (got / ex - 1)))
    return out


def side_pull(p, radius=10.7, depth=2.65, plate=None, far=150.0, share=0.5):
    """Small sideways pull of a root disc (spread at bulb depth) or of a glued plate: stiffness at the very start.

    Inputs: p = table like BASE; radius, depth [mm]; plate = radius of a glued plate instead [mm]; far [mm];
      share = part of the slack fibres that is stretched. In a sideways pull one half of the skin is stretched and the
      other half pressed, so half of the fibre stiffness is used (assumption).
    Returns N per mm of slide at the middle of the surface, and the slide at 15 and 30 mm ahead for 1 N.
    Limits: valid for slides well below 1 mm; the free slide of the galea on the skull (about 6 mm each way, file 01) comes
    on top and is not in this model.
    """
    a = plate or radius
    r = graded([0, a, a + 5, 30, far], [a / 6, .25, .8, 2.5, 20], 1.4)
    q = dict(p, held=False)
    m = scalp_mesh(q, r, [3, 1, 5, 4], a, depth if not plate else 0.0)
    kd, kg, ks = share * 3 * p['Ed'] * KPA, share * 3 * p['Eg'] * KPA, share * p['Es'] * KPA
    lay = layers(q)
    net = lambda k: {11: 3 / 8 * k, 12: k / 8, 66: k / 8}
    stiff = dict(dermis=(lay['dermis']['G'], lay['dermis']['K'], net(kd)), galea=(lay['galea']['G'], lay['galea']['K'], net(kg)),
                 loose=(lay['loose']['G'], lay['loose']['K'], {}),
                 fat=(lay['fat']['G'], lay['fat']['K'], {11: ks / 16, 12: ks / 48, 66: ks / 48, 33: ks / 2, 13: ks / 12, 44: ks / 12}))
    f = np.zeros(3 * m.nn)
    top = m.row(m.H)
    if plate:
        T = side_supports(m, [int(n) for n in top if m.S[n] <= a + 1e-9])
        f[3 * top[0]] = 1.0
    else:
        T = side_supports(m)
        d = m.disc_force(radius, m.H - depth)[1::2] / 2       # half of the ring force goes to U, minus half to V
        f[0::3] = d; f[1::3] = -d
    u = sideways(m, stiff, f, T)
    return dict(N_per_mm=round(float(1 / u[3 * top[0]]), 4),
                slide_mm_per_N={str(x): round(float(np.interp(x, m.S[top], u[3 * top])), 4) for x in (0.0, 10.7, 15.0, 30.0)})


def strip_tension(p, stretch):
    """Pull per width of a free strip of skin, fat and galea: a check against data that were NOT used in the fit.

    Inputs: p = table like BASE; stretch from the slack state [-]. Returns force per width [N/mm].
    Equation: energy per area E(s, w) = sum of t_i W_i with thickness free (no volume change); w (across) at its minimum;
    T = dE/ds. Compare: 02-C08, a fit to the living scalp flap of 02-F03: 0.007, 0.037, 0.28 N/mm at 1.1, 1.2, 1.3.
    Limits: even stretch; the flap width behind 02-C08 is a guess, so that curve itself is uncertain by a factor of 2 to 3.
    """
    from scipy.optimize import minimize_scalar
    lay = layers(p)

    def energy(s, w):
        """Stored energy per area [N/mm] at stretch s along and w across."""
        tot = 0.0
        for k, t in (('dermis', p['dermis']), ('fat', p['fat']), ('galea', p['galea'])):
            m = lay[k]
            tot += t * m['G'] / 2 * (s * s + w * w + 1 / (s * w) ** 2 - 3)
            for b in m['fib']:
                i4 = (s * b['am']) ** 2 + (w * b['at']) ** 2 + (b['an'] / (s * w)) ** 2
                tot += t * b['w'] * float(fibre_law(np.array([(b['pre'] ** 2 * i4 - 1) / 2]), b['k1'], b['k2'], b['dmax'], False)[0][0])
        return tot
    low = lambda s: minimize_scalar(lambda w: energy(s, w), bounds=(0.4, 1.1), method='bounded', options=dict(xatol=1e-10)).fun
    h = 1e-4
    return float((low(stretch + h) - low(stretch - h)) / (2 * h))


# ----------------------------------------------------------------------------------------------------------------------
# 6. The three cases, the runs and the result file
# ----------------------------------------------------------------------------------------------------------------------
_COMMON = dict(BASE, Es=3.0, lock_s=10.0, Et_s=1.0, Eg=40.0, lock_g=20.0, nu=0.49)
CASES = dict(
    # The three cases differ in ONE assumption: how the loose layer under the galea answers a pull that wants to open it.
    # Gz, Ed and lock_d of each case come out of fit() against the three small lift tests, so all three pass those tests.
    low=dict(_COMMON, Gz=1.294, Ed=14.374, lock_d=31.575, held=True),
    central=dict(_COMMON, Gz=1.5, Ed=22.0, lock_d=32.0, nu_l=0.45),
    high=dict(_COMMON, Gz=2.76, Ed=17.392, lock_d=33.295, Kl=1.6),
)
WHY = dict(
    low='The loose layer does not open: a short pull on a closed, fluid-filled layer that works like a suction cup. The galea stays on the '
        'skull; only the fat with its septa and the skin give.',
    central='The loose layer has the shear stiffness of the only loose tissue that was measured (rat, 1.6 kPa) and gives way in volume as '
            'soft tissue with a Poisson ratio of 0.45 does (volume stiffness 15.5 kPa).',
    high='The loose layer opens freely because fluid or air can follow at once (volume stiffness 1.6 kPa).',
    all='Fat, septa and galea are the same in all three; the three skin numbers are fitted to the same lift tests each time. The galea is as slack as the freed living scalp flap of 02-F03 '
        '(strip_check); a galea like temporal fascia is one of the what-if runs.')
LIMITS = [
    # every simplification, cap and stop rule of this file: where it is, why, and what it does to the answer
    dict(id='round', where='Scalp', what='everything is the same all the way round',
         why='a 2D mesh is enough', effect='no tension lines, no neighbouring locs, no oblique pull', evidence='assumption'),
    dict(id='flat', where='loc_pull', what='flat scalp',
         why='simplest shape', effect='on a ball of 85 mm radius the centre is 4 to 6 % lower and the edge 9 % lower from 14.8 N on', evidence='assumption, tested'),
    dict(id='even-layers', where='scalp_mesh', what='even crown layers, no vessels, nerves, muscle or glands; follicles only as upright pins in the root disc',
         why='no data by place', effect='unknown', evidence='thickness measured (file 01), rest assumption'),
    dict(id='epidermis', where='BASE', what='epidermis and horny layer are part of the dermis',
         why='thin', effect='their extra bending stiffness is missing', evidence='assumption'),
    dict(id='bonded', where='Scalp', what='layers are glued together; nothing tears, peels, slips or breaks',
         why='no strength data for these layers', effect='at high loads the result is a shape, not an outcome; the loose layer is stretched up to 36-fold (central) and 46-fold (high) at 50 N', evidence='assumption'),
    dict(id='no-time', where='solve', what='no relaxing, no creep, no fluid flow; fluid in or not is two volume stiffnesses',
         why='static problem', effect='a held pull would rise further (02-V01: force falls 44 % in 5 minutes)', evidence='assumption'),
    dict(id='no-mass', where='solve', what='no mass',
         why='slow pulls', effect='fast jerks are outside the model', evidence='assumption'),
    dict(id='collagen-law', where='fibre_law', what='one law for all collagen: slack, exponential, then straight; same in all directions of the plane; never pushes',
         why='usual form', effect='skin made stiffer or softer within the lift tests: 11.8 to 14.8 mm at 14.8 N instead of 13.6', evidence='form assumed, numbers fitted'),
    dict(id='stiffness-cap', where='fibre_law', what='tangent stiffness capped at straight collagen: skin 22.5, galea 36, septa 1 MPa',
         why='collagen does not stiffen for ever', effect='septa cap 5 times lower: low case 1.20 instead of 0.85 mm at 50 N, central case 1 % more', evidence='derived from tension tests (02); septa assumption'),
    dict(id='rest-stretch', where='BASE', what='skin and galea are slack at rest',
         why='resting tension is poorly known', effect='skin stretched 2 % at rest: 3 % lower at 14.8 N; galea 5 % and skin 1 %: 7 to 10 % lower', evidence='assumption, tested'),
    dict(id='septa', where='septa', what='stiffness, tilt and locking of the septa',
         why='never measured on scalp', effect='low case 0.66 to 1.34 mm at 50 N; central case within 6 % from 14.8 N on; without septa 20.7 mm at 14.8 N even with the galea held', evidence='assumption, tested'),
    dict(id='no-weave', where='layers', what='no collagen through the thickness of the skin',
         why='fitted with three numbers only', effect='10 or 30 % of the plane network through the thickness: 1 % at 14.8 N; without it a pull glued to the surface above about 1 N is not usable', evidence='assumption, tested'),
    dict(id='galea', where='CASES', what='galea as slack as the freed scalp flap 02-F03, not fitted to the lift tests because they do not feel it',
         why='the stand-in (temporal fascia) makes the strip 14 times too stiff', effect='with temporal fascia 11.7 instead of 13.6 mm at 14.8 N, stiff from the start 4.2 mm', evidence='derived from 02-F03 and 02-C08'),
    dict(id='loose-layer', where='CASES', what='loose layer is one even soft solid that never locks; shear from rat tissue; volume stiffness 15.5 kPa (central), 1.6 (high), no opening (low)',
         why='no data on opening', effect='THE deciding assumption: 0.68, 13.6 or 21.1 mm at 14.8 N', evidence='shear measured on rats, volume assumption'),
    dict(id='even-pull', where='disc_force', what='every mm2 of the root disc carries the same pull, straight up, at bulb depth; hairs do not slip',
         why='the task', effect='all roots rising together: 2.3 instead of 7.0 mm at the centre at 6.3 N, edge at 50 N 4 % lower', evidence='assumption, tested'),
    dict(id='pins', where='hair_pins', what='hair shafts are pins of 5 MPa averaged over the disc; 33 MPa would be the straight sum',
         why='keeps the equations well behaved', effect='without any pins 1 % at the centre and 4 % at the edge at 14.8 N, but 48 % at the centre at 3 N; 20 instead of 5 MPa changed under 1 % (tried separately)', evidence='derived, tested'),
    dict(id='rim', where='base_supports', what='scalp and galea are held 100 mm from the axis, the galea cannot slide as a whole',
         why='symmetry', effect='held at 60 or 140 mm: under 4 %', evidence='assumption, tested'),
    dict(id='bone-lining', where='scalp_mesh', what='bone lining counts as rigid skull',
         why='60 MPa against kPa', effect='none expected', evidence='derived'),
    dict(id='foot', where='suction_test', what='foot of the suction device flat and without friction; heavy foot 12 mm in radius (body 26 mm wide, contact size not given); skin that slides in keeps its support',
         why='greased foot (Mueller 2018)', effect='glued foot changes the lifts by 0.04 mm or less; a 5 mm heavy foot lowers the 40 kPa value by 0.34 mm (tried with first-guess layers)', evidence='device sizes measured, contact assumption'),
    dict(id='forehead', where='small_tests', what='lift tests from foreheads used for the crown; only the fat thickness differs',
         why='no lift tests on hair-bearing scalp', effect='unknown', evidence='assumption'),
    dict(id='hold-time', where='small_tests', what='hold times of the tests are ignored',
         why='no relaxation in the model', effect='unknown', evidence='assumption'),
    dict(id='path', where='climb', what='the state that small load steps reach is reported',
         why='two balanced shapes exist from about 4.7 to 15 N in the central case', effect='up to 0.9 mm at the centre, nothing at the edge', evidence='tested'),
    dict(id='stop-rules', where='climb, solve', what='load steps are halved when no balance is found; stops at 1/1000 of the wanted load, 60 passes per step or 2500 per curve; tiny multiple of the diagonal added when the stiffness is not positive',
         why='numerics', effect='loads that were not reached are missing from the result file (one what-if run: loose layer that glides freely, above 1 N)', evidence='numerics'),
    dict(id='volume', where='Scalp.eval', what='volume change averaged with three terms per element',
         why='stops locking', effect='error 0.02 % at nu 0.4999', evidence='tested against exact solution'),
    dict(id='sideways', where='side_pull', what='small movement, one Fourier term, half of the slack fibres counted as stretched',
         why='no 3D mesh', effect='valid well below 1 mm of slide; galea slide not included', evidence='assumption'),
]
DENSE = [0.1, 0.2, 0.3, 0.5, 1.0, 1.5, 2.0, 3.0, 4.0, 5.0, 6.3, 8.0, 10.0, 12.0, 14.8, 20.0, 25.0, 30.0, 40.0, 50.0]
SHORT = [0.3, 1.0, 3.0, 6.3, 14.8, 30.0, 50.0]
CHANGES = [
    # name, changed numbers, changed run settings
    ('all layers nu 0.45', dict(nu=.45, nu_l=.45), {}),
    ('all layers nu 0.49', dict(nu=.49, nu_l=.49), {}),
    ('skin, fat, galea nu 0.499', dict(nu=.499), {}),
    ('loose layer nu 0.40', dict(nu_l=.40), {}),
    ('loose layer nu 0.47', dict(nu_l=.47), {}),
    ('loose layer lets fluid in (1.6 kPa)', dict(Kl=1.6), {}),
    ('loose layer lets fluid in (5 kPa)', dict(Kl=5.0), {}),
    ('loose layer glides freely (0.01 kPa shear)', dict(Gl=0.01, Kl=15.5), {}),
    ('galea held on the skull', dict(held=True), {}),
    ('fat 0.375 kPa', dict(Gfat=.375), {}),
    ('fat 2 kPa', dict(Gfat=2.0), {}),
    ('fat 7.5 kPa', dict(Gfat=7.5), {}),
    ('no septa', dict(Es=0.0), {}),
    ('no septa, galea held', dict(Es=0.0, held=True), {}),
    ('septa lock early (30)', dict(lock_s=30.0), {}),
    ('septa lock late (5)', dict(lock_s=5.0), {}),
    ('septa 5 x weaker when straight', dict(Et_s=0.2), {}),
    ('galea like temporal fascia (150 kPa, lock 90)', dict(Eg=150.0, lock_g=90.0), {}),
    ('galea and skin at rest stretched 5 % and 1 %', dict(pre_g=1.05, pre_d=1.01), {}),
    ('galea stiff from the start (36 MPa)', dict(Eg=36000.0, lock_g=0.0), {}),
    ('skin locks late (15)', dict(lock_d=15.0), {}),
    ('skin as in stretch tests (100 kPa, lock 50)', dict(Ed=100.0, lock_d=50.0), {}),
    ('soft person', dict(Gz=0.6, Gfat=0.4, Ed=10.0, lock_d=22.0), {}),
    ('stiff person', dict(Gz=3.0, Gfat=1.5, Ed=60.0, lock_d=70.0), {}),
    ('skin at rest stretched 2 %', dict(pre_d=1.02), {}),
    ('fat layer 4 mm', dict(fat=4.0), {}),
    ('loose layer 2 mm', dict(loose=2.0), {}),
    ('curved skull, radius 85 mm', {}, dict(skull_radius=85.0)),
    ('scalp held at 60 mm', {}, dict(far=60.0)),
    ('scalp held at 140 mm', {}, dict(far=140.0)),
    ('pull spread over root depth', {}, dict(band=True)),
    ('no hair shafts', {}, dict(pins=0.0)),
    ('all roots rise together (stiff hairs)', {}, dict(together=True)),
    ('all roots rise together, galea held', dict(held=True), dict(together=True)),
    ('all roots rise together, high case', dict(CASES['high']), dict(together=True)),
    ('elements half as large', {}, dict(fine=2)),
]


def _run(job):
    """One job for the pool: (kind, name, table, settings) -> (kind, name, result). Bookkeeping only."""
    kind, name, p, kw = job
    try:
        r = small_tests(p, **kw) if kind == 'small' else loc_pull(p, **kw)
        print(('%-38s %s' % ('lift tests: ' + name, r)) if kind == 'small' else line(kind + ' ' + name, r), flush=True)
        return kind, name, r
    except Exception as e:                                       # a failed run is reported, never hidden
        print(name, 'FAILED', repr(e), flush=True)
        return kind, name, dict(failed=repr(e))


def predict(pool):
    """All runs behind the report: three cases, one change at a time, mesh and lift tests. Returns a dictionary."""
    c = CASES['central']
    jobs = [('main', k, p, dict(loads=DENSE)) for k, p in CASES.items()]
    jobs += [('small', k, p, dict(detail=True)) for k, p in CASES.items()]
    jobs += [('mesh', k, p, dict(loads=SHORT, fine=2)) for k, p in CASES.items() if k != 'central']
    jobs += [('change', n, dict(c, **a), dict(loads=SHORT, **kw)) for n, a, kw in CHANGES]
    jobs += [('small', n, dict(c, **a), {}) for n, a, kw in CHANGES if a]
    out = dict(main={}, small={}, mesh={}, change={})
    for kind, name, r in pool.imap_unordered(_run, jobs):
        out[kind][name] = r
    return out


def up_and_down(p, loads=(3.0, 4.0, 4.5, 4.75, 5.0, 5.5, 6.3, 8.0, 10.0)):
    """Raise the pull on the root disc in small steps, then lower it again: shows whether the scalp snaps.

    Inputs: p = table like BASE; loads [N], rising. Returns {'up': {load: [centre, edge]}, 'down': ...} lifts [mm].
    Method: same mesh and force balance as loc_pull. Limits: shows only the states that small load steps reach.
    """
    r = graded([0, 10.7, 15, 20, 30, 100.0], [1.0, .35, 1., 1.6, 2.5, 14], 1.45)
    m = scalp_mesh(p, r, [3, 1, 5, 3], 10.7, 2.65, 5.0)
    T, _ = supports(m, base_supports(m))
    unit, top = m.disc_force(10.7, m.H - 2.65), m.row(m.H)
    edge = top[int(np.argmin(abs(m.rn - 10.7)))]
    see = lambda u: [round(float(u[2 * top[0] + 1]), 2), round(float(u[2 * edge + 1]), 2)]
    top_load = loads[-1]
    res = climb(m, T, unit, list(loads), first=0.05)
    out = dict(up={str(F): see(u) for F, u in res.items()})
    back = climb(m, T, -unit, [top_load - F for F in loads[-2::-1]], first=0.25, base=unit * top_load, start=m.q)
    out['down'] = {str(round(top_load - F, 3)): see(u) for F, u in back.items()}
    return out


def patch_check():
    """Start stiffness of a 22 mm patch pulled at the surface, with the inputs of file 10, against the numbers printed there.

    Returns a list of {nu, base, here, file_10} in N/mm (force over mean lift). Inputs: dermis matrix 2 kPa, 100 kPa in the
    plane, fat 0.75 kPa, galea 36 MPa, loose layer 1.6 kPa. Limits: file 10 lets collagen push as well as pull, this model
    does not, and its patch may be square, so the two should agree to about 10 %, not exactly.
    """
    out = []
    for nu, held, ref in ((.45, False, 0.93), (.45, True, 1.02), (.49, False, 1.76), (.49, True, 1.85)):
        p = dict(BASE, Gz=2.0, Ed=100.0, lock_d=0.0, Es=0.0, nu=nu, Eg=36000.0, lock_g=0.0, held=held)
        v = loc_pull(p, [0.05], radius=11.0, depth=0.0, pins=0.0)[0.05]
        out.append(dict(nu=nu, base='galea held' if held else 'galea on the loose layer', here=round(0.05 / v['mean_lift_root_disc'], 3), file_10=ref))
    return out


def extra():
    """Runs that answer single questions of the report. Returns a dictionary.

    up_and_down_central: does the scalp snap; patch_check_22mm: start stiffness against file 10; pull_at_the_surface: same
    pull glued to the skin surface (only up to 3 N: above that the dermis, which has no fibres through its thickness, is drawn
    out like dough, which is not real); low_case_septa: the low case with other septa numbers; dermis_weave: collagen through
    the thickness of the dermis, effect on the lift tests and on the loc.
    """
    c, l = CASES['central'], CASES['low']
    out = dict(up_and_down_central=up_and_down(c), patch_check_22mm=patch_check(), pull_at_the_surface={}, low_case_septa={}, dermis_weave={})
    print(out['up_and_down_central']); print(out['patch_check_22mm'])
    for k, p in CASES.items():
        r = out['pull_at_the_surface'][k] = loc_pull(p, [0.1, 0.3, 1.0, 3.0], depth=0.0, pins=0.0)
        print(line('pull at the surface, ' + k, r), flush=True)
    for n, a in (('septa lock early (30)', dict(lock_s=30.0)), ('septa lock late (5)', dict(lock_s=5.0)), ('septa 5 x weaker when straight', dict(Et_s=0.2)),
                 ('septa lock late and 5 x weaker', dict(lock_s=5.0, Et_s=0.2))):
        r = out['low_case_septa'][n] = loc_pull(dict(l, **a), SHORT)
        print(line('low, ' + n, r), flush=True)
    for v in (0.1, 0.3):
        p = dict(c, weave=v)
        r = out['dermis_weave'][str(v)] = dict(lift_tests=small_tests(p), loc=loc_pull(p, SHORT))
        print(line('weave %g' % v, r['loc']), r['lift_tests'], flush=True)
    return out


def save(path, data):
    """Write the result file: full shapes only for the three main cases, short number lists on one line. Bookkeeping only."""
    import re

    def slim(x):
        """Drop the shape lists from a branch of the results."""
        if isinstance(x, dict):
            x.pop('profile', None)
            for v in x.values(): slim(v)
    for k, v in data.items():
        if k != 'main': slim(v)
    text = json.dumps(data, indent=1)
    text = re.sub(r'\[\s+([-+\d.eE,\s]+?)\s+\]', lambda m: '[' + re.sub(r'\s+', '', m.group(1)) + ']', text)
    with open(path, 'w') as f:
        f.write(text + '\n')


def plot(result_file, picture):
    """Draw the three lift curves and the tent shapes at 14.8 N. Inputs: result file (json), picture file (png). Bookkeeping only."""
    import matplotlib
    matplotlib.use('Agg')
    import matplotlib.pyplot as plt
    d = json.load(open(result_file))['main']
    fig, ax = plt.subplots(1, 2, figsize=(11, 4.2))
    for k, c in (('low', '#4c78a8'), ('central', '#d9661f'), ('high', '#7a7a7a')):
        F = [f for f in d[k] if f != 'info']
        x = [float(f) for f in F]
        ax[0].plot(x, [d[k][f]['lift']['0.0'] for f in F], color=c, label=k + ', centre')
        ax[0].plot(x, [d[k][f]['lift']['10.7'] for f in F], '--', color=c, label=k + ', edge of the roots')
        ax[1].plot(d[k]['14.8']['profile']['r'], d[k]['14.8']['profile']['z'], color=c, label=k)
    ax[0].set(xlabel='pull on one loc [N]', ylabel='lift of the skin [mm]', title='Model result, not a measurement'); ax[0].legend(fontsize=8)
    ax[1].set(xlabel='distance from the loc axis [mm]', ylabel='lift [mm]', xlim=(0, 60), title='Shape at 14.8 N'); ax[1].legend(fontsize=8)
    fig.tight_layout(); fig.savefig(picture, dpi=110)


if __name__ == '__main__':
    import multiprocessing as mp
    if len(sys.argv) > 3 and sys.argv[1] == 'plot':
        plot(sys.argv[2], sys.argv[3])
        sys.exit()
    what = sys.argv[1] if len(sys.argv) > 1 else 'bench'
    here = os.path.dirname(os.path.abspath(__file__))
    t0 = time.time()
    result = {}
    if what in ('bench', 'all'):
        result['benchmarks'] = bench()
        print('Same with elements half as large')
        result['benchmarks_fine_mesh'] = bench(2.0)
        print('Sideways')
        result['benchmarks_sideways'] = side_bench()
    if what in ('calib', 'all'):
        with mp.Pool(3) as pool:
            for k, start in CASES.items():
                got, log = fit(dict(start, Gz=1.5, Ed=30.0, lock_d=20.0), pool=pool)
                print(k, {a: got[a] for a in ('Gz', 'Ed', 'lock_d')}, flush=True)
                for l in log: print('   ', l, flush=True)
                result.setdefault('fit_from_a_common_start', {})[k] = dict(numbers={a: got[a] for a in ('Gz', 'Ed', 'lock_d')}, steps=log)
    if what in ('predict', 'all'):
        with mp.Pool(3) as pool:
            result.update(predict(pool))
        result['strip_check'] = dict(measured_fit_02_C08={'1.1': 0.007, '1.2': 0.037, '1.3': 0.28},
                                     **{k: {str(x): round(strip_tension(p, x), 4) for x in (1.1, 1.2, 1.3)} for k, p in CASES.items()})
        print(result['strip_check'])
        result['sideways_small'] = {k: dict(root_disc=side_pull(p), glued_5mm_plate=side_pull(p, plate=2.52)) for k, p in CASES.items() if k != 'low'}
        print(result['sideways_small'])
    if what in ('extra', 'all'):
        result['extra'] = extra()
    if what == 'extra':                                          # add to the existing result file
        path = os.path.join(here, 'layered-results.json')
        old = json.load(open(path)); old.update(result, cases=CASES, why=WHY, limits=LIMITS)
        save(path, old)
        print('added to', path)
    elif what != 'bench':
        path = os.path.join(here, 'layered-results.json') if what == 'all' else '/tmp/layered-%s.json' % what
        save(path, dict(label='MODEL RESULT, not a measurement. Lift of a layered scalp model: shapes and forces only.',
                        units='mm, N; stiffness in kPa except Et_* in MPa; lift = {distance from the loc axis in mm: lift of the skin in mm}',
                        cases=CASES, why=WHY, measured=MEASURED, limits=LIMITS, **result))
        print('written', path)
    print('time %.0f s' % (time.time() - t0))
