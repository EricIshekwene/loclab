"""Turn an exported LocLab browser pose into an offline Cycles still."""
from pathlib import Path
from contextlib import contextmanager
import argparse, json, re, math, subprocess, tempfile
import numpy as np
import bpy
from mathutils import Quaternion, Vector
import LocLab as ll
import build

ROOT = Path(__file__).resolve().parent
GATHER = ROOT/'lab'/'gather-export.cjs'
ORIGIN = np.array([0., 8., 53.])
# Match the calendar in lab/growth.js. Distinguish natural retention and service capture.
MAX_DAYS = round(120*365.2425)
MAX_GUIDE_MM = 27_000
MAX_COORD_MM = 30_000
MAX_SHAFT_STEPS = 4096


def checked(x, lo, hi):
    if type(x) not in (int, float) or not lo <= x <= hi:
        raise ValueError(f'Expected a number between {lo} and {hi}')
    return x


def vec(x, shape, bound=2500):
    a = np.asarray(x, dtype=float)
    if a.shape != shape or not np.isfinite(a).all() or np.abs(a).max() > bound:
        raise ValueError(f'Invalid numerical array. Expected shape {shape}')
    return a


def validate_growth(st, opts):
    """Check conservation. The Node replay verifies per-pore cycle integration."""
    h = st['history']
    day = opts['ageDays']
    service = opts.get('serviceDay', -1)
    if service > day:
        service = -1
    projection = checked(opts['projection'], .1, 1)
    capture = checked(opts.get('capture', .75), 0, 1)
    rate = checked(h['rate'], 0, .6)
    base = checked(h['baseLoose'], 3, 21)
    start = checked(h['baseLength'], 5, 650)
    natural = (opts.get('naturalLocking') and opts.get('coherentRoots')
               and opts.get('arealRoots') and opts.get('cohesion', 0) > 0)
    incorporated = 0
    if (opts.get('cycling') or natural) and opts.get('arealRoots') and day and not h.get('inactive'):
        attached = checked(h['attached'], 0, .6*day + 1.e-6)
        shed = checked(h['shed'], 0, .6*day + 1.e-6)
        produced = checked(attached + shed, 0, .6*day + 1.e-6)
        retained = checked(h['retained'], 0, shed + 1.e-6) if natural else 0
        added = (attached + retained)*projection
        if natural:
            incorporated = checked(h['natural'], 0, added + 1.e-6)
        limit = min(added-incorporated+capture*(base-3), capture*(base-3+produced*projection)) if natural else capture*(base-3+added)
        bound = checked(h['bound'], 0, max(0, limit)+1.e-6) if service >= 0 else 0
    else:
        produced = day*rate
        added = produced*projection
        bound = 0 if service < 0 else capture*(base + rate*service*projection - 3)
    loose = base + added - bound - incorporated
    expected = dict(day=day, serviceDay=service, produced=produced,
                    added=added, bound=bound, loose=loose)
    if (any(type(h.get(k)) not in (int, float) or not math.isclose(h[k], v, rel_tol=0, abs_tol=1.e-6)
            for k,v in expected.items()) or abs(st['L']-start-added) > 1.e-6
            or abs(st['traits']['growth']-loose) > 1.e-6):
        raise ValueError('Inconsistent growth history for '+st['id'])


def load(path):
    if not path.is_file() or path.suffix.lower() != '.json':
        raise ValueError('Expected a local .json file')
    # A long full head can have 481 guide points per loc, each with a
    # separate rest position, current position and velocity.
    if path.stat().st_size > 268_435_456:
        raise ValueError('Expected an individual case no larger than 256 MiB')
    data = json.loads(path.read_text(encoding='utf8'))
    opts, strands, cam = data['settings'], data['strands'], data['camera']
    for name, low, high in [('width', .5, 2), ('depth', .5, 2), ('stage', 0, 4),
                            ('gravity', 0, 40), ('frizz', 0, 2), ('part', 0, 2),
                            ('variation', 0, 2), ('growth', 0, 50)]:
        checked(opts[name], low, high)
    if 'cohesion' in opts:
        checked(opts['cohesion'], 0, 2)
    for key in ('naturalLocking','joinRoots','balancedOverhang'):
        if key in opts and type(opts[key]) is not bool:
            raise ValueError('Invalid locking flag')
    for key in ('curl','finish','tip'):
        if key in opts:
            checked(opts[key], 0, 1)
    for key, low in [('ageDays',0), ('serviceDay',-1), ('separationDay',-1)]:
        if key in opts and (type(opts[key]) != int or not low <= opts[key] <= MAX_DAYS):
            raise ValueError(f'Invalid growth date for {key}')
    if type(opts['stage']) != int or type(opts['patch']) != bool or type(opts['cross']) != bool:
        raise ValueError('Use an integer stage and boolean patch / cross settings')
    if not 2 <= len(strands) <= 256 or len(strands) != (2 if opts['patch'] else opts['count']):
        raise ValueError('Unexpected number of strands')
    if 'independentPair' in opts or type(data.get('independentPair', False)) is not bool:
        raise ValueError('Expected a top-level boolean independentPair flag')
    if data.get('independentPair'):
        if (data.get('version') != 'LocLab.3' or not opts['patch'] or data.get('background') != []
                or data.get('pair') != [st['id'] for st in strands]):
            raise ValueError('An independent pair requires two ordered patch guides and no background')
    ids = set()
    for st in strands:
        label = st['id']
        if not re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9_.:-]{0,39}', label) or label in ids:
            raise ValueError('Unexpected or duplicate loc ID')
        ids.add(label)
        if 'traits' in st:
            traits = st['traits']
            if not isinstance(traits, dict):
                raise ValueError(f'Invalid local traits at {label}')
            for key in ('growth','frizz','curl','tip','finish','texture'):
                if key in traits:
                    bounds = (3,MAX_GUIDE_MM) if key == 'growth' else (0,1)
                    checked(traits[key], *bounds)
        checked(st['seed'], 0, 2**32-1)
        checked(st['L'], 5, MAX_GUIDE_MM)
        if 'history' in st:
            validate_growth(st, opts)
        elif opts.get('ageDays', 0) > 0:
            raise ValueError('Missing growth history for '+label)
        checked(st['r'], .1, 30)
        k = len(st['line'])
        if not 3 <= k <= 512:
            raise ValueError('Expected 3–512 samples per loc')
        path_mm = vec(st['line'], (k, 3), MAX_COORD_MM)
        p = vec(st['p'], (3,))
        vec(st['n'], (3,), 2)
        x,y,w,h = vec(st['box'], (4,), 4)
        if min(abs(w),abs(h)) < 1e-5 or abs(x)+abs(w)*.5 >= math.pi/2:
            raise ValueError('Invalid scalp cell')
        if (vec(st['radii'], (k,), 50) < 0).any() or np.linalg.norm(path_mm[0]-p) > .05:
            raise ValueError(f'Invalid radius or detached guide at {label}')
    validate_probes(data)
    validate_released(data)
    if 'head' in data:
        vec(data['head']['position'], (3,))
        q = vec(data['head']['quaternion'], (4,), 1.001)
        if abs(np.linalg.norm(q)-1) > .001:
            raise ValueError('Expected unit head quaternion in XYZW order')
    checked(cam['aspect'], .12, 8)
    checked(cam['height'], 1, 260_000)
    vec(cam['center'], (3,), 200_000)
    checked(cam['pitch'], -math.pi, math.pi)
    checked(cam['yaw'], -1e6, 1e6)
    return data


def validate_probes(data):
    """Validate exported test hairs without moving them to inferred roots."""
    probes = data.get('probes', [])
    if not isinstance(probes,list) or len(probes) > 2:
        raise ValueError('Expected at most two test hairs')
    if not probes:
        return
    pair = data.get('pair')
    guides = {s['id']:s for s in data['strands']}
    if (not isinstance(pair,list) or len(pair) != 2 or pair[0] == pair[1]
            or not all(isinstance(k,str) and k in guides for k in pair)):
        raise ValueError('Probes require two distinct active pair IDs')
    owners = dict(zip(('F01','F02'),pair))
    for test in probes:
        if not isinstance(test,dict):
            raise ValueError('Malformed test hair')
        key = test.get('id')
        if not isinstance(key,str) or key not in owners or test.get('fromId') != owners[key]:
            raise ValueError('Unknown, duplicate or misassigned test hair')
        owner = owners.pop(key)
        line = test.get('line')
        if (not isinstance(line,list) or not 2 <= len(line) <= 2000
                or not all(isinstance(p,list) and len(p)==3 and
                           all(type(x) in (float,int) for x in p) for p in line)):
            raise ValueError(f'Invalid test hair coordinates at {key}')
        points = vec(line,(len(line),3))
        if np.linalg.norm(points[0]-guides[owner]['line'][1]) > .0005:
            raise ValueError(f'{key} must begin at the second guide sample of {owner}')
        if np.max(ll.norm(np.diff(points,axis=0))) < 1e-6:
            raise ValueError(f'Zero-length test hair at {key}')


def validate_released(data):
    """Mirror the browser's filament invariants, including archived controls."""
    released = data.get('released', [])
    if not isinstance(released, list) or len(released) > 32:
        raise ValueError('Expected at most 32 released hairs')
    if not released:
        return
    owners = {s['id'] for s in data['strands']}
    owners.update(s['id'] for s in data.get('background', [])
                  if isinstance(s, dict) and isinstance(s.get('id'), str))
    seen = set()
    flexures = {'illustrative': 1.4e8, 'switchHair': 1.23e9}

    def array(x, shape):
        # Do not allow booleans or numeric strings to become coordinates.
        if not isinstance(x,list) or len(x) != shape[0]:
            raise ValueError('Invalid released hair array')
        if len(shape) == 1:
            if not all(type(v) in (float,int) for v in x):
                raise ValueError('Expected real numbers in released hair')
        elif not all(isinstance(row,list) and len(row) == shape[1] and
                     all(type(v) in (float,int) for v in row) for row in x):
            raise ValueError('Expected point triples in released hair')
        return vec(x,shape)

    for hair in released:
        if not isinstance(hair,dict) or not isinstance(hair.get('state'),dict):
            raise ValueError('Malformed released hair')
        owner, serial, key = hair.get('owner'), hair.get('serial'), hair.get('id')
        if (not isinstance(owner,str) or owner not in owners
                or type(serial) != int or not 0 <= serial < 2**31
                or key != f'{owner}/H{serial+1:04d}' or key in seen):
            raise ValueError('Unknown, duplicate or misassigned released hair')
        seen.add(key)
        state = hair['state']
        diameter = checked(hair.get('diameterMm'), .01, .3)
        rate = checked(hair.get('rate'), 0, .6)
        material = hair.get('material')
        if (type(hair.get('paused')) != bool or (hair['paused'] and rate != 0)
                or not isinstance(material,str) or material not in flexures
                or state.get('effectiveFlexure') != flexures[material]
                or state.get('diameterMm') != diameter):
            raise ValueError(f'Inconsistent released hair properties at {key}')
        extra = checked(state.get('looseMm'), 0, 100)
        if 'frame' not in state:
            raise ValueError(f'Missing filament frame at {key}')
        frame = state['frame']
        if frame is not None:
            if not isinstance(frame,dict):
                raise ValueError(f'Invalid filament frame at {key}')
            array(frame.get('position'), (3,))
            q = array(frame.get('quaternion'), (4,))
            if abs(np.linalg.norm(q)-1) >= 1e-5:
                raise ValueError(f'Invalid filament orientation at {key}')
        count = len(state['line']) if isinstance(state.get('line'),list) else 0
        if not 2 <= count <= 8192:
            raise ValueError(f'Expected 2–8192 samples at {key}')
        normal = array(state.get('normal'), (3,))
        lengths = array(state.get('lengths'), (count-1,))
        line = array(state['line'], (count,3))
        rest = array(state.get('rest'), (count,3))
        velocity = array(state.get('velocity'), (count,3))
        if (abs(np.linalg.norm(normal)-1) > 1e-7 or np.any(lengths < 1e-7)
                or not extra < sum(state['lengths']) <= 2400
                or not np.array_equal(line[0],rest[0]) or np.any(velocity[0])
                or np.max(ll.norm(velocity)) > 2250+1e-6):
            raise ValueError(f'Invalid pin, velocity or length at {key}')
        for points in (line,rest):
            if (np.min((points-points[0])@normal) < -1e-7
                    or np.max(np.abs(ll.norm(np.diff(points,axis=0))-lengths)) > 1e-7):
                raise ValueError(f'Invalid scalp plane or segment length at {key}')


def transform(p, scale):
    return (p - ORIGIN) * scale + ORIGIN



@contextmanager
def browser_groom(data):
    """Replay the offline JS groom and read a single section at a time."""
    if not data['settings'].get('arealRoots'):
        yield None, lambda _:None
        return
    scratch = ROOT/'.tmp'
    scratch.mkdir(exist_ok=True)
    with tempfile.TemporaryFile(dir=scratch) as stream:
        try:
            subprocess.run(['node',str(GATHER)],input=json.dumps(data,allow_nan=False).encode(),
                           stdout=stream,check=True)
        except (FileNotFoundError,subprocess.CalledProcessError) as exc:
            raise RuntimeError('The area-based groom needs Node.js 24, Three.js and the original case settings. See CASE_RENDER.md.') from exc
        stream.seek(0)
        header = json.loads(stream.readline(4096))
        if (header['format'] != 'LocLab.Gather.1' or header['sections'] != len(data['strands'])
                or header['depths'] != (135*167 if data['settings']['patch'] else 0)):
            raise ValueError('Unexpected browser groom format')
        shell = np.fromfile(stream,'<f8',header['depths']).reshape(-1,135)

        def section(label):
            info = json.loads(stream.readline(4096))
            n,pts = info['n'],info['points']
            if info['id'] != label or not 0 <= n <= info['total'] or not 2 <= pts <= 8192:
                raise ValueError('Unexpected groom dimensions at '+label)
            meta = np.fromfile(stream,'<f8',n*9).reshape(n,9)
            if info.get('generations'):
                info['_generation'] = np.fromfile(stream,'<u4',n)
            xyzw = np.fromfile(stream,'<f4',n*pts*4).reshape(n,pts,4)
            omitted = {h['serial'] for h in data.get('released',[]) if h['owner'] == label}
            missing = set(info.get('empty', []))
            if missing.intersection(omitted):
                raise ValueError('A released hair is absent at '+label)
            expected = [k for k in range(info['total']) if k not in omitted and k not in missing]
            if (not np.array_equal(meta[:,0],expected) or not np.isfinite(meta).all()
                    or not np.isfinite(xyzw).all() or np.any(xyzw[:,:,3]<=0)
                    or np.any(xyzw[:,:,3] > meta[:,1,None]/2+1e-7)):
                raise ValueError('Invalid browser scalp data at '+label)
            if data['settings'].get('organicShaft'):
                count=info['wrap']['count']
                points=info['wrap']['points']
                if not (1<=count<=1024 and 2<=points<=MAX_SHAFT_STEPS):
                    raise ValueError('Unexpected winding dimensions at '+label)
                outer=np.fromfile(stream,'<f4',count*points*4).reshape(count,points,4)
                if (not np.isfinite(outer).all() or np.min(outer[:,:,3])<0
                        or np.max(outer[:,:,3])>.1 or np.max(np.abs(outer[:,:,:3]))>MAX_COORD_MM):
                    raise ValueError('Invalid winding data at '+label)
                info['_outer']=outer
            return info,meta,xyzw

        yield shell,section
        if stream.read(1):
            raise ValueError('Unread browser hair samples')


def shell_point(shell,x,y,delta=None):
    """The same first-hit angular surface as lab/grid.js, in local mm."""
    X,Y = (x+1.34)*50,(y+1.12)*50
    i,j = math.floor(X),math.floor(Y)
    r,t = X-i,Y-j
    radius = ((1-t)*((1-r)*shell[j,i]+r*shell[j,i+1])
              +t*((1-r)*shell[j+1,i]+r*shell[j+1,i+1]))
    if delta is not None:
        xx,yy=(x+1.34)*400,(y+1.12)*400
        ii,jj=math.floor(xx),math.floor(yy)
        r,t=xx-ii,yy-jj
        radius+=.001*((1-t)*((1-r)*delta[jj,ii]+r*delta[jj,ii+1])
                      +t*((1-r)*delta[jj+1,ii]+r*delta[jj+1,ii+1]))
    return ORIGIN+radius*np.array([math.sin(x),math.sin(y)*math.cos(x),math.cos(y)*math.cos(x)])


def patch_surface(tree, strands, scale, shell=None, refine=False):
    """Join the angular cells along their common edge, including T junctions."""
    delta=None
    if refine:
        raw=(ROOT/'lab/skin-correction.js').read_text().split('const entries=',1)[1].splitlines()[0]
        items=np.array(json.loads(raw),dtype=np.int32).reshape(-1,2)
        delta=np.zeros((1329,1073),np.int32)
        delta.flat[items[:,0]]=items[:,1]
    bounds = []
    for st in strands:
        x, y, w, h = st['box']
        bounds.append((x-abs(w)/2, x+abs(w)/2, y-abs(h)/2, y+abs(h)/2))

    # Include the exact edge positions first. This keeps adjacent irregular
    # cells watertight without filling the gap to their bounding rectangle.
    def coordinates(ix):
        edges = sorted({round(b[j], 8) for b in bounds for j in (ix, ix+1)})
        if shell is not None:
            # Insert every interpolation knot of the browser surface. Share
            # indices across cells, including on staggered T junctions.
            cuts = {i/50 for i in range(-68,112) if edges[0] < i/50 < edges[-1]}
            edges = sorted(set(edges)|cuts)
        knots = [edges[0]]
        for a, b in zip(edges, edges[1:]):
            spacing = .002 if shell is not None else .006
            steps = min(120, max(1, math.ceil((b-a)/spacing)))
            knots.extend(np.linspace(a,b,steps+1)[1:])
        return knots

    xs, ys = coordinates(0), coordinates(2)
    verts, faces, indices = [], [], {}
    def index(i,j):
        if (i,j) not in indices:
            indices[i,j] = len(verts)
            pts = (shell_point(shell,xs[i],ys[j],delta) if shell is not None
                   else ll.lookup(tree,xs[i],ys[j])[0])
            verts.append(transform(pts,scale))
        return indices[i,j]

    for j, (y0,y1) in enumerate(zip(ys,ys[1:])):
        y = (y0+y1)/2
        for i, (x0,x1) in enumerate(zip(xs,xs[1:])):
            x = (x0+x1)/2
            if any(a <= x <= b and c <= y <= d for a,b,c,d in bounds):
                faces.append([index(i,j),index(i+1,j),index(i+1,j+1),index(i,j+1)])
    if not faces:
        raise ValueError('No area in exported patch')
    # Bake head shape before adding thickness so a wider head has the same
    # nominal backing depth. Winding follows increasing x then scalp angle.
    support = ll.mesh('Support',verts,faces,'Scalp',bpy.context.scene.collection)
    mod = support.modifiers.new('Backing | 2.5 mm','SOLIDIFY')
    mod.thickness = .0025
    mod.offset = -1.
    return support


def facial_hair(tree, head):
    """Mint-specific Mac handoff detail, parented to the unscaled head."""
    rng = np.random.default_rng(7012)
    collection = bpy.data.collections.new('06   Facial detail')
    bpy.context.scene.collection.children.link(collection)

    def add(name, lines, radii):
        if lines:
            ob = ll.curves(name,np.array(lines),np.array(radii),'Filament',collection)
            ob.parent = head

    def face(x,z):
        pt = tree.ray_cast((x,-180,z),(0,1,0))[0]
        return np.array(pt) if pt is not None else None

    t = np.linspace(0,1,10)[:,None]
    for sign, side in [(-1.,'L'),(1.,'R')]:
        lines, radii = [], []
        for _ in range(640):
            x = rng.uniform(14,48)
            height = np.interp(x,[14,22,35,42,48],[45,48,50.1,51,49.2])
            spread = np.interp(x,[14,22,35,42,48],[1,2.,1.8,1.34,.65])
            z = height+np.clip(rng.normal(),-2.2,2.2)*spread
            x2 = x+rng.uniform(2.3,5.7)
            z2 = z+np.interp(x,[14,22,39,45,48],[2.7,1.45,.22,-.75,-2])+rng.normal()*.62
            a,d = face(sign*x,z),face(sign*x2,z2)
            if a is None or d is None:
                continue
            hair = a+t*(d-a)+np.sin(t*np.pi)*[0,-rng.uniform(.32,1.18),rng.uniform(.08,.78)]
            lines.append(hair)
            radii.append(rng.uniform(.032,.063)*(1-.9*t[:,0]**2))
        add('Eyebrow '+side,lines,radii)
        lines, radii = [], []
        for _ in range(102):
            x = rng.uniform(22,44.8)
            z = np.interp(x,[22,25,29,32,36,41,44.8],[32.4,34.8,36.,36.7,36.7,35.8,33.6])+rng.normal()*.21
            a = face(sign*x,z)
            if a is None:
                continue
            lines.append(a+t*[sign*(.25+(x-22)*.106),-rng.uniform(2.5,4.6),.66]
                         +t**2*[sign*.3,.65,rng.uniform(.55,1.95)])
            radii.append(rng.uniform(.035,.055)*(1-.87*t[:,0]**2))
        add('Upper lashes '+side,lines,radii)
    lines, radii = [], []
    t = np.linspace(0,1,5)[:,None]
    for _ in range(5600):
        x = rng.uniform(-57,57)
        z = rng.uniform(-77,-13 if abs(x)<28 else 12)
        if abs(x)<34 and (-50<z<-25 or z>-16):
            continue
        pt,n,_,_ = tree.ray_cast((x,-180,z),(0,1,0))
        if pt is None or pt.y>-32:
            continue
        lines.append(np.array(pt)+t*(np.array(n)*.43+np.array([rng.normal()*.24,0,-.85]))*rng.uniform(.3,1.45))
        radii.append(rng.uniform(.015,.038)*(1-.87*t[:,0]**2))
    add('Vellus',lines,radii)

def gathered_curves(name,anchor,groom,fibres):
    """One polyline per serial, including true half-widths at both ends."""
    info,meta,xyzw = groom
    if not len(meta):
        return None
    xyz = xyzw[:,:,:3]-anchor
    ob = ll.curves('Gather '+name,xyz,xyzw[:,:,3],'Filament',fibres)
    ob.data.set_types(type='POLY')
    ob['source'] = 'LocLab.Gather.1'
    ob['follicles'] = info['total']
    ob['empty_pores'] = len(info.get('empty', []))
    ob['released'] = info['total']-info['n']-ob['empty_pores']
    if '_generation' in info:
        gen = ob.data.attributes.new('generation','INT','CURVE')
        gen.data.foreach_set('value',np.ascontiguousarray(info['_generation'], dtype=np.int32))
    ob['area_mm2'] = info['area']
    ob['day_zero_reference'] = info['hasStart']
    ob['max_budget_error_mm'] = info['maxMismatch']
    # owner/H + (serial + 1), padded to at least four decimal digits. This
    # serial survives omissions, unlike the Blender curve array index.
    for i,(key,kind,dtype) in enumerate([
            ('serial','INT',np.int32),('diameter_mm','FLOAT',np.float32),
            ('growth_rate_mm_day','FLOAT',np.float32),('paused','BOOLEAN',np.bool_),
            ('length_mm','FLOAT',np.float32),('excursion_mm','FLOAT',np.float32)]):
        attr = ob.data.attributes.new(key,kind,'CURVE')
        attr.data.foreach_set('value',np.ascontiguousarray(meta[:,i],dtype=dtype))
    norm = ob.data.attributes.new('follicle_normal','FLOAT_VECTOR','CURVE')
    norm.data.foreach_set('vector',ll.flat(meta[:,6:]))
    pts = np.empty(xyz.size,np.float32)
    ob.data.attributes['position'].data.foreach_get('vector',pts)
    radii = np.empty(xyzw[:,:,3].size,np.float32)
    ob.data.attributes['radius'].data.foreach_get('value',radii)
    if (not positions_match(pts.reshape(xyz.shape)*1000,xyz) or
            np.max(np.abs(radii*1000-xyzw[:,:,3].ravel()))>1e-7):
        raise ValueError('Browser hair mismatch at '+name)
    return ob


def shaft_samples(length, segments, patch):
    """Include each guide point and retain fine rings at both ends of long locs."""
    spacing = .36 if patch else .59
    steps = max(1, math.ceil(length / (segments*spacing)))
    if steps*segments <= MAX_SHAFT_STEPS:
        return np.linspace(0, 1, steps*segments+1)
    # Keep the first and last 100 mm detailed. Use the remainder of the
    # budget for equal subdivisions of the intervening guide segments.
    edge = min(segments//4, math.ceil(100*segments/length))
    fine = min(steps, MAX_SHAFT_STEPS // max(1, 4*edge))
    middle = segments-2*edge
    coarse = (MAX_SHAFT_STEPS-2*edge*fine) // middle
    u = edge/segments
    return np.concatenate([np.linspace(0, u, edge*fine, endpoint=False),
                           np.linspace(u, 1-u, middle*coarse, endpoint=False),
                           np.linspace(1-u, 1, edge*fine+1)])


def positions_match(actual, expected):
    # Blender stores metres in float32. Keep the original sub-micron check
    # at the scalp and account for rounding after long guide transforms.
    tolerance = np.maximum(.0005, 4*np.finfo(np.float32).eps*ll.norm(expected))
    return np.all(ll.norm(actual-expected) <= tolerance)


def compact_fibres(name, seed, shell, centre, rings, radius, base_radius, fibres):
    """Short exposed intervals of compacted material in macro views.

    Walk directly on the actual distorted shell grid. Both ends disappear
    beneath it. No extra follicles, growth credits or physical bonds result.
    """
    random = np.random.default_rng(seed ^ 0x5BE19D11)
    steps, sides = shell.shape[:2]
    # Sample by lateral area. The polygonal radius can vary strongly at a
    # taper or bud. Never seed the open area between scalp and shaft.
    edges = np.linalg.norm(np.roll(shell,-1,axis=1)-shell,axis=2)
    bands = .5*(edges[1:]+edges[:-1]).sum(axis=1)*np.diff(rings)
    area = float(bands.sum())
    if area < 1:
        return
    # Render detail represents short exposed pieces, not complete hairs.
    count = int(math.ceil(2.1*area))
    order = random.choice(steps-1, count, p=bands/area)
    def draw(a,b):
        return random.uniform(a,b,(count,1))
    start = .5*(rings[order]+rings[order+1])[:,None]
    phase = draw(0,2*np.pi)
    direction = draw(.20,1.52)*np.where(draw(0,1)<.29,-1,1)
    time = np.linspace(-.5,.5,41)[None,:]
    x = draw(4.,9.5)*time
    local_r = np.maximum(.5*base_radius,np.interp(start,rings,radius))
    curl = phase+x*draw(1.08,2.94)
    flex = draw(.10,.43)*np.sin(curl)+.053*np.sin(2.71*curl+phase)
    along = x*np.cos(direction)+flex*np.sin(direction)
    around = x*np.sin(direction)-flex*np.cos(direction)
    s = start+along
    u = np.interp(s,rings,np.arange(steps))
    a = np.minimum(u.astype(int),steps-2)
    q = (u-a)[...,None]
    # The angular stride includes each particular shaft's helical drift.
    j = draw(0,sides)+sides*around/(2*np.pi*local_r)
    b = np.floor(j).astype(int)
    h = (j-b)[...,None]
    b %= sides
    d = (b+1)%sides
    surface = ((1-h)*shell[a,b]+h*shell[a,d])*(1-q)+((1-h)*shell[a+1,b]+h*shell[a+1,d])*q
    axis = centre[a]*(1-q)+centre[a+1]*q
    normal = ll.unit(surface-axis)
    embed = ll.blend((.5-np.abs(time))/.17)
    lift = (.065+draw(.03,.125)*np.cos(curl)+.025*np.cos(2.43*curl))
    scale = ll.blend(np.interp(s,rings,radius)/max(.1,.56*base_radius))
    offset = scale*(embed*lift-.14*(1-embed))
    xyz = surface+normal*offset[...,None]
    widths = draw(.026,.043)*scale*(.46+.54*embed)
    valid = (s.min(axis=1)>rings[0]) & (s.max(axis=1)<rings[-1]) & (widths.min(axis=1)>.002)
    if not valid.any():
        return
    ob = ll.curves('Compacted '+name,xyz[valid],widths[valid],'Filament',fibres)
    ob['source']='Synthetic short intervals on the packed shaft surface'
    ob['follicles']=0
    ob['section']=name
    return ob


def make_loc(rec, opts, tree, scale, collections, roots_only, groom=None):
    roots, shafts, fibres, guides, parts = collections
    name = rec['id']
    anchor = np.array(rec['p'])
    line = np.array(rec['line']) - anchor
    length, r = rec['L'], rec['r']
    seed = int(rec['seed'])
    rng = np.random.default_rng(seed)
    traits = rec.get('traits', {})
    # Read local settings without mutating the original case or adjacent locs.
    opts = {**opts, **{key:traits[key] for key in ('growth','frizz','curl','tip','finish')
                       if key in traits}}
    patch, frizz, var = opts['patch'], opts['frizz'], opts['variation']
    texture = traits.get('texture',0.)
    # Keep this stream separate so changing texture does not reroll the pose,
    # original fibre paths or any of the v2 procedural draws.
    detail = np.random.default_rng(seed ^ 0x1F3128A3)
    curl = opts.get('curl', [.88,.65,.54,.4,.34][opts['stage']])
    finish = opts.get('finish', .6)
    tip_looseness = opts.get('tip', .45)
    knots = np.linspace(0, 1, len(line))

    phi = rng.uniform(-np.pi,np.pi)
    if texture:
        # Uneven compaction over several millimetres. Interpolate a few
        # seeded control points to give adjacent rings a shared profile.
        key_t = np.linspace(0,1,max(5,round(length/9)))
        packing = detail.uniform(-.09,.075,len(key_t))
        drift = detail.uniform(-.85,.85,len(key_t))
        def undulate(t, values):
            f = t*(len(values)-1)
            k = np.minimum(f.astype(int),len(values)-2)
            return texture*(values[k]+(values[k+1]-values[k])*ll.blend(f-k))

    def shaft_taper(t):
        if opts.get('cycling') or rec.get('history', {}).get('natural', 0):
            neck = min(opts['growth']*.56, max(3., r*1.6))
            return ll.blend((t*length-opts['growth']+neck)/max(2.1, neck*1.22))
        return ll.blend((t*length-.44*opts['growth'])/max(2.1,.68*opts['growth']))

    def rad(t):
        base = np.interp(t,knots,rec['radii'])*(.95+.055*np.sin(phi+t*length*.65))
        if texture:
            base *= 1+undulate(t,packing)
        if groom is not None:
            base *= shaft_taper(t)
        return np.where(t>.91,np.maximum(base,r*.77*ll.blend((1-t)*length/(r*.93))),base)

    def surface_frame(t):
        c,u,v = ll.frame(line,t)
        # Same art-direction envelope as the browser. Coiling moves the
        # visible shaft only. Guide samples remain unchanged for analysis.
        x = t*length
        amplitude = curl*(1.55 if opts['stage']==0 else .85)*ll.blend(x/12)*(1+1.4*t*t)
        phase = x*.69+phi
        if texture:
            phase += undulate(t,drift)
        return c+amplitude[...,None]*ll.polar(phase,u,v),u,v

    root = bpy.data.objects.new(name, None)
    roots.objects.link(root)
    root.location = anchor * .001
    root.empty_display_type = 'CIRCLE'
    root.empty_display_size = .002
    root['section'] = name
    root['seed_uint32'] = str(seed)
    root['target_mm'] = length
    root['diameter_mm'] = 2*r
    root['box_rad'] = rec['box']
    if rec.get('links'):
        root['shared_roots_json'] = json.dumps(rec['links'], separators=(',', ':'))
    for key,value in rec.get('history',{}).items():
        if key in ('baseLoose','baseLength','loose','bound','added','produced','day','serviceDay','rate',
                   'attached','shed','renewals','maxLive','retained','natural','manualRetained','encounters'):
            root['growth_'+key]=float(value)
    if traits:
        root['growth_mm'] = float(opts['growth'])
        for key, value in [('frizz',frizz),('curl',curl),('tip',tip_looseness),
                           ('finish',finish),('texture',texture)]:
            root[key] = float(value)

    def child(ob):
        ob.parent = root
        ob['section'] = name
        return ob

    guide = child(ll.curves('Guide '+name, line[None], .10, 'Copper', guides))
    guide.hide_render = True
    guide.hide_set(True)
    edge = np.linspace(-.5, .5, 14)
    side = np.full_like(edge, .5)
    square = np.column_stack([np.r_[edge,side,-edge,-side], np.r_[side,-edge,-side,edge]])
    border = transform(ll.points(tree,rec['box'],square), scale)[None]
    grid = ll.curves('Boundary '+name, border + ll.unit(border-ORIGIN)*.25,
                     .08, 'Copper', parts)
    grid.hide_render = True
    grid.hide_set(True)

    # Each original sample has a corresponding ring on the visual shaft.
    shell_t = shaft_samples(length, len(line)-1, patch)
    t = shell_t
    count = len(t)
    c, u, v = surface_frame(t)
    sides = 24 if patch else 18
    x = t[:,None]*length
    hand = 1 if rng.random() > .5 else -1
    # Correlated helical ridges, with a per-loc pitch and handedness.
    pitch = hand * (.052 + curl*rng.uniform(.24,.60))
    theta = np.arange(sides)[None,:]*(2*np.pi/sides) + x*pitch + phi
    contour = (.922 + (.024+.044*curl)*np.sin(3*theta-x*pitch*2.1)
               + .024*np.cos(5*theta-x*.23) + rng.normal(0,.022-.008*finish,theta.shape))
    if texture:
        # Flatten each section along a slowly changing axis. The spiral
        # ridges can drift across that axis instead of repeating in lockstep.
        axis = phi + undulate(t,drift)[:,None]
        contour += texture*(.048*np.cos(2*(theta-axis))
                           +.026*np.sin(6*theta-2*axis+x*.49))
    radius = rad(t)
    shell = c[:,None,:] + (radius[:,None]*contour)[...,None]*ll.polar(theta,u[:,None,:],v[:,None,:])
    # One apex per zero-radius endpoint. Capping a collapsed ring creates a
    # zero-area polygon and overlapping vertices at the scalp or tip.
    rings = np.flatnonzero(radius > 0)
    if not len(rings):
        raise ValueError('No positive shaft radius for '+name)
    first, last = int(rings[0]), int(rings[-1])
    if patch and not roots_only and opts.get('naturalLocking') and groom is not None:
        # Use the compacted interior only, without displacing any exported
        # root paths, windings, guide points or measured hair endpoints.
        exposed = compact_fibres(name,seed,shell,c,t*length,radius,r,fibres)
        if exposed is not None:
            child(exposed)
    shell = shell[first:last+1].reshape(-1,3)
    faces = ll.quads(last-first+1,sides,True)
    for root_end, tapered, base in [(True,first>0,0),(False,last<count-1,(last-first)*sides)]:
        rim = list(range(base,base+sides))
        if root_end:
            rim.reverse()
        if tapered:
            apex = len(shell)
            shell = np.vstack([shell,c[first-1 if root_end else last+1]])
            faces.extend([apex,a,b] for a,b in zip(rim,rim[1:]+rim[:1]))
        else:
            faces.append(rim)
    core = child(ll.mesh('Core '+name,shell,faces,'Kink '+str(seed%3),shafts))

    shaft_rng = rng
    if groom is not None:
        gathered = gathered_curves(name,anchor,groom,fibres)
        if gathered:
            child(gathered)
        batches,widths = [],[]
    else:
        # Root fibres are gathered in small neighbouring tufts. Varying the
        # sampled area leaves an exposed scalp lane between neighbouring cells.
        # Each exported section owns exactly one cell, at every count.
        area_scale = math.sqrt(abs(rec['box'][2]*rec['box'][3])/.0412)
        tufts = round((126 if texture else (130 if patch else 78))*np.clip(area_scale,.70,2.3))
        if texture:
            rng = np.random.default_rng(seed ^ 0xD846AA)
        n = tufts*6
        edge = .422-.025*opts['part']
        uv = np.repeat(rng.uniform(-edge,edge,(tufts,2)),6,axis=0)
        uv += rng.normal(0,.019+.022*(1-finish)+.008*frizz,(n,2))
        if texture:
            # Bias small groups together without relocating the exported root
            # or borrowing scalp from neighbouring sections.
            offset = rng.normal(0,.017,(tufts,2)).repeat(6,axis=0)
            spread = rng.uniform(.61,1.15,(tufts,1)).repeat(6,axis=0)
            uv *= 1 + texture*(spread-1)
            uv[:,0] += texture*rng.uniform(-.14,.14)*uv[:,1]
            uv *= 1-.36*texture*np.abs(uv[:,::-1])**2
            uv += texture*(1.4-finish)*offset
        uv = np.clip(uv,-.486,.486) if texture else np.clip(uv,-edge-.018,edge+.018)
        feet = transform(ll.points(tree,rec['box'],uv),scale) - anchor
        z = np.linspace(0,1,44)[None,:]
        t = z*np.minimum(.86,(opts['growth']+rng.uniform(2,7,(n,1)))/length)
        c,u,v = surface_frame(t)
        angle = np.arctan2(feet@v[0,0],feet@u[0,0])[:,None]
        angle = angle + hand*z*rng.uniform(.65,2.7,(n,1))*(.84+.41*curl)
        target = c+ll.polar(angle,u,v)*r*rng.uniform(.30,1.14-.22*finish,(n,1,1))
        phase = rng.uniform(0,2*np.pi,(n,1))
        loop = ll.polar(phase+z*rng.uniform(12,34,(n,1)),u,v)
        q = ll.blend(z**(1.04-.31*finish))[...,None]
        lift = (loop*rng.uniform(.12,.42+.56*frizz,(n,1,1))*(1.35-.78*finish)
                + np.array(rec['n'])*rng.uniform(1.2,4.6-finish,(n,1,1)))
        if texture:
            group = rng.uniform(-1,1,(tufts,1)).repeat(6,axis=0)
            q = ll.blend(z**(1.04-.31*finish+texture*.19*group))[...,None]
            lift *= 1+texture*.26*group[...,None]
        gather = feet[:,None,:]*(1-q)+q*target+lift*np.sin(z*np.pi)[...,None]
        batches = [gather]
        widths = [rng.uniform(.040,.083,(n,1))*(1-.78*z**6)]

    rng = shaft_rng
    if roots_only:
        core.hide_render = True
        core.hide_set(True)
        # Clip the actual attachment, leaving its points in place.
        if groom is None:
            child(ll.curves('Gather '+name,gather[:,:22],widths[0][:,:22],'Filament',fibres))
        return root, guide

    # Irregular longitudinal fibres create broken highlights.
    n = 128 if patch else 60
    samples = max(10, int(length*2.5))
    t = np.linspace(0,1,samples) if samples <= MAX_SHAFT_STEPS else shell_t
    t = np.broadcast_to(t, (n,len(t)))
    c,u,v = surface_frame(t)
    x = t*length
    phase = rng.uniform(0,2*np.pi,(n,1))
    twist = phase + (pitch + rng.uniform(-.21,.20,(n,1)))*x
    k = phase + rng.uniform(1.3,3.4,(n,1))*x*(.75+.64*curl)
    d = rad(t)*(.995+.07*np.sin(k)+.076*np.cos(.44*k))+.13*np.sin(1.4*k)
    if texture:
        twist += undulate(t,drift)*detail.uniform(.2,1.1,(n,1))
        d += texture*.12*np.sin(phase+x*detail.uniform(.4,1.25,(n,1)))
    skin = c + ll.polar(twist+(.095+.23*curl)*np.sin(k*.32)+.094*np.cos(k),u,v)*d[...,None]
    batches.append(skin+rng.normal(0,.048,skin.shape))
    widths.append(rng.uniform(.036,.074,(n,1))*(1-.87*t**18))
    if groom is not None:
        # The procedural shaft detail begins where the compacted shell
        # emerges. It must not form a second painted-looking root bundle.
        widths[-1] *= shaft_taper(t)

    if groom is not None and '_outer' in groom[0]:
        # Preserve the independent procedural randomness for halo and tip
        # curves, but replace the whole former longitudinal layer. Hair
        # width comes from the browser ribbon's absolute half-width in mm.
        batches.pop()
        widths.pop()
        wrap = groom[0]['_outer']
        xyz = wrap[:,:,:3]-anchor
        radii = wrap[:,:,3]
        ob = child(ll.curves('Winding '+name,xyz,radii,'Filament',fibres))
        ob.data.set_types(type='POLY')
        ob['source']='LocLab.Winding.1'
        ob['production_key']=int(opts.get('productionKey',0))
        ob['samples_per_curve']=int(wrap.shape[1])
        pts=np.empty(xyz.size,np.float32)
        radbuf=np.empty(radii.size,np.float32)
        ob.data.attributes['position'].data.foreach_get('vector',pts)
        ob.data.attributes['radius'].data.foreach_get('value',radbuf)
        if (not positions_match(pts.reshape(xyz.shape)*1000, xyz) or
                np.max(np.abs(radbuf*1000-radii.ravel()))>1e-7):
            raise ValueError('Browser winding mismatch at '+name)
        print('Matched winding',name,len(xyz),'curves',radii.size,'points',flush=True)

    # Raised kinks and short coiled ends. Keep the halo finer than the shaft.
    n = min(4096, int(length*frizz*(4.4 if patch else 2.4)*[.8,1.4,1.24,1,.87][opts['stage']]))
    if n:
        z = np.linspace(0,1,30)[None,:]
        span = np.minimum(.83, rng.uniform(3,15,(n,1))/length)
        t = rng.uniform(0,1,(n,1))*(1-span)+span*z
        c,u,v = surface_frame(t)
        k = rng.uniform(0,2*np.pi,(n,1))
        w = k + z*rng.uniform(8,21,(n,1))
        d = rad(t)*.89 + .32*np.sin(w) + np.sin(z*rng.uniform(1.7,3.5,(n,1)))*rng.uniform(.22,1.2+frizz*1.7,(n,1))
        stray = c + ll.polar(k+z*rng.uniform(-2.5,2.5,(n,1))+.206*np.cos(w),u,v)*d[...,None]
        batches.append(stray+rng.normal(0,.04,stray.shape))
        widths.append(rng.uniform(.022,.047,(n,1))*(1-.93*z**4))
        if groom is not None:
            widths[-1] = widths[-1]*shaft_taper(t)

    # Curl a few filaments back across the final ring instead of pinching
    # every fibre into the same conical cut point.
    n = round((124 if patch else 84)*(.73+.58*tip_looseness))
    z = np.linspace(0,1,34)[None,:]
    start = rng.uniform(.55,1,(n,1))*min(.30,(r*2.5+3)/length)
    t = 1-start*(1-z)
    c,u,v = surface_frame(t)
    along = ll.unit(line[-1]-line[-2])
    phase = rng.uniform(0,2*np.pi,(n,1))
    swirl = phase+z*rng.uniform(4,14,(n,1))*(1.25-.65*tip_looseness)
    tail = rng.uniform(.15,.7+5.2*tip_looseness**2,(n,1))*(.6+var*.7)
    tuft = rng.uniform(.15,.78,(n,1)) * (.62 + .45*var*rng.random())
    d = (rad(t)*.73 + np.sin(z*np.pi)*r*.24 + z**3*tail*.23
         + ll.blend((z-.42)/.43)*r*tuft*(1-.26*z**7))
    tip = c+ll.polar(swirl,u,v)*d[...,None]+along*(z**3*tail)[...,None]
    if texture:
        # Fan a subset of ends sideways. A few circle back into the tuft.
        free = detail.random((n,1)) < (.12+.52*tip_looseness)
        direction = phase+detail.uniform(-1.6,1.6,(n,1))
        sweep = texture*free*tail*(.33+.54*tip_looseness)*z**3
        tip += ll.polar(direction+.48*np.sin(6*z+phase),u,v)*sweep[...,None]
        tucked = (~free)*detail.uniform(.25,.92,(n,1))
        tip -= along*(texture*tucked*tail*z**5)[...,None]
    batches.append(tip)
    widths.append(rng.uniform(.035,.068,(n,1))*(1-.91*z**6))
    child(ll.curves('Coils '+name, batches, widths,'Filament',fibres))
    return root, guide


def released_curves(data,objects):
    """One editable polyline per active follicle, without remapping its pin."""
    active = [h for h in data.get('released',[]) if h['owner'] in objects]
    if not active:
        return []
    collection = ll.collection('08   Released hairs')
    verify = []
    for hair in active:
        owner, key, state = hair['owner'], hair['id'], hair['state']
        parent = objects[owner][0]
        offset = np.array(parent.location)*1000
        relative = np.asarray(state['line']) - offset
        radius = hair['diameterMm']*.5
        ob = ll.curves(key,relative[None],radius,'Filament',collection)
        # Use straight segments between solver nodes so the length budget
        # survives editing and inspection without spline interpolation.
        ob.data.set_types(type='POLY')
        ob.parent = parent
        ob['hair_id'], ob['from_id'] = key, owner
        ob['serial'] = hair['serial']
        ob['diameter_mm'] = hair['diameterMm']
        ob['growth_rate_mm_day'] = float(hair['rate'])
        ob['paused'] = hair['paused']
        ob['material_model'] = hair['material']
        ob['effective_flexure_mm4_s2'] = float(state['effectiveFlexure'])
        ob['loose_mm'] = float(state['looseMm'])
        ob['length_mm'] = sum(state['lengths'])
        ob['pin_index'], ob['free_end_index'] = 0, len(relative)-1
        for attr, numbers in [('rest_local_m',np.asarray(state['rest'])-offset),
                              ('velocity_world_m_s',np.asarray(state['velocity']))]:
            values = ob.data.attributes.new(attr,'FLOAT_VECTOR','POINT')
            values.data.foreach_set('vector',ll.flat(numbers*.001))
        if any(abs(p.radius*1000-radius) > 1e-7 for p in ob.data.points):
            raise ValueError('Hair radius mismatch for '+key)
        verify.append(({'id':key,'line':state['line']},ob))
    return verify


def render(data,args,*,output=None):
    opts,cam = data['settings'],data['camera']
    patch = opts['patch']
    scale = np.array([opts['width'],opts['depth'],1.])
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version = 0
    scene = bpy.context.scene
    build.materials()
    bpy.ops.import_scene.gltf(filepath=str(ROOT/'mint.glb'))
    head = bpy.context.object
    head.name = 'Support'
    head.scale = (.155,)*3
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    tree = ll.tree(head)
    with browser_groom(data) as (shell,read_section):
        if patch:
            bpy.data.objects.remove(head,do_unlink=True)
            head = patch_surface(tree,data['strands'],scale,shell,opts.get('coherentRoots') and opts.get('wearDays',0)>0)
        else:
            build.skin(head)
            facial_hair(tree,head)
            head.scale = scale
            head.location.y = .008*(1-scale[1])
        build.studio(patch)
        groups = [ll.collection(n) for n in ('01   Roots','02   Locs','03   Fibres',
                                             '04   Centre guides','05   Part grid')]
        objects = {st['id']:make_loc(st,opts,tree,scale,groups,args.roots_only,read_section(st['id']))
                   for st in data['strands']}
    test_curves = {}
    if data.get('probes'):
        collection = ll.collection('07   Test hairs')
        for probe in data['probes']:
            key, owner = probe['id'], probe['fromId']
            line = np.asarray(probe['line'],dtype=float)
            parent = objects[owner][0]
            relative = line - np.array(parent.location)*1000
            # The first sample follows the owning root transform. The fine
            # end is free. Neither end is projected onto the visual mesh.
            width = .063*(1-.83*np.linspace(0,1,len(line))**4)
            ob = ll.curves(key,relative[None],width[None],'Filament',collection)
            ob.parent = parent
            ob['probe_id'],ob['from_id'] = key,owner
            ob['anchor_guide_index'] = 1
            ob['free_end_index'] = len(line)-1
            test_curves[key] = ob
    independent = released_curves(data,objects)
    bridge = data.get('crossing')
    if bridge is not None:
        if bridge['id'] != 'X01' or not opts['cross'] or not 2 <= len(bridge['line']) <= 2000:
            raise ValueError('Unexpected crossing data')
        x = vec(bridge['line'],(len(bridge['line']),3))
        obj = ll.curves('X01 | UNRESOLVED',x[None],.070,'Filament',groups[2])
        def owner(point, key):
            if bridge.get(key) in objects:
                return bridge[key]
            return min(data['strands'], key=lambda st:ll.norm(np.array(st['line'])-point).min())['id']
        start, end = owner(x[0],'fromId'), owner(x[-1],'toId')
        if data.get('version') == 'LocLab.3':
            if (bridge.get('status') != 'unresolved' or data.get('pair') != [start, end]
                    or bridge.get('fromIndex') != 1 or bridge.get('toIndex') != 2):
                raise ValueError('Invalid X01 trace')
            for ident, idx, point in [(start, 1, x[0]), (end, 2, x[-1])]:
                st = next(s for s in data['strands'] if s['id'] == ident)
                if ll.norm(point-np.asarray(st['line'][idx])) > .0005:
                    raise ValueError('Detached X01')
        obj.parent = objects[start][0]
        obj.location = -obj.parent.location
        obj['from_id'],obj['toward_id'] = start,end
        obj['status'] = 'UNRESOLVED'
    elif opts['cross']:
        raise ValueError('Enabled X01 requires an exported crossing line')
    # Coordinates inside the case describe an already deformed pose in
    # head-local mm. Transform once, around the same pivot as the browser.
    pose = data.get('head', {'position':[0,0,0], 'quaternion':[0,0,0,1]})
    x,y,z,w = pose['quaternion']
    q = Quaternion((w,x,y,z)).normalized()
    shift = np.array(pose['position'])
    pivot = bpy.data.objects.new('Head motion', None)
    scene.collection.objects.link(pivot)
    for ob in [head, *groups[0].objects, *groups[4].objects]:
        ob.parent = pivot
        ob.location -= Vector(ORIGIN*.001)
    pivot.location = (ORIGIN + shift)*.001
    pivot.rotation_mode = 'QUATERNION'
    pivot.rotation_quaternion = q
    pivot.empty_display_size = .018
    scene['completed_parts'] = 0
    scene.gravity = (0,0,-opts['gravity'])
    ll.write_text('Case.json',data)
    yaw,pitch,ratio = cam['yaw'],cam['pitch'],cam['aspect']
    target = np.array(cam['center'])
    direction = np.array([math.sin(yaw)*math.cos(pitch),-math.cos(yaw)*math.cos(pitch),math.sin(pitch)])
    # An orthographic camera can move back without changing framing.
    # Include the full guide span even during a tilt or a close-up.
    depth = np.dot(ORIGIN+shift-target, direction)
    span = max(st['L'] for st in data['strands'])+350
    distance = max(1200, depth+span)
    scene.camera = build.camera('Case view', target+direction*distance,target,cam['height']*max(1,ratio))
    scene.camera.data.clip_end = max(10, (distance-depth+span)*.001)
    if patch and opts.get('arealRoots'):
        centre = np.mean([h['p'] for h in data['strands']],axis=0)
        normal = ll.unit(np.mean([h['n'] for h in data['strands']],axis=0))
        tangent = ll.unit(np.array(data['strands'][1]['p'])-data['strands'][0]['p'])
        near = centre+normal*5
        view = ll.unit(normal*1.35-np.cross(normal,tangent))
        world = lambda p: np.array(q @ Vector(p-ORIGIN))+ORIGIN+shift
        build.camera('Crown macro',world(near+view*450),world(near),49)
    scene.render.resolution_x = round(args.size*min(1,ratio))
    scene.render.resolution_y = round(args.size/max(1,ratio))
    scene.cycles.samples = args.samples
    scene.cycles.use_denoising = True
    # Blend a small share of the noisy pass back for visible microfibres.
    if args.samples >= 12:
        scene.cycles.use_denoising = False
        scene.use_nodes = True
        tree = scene.node_tree
        tree.nodes.clear()
        src = tree.nodes.new('CompositorNodeRLayers')
        den = tree.nodes.new('CompositorNodeDenoise')
        mix = tree.nodes.new('CompositorNodeMixRGB')
        out = tree.nodes.new('CompositorNodeComposite')
        mix.inputs[0].default_value = .80
        tree.links.new(src.outputs['Image'],den.inputs['Image'])
        tree.links.new(src.outputs['Image'],mix.inputs[1])
        tree.links.new(den.outputs[0],mix.inputs[2])
        tree.links.new(mix.outputs[0],out.inputs[0])
    bpy.context.view_layer.update()
    verify = [(st,objects[st['id']][1]) for st in data['strands']]
    verify.extend((probe,test_curves[probe['id']]) for probe in data.get('probes',[]))
    verify.extend(independent)
    for st,ob in verify:
        xyz = np.array([ob.matrix_world@p.position for p in ob.data.points])*1000
        expected = (np.array(st['line'])-ORIGIN) @ np.array(q.to_matrix()).T + ORIGIN + shift
        if not positions_match(xyz, expected):
            raise ValueError('Guide mismatch for '+st['id'])
    bpy.ops.object.select_all(action='DESELECT')
    prefix = output if output is not None else ROOT/'checks'/('case-'+args.name)
    outdir = prefix.parent
    if not outdir.resolve().is_relative_to((ROOT/'checks').resolve()):
        raise ValueError('Use an output directory under checks')
    outdir.mkdir(exist_ok=True,parents=True)
    if outdir.is_symlink() or any(prefix.with_suffix(ext).is_symlink() for ext in ['.blend','.png']):
        raise ValueError('Use a normal local checks directory and output files')
    scene.render.filepath = '//'+prefix.name+'.png' if args.blend else str(prefix.with_suffix('.png'))
    if args.blend:
        bpy.ops.file.pack_all()
        bpy.ops.wm.save_as_mainfile(filepath=str(prefix.with_suffix('.blend')),compress=True)
    print('Guide samples verified for',len(data['strands']),'roots',flush=True)
    if independent:
        print('Released hair positions and radii verified for',len(independent),'curves',flush=True)
    bpy.ops.render.render(write_still=True)


if __name__=='__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('case',type=Path)
    cli.add_argument('--name',default='preview')
    cli.add_argument('--size',type=int,default=1440,help='Longest edge in pixels')
    cli.add_argument('--samples',type=int,default=32)
    cli.add_argument('--roots-only',action='store_true',help='Isolate gathered roots and the labelled crossing')
    cli.add_argument('--blend',action='store_true',help='Also save a packed static scene')
    args = cli.parse_args()
    if not re.fullmatch('[a-zA-Z0-9_-]{1,64}',args.name):
        cli.error('Use letters, digits, underscores and dashes in --name')
    checked(args.samples,1,1024)
    checked(args.size,128,8192)
    render(load(args.case),args)
