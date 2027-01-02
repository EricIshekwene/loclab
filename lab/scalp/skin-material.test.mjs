// Skin, tissue and root materials without a graphics card. Run: node lab/scalp/skin-material.test.mjs
// Pictures, colour and movement on a graphics card: node lab/scalp/preview.mjs --check
import assert from 'node:assert/strict'
import * as T from 'three'
import {chartAbout,towards} from './chart.js'
import {limits,skinLook,patchLights,skinTiles,plainTiles,scalpUniforms,setMovement,setOpening,createSkin,createTissue,createRoots,bufferGeometry} from './skin-material.js'
import {cutaway,poreMap,hexToLinear} from './geometry.js'
import {defaults} from './evidence.js'
const {PI,sin,cos,sqrt,abs}=Math
const near=(a,b,eps,what)=>assert.ok(abs(a-b)<=eps,`${what}: ${a} is not within ${eps} of ${b}`)
const settings=defaults(),tiles=skinTiles(256)

// 1. Highlight width: base roughness plus relief gives the width measured on faces (08 O28: 0.23 oily to 0.30 dry).
for(const [oil,alpha] of [[0,.30],[130,.23],[180,.23]]){const v=.045,look=skinLook({oil},v);near(sqrt(look.baseAlpha2+v),alpha,1e-9,'highlight width')}
assert.equal(skinLook({skinTone:30}).hex,'#623E2A')

// 2. Appearance under an even white sky, integrated here: base #6B4733 must look like #755647 (08).
{
 const alpha=.27,F0=.028,steps=400;let mirrored=0
 // Highlight seen from straight above: sum over half-way directions of the GGX lobe.
 for(let i=0;i<steps;i++){
  const t=(i+.5)/steps*PI/4,c=cos(t),d=alpha**2/(PI*((c*c*(alpha**2-1)+1)**2)),l=cos(2*t),f=F0+(1-F0)*(1-c)**5,g=2*l/(l+sqrt(alpha**2+(1-alpha**2)*l*l))
  mirrored+=f*d*g/4/l*l*2*PI*sin(2*t)*2*(PI/4/steps)
 }
 const encode=c=>Math.round(255*(1.055*c**(1/2.4)-.055)),seen=hexToLinear('#6B4733').map(c=>encode(c+mirrored)),want=[0x75,0x56,0x47]
 seen.forEach((x,k)=>near(x,want[k],3,'colour under a white sky'));near(mirrored,.0201*1.26,.0003,'mirrored share, see limits: sky-shine')
}

// 3. Every text replacement finds its place in the shader of THREE, for all materials and shadow passes.
const compile=(material,kind)=>{const shader={uniforms:{},vertexShader:T.ShaderLib[kind].vertexShader,fragmentShader:T.ShaderLib[kind].fragmentShader};material.onBeforeCompile(shader);return shader}
assert.ok(patchLights(T.ShaderLib.physical.fragmentShader).shadowColour,'shadow colour hook')
let extended=false
const shared=scalpUniforms(),skin=createSkin({settings,shared,tiles,extend:()=>{extended=true}}),face=createSkin({settings,shared,tiles,face:{map:new T.Texture(),plain:[.19,.07,.04]}}),tissue=createTissue({settings,shared}),roots=createRoots({settings,shared})
for(const look of [skin,face]){
 const s=compile(look.material,'physical')
 for(const word of ['skinMove.xyz/skinScale','scalpBent(vRestNormal'])assert.ok(s.vertexShader.includes(word),word)
 for(const word of ['#define RE_Direct RE_Direct_Skin','skinShadow=(','openingsAt(P,N0,at,pixel)','reflectedLight.indirectDiffuse*=mix(','getHemisphereLightIrradiance(hemisphereLights[ i ],mirror)'])assert.ok(s.fragmentShader.includes(word),word)
 assert.ok(!s.fragmentShader.includes('directLight.color *= ('),'grey shadow lines are gone')
 for(const name of ['uScalpField0','uScalpField1','uScalpHalf','uScalpFrame','uCutPlace','uSkinBase','uPoreMap'])assert.ok(s.uniforms[name],name)
 const d=compile(look.depthMaterial,'depth');assert.ok(d.vertexShader.includes('scalpShiftAbout(skinUnit)'));assert.ok(d.fragmentShader.includes('if(scalpOpened(vSkinAt))discard;'))
}
assert.ok(extended,'the page can add its own changes');assert.ok(skin.material.isMeshPhysicalMaterial);assert.notEqual(skin.material.customProgramCacheKey(),face.material.customProgramCacheKey())
for(const [look,word] of [[tissue,'Tissue here=tissueAt(q)'],[roots,'vec3 sheath=']]){
 const s=compile(look.material,'physical');assert.ok(s.fragmentShader.includes(word)&&s.fragmentShader.includes('RE_Direct_Wet'));assert.ok(s.vertexShader.includes('position+tissueShift('));assert.ok(compile(look.depthMaterial,'depth').vertexShader.includes('position+tissueShift('))
}

// The even stand-in has the same means as the real patterns.
{
 // The fine bumps need the full 1024 pixels, a smaller pattern is flatter.
 const real=skinTiles(1024),even=plainTiles(),mean=(t,k)=>{const d=t.image.data;let sum=0;for(let i=k;i<d.length;i+=4)sum+=d[i];return sum/(d.length/4)}
 for(const [name,parts] of [['relief',[0,1,2]],['pigment',[0,1]]])for(const k of parts)near(mean(even[name],k),mean(real[name],k),1,'mean of '+name+' '+k)
 near(even.reliefInfo.variance,real.reliefInfo.variance,.0005,'highlight width of even skin');near(even.pigmentInfo.meanTone,real.pigmentInfo.meanTone,.001,'mean tone')
}

// 4. One set of movement uniforms drives all of them.
assert.equal(skin.uniforms.uScalpField1,tissue.uniforms.uScalpField1);assert.equal(roots.uniforms.uCutPlace,face.uniforms.uCutPlace)
const level=(x,n)=>({frame:chartAbout(.1*x,.2),half:.3*x,n,data:new Float32Array(4*n*n).fill(x)})
assert.equal(setMovement(shared,[level(1,5),level(2,3)]),16*(25+9));assert.deepEqual(skin.uniforms.uScalpHalf.value.toArray(),[.3,.6]);assert.equal(skin.uniforms.uScalpField0.value.image.data[0],1)
// The matrix of the fine grid takes the middle of its map to straight up.
assert.deepEqual(new T.Vector3(...towards(.2,.2)).applyMatrix3(shared.uScalpFrame.value).toArray().map(x=>Number(x.toFixed(12))+0),[0,0,1])
const kept=shared.uScalpField0.value;setMovement(shared,[level(3,5)]);assert.equal(shared.uScalpField0.value,kept,'same size keeps its texture');assert.equal(kept.image.data[0],3);assert.equal(shared.uScalpHalf.value.y,0,'missing window is off')

// 5. Openings, cut and switches.
const ball=(u,v,out)=>{out[0]=90*sin(u);out[1]=8+90*sin(v)*cos(u);out[2]=53+90*cos(v)*cos(u)},cut=cutaway({surface:ball,tissueAt:()=>({horn:.015,epidermis:.06,dermis:1.5,fat:2.5,galea:.5,loose:1,muscle:0,lining:.15,skull:6}),halfWidth:12,depth:18})
assert.ok(setOpening(shared,cut.opening));assert.deepEqual(shared.uCutPlace.value.toArray(),[0,0,12,18]);assert.equal(setOpening(shared,null),false);assert.equal(shared.uCutPlace.value.z,0)
const g=bufferGeometry(cut.tissue);assert.equal(g.attributes.aNear.itemSize,4);assert.equal(g.attributes.aCut.count,g.attributes.position.count)
const p=[0,0,0];ball(.1,.1,p);const map=poreMap({sets:[{count:1,u:[.1],v:[.1],position:p,exit:[0,0,1],unit:[0]}],bounds:[0,0,.2,.2]})
assert.equal(skin.setPores(map),map.index.length+map.hairs.byteLength);assert.equal(skin.setPores(map),map.hairs.byteLength,'only the hair table is sent again');assert.equal(skin.setPores(null),0)
assert.equal(skin.setMatte(3),1);assert.equal(skin.setRootShade(null),false);assert.equal(skin.setRootShade(new T.Texture()),true)
skin.set({skinTone:40});near(skin.uniforms.uSkinBase.value.x,hexToLinear('#7E5539')[0],.003,'tone')
for(const l of limits){for(const key of ['id','where','what','why','effect','evidence'])assert.ok(l[key],l.id+' lacks '+key);assert.match(l.evidence,/^(measured|derived|assumption)$/)}
for(const look of [skin,face,tissue,roots])look.dispose()
console.log('skin-material: highlight width, colour under a white sky, shader hooks, shared movement, openings and switches correct')
