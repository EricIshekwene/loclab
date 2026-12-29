from pathlib import Path
import json,struct,base64,numpy as np,sys
sys.path.insert(0,str(Path.cwd()))
from LocLab import tree,lookup,b
s=Path('mint.glb').read_bytes()
size=int.from_bytes(s[12:16],'little');gl=json.loads(s[20:20+size]);body=s[28+size:]
def block(i):
 v=gl['bufferViews'][i]
 return base64.b64encode(body[v.get('byteOffset',0):v.get('byteOffset',0)+v['byteLength']]).decode()
b.ops.wm.open_mainfile(filepath=str(Path('Base-Only.blend').resolve()))
support=tree(next(o for o in b.data.objects if o.type=='MESH'))
source=Path('checks/Head-guides.json')
if source.is_file():
 slots=json.loads(source.read_text())['slots']
else:
 b.ops.wm.open_mainfile(filepath=str(Path('LocLab-Head.blend').resolve()),use_scripts=False)
 slots=json.loads(b.data.texts['Guides.json'].as_string())['slots']
 # Re-open the base to avoid depending on the order of objects in the fixture.
 b.ops.wm.open_mainfile(filepath=str(Path('Base-Only.blend').resolve()),use_scripts=False)
 support=tree(next(o for o in b.data.objects if o.type=='MESH'))
def grid(x,y,w,h,n):
 return [np.round(lookup(support,x+w*a,y+h*d)[0],4).tolist() for d in np.linspace(-.5,.5,n) for a in np.linspace(-.5,.5,n)]
for a in slots:
 a['grid']=grid(*a['box'],7)
patch=grid(0,.144,.428,.258,31)
shell=[round(float(np.linalg.norm(lookup(support,x,a)[0]-[0,8,53])),4) for a in np.linspace(-1.12,2.2,167) for x in np.linspace(-1.34,1.34,135)]
Path('lab/data.js').write_text("export default "+json.dumps(dict(shell=shell,raw=[block(i) for i in range(7)],slots=slots,patch=patch),separators=(',',':')))
