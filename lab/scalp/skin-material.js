// How the skin, the cut layers and the standing roots look. Built on the
// physical material of THREE 0.179, so any light, shadow, environment and tone
// mapping of the page works. This is the only file in lab/scalp that uses THREE.
//
// The idea in five lines:
//  1. The base colour is skin without shine (measured), the shine is added by
//     the light. Counting it twice makes plastic.
//  2. Light spreads 0.3 to 1.4 mm under the pigment. So fine relief hardly
//     changes the soft light, it only breaks up the highlight.
//  3. Relief too small for a pixel turns into roughness, so the highlight has
//     its measured width far away and becomes small glints close up.
//  4. Openings sit at the true root positions, read from a table, never drawn
//     as a regular pattern.
//  5. The pigment net appears only as close as a magnifier would get.
import * as T from 'three'
import {scalpCoordinates,scalpMovement,scalpOpening,noiseFunctions} from './shader-chunks.js'
import {skinColour,lipColours,reliefTile,pigmentTile,layerColours,layerLook,hexToLinear,layerOrder} from './geometry.js'
const {min,max,sqrt}=Math

/** Every fade distance, made-up number and simplification of the look.
 * @returns {object[]} one entry per simplification [none]
 * @equation none, bookkeeping
 * @source written with the code, see each entry
 * @limits a reviewer should find nothing missing here
 */
export const limits=[
 {id:'net-fade',where:'skin shader',what:'The pigment net and white dots are fully drawn when a pixel covers less than 0.010 mm and gone above 0.028 mm.',
  why:'Ordinary close photos never show the net (08 M14). A magnifier does.',effect:'At 5 cm on a normal screen the skin has no net.',evidence:'derived'},
 {id:'pore-fade',where:'skin shader',what:'Single openings fade into their average between 0.16 and 0.45 mm per pixel.',
  why:'Below that size they would flicker.',effect:'From about 40 cm the scalp shows an even tint instead of dots. Hairs still show where they are.',evidence:'derived'},
 {id:'light-spread',where:'RE_Direct_Skin',what:'Light under the skin is not traced. Its spread (1.37, 0.57, 0.32 mm for red, green, blue) moves the edge of the shadow side by 0.55 x spread x curvature, at most 0.45. Curvature is cut at 0.6 per mm. Fine relief keeps 22, 38 and 55 % of its slope in the soft light. A factor 1.05 makes up for light lost at the surface, the highlight fades out where the lamp stands less than about 11 degrees above the skin.',
  why:'True spreading needs extra passes in the renderer. The spreads come from 08, the other numbers are chosen by eye.',effect:'No light passes through thin parts such as ears.',evidence:'assumption'},
 {id:'shadow-colour',where:'RE_Direct_Skin',what:'Edges of shadows turn slightly red: shadow to the power 0.85, 0.98, 1.03 for red, green, blue.',
  why:'Red light spreads further under the skin edge.',effect:'A look, not a computed spread.',evidence:'assumption'},
 {id:'sky-shine',where:'skin shader',what:'Hemisphere and ambient lights also give a soft shine, as if they were an even sky. The factor 1.26 lifts the rough estimate THREE uses (0.0201 seen from straight above) to the exact sum over the GGX lobe (0.0253).',
  why:'THREE gives them no shine, but real part lines turn pale grey under the sky (08 M15).',effect:'More shine at flat angles than a plain THREE material under the same lights.',evidence:'derived'},
 {id:'roughness-from-faces',where:'skinLook',what:'Highlight width 0.30 dry to 0.23 oily (GGX alpha), F0 0.028.',
  why:'Measured on faces (08 O28, O31). No value exists for dark scalp.',effect:'Real scalps may be duller.',evidence:'assumption'},
 {id:'base-width',where:'skinLook',what:'The highlight width without relief is never below 0.077. Relief strength also varies by 25 % between places.',
  why:'A smaller width would sparkle.',effect:'None for the relief used now (0.045 mean squared slope). A stronger relief would make far skin duller than measured.',evidence:'derived'},
 {id:'steep-relief',where:'skin shader',what:'Relief slopes s are drawn as s / sqrt(1 + 6 s s), so none is steeper than 0.41. Highlight width squared stays between 0.0016 and 0.5.',
  why:'Steep furrow walls sparkle like glass in a renderer that lights each pixel once.',effect:'Deep lines look softer than their shape.',evidence:'assumption'},
 {id:'furrow-shade',where:'skin shader',what:'Low places are up to 37 % darker and high places up to 23 % lighter. This fades out between 0.06 and 0.22 mm per pixel.',
  why:'It stands in for light that does not reach the bottom of a furrow.',effect:'Look only, chosen by eye.',evidence:'assumption'},
 {id:'oil-law',where:'skinLook, skin shader',what:'Oil changes the highlight width in a straight line from 0 to 130 ug/cm2 and warms the colour by up to 4 % in blue. Next to an opening fully oily skin has a highlight 35 % smaller in width squared.',
  why:'Only the direction is known (08 O33).',effect:'Look only.',evidence:'assumption'},
 {id:'tone-patches',where:'skin shader',what:'Lightness varies in soft patches of about 26, 8, 2 and 0.8 mm, with 1.7, 1.25, 1.6 and 1.9 times skinToneSpread from lowest to highest, half of it on the face. In patches of 12 mm red, green and blue change by up to 2.5, 2.5 and 5 %.',
  why:'Nobody measured colour variation within one scalp.',effect:'Made-up patches.',evidence:'assumption'},
 {id:'relief-large',where:'skin shader',what:'Soft unevenness of 1 to 5 mm is added: the line pattern four times larger, at 20 % of its slope on the scalp and 13 % on the face. The highlight width also varies by up to 10 % in 2 mm patches.',
  why:'Without it a whole face looks like polished clay.',effect:'Look only, chosen by eye.',evidence:'assumption'},
 {id:'pore-look',where:'skin shader',what:'By eye: pit 0.045 mm deep and up to 72 % darker (22 % without shine), keeping at least 33 % of lamp light and 42 % of sky light; hood 0.016 mm high; dimple round each hair group 0.055 mm deep, 0.45 mm in radius, 13 % darker; pale collar and brown ring at 48 % of their strength in plain light, 100 % under a magnifier.',
  why:'Only widths were measured (03 W10, 08 M07, M08).',effect:'Look only.',evidence:'assumption'},
 {id:'root-under-skin',where:'skin shader',what:'The root seen through the skin beside its opening is a dark blurred stripe up to 0.21 mm long. Its darkest colour keeps 26, 35 and 46 % of red, green and blue.',
  why:'Photos show it (08 M08, T11), no depth or darkness was measured.',effect:'Look only.',evidence:'assumption'},
 {id:'far-openings',where:'skin shader, set in createSkin',what:'Where single openings are too small to draw, the scalp is 7.5 % darker x poreVisibility.',
  why:'Average of the drawn openings, estimated by eye, not summed.',effect:'A small step in tone is possible while zooming.',evidence:'assumption'},
 {id:'net-look',where:'skin shader',what:'Contrast of the net (dark lines keep about 69, 63 and 57 % of red, green and blue, in strong patches 56, 49 and 42 %), brightness of white dots (up to 1.7, 2.0 and 2.4 times) and the 85 % weaker net at openings are matched by eye to magnifier photos.',
  why:'Photos are not colour calibrated.',effect:'Look only, seen only under a magnifier.',evidence:'assumption'},
 {id:'scalp-edge',where:'skin shader',what:'Scalp look changes to face and neck look between v -1.17 and -1.02 rad at the forehead, 2.05 and 2.28 at the nape, and side angle 1.28 and 1.46 rad above the ears.',
  why:'The hairline of the root records is not known to the shader.',effect:'The change does not follow the hairline hair by hair.',evidence:'assumption'},
 {id:'turn-guard',where:'skin shader',what:'Relief is turned with the moved skin by the shortest turn. For turns above about 143 degrees the turn is cut.',
  why:'A turn of 180 degrees has no unique direction.',effect:'None, scalp skin never turns that far.',evidence:'derived'},
 {id:'stretch-look',where:'skin shader',what:'Stretched skin gets up to 60 % flatter lines and up to 8 % lighter.',
  why:'Stretch smooths skin lines. No scalp value was found.',effect:'Look only.',evidence:'assumption'},
 {id:'face-texture',where:'skin shader',what:'Colours of lids, brows, nostrils and eyes come from the painted picture of this head model. It is read relative to its own plain skin (`face.plain`). Eyes are found by their colour inside a hand-set shape in millimetres. By eye: eyes at 60 % of their painted brightness, beard shadow up to 11 % darker and 24 % at its dots, small openings 16 % darker taken from the white-dot pattern at 1.35 times its density, lines at 34 % of the scalp, lips with 28 % and nose with 22 % less highlight width squared.',
  why:'No measured face belongs to this model.',effect:'Works for this head only. Cheeks, ears and neck have even skin with small openings, no own drawing.',evidence:'assumption'},
 {id:'mouth-drawn',where:'mouthAt, lipCrease, skin shader',what:'The lips are drawn from curves that were measured on the shape of this head model (line between the lips, upper and lower edge, to about 1 mm). By eye: the edge is soft over 1.4 to 2.4 mm, towards it a lip gets 22 to 28 % darker (the upper one four fifths of that), in the middle up to 13 % lighter; creases about 1.6 and 0.7 mm apart are up to 16 % darker and slope by about 0.07, gone above 0.30 mm per pixel; the line between the lips is 0.4 to 0.5 mm wide and keeps 20, 12 and 10 % of red, green and blue, with a wider shade round it and a small hollow without shine at each corner. Up to 9 mm outside the lips the painted picture and its relief fade to plain skin.',
  why:'The painted picture has no upper lip, ragged edges and painted shine.',effect:'Works for this head only, with closed lips. Other settings of width and depth carry the lips along.',evidence:'assumption'},
 {id:'plain-tiles',where:'plainTiles',what:'Until the two patterns are made (about 0.7 s, once) the skin is drawn even, with the same mean colour and highlight width.',
  why:'The page shows the head before they are ready.',effect:'Skin lines and pigment net appear a moment later.',evidence:'derived'},
 {id:'flake-look',where:'skin shader',what:'Flakes are irregular specks where noises of 0.34, 0.13 and 0.05 mm add up high, more of them at openings, gone above 0.30 mm per pixel.',
  why:'Share of people with flakes was measured (08 C06, T06), size was not.',effect:'Look only.',evidence:'assumption'},
 {id:'tissue-look',where:'tissue shader',what:'Fibre bundles, fat lobes, vessels, webs and marrow are drawn from noise. Lobe spacing follows 01 L108 (2.2 mm). Vessels are typical, not mapped: 60 % of the places every 6.5 mm have one of 0.4 to 0.9 mm. Slopes are cut at 0.9. Roughness grows where the surface turns between pixels, up to 0.8. Lamp light wraps 42, 26 and 20 % (red, green, blue) round edges. The pit darkens by up to 28 % towards its floor. Detail smaller than two pixels fades out.',
  why:'No picture of a cut dark scalp may be copied.',effect:'A teaching picture.',evidence:'assumption'},
 {id:'bone-top',where:'boneTop',what:'The bare outer face of the skull is drawn from noise, with one small hole in about 23 mm2 and faint grooves. The seams between the bones of the skull are not shown, also where the window lies over one.',
  why:'No source with numbers for the holes was looked for, and the seams run differently in every person and close with age.',effect:'Look of the bone only.',evidence:'assumption'},
 {id:'tissue-moves',where:'tissue shader, root shader',what:'Skin, fat and galea move by the same amount, averaged over a circle of 1.2 times the depth. In the loose layer the movement falls in a straight line to zero at the lining of the bone. The head radius in that circle is fixed at 92 mm.',
  why:'The physics gives one movement per place of the skin. The first three layers are bound together and glide on the loose one (01).',effect:'Shear inside the fat is not shown. How far the lift reaches down was never measured: the loose layer may open more, or the fat may stretch more, than drawn.',evidence:'assumption'},
 {id:'root-look',where:'root shader',what:'Roots are drawn like frosted glass rods with a dark hair inside, at most 94 % as dark as the hair. The clearness (0.16 mm) and the colours of sheath, bulb, papilla, gland and muscle are chosen by eye.',
  why:'Fresh grafts look like this (08 picture 26).',effect:'Look only.',evidence:'assumption'},
 {id:'shader-patch',where:'patchLights',what:'Two text replacements in the THREE light code carry the shadow colour. If the text is not found, plain grey shadows are used and `material.userData.shadowColour` is false.',
  why:'THREE offers no hook there.',effect:'None in 0.179, a test checks it.',evidence:'derived'}
]

/** Turn the look settings into the numbers the shader needs.
 * @param {object} settings - skinTone [L*], skinToneSpread [L*], oil [ug/cm2], flakes, poreVisibility and net [0 to 1]
 * @param {number} variance - mean squared slope of the relief pattern [none]
 * @returns {object} base colour, highlight widths and strengths [none]
 * @equation alpha = 0.30 - 0.07 min(1, oil/130); base alpha^2 = alpha^2 - variance
 * @source 08: K12 colour, O28 widths 0.23 to 0.30, O31 F0 0.028, R16 oil 60 ug/cm2
 * @limits see limits: roughness-from-faces, oil-law; base-width
 */
export function skinLook(settings={},variance=0){
 const {skinTone=30,skinToneSpread=2.5,oil=60,flakes=.2,poreVisibility=.7,net=1}=settings
 const wet=min(1,max(0,oil/130)),alpha=.30-.07*wet,colour=skinColour(skinTone),lips=lipColours(skinTone)
 return {base:colour.linear,upperLip:lips.upper.linear,lowerLip:lips.lower.linear,hex:colour.hex,tone:skinTone,spread:skinToneSpread,wet,alpha,
  baseAlpha2:max(.006,alpha*alpha-variance),flakes,pores:poreVisibility,net}
}

const skinVertexHead=/* glsl */`
uniform vec2 uGeometryToUnit;
uniform vec2 uUnitToMm;
varying vec3 vRestMm;
varying vec3 vRestUnit;
varying vec3 vRestNormal;
varying float vStrain;
#ifdef SKIN_FACE
varying vec2 vFaceUv;
#endif
`
// The skin moves first, then THREE carries it into the picture. Geometry may be
// stored on the plain head (object scaled by the page) or in real millimetres.
const skinVertexNormal=/* glsl */`
vec3 skinScale=vec3(uUnitToMm*uGeometryToUnit,1.);
vRestUnit=vec3(position.x*uGeometryToUnit.x,8.+(position.y-8.)*uGeometryToUnit.y,position.z);
vRestMm=vec3(vRestUnit.x*uUnitToMm.x,8.+(vRestUnit.y-8.)*uUnitToMm.y,vRestUnit.z);
vRestNormal=normalize(normal/skinScale);
vec4 skinMove=scalpFieldOf(normalize(vRestUnit-SCALP_CENTRE));
vStrain=skinMove.w;
vec3 objectNormal=normalize(scalpBent(vRestNormal,vRestUnit,vec3(uUnitToMm,1.))*skinScale);
#ifdef USE_TANGENT
vec3 objectTangent=vec3(tangent.xyz);
#endif
#ifdef SKIN_FACE
vFaceUv=uv;
#endif
`

// The mouth of this head model as curves, measured on its shape. The painted
// picture has no upper lip and ragged edges, so the lips are drawn from these.
const mouthFunctions=/* glsl */`
/** Where a place lies in the mouth.
 * @param {vec3} q - place on the plain head [mm]
 * @returns {vec4} height over the line between the lips [mm], the same as a share of the way to the edge of the lip (1 at the edge), way to that edge (positive inside) [mm], share of the way from the middle to the corner [none]
 * @equation line -33.2 - 1.5 bow - 0.3 a^4; upper edge 14.3 (1 - a^2.6)^0.55 above it, 1.7 lower in the middle; lower edge 15.3 (1 - a^2.6)^0.5 below it, straight over the middle; a = |x| / 29.5, bow = exp(-(x / 3.4)^2)
 * @source shape of mint.glb: deepest line between the lips and steepest edge above and below it, every 2 mm from side to side
 * @limits see limits: mouth-drawn
 */
vec4 mouthAt(vec3 q){
 float x=abs(q.x-.2),a=min(1.,x/29.5),bow=exp(-x*x/11.6),round=max(0.,1.-pow(a,2.6));
 float height=q.z+33.2+1.5*bow+.3*a*a*a*a;
 float upper=max(.01,14.3*pow(round,.55)-1.7*exp(-x*x/17.6)),lower=max(.01,15.3*sqrt(round)-1.5*bow);
 float full=height>0.?upper:lower,share=abs(height)/full;
 return vec4(height,share,(full-abs(height))*mix(1.,.5,a*a),max(a,(x-29.5)/29.5+1.));
}
/** Fine upright creases of the lips.
 * @param {float} across - place along the mouth, spread towards the edges [mm]
 * @param {float} share - way from the line between the lips to the edge, 0 to 1 [none]
 * @returns {float} height, 0 in a crease to 1 between two [none]
 * @equation two noises of 1.6 and 0.7 mm, narrow where they are low
 * @source assumption: lip prints show creases 1 to 2 mm apart
 * @limits see limits: mouth-drawn
 */
float lipCrease(float across,float share){
 float drift=.5*valueNoise(vec3(across/4.,share*2.2,29.));
 float a=valueNoise(vec3(across/.8+drift,share*2.4,3.)),b=valueNoise(vec3(across/.35-drift,share*4.2,17.));
 return smoothstep(.12,.62,a)*.7+smoothstep(.10,.60,b)*.3;
}
`

const skinFragmentHead=/* glsl */`
uniform mat4 modelViewMatrix;
uniform vec2 uGeometryToUnit;
uniform vec2 uUnitToMm;
uniform vec3 uSkinBase;
uniform float uSkinTone;
uniform float uToneSpread;
uniform float uBaseAlpha2;
uniform float uWet;
uniform float uFlakes;
uniform float uPoreLook;
uniform float uNet;
uniform float uMatte;
uniform float uFarPores;
uniform highp sampler2D uPoreMap;
uniform highp sampler2D uPoreHairs;
uniform vec4 uPoreBounds;
uniform sampler2D uRelief;
uniform vec4 uReliefScale;  // 1/period, slope range, wall value, strength
uniform sampler2D uPigment;
uniform vec2 uPigmentScale; // 1/period, mean tone
uniform sampler2D uRootShade;
uniform bool uRootShadeOn;
varying vec3 vRestMm;
varying vec3 vRestUnit;
varying vec3 vRestNormal;
varying float vStrain;
#ifdef SKIN_FACE
uniform sampler2D uFaceMap;
uniform vec3 uFaceSkin; // plain skin in that picture
uniform vec3 uUpperLip; // colours of the lips
uniform vec3 uLowerLip;
varying vec2 vFaceUv;
#endif
${scalpCoordinates}
${scalpOpening}
${noiseFunctions}
#ifdef SKIN_FACE
${mouthFunctions}
#endif
vec3 skinSmooth;      // normal without fine relief, picture space
vec3 skinSlope;       // fine relief as a slope, picture space
float skinCurve;      // one over the bend radius of the skin [1/mm]
float skinShadow;     // shadow of the lamp being added
float skinCavity;     // 1 open skin, 0 deep in an opening
float skinGloss;      // 1 normal shine, 0 none

// Read a repeating pattern on the three flat sides of space and mix them by the
// direction of the skin. The first call gives slopes, the second colours.
/** Shares of the three flat sides of space for a direction.
 * @param {vec3} n - unit normal [none]
 * @returns {vec3} three shares, sum 1 [none]
 * @equation n^8, made to sum 1
 * @source assumption, common three-sided mapping
 * @limits sharp power 8 keeps the mixing zone narrow
 */
vec3 skinSides(vec3 n){vec3 w=abs(n);w*=w;w*=w;w*=w;return w/(w.x+w.y+w.z);}
/** Adds the relief pattern of one side.
 * @param {float} weight - share of this side [none]
 * @param {vec2} at - place in the pattern [none]
 * @param {vec2} dx - change of the place per pixel to the right [none]
 * @param {vec2} dy - change of the place per pixel up [none]
 * @param {vec3} ax - direction of the pattern x axis [none]
 * @param {vec3} ay - direction of the pattern y axis [none]
 * @param {vec3} slope - receives the slope [none]
 * @param {float} power - receives the squared slope [none]
 * @param {float} height - receives the height, 0 to 1 [none]
 * @returns nothing
 * @equation weighted sum
 * @source reliefTile in geometry.js
 * @limits sides with a share below 0.02 are left out
 */
void reliefSide(float weight,vec2 at,vec2 dx,vec2 dy,vec3 ax,vec3 ay,inout vec3 slope,inout float power,inout float height){
 if(weight<.02)return;
 vec4 t=textureGrad(uRelief,at,dx,dy);
 vec2 s=(t.xy*255.-127.5)/127.5*uReliefScale.y;
 slope+=weight*(ax*s.x+ay*s.y);power+=weight*t.z*uReliefScale.z;height+=weight*t.w;
}
/** Reads the skin relief at a place in space.
 * @param {vec3} p - place [mm]
 * @param {vec3} dx - change of the place per pixel to the right [mm]
 * @param {vec3} dy - change of the place per pixel up [mm]
 * @param {vec3} w - shares of the three sides [none]
 * @param {float} scale - one over the side of the pattern [1/mm]
 * @param {vec3} slope - receives the slope [none]
 * @param {float} power - receives the mean squared slope [none]
 * @param {float} height - receives the height, 0 to 1 [none]
 * @returns nothing
 * @equation sum over three sides
 * @source reliefTile in geometry.js
 * @limits see limits of geometry.js: relief-repeat
 */
void reliefAt(vec3 p,vec3 dx,vec3 dy,vec3 w,float scale,out vec3 slope,out float power,out float height){
 slope=vec3(0.);power=0.;height=0.;
 vec3 a=p*scale,b=dx*scale,c=dy*scale;
 reliefSide(w.x,a.yz,b.yz,c.yz,vec3(0.,1.,0.),vec3(0.,0.,1.),slope,power,height);
 reliefSide(w.y,a.zx+.37,b.zx,c.zx,vec3(0.,0.,1.),vec3(1.,0.,0.),slope,power,height);
 reliefSide(w.z,a.xy+.71,b.xy,c.xy,vec3(1.,0.,0.),vec3(0.,1.,0.),slope,power,height);
}
/** Reads the pigment pattern at a place in space.
 * @param {vec3} p - place [mm]
 * @param {vec3} dx - change of the place per pixel to the right [mm]
 * @param {vec3} dy - change of the place per pixel up [mm]
 * @param {vec3} w - shares of the three sides [none]
 * @param {float} scale - one over the side of the pattern [1/mm]
 * @returns {vec4} net tone, white dot, patch, cell number, 0 to 1 [none]
 * @equation sum over three sides
 * @source pigmentTile in geometry.js
 * @limits see limits of geometry.js: relief-repeat
 */
vec4 pigmentAt(vec3 p,vec3 dx,vec3 dy,vec3 w,float scale){
 vec4 t=vec4(0.);
 vec3 a=p*scale,b=dx*scale,c=dy*scale;
 if(w.x>.02)t+=w.x*textureGrad(uPigment,a.yz,b.yz,c.yz);
 if(w.y>.02)t+=w.y*textureGrad(uPigment,a.zx+.37,b.zx,c.zx);
 if(w.z>.02)t+=w.z*textureGrad(uPigment,a.xy+.71,b.xy,c.xy);
 return t;
}

struct Openings{vec3 tint;vec3 halo;vec3 slope;float hole;float near;};
// The hair group nearest to this place, hair by hair. Shapes are bell curves
// that widen with the pixel, so they stay sharp up close and never flicker.
/** Draws the hair group nearest to a place, hair by hair.
 * @param {vec3} p - place at rest [mm]
 * @param {vec3} n - rest normal [none]
 * @param {vec2} uv - scalp place [rad]
 * @param {float} pixel - size of a pixel on the skin [mm]
 * @returns {Openings} colour of the root, halos, slope, depth of the pit and closeness [none]
 * @equation bell curves round the exact root position, widened by the pixel
 * @source 03 W10 opening 0.214 mm, 08 M07 and M08 halos
 * @limits see limits: pore-look, and geometry.js: pore-reach
 */
Openings openingsAt(vec3 p,vec3 n,vec2 uv,float pixel){
 Openings o=Openings(vec3(1.),vec3(1.),vec3(0.),0.,0.);
 vec2 cell=(uv-uPoreBounds.xy)*uPoreBounds.zw;
 ivec2 size=textureSize(uPoreMap,0);
 if(uPoreBounds.z<=0.||cell.x<0.||cell.y<0.||int(cell.x)>=size.x||int(cell.y)>=size.y)return o;
 ivec4 code=ivec4(texelFetch(uPoreMap,ivec2(cell),0)*255.+.5);
 if(code.w==0)return o;
 int start=code.x+code.y*256+code.z*65536,across=textureSize(uPoreHairs,0).x;
 float blur=.32*pixel,close=1e9,free=1.;
 vec3 middle=vec3(0.);
 for(int i=0;i<code.w;i++){
  int at=2*(start+i);
  ivec2 where=ivec2(at%across,at/across);
  vec4 a=texelFetch(uPoreHairs,where,0),b=texelFetch(uPoreHairs,where+ivec2(1,0),0);
  vec3 q=p-a.xyz;q-=n*dot(q,n);
  vec3 lean=b.xyz-n*dot(b.xyz,n);
  float flatness=length(lean),state=floor(b.w),wide=fract(b.w);
  vec3 dir=flatness>1e-3?lean/flatness:normalize(cross(n,vec3(.3,.9,.1))),side=cross(n,dir);
  float x=dot(q,dir),y=dot(q,side);
  close=min(close,x*x+y*y);free=a.w;
  // The pit: 0.214 mm wide, longer and open towards the side the hair leans to.
  float ax=.098*(1.+.75*flatness),ay=.092,wx=sqrt(ax*ax+2.*blur*blur),wy=sqrt(ay*ay+2.*blur*blur);
  float px=(x-.45*ax*flatness)/wx,py=y/wy,k=px*px+py*py,soft=clamp(blur/.05,0.,1.);
  float pit=exp(-mix(k*k,k,soft))*(ax*ay)/(wx*wy);
  float steep=mix(2.*k,1.,soft)*pit*2.*.045;
  o.slope+=steep*(dir*(px/wx)+side*(py/wy));
  // The hood: a low lip of skin over the root on the other side.
  float hx=x+.16,hood=exp(-(hx*hx+.45*y*y)/(.0072+2.*blur*blur))*.0072/(.0072+2.*blur*blur)*flatness;
  o.slope-=hood*.016*2.*(dir*hx+side*.45*y)/(.0072+2.*blur*blur);
  middle+=q;
  o.hole=1.-(1.-o.hole)*(1.-pit*(state>1.5&&state<2.5?1.:.85));
  // The root seen through the skin before it leaves: dark, blue-grey, blurred.
  if(state<1.5||state>2.5){
   float reach=.17*clamp(flatness*1.7,.25,1.25),t=clamp(-x,0.,reach),sigma=sqrt(.25*wide*wide+pow(.012+.22*t,2.)+blur*blur);
   float d2=(x+t)*(x+t)+y*y,dark=exp(-.5*d2/(sigma*sigma))*min(1.,.62*wide/sigma)*(1.-.7*t/reach);
   o.tint*=mix(vec3(1.),vec3(.26,.35,.46),dark);
  }
 }
 float r=sqrt(close),inside=1.-smoothstep(.55*free,free,r);
 float pale=exp(-pow((r-.150)/.075,2.))*inside,ring=exp(-pow((r-.34)/.11,2.))*inside;
 // Each hair group lies in a shallow dimple with raised skin round it, which
 // gives the orange-peel look of a shaved scalp.
 middle/=float(code.w);
 float dip=exp(-dot(middle,middle)/.20);
 o.slope+=inside*dip*.055*2./.20*middle;o.tint*=1.-.13*dip*(1.-uMatte);
 o.halo=(1.+vec3(.85,1.12,1.55)*pale)*(1.-vec3(.36,.44,.50)*ring);
 o.near=exp(-close/.09);
 return o;
}

// Soft light with the edge of the shadow side moved by the light spread, then
// a sharp highlight from the fine relief.
/** Share of light mirrored by the oil film.
 * @param {float} c - cosine between light or view and the normal [none]
 * @returns {vec3} share, 0 to 1 [none]
 * @equation 0.028 + 0.972 (1 - c)^5
 * @source 08 O31; Schlick 1994
 * @limits same for all colours
 */
vec3 skinFresnel(float c){return vec3(.028+.972*pow(1.-c,5.));}
/** Adds the light of one lamp to the skin.
 * @param {IncidentLight} directLight - lamp direction and colour [none]
 * @param {vec3} geometryPosition - place in picture space [mm]
 * @param {vec3} geometryNormal - normal with fine relief [none]
 * @param {vec3} geometryViewDir - direction to the viewer [none]
 * @param {vec3} geometryClearcoatNormal - not used [none]
 * @param {PhysicalMaterial} material - colour and roughness [none]
 * @param {ReflectedLight} reflectedLight - receives soft light and highlight [none]
 * @returns nothing
 * @equation soft light max(0, n.l + w)/(1 + w)^2 per colour, highlight GGX
 * @source light spread 1.37, 0.57, 0.32 mm from 08; energy factor for wrapped light: Green 2004
 * @limits see limits: light-spread, shadow-colour
 */
void RE_Direct_Skin(const in IncidentLight directLight,const in vec3 geometryPosition,const in vec3 geometryNormal,const in vec3 geometryViewDir,const in vec3 geometryClearcoatNormal,const in PhysicalMaterial material,inout ReflectedLight reflectedLight){
 vec3 L=directLight.direction;
 const vec3 spread=vec3(1.37,.57,.32),through=vec3(.22,.38,.55);
 vec3 facing=vec3(dot(normalize(skinSmooth-skinSlope*through.r),L),dot(normalize(skinSmooth-skinSlope*through.g),L),dot(normalize(skinSmooth-skinSlope*through.b),L));
 vec3 wrap=clamp(spread*skinCurve*.55,0.,.45);
 vec3 lit=max(vec3(0.),facing+wrap)/((1.+wrap)*(1.+wrap));
 vec3 shade=vec3(pow(skinShadow,.85),pow(skinShadow,.98),pow(skinShadow,1.03));
 float nl=saturate(dot(geometryNormal,L)),nv=saturate(dot(skinSmooth,geometryViewDir));
 vec3 enters=(1.-skinFresnel(max(.05,facing.g)))*(1.-skinFresnel(max(.05,nv)))*1.05;
 reflectedLight.directDiffuse+=lit*shade*enters*directLight.color*BRDF_Lambert(material.diffuseColor)*mix(.25,1.,skinCavity);
 reflectedLight.directSpecular+=nl*skinShadow*directLight.color*BRDF_GGX(L,geometryViewDir,geometryNormal,material)*skinCavity*skinGloss*smoothstep(-.05,.2,dot(skinSmooth,L));
}
`

// Runs after THREE has the plain normal: colour, relief, openings, roughness.
const skinFragmentBody=/* glsl */`
{
 vec3 P=vRestMm,N0=normalize(vRestNormal),dx=dFdx(P),dy=dFdy(P);
 float pixel=sqrt(max(dot(dx,dx),dot(dy,dy)));
 vec2 at=scalpUV(vRestUnit);
 if(scalpOpened(at))discard;
 float scalp=smoothstep(-1.17,-1.02,at.y)*(1.-smoothstep(2.05,2.28,at.y))*(1.-smoothstep(1.28,1.46,abs(at.x)));
 vec3 sides=skinSides(N0);

 // Colour: measured base, soft patches, slightly redder and yellower places.
 float patchA=valueNoise(P/26.+3.),patchB=valueNoise(P/8.3+11.),patchC=valueNoise(P/2.1+5.),patchD=valueNoise(P/.8+9.);
 float light=uToneSpread*mix(.5,1.,scalp)*(1.7*(patchA-.5)+1.25*(patchB-.5)+1.6*(patchC-.5)+1.9*(patchD-.5));
 vec3 skin=uSkinBase*pow(max(.2,1.+light/(uSkinTone+16.)),3.);
 float warm=valueNoise(P/12.+31.)-.5;
 skin*=vec3(1.+.05*warm,1.-.05*warm,1.-.10*warm);

 float reliefGain=uReliefScale.w*(.75+.5*patchB),alpha2=uBaseAlpha2,gloss=1.,deep=0.;
 vec3 lipSlope=vec3(0.);
 #ifdef SKIN_FACE
 {
  // The picture holds plain skin with lids, brows, nostrils, lips and eyes. Its
  // colour is taken relative to its own plain skin, so the tone setting counts.
  vec3 paint=texture2D(uFaceMap,vFaceUv).rgb,q=vRestUnit;
  float wide=abs(q.x),front=smoothstep(-40.,-56.,q.y);
  // Round the mouth the picture gives way to plain skin, and its relief to the shape.
  vec4 mouth=mouthAt(q);
  float round=front*smoothstep(-9.,-4.,mouth.z)*(1.-smoothstep(1.10,1.30,mouth.w));
  paint=mix(paint,uFaceSkin,round);
  normal=normalize(mix(normal,nonPerturbedNormal,round));
  skin*=mix(vec3(1.),paint/uFaceSkin,1.-scalp);
  // Eyeballs keep their own colour and are wet.
  vec2 e=vec2((wide-32.6)/12.,(q.z-33.0-.09*(wide-32.6))/(q.z>33.?4.6:4.9));
  float eyeball=max(smoothstep(.16,.24,min(paint.g,paint.b)),(1.-smoothstep(.55,.80,dot(e,e)))*(1.-smoothstep(.02,.06,paint.r)))*(1.-smoothstep(1.0,1.5,dot(e,e)))*front;
  skin=mix(skin,paint*.60,eyeball);
  // Lips: redder than skin, browner at the edge, with fine upright creases.
  float edge=.7+.5*patchB,lips=front*smoothstep(-edge,edge,mouth.z+.5*(patchC-.5))*(1.-smoothstep(.97,1.02,mouth.w));
  if(lips>0.){
   float across=q.x*(1.-.16*mouth.y),bare=1.-smoothstep(.10,.30,pixel),up=smoothstep(-.3,.3,mouth.x);
   vec3 lip=mix(uLowerLip,uUpperLip,up)*(skin/uSkinBase);
   // Pinker towards the line between the lips, above all in the middle.
   lip*=mix(vec3(1.),vec3(.78,.74,.72),smoothstep(.45,1.,mouth.y)*mix(1.,.8,up));
   lip*=mix(vec3(1.),vec3(1.12,1.10,1.13),(1.-smoothstep(.1,.75,mouth.y))*(1.-mouth.w*mouth.w)*(1.-.6*up));
   float crease=lipCrease(across,mouth.y),rim=1.-smoothstep(.75,1.,mouth.y);
   lip*=1.-.16*(1.-crease)*bare*rim;
   lipSlope=vec3(1.,0.,0.)*(lipCrease(across+.06,mouth.y)-lipCrease(across-.06,mouth.y))/.12*.07*rim*lips*bare;
   skin=mix(skin,lip,lips);
  }
  // The line between the lips, and the small hollow at each corner.
  float line=front*(1.-smoothstep(.98,1.05,mouth.w)),corner=front*exp(-((wide-30.2)*(wide-30.2)/9.+(q.z+33.4)*(q.z+33.4)/4.));
  gloss*=1.-.85*min(1.,1.6*corner);
  deep=min(1.,line*(.86*exp(-mouth.x*mouth.x/(.16+.1*mouth.w))+.34*exp(-mouth.x*mouth.x/3.2))+.45*corner);
  skin*=mix(vec3(1.),vec3(.20,.12,.10),deep);
  // Beard shadow and small face openings.
  float beard=(1.-scalp)*smoothstep(-18.,-52.,q.z+.35*wide)*smoothstep(-92.,-78.,q.z)*smoothstep(-22.,-50.,q.y)*(1.-lips);
  float dots=pigmentAt(P,dx,dy,sides,uPigmentScale.x*1.35).g*(1.-smoothstep(.12,.40,pixel));
  float zone=(1.-scalp)*(1.-eyeball)*(1.-lips)*(.35+.65*smoothstep(-55.,-85.,q.y));
  skin*=mix(vec3(1.),vec3(.80,.82,.86)*(1.-.30*dots),.55*beard)*(1.-.16*dots*zone);
  alpha2=mix(alpha2,.004,eyeball);alpha2=mix(alpha2,alpha2*.72,lips);
  alpha2*=1.-.22*zone*smoothstep(-88.,-98.,q.y);
  reliefGain*=mix(1.,.34,1.-scalp)*(1.-eyeball)*(1.-.8*lips);
 }
 #endif

 // Skin lines. Two copies of the pattern take turns, so the repeat stays hidden.
 float turnCopy=smoothstep(.40,.60,valueNoise(P/6.7+47.)),power,height,power2,height2;
 vec3 slope,slope2;
 reliefAt(P,dx,dy,sides,uReliefScale.x,slope,power,height);
 reliefAt(P.yzx+4.1,dx.yzx,dy.yzx,sides.yzx,uReliefScale.x*.83,slope2,power2,height2);
 slope=mix(slope,slope2.zxy*.83,turnCopy);power=mix(power,power2,turnCopy);height=mix(height,height2,turnCopy);
 // The same pattern four times larger: soft unevenness of 1 to 5 mm that breaks
 // up a highlight on a whole face, where the fine lines are too small to see.
 vec3 wide3;float power3,height3;
 reliefAt(P.zxy+7.7,dx.zxy,dy.zxy,sides.zxy,uReliefScale.x*.23,wide3,power3,height3);
 wide3=wide3.yzx;wide3-=N0*dot(wide3,N0);
 float stretched=clamp(vStrain*4.,0.,.6);
 reliefGain*=1.-stretched;
 slope=(slope-N0*dot(slope,N0))*reliefGain;power*=reliefGain*reliefGain;
 // Steep furrow walls would sparkle like glass. They are flattened softly.
 slope/=sqrt(1.+6.*dot(slope,slope));
 slope+=wide3*mix(.13,.20,scalp)+lipSlope-N0*dot(lipSlope,N0);
 alpha2*=.80+.40*patchC;
 // What the pixel can no longer show becomes roughness.
 alpha2+=max(0.,power-dot(slope,slope));
 skin*=1.+.60*(height-.62)*(1.-smoothstep(.06,.22,pixel));
 skin*=1.+.08*clamp(vStrain*5.,0.,1.);

 // Openings, their halos and the pigment net.
 float seen=1.-smoothstep(.16,.45,pixel),lens=uNet*(1.-smoothstep(.010,.028,pixel));
 Openings open=Openings(vec3(1.),vec3(1.),vec3(0.),0.,0.);
 if(seen>0.)open=openingsAt(P,N0,at,pixel);
 vec3 average=mix(vec3(1.),vec3(uFarPores),scalp);
 if(lens>0.){
  vec4 pigment=pigmentAt(P,dx,dy,sides,uPigmentScale.x);
  float quiet=1.-.85*open.near,strength=lens*quiet*(.45+1.1*pigment.b)*mix(.5,1.,scalp);
  float tone=mix(pigment.r,uPigmentScale.y+.12,pigment.g);
  skin*=pow(vec3(.53,.45,.38),vec3((uPigmentScale.y-tone)*1.25*strength));
  skin*=1.+vec3(.72,.98,1.38)*pigment.g*lens*quiet;
 }
 vec3 haloed=mix(vec3(1.),open.halo,uPoreLook*mix(.48,1.,lens));
 skin*=mix(average,mix(vec3(1.),open.tint,uPoreLook*.9)*haloed,seen);
 float hole=open.hole*seen*uPoreLook;
 // Without shine (fluid on the skin) the pits are filled and turn clear.
 skin*=1.-mix(.72,.22,uMatte)*hole;
 skinCavity=(1.-.90*hole*(1.-uMatte))*(1.-.75*deep);
 slope+=open.slope*seen*mix(.5,1.,uPoreLook);

 // Flakes: thin pale specks, more of them round the openings.
 if(uFlakes>0.){
  float where=valueNoise(P/5.+71.),wanted=uFlakes*(.06+.22*open.near+.20*where*where);
  float shape=.58*valueNoise(P/.34+13.)+.27*valueNoise(P/.13+17.)+.15*valueNoise(P/.05+19.);
  float mask=smoothstep(.80-.42*wanted,.86-.42*wanted,shape)*(1.-smoothstep(.10,.30,pixel))*scalp;
  skin=mix(skin,skin*.45+vec3(.21,.185,.165),.75*mask);
  alpha2=mix(alpha2,.20,mask);
  slope+=mask*.16*(vec3(valueNoise(P/.07),valueNoise(P/.07+7.),valueNoise(P/.07+13.))-.5);
 }
 // Oil gathers at the openings and smooths the skin there.
 alpha2*=1.-.35*uWet*open.near*scalp;
 skin*=mix(vec3(1.),vec3(1.01,.99,.96),uWet);
 if(uRootShadeOn){
  // Below the head the angles jump. Without its own slopes the picture would be
  // read at its coarsest there and leave a dark line down the neck.
  vec2 place=(at+vec2(1.5,1.25))/vec2(3.,3.6),sx=dFdx(place),sy=dFdy(place);
  if(abs(sx.y)+abs(sy.y)>.5)sx=sy=vec2(0.);
  float shade=textureGrad(uRootShade,place,sx,sy).r;
  skin*=1.-vec3(.80,.86,.90)*shade;gloss*=1.-.85*shade;
 }

 // From millimetre space into picture space, turned with the moved skin.
 vec3 scale=vec3(uUnitToMm*uGeometryToUnit,1.);
 mat3 view=mat3(modelViewMatrix[0].xyz/scale.x,modelViewMatrix[1].xyz/scale.y,modelViewMatrix[2].xyz);
 vec3 rest=normalize(view*N0);
 skinSmooth=normal;
 vec3 g=view*slope;
 vec3 sum=rest+skinSmooth;
 g-=sum*(dot(skinSmooth,g)/max(.2,1.+dot(rest,skinSmooth)));
 skinSlope=g;
 vec3 bendX=dFdx(nonPerturbedNormal),bendY=dFdy(nonPerturbedNormal);
 skinCurve=min(.6,(length(bendX)+length(bendY))/max(1e-4,length(dx)+length(dy)));
 normal=normalize(skinSmooth-g);
 diffuseColor.rgb=skin;
 roughnessFactor=sqrt(sqrt(clamp(alpha2,.0016,.5)));
 skinGloss=gloss*(1.-uMatte);
}
`

/** Change the THREE light code so shadows can be coloured and the soft light uses its own rule.
 * @param {string} fragment - fragment shader text of THREE [none]
 * @returns {object} {text, shadowColour}: the new text and whether both replacements were found [none]
 * @equation none, text replacement
 * @source three 0.179 lights_fragment_begin
 * @limits see limits: shader-patch
 */
export function patchLights(fragment){
 let begin=T.ShaderChunk.lights_fragment_begin
 const before=(begin.match(/directLight\.color \*= \(/g)??[]).length
 begin=begin.replace(/directLight\.color \*= \(/g,'skinShadow=(')
  .replace(/(get(?:Point|Spot|Directional)LightInfo\()/g,'skinShadow=1.;$1')
 // Even light from the sky also mirrors in the skin.
 begin=begin.replace('vec3 clearcoatRadiance = vec3( 0.0 );',`vec3 clearcoatRadiance = vec3( 0.0 );
 {
  vec3 mirror=reflect(-geometryViewDir,geometryNormal);
  radiance+=1.26*getAmbientLightIrradiance(ambientLightColor)*RECIPROCAL_PI;
  #if ( NUM_HEMI_LIGHTS > 0 )
  #pragma unroll_loop_start
  for ( int i = 0; i < NUM_HEMI_LIGHTS; i ++ ) {
   radiance+=1.26*getHemisphereLightIrradiance(hemisphereLights[ i ],mirror)*RECIPROCAL_PI;
  }
  #pragma unroll_loop_end
  #endif
 }`)
 const text=fragment.replace('#include <lights_fragment_begin>',begin)
 return {text,shadowColour:before===3&&text!==fragment}
}

/** Make a data texture from plain bytes or floats.
 * @param {TypedArray} data - four numbers per pixel [none]
 * @param {number} width - pixels across [px]
 * @param {number} height - pixels down [px]
 * @param {boolean} repeat - true for a repeating pattern with smaller copies for distance [none]
 * @returns {object} THREE.DataTexture [none]
 * @equation none, bookkeeping
 * @source none
 * @limits float data is read without smoothing, which every WebGL 2 device can do
 */
export function dataTexture(data,width,height,repeat=false){
 const texture=new T.DataTexture(data,width,height,T.RGBAFormat,data instanceof Float32Array?T.FloatType:T.UnsignedByteType)
 if(repeat){
  texture.wrapS=texture.wrapT=T.RepeatWrapping;texture.magFilter=T.LinearFilter;texture.minFilter=T.LinearMipmapLinearFilter
  texture.generateMipmaps=true;texture.anisotropy=8
 }
 texture.needsUpdate=true
 return texture
}

/** Turn the two patterns, as geometry.js makes them, into textures.
 * @param {object} relief - result of reliefTile [none]
 * @param {object} pigment - result of pigmentTile [none]
 * @returns {object} {relief, pigment, reliefInfo, pigmentInfo, bytes} [none]
 * @equation none, bookkeeping
 * @source none
 * @limits none
 */
export function tilesOf(relief,pigment){
 const {data:a,...reliefInfo}=relief,{data:b,...pigmentInfo}=pigment
 return {size:reliefInfo.size,relief:dataTexture(a,reliefInfo.size,reliefInfo.size,true),pigment:dataTexture(b,pigmentInfo.size,pigmentInfo.size,true),reliefInfo,pigmentInfo,bytes:4/3*(a.byteLength+b.byteLength)}
}

/** Even skin without lines and net, for the time until the real patterns are ready.
 * @returns {object} the same form as tilesOf [none]
 * @equation every pixel holds the mean of the real pattern
 * @source means of reliefTile and pigmentTile at 1024 px, checked by skin-material.test.mjs
 * @limits see limits: plain-tiles
 */
export function plainTiles(){
 return tilesOf({data:new Uint8Array([128,128,71,135]),size:1,period:12,slopeRange:.8,wall:.16,variance:.0448},{data:new Uint8Array([165,21,128,126]),size:1,period:9,meanTone:.647})
}

let sharedTiles=null
/** The two repeating skin patterns as textures, made once and shared by every skin.
 * @param {number} size - pixels per side [px]
 * @returns {object} {relief, pigment, reliefInfo, pigmentInfo, bytes} [none]
 * @equation none, see reliefTile and pigmentTile
 * @source 08 R01 to R06, M01 to M09
 * @limits 1024 px: 5.6 MB each with their smaller copies
 */
export function skinTiles(size=1024){
 if(sharedTiles?.size===size)return sharedTiles
 return sharedTiles=tilesOf(reliefTile(size),pigmentTile(size))
}

/** A small empty movement grid, so every uniform has a texture from the start.
 * @returns {object} THREE.DataTexture with zeros [none]
 * @equation none, bookkeeping
 * @source none
 * @limits none
 */
const still=()=>dataTexture(new Float32Array(16),2,2)
/** Uniforms shared by everything that moves with the scalp. One set for all materials.
 * @returns {object} uniforms: movement grids, opening of the cutaway, head size [none]
 * @equation none, bookkeeping
 * @source INTERFACE.md, names agreed with the interface work
 * @limits none
 */
export function scalpUniforms(){
 return {uScalpField0:{value:still()},uScalpField1:{value:still()},uScalpHalf:{value:new T.Vector2()},uScalpFrame:{value:new T.Matrix3()},
  uCutMatrix:{value:new T.Vector4()},uCutPlace:{value:new T.Vector4()},uGeometryToUnit:{value:new T.Vector2(1,1)},uUnitToMm:{value:new T.Vector2(1,1)}}
}

/** Put new movement grids into the shared uniforms.
 * @param {object} shared - result of scalpUniforms [none]
 * @param {(object|null)[]} levels - one or two grids {frame, half, n, data} as in chart.js, null for one that is at rest [mm]
 * @returns {number} bytes sent to the graphics card [count]
 * @equation none, bookkeeping
 * @source PLAN section 5, frame data
 * @limits a grid needs at least 2 by 2 points
 */
export function setMovement(shared,levels){
 let bytes=0
 for(let k=0;k<2;k++){
  const grid=levels?.[k],slot=shared['uScalpField'+k],half=shared.uScalpHalf.value
  if(!grid||grid.n<2){half.setComponent(k,0);continue}
  const image=slot.value.image
  if(image.width!==grid.n){slot.value.dispose();slot.value=dataTexture(grid.data,grid.n,grid.n)}
  else{image.data=grid.data;slot.value.needsUpdate=true}
  half.setComponent(k,grid.half);bytes+=grid.data.byteLength
  // The map of the whole head always looks up, only the fine one is turned.
  if(k)shared.uScalpFrame.value.set(...grid.frame)
 }
 return bytes
}

/** Open or close the window of the cutaway in every skin that shares these uniforms.
 * @param {object} shared - result of scalpUniforms [none]
 * @param {object|null} opening - `opening` from cutaway in geometry.js, or null to close [rad, mm]
 * @returns {boolean} true when open [none]
 * @equation none, bookkeeping
 * @source geometry.js cutFrame
 * @limits one opening at a time
 */
export function setOpening(shared,opening){
 if(!opening){shared.uCutPlace.value.set(0,0,0,0);return false}
 shared.uCutMatrix.value.fromArray(opening.matrix)
 shared.uCutPlace.value.set(opening.center[0],opening.center[1],opening.halfWidth,opening.depth)
 return true
}

/** The skin material, its shadow material and the knobs that belong to them.
 * @param {object} options - what to build [none]
 * @param {object} [options.settings={}] - look settings, see skinLook [L*]
 * @param {object} [options.shared=scalpUniforms()] - uniforms shared with the cut faces and hairs [none]
 * @param {object} [options.tiles=skinTiles()] - the two repeating patterns [none]
 * @param {object} [options.face=null] - {map, plain, normalMap, normalScale}: THREE.Texture of the painted face, linear colour of plain skin in it, and optionally its fine shape; null for plain scalp [none]
 * @param {function} [options.extend=null] - gets the finished shader for further changes [none]
 * @param {string} [options.name=''] - tells apart skins with a different `extend` [none]
 * @returns {object} {material, depthMaterial, uniforms, set, setTiles, setPores, setRootShade, setMatte, dispose} [none]
 * @equation see the shader text: colour x openings x net, relief as slopes, GGX highlight, soft light with spread
 * @source 08-look shader recipe; Penner 2011 for the idea of spreading by curvature
 * @limits every entry of `limits`
 */
export function createSkin({settings={},shared=scalpUniforms(),tiles=skinTiles(),face=null,extend=null,name=''}={}){
 const empty=dataTexture(new Uint8Array(4),1,1)
 const uniforms={...shared,uSkinBase:{value:new T.Vector3()},uSkinTone:{value:30},uToneSpread:{value:0},uBaseAlpha2:{value:.05},uWet:{value:0},uFlakes:{value:0},
  uPoreLook:{value:1},uNet:{value:1},uMatte:{value:0},uFarPores:{value:.94},uPoreMap:{value:empty},uPoreHairs:{value:still()},uPoreBounds:{value:new T.Vector4()},
  uRelief:{value:null},uReliefScale:{value:new T.Vector4()},uPigment:{value:null},uPigmentScale:{value:new T.Vector2()},uRootShade:{value:empty},uRootShadeOn:{value:false}}
 const material=new T.MeshPhysicalMaterial({color:0xffffff,roughness:.52,metalness:0,ior:1.402})
 if(face){
  material.defines={...material.defines,SKIN_FACE:1};uniforms.uFaceMap={value:face.map};uniforms.uFaceSkin={value:new T.Vector3(...face.plain)}
  uniforms.uUpperLip={value:new T.Vector3()};uniforms.uLowerLip={value:new T.Vector3()}
  if(face.normalMap){material.normalMap=face.normalMap;material.normalScale.copy(face.normalScale)}
 }
 /** Puts the scalp code into the shader THREE builds.
  * @param {object} shader - shader of THREE with vertexShader, fragmentShader, uniforms [none]
  * @returns nothing
  * @equation none, text replacement
  * @source three 0.179 shader parts
  * @limits relies on the text of THREE 0.179, a test checks every replacement
  */
 material.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,uniforms)
  shader.vertexShader=skinVertexHead+scalpCoordinates+scalpMovement+shader.vertexShader
   .replace('#include <beginnormal_vertex>',skinVertexNormal)
   .replace('#include <begin_vertex>','vec3 transformed=position+skinMove.xyz/skinScale;')
  const lights=patchLights(shader.fragmentShader)
  material.userData.shadowColour=lights.shadowColour
  const [head,...rest]=skinFragmentHead.split('// Soft light with the edge')
  shader.fragmentShader=lights.text
   .replace('#include <lights_physical_pars_fragment>','#include <lights_physical_pars_fragment>\n'+head+'// Soft light with the edge'+rest.join('')+'\n#undef RE_Direct\n#define RE_Direct RE_Direct_Skin\n')
   .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+skinFragmentBody)
   .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
    reflectedLight.indirectDiffuse*=mix(.35,1.,skinCavity);reflectedLight.indirectSpecular*=skinCavity*skinGloss;`)
  extend?.(shader)
 }
 /** Name of this shader in the store of THREE.
  * @returns {string} name [none]
  * @equation none, text replacement
  * @source three 0.179 shader parts
  * @limits none
  */
 material.customProgramCacheKey=()=>'scalp-skin'+(face?'-face':'')+(extend?'-'+(name||extend.toString().length):'')
 const depthMaterial=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking})
 /** Puts the scalp code into the shader THREE builds.
  * @param {object} shader - shader of THREE with vertexShader, fragmentShader, uniforms [none]
  * @returns nothing
  * @equation none, text replacement
  * @source three 0.179 shader parts
  * @limits relies on the text of THREE 0.179, a test checks every replacement
  */
 depthMaterial.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,shared)
  shader.vertexShader='uniform vec2 uGeometryToUnit;uniform vec2 uUnitToMm;varying vec2 vSkinAt;\n'+scalpCoordinates+scalpMovement+shader.vertexShader
   .replace('#include <begin_vertex>',`vec3 skinUnit=vec3(position.x*uGeometryToUnit.x,8.+(position.y-8.)*uGeometryToUnit.y,position.z);
    vSkinAt=scalpUV(skinUnit);
    vec3 transformed=position+scalpShiftAbout(skinUnit)/vec3(uUnitToMm*uGeometryToUnit,1.);`)
  shader.fragmentShader='varying vec2 vSkinAt;\n'+scalpOpening+shader.fragmentShader.replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\nif(scalpOpened(vSkinAt))discard;')
 }
 /** Name of this shader in the store of THREE.
  * @returns {string} name [none]
  * @equation none, text replacement
  * @source three 0.179 shader parts
  * @limits none
  */
 depthMaterial.customProgramCacheKey=()=>'scalp-skin-depth'
 let poreTextures=null,known={...settings},variance=0
 const api={material,depthMaterial,uniforms,shared,
  /** Use other patterns of skin lines and pigment, for example once a worker has made them.
   * @param {object} next - result of tilesOf, skinTiles or plainTiles [none]
   * @returns {void} nothing [none]
   * @equation none, bookkeeping
   * @source none
   * @limits none
   */
  setTiles(next){
   const {reliefInfo:r,pigmentInfo:p}=next
   uniforms.uRelief.value=next.relief;uniforms.uReliefScale.value.set(1/r.period,r.slopeRange,r.wall,1)
   uniforms.uPigment.value=next.pigment;uniforms.uPigmentScale.value.set(1/p.period,p.meanTone)
   variance=r.variance;api.set(known)
  },
  /** Apply look settings.
   * @param {object} next - look settings, see skinLook [L*]
   * @returns {object} the numbers in use [none]
   * @equation see skinLook
   * @source 08-look
   * @limits see skinLook
   */
  set(next){
   known={...next}
   const look=skinLook(next,variance)
   uniforms.uSkinBase.value.fromArray(look.base);uniforms.uUpperLip?.value.fromArray(look.upperLip);uniforms.uLowerLip?.value.fromArray(look.lowerLip);uniforms.uSkinTone.value=look.tone;uniforms.uToneSpread.value=look.spread;uniforms.uBaseAlpha2.value=look.baseAlpha2
   uniforms.uWet.value=look.wet;uniforms.uFlakes.value=look.flakes;uniforms.uPoreLook.value=look.pores;uniforms.uNet.value=look.net
   uniforms.uFarPores.value=1-.075*look.pores
   return look
  },
  /** Use a new map of openings, or send changed hair states again.
   * @param {object|null} map - result of poreMap, null for skin without openings [none]
   * @returns {number} bytes on the graphics card [count]
   * @equation none, bookkeeping
   * @source geometry.js poreMap
   * @limits 0 bytes when there is no map
   */
  setPores(map){
   if(poreTextures&&poreTextures.map===map){poreTextures.hairs.needsUpdate=true;return map.hairs.byteLength}
   if(poreTextures){poreTextures.cells.dispose();poreTextures.hairs.dispose();poreTextures=null}
   if(!map){uniforms.uPoreBounds.value.set(0,0,0,0);return 0} // not a limit: no map, nothing stored
   poreTextures={map,cells:dataTexture(map.index,map.width,map.height),hairs:dataTexture(map.hairs,map.hairsWidth,map.hairsHeight)}
   uniforms.uPoreMap.value=poreTextures.cells;uniforms.uPoreHairs.value=poreTextures.hairs
   const [u0,v0,du,dv]=map.bounds;uniforms.uPoreBounds.value.set(u0,v0,1/du,1/dv)
   return map.index.byteLength+map.hairs.byteLength
  },
  /** Darken the skin near dense roots with the shade map of lab/scalp-light.js.
   * @param {object|null} texture - THREE.Texture with one channel, null for none [none]
   * @returns {boolean} true when used [none]
   * @equation colour x (1 - 0.8 shade)
   * @source lab/scalp-light.js, same map layout
   * @limits rest position only, as in lab/scalp-light.js
   */
  setRootShade(texture){uniforms.uRootShadeOn.value=!!texture;uniforms.uRootShade.value=texture??empty;return !!texture}, // not a limit: an empty picture stands in when shade is off
  /** Take the shine away like crossed polarisers or fluid under a skin magnifier.
   * @param {number} share - 0 normal light, 1 no shine at all [none]
   * @returns {number} the share in use [none]
   * @equation highlight x (1 - share)
   * @source 08 Main findings 8
   * @limits a viewing aid, not a kind of light
   */
  setMatte(share){return uniforms.uMatte.value=min(1,max(0,share))}, // not a limit: a share lies between 0 and 1
  /** Free the graphics memory of this skin.
   * @returns {void} nothing [none]
   * @equation none, bookkeeping
   * @source none
   * @limits shared patterns and movement grids stay
   */
  dispose(){material.dispose();depthMaterial.dispose();empty.dispose();if(poreTextures){poreTextures.cells.dispose();poreTextures.hairs.dispose()}}
 }
 api.setTiles(tiles)
 return api
}

/** Turn plain arrays from geometry.js into a THREE geometry with the attribute names of these materials.
 * @param {object} arrays - position, normal, index and any of uv, cut, near, far, offset, axis, along, core, part, depth [mm]
 * @returns {object} THREE.BufferGeometry; one without any attribute when there are no points, which THREE does not draw [none]
 * @equation none, bookkeeping: numbers per point follow from the length of a list
 * @source this file
 * @limits none
 */
export function bufferGeometry(arrays){
 const shape=new T.BufferGeometry(),count=arrays.position.length/3
 if(!count)return shape
 for(const [from,to] of [['position','position'],['normal','normal'],['uv','uv'],['cut','aCut'],['near','aNear'],['far','aFar'],['offset','aOffset'],['axis','aAxis'],['along','aAlong'],['core','aCore'],['part','aPart'],['depth','aDepth']])
  if(arrays[from])shape.setAttribute(to,new T.BufferAttribute(arrays[from],arrays[from].length/count))
 shape.setIndex(new T.BufferAttribute(arrays.index,1))
 return shape
}

// How the skin's movement goes on below: skin, fat and galea move together, the
// loose layer under them takes up the difference to the bone. A narrow tent
// spreads out and fades on its way down.
const tissueShare=/* glsl */`
/** Movement of the tissue at a depth.
 * @param {vec3} p - place on the unscaled head [mm]
 * @param {float} depth - depth below the skin [mm]
 * @param {float} galea - lower face of the galea [mm]
 * @param {float} bone - lower face of the loose layer [mm]
 * @returns {vec3} movement [mm]
 * @equation mean of the skin movement at the place and at six places 1.2 x depth around it, x (1 - (depth - galea)/(bone - galea))
 * @source 01-layers: skin, fat and galea are bound into one sheet that glides on the loose layer; width of the mean: assumption
 * @limits see limits: tissue-moves
 */
vec3 tissueShift(vec3 p,float depth,float galea,float bone){
 float share=1.-clamp((depth-galea)/max(.01,bone-galea),0.,1.);
 if(share<=0.)return vec3(0.);
 vec3 e=normalize(p-SCALP_CENTRE),moved=scalpFieldOf(e).xyz;
 if(depth>.05){
  float reach=1.2*depth/92.;
  mat2x3 way=scalpBeside(e);
  for(int i=0;i<6;i++){float a=1.0471976*float(i);moved+=scalpFieldOf(normalize(e+reach*(cos(a)*way[0]+sin(a)*way[1]))).xyz;}
  moved/=7.;
 }
 return share*moved;
}
`

// Light for wet, cloudy tissue: soft edge of the shadow side, normal highlight.
const wetLight=/* glsl */`
float wetSoft;
/** Adds the light of one lamp to wet tissue.
 * @param {IncidentLight} directLight - lamp direction and colour [none]
 * @param {vec3} geometryPosition - place in picture space [mm]
 * @param {vec3} geometryNormal - normal with fine relief [none]
 * @param {vec3} geometryViewDir - direction to the viewer [none]
 * @param {vec3} geometryClearcoatNormal - not used [none]
 * @param {PhysicalMaterial} material - colour and roughness [none]
 * @param {ReflectedLight} reflectedLight - receives soft light and highlight [none]
 * @returns nothing
 * @equation soft light max(0, n.l + w)/(1 + w)^2, highlight GGX
 * @source assumption, same form as the skin
 * @limits see limits: tissue-look
 */
void RE_Direct_Wet(const in IncidentLight directLight,const in vec3 geometryPosition,const in vec3 geometryNormal,const in vec3 geometryViewDir,const in vec3 geometryClearcoatNormal,const in PhysicalMaterial material,inout ReflectedLight reflectedLight){
 float facing=dot(geometryNormal,directLight.direction),nl=saturate(facing);
 vec3 wrap=wetSoft*vec3(.42,.26,.20),lit=max(vec3(0.),facing+wrap)/((1.+wrap)*(1.+wrap));
 reflectedLight.directDiffuse+=lit*directLight.color*BRDF_Lambert(material.diffuseColor);
 reflectedLight.directSpecular+=nl*directLight.color*BRDF_GGX(directLight.direction,geometryViewDir,geometryNormal,material);
}
#undef RE_Direct
#define RE_Direct RE_Direct_Wet
`

const tissueFragmentHead=/* glsl */`
uniform vec3 uLayer[9];
uniform vec3 uLayerTwo[9];
uniform float uLayerRough[9];
varying vec3 vCut;
varying vec4 vNear;
varying vec4 vFar;
${noiseFunctions}
struct Tissue{vec3 colour;vec2 slope;float rough;};
float tissuePixel; // size of a pixel on the cut face [mm]
/** Short name for smooth noise on a plane.
 * @param {vec2} p - place in cells [none]
 * @param {float} layer - number of the pattern [none]
 * @returns {float} 0 to 1 [none]
 * @equation see valueNoise2
 * @source assumption, a pattern generator only
 * @limits none
 */
float two(vec2 p,float layer){return valueNoise2(p,layer);}
/** Two noises that push a pattern out of its straight lines.
 * @param {vec2} p - place in cells [none]
 * @param {float} layer - number of the pattern [none]
 * @returns {vec2} shift, -0.5 to 0.5 [none]
 * @equation two noises minus 0.5
 * @source assumption, a pattern generator only
 * @limits none
 */
vec2 warp(vec2 p,float layer){return vec2(two(p,layer),two(p+19.7,layer+1.))-.5;}
// Detail of this size fades out before it gets smaller than two pixels.
/** How much of a detail is still drawn at this distance.
 * @param {float} size - size of the detail [mm]
 * @returns {float} 1 drawn, 0 gone [none]
 * @equation 1 - smoothstep(0.22, 0.55, pixel/size)
 * @source two pixels per detail (sampling theorem)
 * @limits see limits: tissue-look
 */
float keep(float size){return 1.-smoothstep(.22,.55,tissuePixel/size);}
// Noise with its slope: x value, yz change per unit of p.
/** Smooth noise together with its slope.
 * @param {vec2} p - place in cells [none]
 * @param {float} layer - number of the pattern [none]
 * @returns {vec3} value and its change along x and y [none]
 * @equation derivative of the cubic fade
 * @source assumption, a pattern generator only
 * @limits none
 */
vec3 slopeNoise(vec2 p,float layer){
 vec2 i=floor(p),f=p-i,g=6.*f*(1.-f);
 f=f*f*(3.-2.*f);
 float a=hash32(i,layer).x,b=hash32(i+vec2(1.,0.),layer).x,c=hash32(i+vec2(0.,1.),layer).x,d=hash32(i+vec2(1.,1.),layer).x;
 return vec3(mix(mix(a,b,f.x),mix(c,d,f.x),f.y),g.x*mix(b-a,d-c,f.y),g.y*mix(c-a,d-b,f.x));
}
// Cells as in cellNoise, and the direction that leads away from the border.
/** Cells round random points, with the direction away from the border.
 * @param {vec2} p - place in cells [none]
 * @param {float} layer - number of the pattern [none]
 * @param {float} jitter - 0 even to 1 random [none]
 * @param {vec2} inward - receives the direction [none]
 * @returns {vec4} distance to the point, distance to the border, two random numbers [none]
 * @equation Worley noise; directions weighted by exp(-14 distance)
 * @source assumption, a pattern generator only
 * @limits searches the 9 cells around, a border can be missed in rare corners
 */
vec4 cellSlope(vec2 p,float layer,float jitter,out vec2 inward){
 vec2 base=floor(p),part=p-base,best=vec2(0.),bestCell=vec2(0.);
 float first=1e9;
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
  vec2 c=vec2(x,y),at=c+.5+(hash32(base+c,layer).xy-.5)*jitter-part;
  float d=dot(at,at);
  if(d<first){first=d;best=at;bestCell=c;}
 }
 // Close to a corner the directions of both borders are mixed, so lobes are round.
 float border=1e9,sum=0.;inward=vec2(0.);
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
  vec2 c=bestCell+vec2(x,y),at=c+.5+(hash32(base+c,layer).xy-.5)*jitter-part,gap=at-best;
  if(dot(gap,gap)<1e-5)continue;
  vec2 n=normalize(gap);
  float d=dot(.5*(best+at),n),w=exp(-14.*d);
  border=min(border,d);inward-=n*w;sum+=w;
 }
 inward/=max(1e-6,sum);
 return vec4(sqrt(first),border,hash32(base+bestCell,layer+17.).xy);
}

// Bundles of collagen cut across: short wavy strands in two mixed directions.
/** Look of the dermis.
 * @param {vec2} q - place on the cut face [mm]
 * @param {float} deep - depth below the outer skin [mm]
 * @returns {Tissue} colour, slope, roughness [none]
 * @equation two noises stretched along two directions
 * @source 08 X12, picture 21 and 22
 * @limits see limits: tissue-look
 */
Tissue dermisAt(vec2 q,float deep){
 vec2 w=q+.34*warp(q*1.1,3.)+.10*warp(q*3.7,4.);
 float turn=smoothstep(.35,.65,two(q*.8,5.)),c=.92,s=.39,coarse=smoothstep(.12,.7,deep);
 vec2 a=vec2(c*w.x+s*w.y,-s*w.x+c*w.y),b=vec2(c*w.x-s*w.y,s*w.x+c*w.y);
 vec3 one=slopeNoise(vec2(a.x*1.6,a.y*6.),6.),other=slopeNoise(vec2(b.x*1.8,b.y*7.),7.);
 float fine=mix(.5,two(vec2(a.x*4.,a.y*20.)+2.*one.x,8.),keep(.05)),bundle=mix(one.x,other.x,turn);
 float strand=mix(.62+.2*fine,.70*bundle+.30*fine,coarse);
 Tissue t;
 t.colour=mix(uLayerTwo[2],uLayer[2],smoothstep(.12,.78,strand));
 t.colour*=mix(vec3(1.04,.94,.92),vec3(1.),coarse)*(.92+.16*two(q*.45,9.));
 t.slope=.055*coarse*keep(.16)*mix(vec2(c*one.y*1.6-s*one.z*6.,s*one.y*1.6+c*one.z*6.),vec2(c*other.y*1.8+s*other.z*7.,-s*other.y*1.8+c*other.z*7.),turn);
 // Tiny vessels cut across.
 vec4 v=cellNoise(q/1.5,10.,.9);
 t.colour=mix(t.colour,vec3(.20,.030,.025),.6*(1.-smoothstep(.030,.055,v.x*1.5))*step(.62,v.z));
 t.rough=uLayerRough[2];
 return t;
}
// Fat: irregular lobes parted by pink fibre walls that run mostly up and down.
// Each lobe is a cluster of soft grains that melt into each other.
/** Look of the fat.
 * @param {vec2} q - place on the cut face [mm]
 * @returns {Tissue} colour, slope, roughness [none]
 * @equation three sizes of cells: 2.0 x 2.5 mm lobes, 0.42 to 0.72 mm grains, 0.19 mm beads
 * @source 01 L108 lobe spacing 2.2 mm; 08 picture 27
 * @limits see limits: tissue-look
 */
Tissue fatAt(vec2 q){
 vec2 w=q+.95*warp(q*.42,21.)+.30*warp(q*1.9,23.),in1,in2,in3;
 vec4 lobe=cellSlope(vec2(w.x/1.9,w.y/2.5),25.,.95,in1);
 vec2 g=w+.26*warp(q*3.3,27.);
 float size=mix(.42,.72,lobe.w);
 vec4 grain=cellSlope(g/size+lobe.zw*9.,29.,1.,in2),bead=cellSlope(g/.19+grain.zw*5.,30.,1.,in3);
 float border=lobe.y*2.0,loose=two(q*.8,31.),thick=.01+.12*loose*loose;
 float wall=(1.-smoothstep(thick,thick+.10,border))*smoothstep(.25,.45,two(q*.7,32.)),edge=exp(-6.*grain.y),dent=exp(-9.*bead.y)*keep(.19);
 float fibre=two(vec2(w.x*13.,w.y*2.4),33.);
 Tissue t;
 t.colour=mix(uLayer[3],uLayerTwo[3],clamp(.05+.45*lobe.z+.50*(two(q*.55,35.)-.35),0.,1.));
 // Light runs through the grains: their edges turn redder, not black.
 t.colour*=(.86+.22*grain.z)*mix(vec3(1.05),vec3(.94,.78,.62),edge)*mix(vec3(1.02),vec3(.97,.92,.88),dent);
 t.colour=mix(t.colour,t.colour*vec3(1.,.76,.62),.55*smoothstep(.55,.85,two(q*.9,37.)));
 t.colour=mix(t.colour,vec3(.46,.10,.06),.30*(1.-smoothstep(.015,.08,grain.y))*smoothstep(.5,.75,two(q*1.6,39.)));
 t.colour=mix(t.colour,mix(vec3(.42,.17,.12),vec3(.64,.38,.31),fibre),.75*wall);
 t.slope=(.55*exp(-2.6*border)*in1+.62*edge*keep(size)*in2+.22*dent*in3)*(1.-.7*wall);
 t.rough=mix(uLayerRough[3],.38,wall);
 return t;
}
// Galea: a pearly sheet of parallel fibres.
/** Look of the galea.
 * @param {vec2} q - place on the cut face [mm]
 * @param {float} above - 1 on the floor seen from above, 0 on an upright face [none]
 * @returns {Tissue} colour, slope, roughness [none]
 * @equation noise stretched along the fibres
 * @source 08 picture 27
 * @limits see limits: tissue-look
 */
Tissue galeaAt(vec2 q,float above){
 vec2 bend=.5*warp(q*.6,41.),g=mix(vec2(q.x*.7,q.y*13.),vec2(q.y*.45,q.x*5.5),above)+bend;
 vec3 n=slopeNoise(g,43.);
 float shown=keep(mix(.08,.18,above)),strand=mix(.5,.6*n.x+.4*two(g*vec2(2.1,2.7),44.),shown);
 Tissue t;
 t.colour=mix(uLayerTwo[4],uLayer[4],smoothstep(.15,.75,strand));
 t.slope=.012*shown*mix(vec2(n.y*.7,n.z*13.),vec2(n.z*5.5,n.y*.45),above);t.rough=uLayerRough[4];
 return t;
}
// Loose layer: thin wet sheets and threads that cross each other, with dark
// gaps between. Threads are the crests of stretched noises, never closed cells.
/** Thin threads along the crests of a noise.
 * @param {vec2} p - place in cells [none]
 * @param {float} layer - number of the pattern [none]
 * @param {float} wide - half width of a thread in noise steps [none]
 * @returns {float} 1 on a thread, 0 beside it [none]
 * @equation 1 - smoothstep(0, wide, |noise - 0.5|)
 * @source assumption, a pattern generator only
 * @limits none
 */
float thread(vec2 p,float layer,float wide){return 1.-smoothstep(0.,wide,abs(.65*two(p,layer)+.35*two(p*2.3+5.1,layer+1.)-.5));}
/** Look of the loose layer.
 * @param {vec2} q - place on the cut face [mm]
 * @param {float} above - 1 on the floor seen from above, 0 on an upright face [none]
 * @returns {Tissue} colour, slope, roughness [none]
 * @equation veils and two sets of threads
 * @source 08 picture 28
 * @limits see limits: tissue-look
 */
Tissue looseAt(vec2 q,float above){
 vec2 w=q+.60*warp(q*.9,47.)+.14*warp(q*4.1,48.);
 vec2 a=mix(vec2(w.x*.50+w.y*.7,w.y*3.6-w.x*.30),w*1.1,above),b=mix(vec2(w.x*.6-w.y*1.0,w.y*4.4+w.x*.45),w*1.7+3.,above);
 vec3 veil=slopeNoise(a*vec2(.9,.75),49.);
 float shown=keep(.14),web=max(thread(a,50.,.07),.8*thread(b*1.2,52.,.06))*shown;
 Tissue t;
 t.colour=mix(uLayerTwo[5]*.85,uLayer[5],smoothstep(.15,.85,veil.x));
 t.colour=mix(t.colour,uLayer[5]*vec3(1.42,1.50,1.48),.58*web+.12*(1.-shown));
 t.slope=.13*keep(.3)*mix(vec2(veil.y*.45,veil.z*2.7),veil.yz,above)+.05*web;t.rough=uLayerRough[5];
 return t;
}
// Muscle: bundles of fibres with pale skins round them.
/** Look of the temple muscle.
 * @param {vec2} q - place on the cut face [mm]
 * @returns {Tissue} colour, slope, roughness [none]
 * @equation bundles of 0.95 x 0.62 mm
 * @source 08 X14
 * @limits see limits: tissue-look
 */
Tissue muscleAt(vec2 q){
 vec2 w=q+.30*warp(q*1.1,53.),inward;
 vec4 bundle=cellSlope(vec2(w.x/.95,w.y/.62),55.,.95,inward);
 float grain=mix(.5,two(vec2(w.x*3.,w.y*20.),57.),keep(.05)),wall=1.-smoothstep(.02,.085,bundle.y);
 Tissue t;
 t.colour=mix(uLayerTwo[6],uLayer[6],.45*bundle.z+.55*grain);
 t.colour=mix(t.colour,vec3(.46,.27,.22),.5*wall);
 t.slope=.45*exp(-6.*bundle.y)*keep(.6)*inward;t.rough=uLayerRough[6];
 return t;
}
/** Hollow spaces between random walls, with rounded corners. Each space knows its middle, so it can be there or not as a whole.
 * @param {vec2} p - place in cells [none]
 * @param {float} layer - number of the pattern [none]
 * @param {vec2} inward - receives the direction away from the walls [none]
 * @param {vec2} middle - receives the way to the middle of the space, in cells [none]
 * @returns {vec3} distance to the walls, and two random numbers of the space [none]
 * @equation -ln(sum of exp(-9 d)) / 9 over the walls around, a soft smallest distance
 * @source assumption, a pattern generator only
 * @limits searches the 9 cells around
 */
vec3 spaceAt(vec2 p,float layer,out vec2 inward,out vec2 middle){
 vec2 base=floor(p),part=p-base,cell=vec2(0.);
 float first=1e9,sum=1e-6;
 middle=vec2(0.);inward=vec2(0.);
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
  vec2 c=vec2(x,y),at=c+.5+(hash32(base+c,layer).xy-.5)*.9-part;
  float d=dot(at,at);
  if(d<first){first=d;middle=at;cell=c;}
 }
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
  vec2 c=cell+vec2(x,y),at=c+.5+(hash32(base+c,layer).xy-.5)*.9-part,gap=at-middle;
  if(dot(gap,gap)<1e-5)continue;
  vec2 n=normalize(gap);
  float w=exp(-9.*dot(.5*(middle+at),n));
  inward-=n*w;sum+=w;
 }
 inward/=sum;
 return vec3(-log(sum)/9.,hash32(base+cell,layer+17.).xy);
}
// Skull: smooth outer and inner plate, spongy middle with red marrow.
/** Share of the cut face of the bone that is marrow, at a depth.
 * @param {float} share - depth inside the bone, 0 outer to 1 inner face [none]
 * @returns {float} 0 to 1 [none]
 * @equation 0.801 exp(-((share - 0.488) / 0.342)^2), without the tiny canals of the two plates, which lie below 0.1 to 0.3
 * @source Alexander et al. 2017, ARL-TR-7962, table 12: parietal bone of four men, 76 to 86 years old
 * @limits see geometry.js limits: skull-parts
 */
float marrowAt(float share){
 float d=(share-.488)/.342,holes=.801*exp(-d*d);
 return holes*smoothstep(.10,.30,holes);
}
/** How far from the middle of a wall a space must begin, so that the spaces fill a given share of the face.
 * @param {float} filled - share of the spaces, 0 to 1 [none]
 * @returns {float} distance as \`spaceAt\` counts it, in cells [none]
 * @equation cubic fitted to 600,000 random places in the pattern of \`spaceAt\`
 * @source calculated, off by at most 0.011 cells
 * @limits none
 */
float wallFor(float filled){return .330+filled*(-.724+filled*(.689-.353*filled));}
/** Look of the outer face of the skull where the scalp was taken off: smooth, warm white, with the small holes that vessels go through.
 * @param {vec2} q - place on the bone [mm]
 * @returns {Tissue} colour, slope, roughness [none]
 * @equation three sizes of soft patches, one hole in 45 % of the cells of 3.2 mm, 0.12 to 0.34 mm wide, and faint grooves of vessels
 * @source 08 X01 for the colour; holes and grooves are common on the vault of the skull, their number and size here are chosen by eye
 * @limits see limits: bone-top
 */
Tissue boneTop(vec2 q){
 vec2 w=q+.8*warp(q*.45,81.),grain=vec2(.94*q.x+.34*q.y,-.34*q.x+.94*q.y);
 float patches=.6*two(w*.30,82.)+.4*two(w*.85,83.),fine=mix(.5,two(q*5.5,84.),keep(.18)),lines=mix(.5,two(vec2(grain.x*.55,grain.y*6.),85.),keep(.16));
 Tissue t;
 t.colour=uLayer[8]*(.90+.08*fine+.07*lines)*mix(vec3(1.03,1.01,.99),vec3(1.,.88,.80),smoothstep(.38,.72,patches));
 // Blood shines through where the bone is thin over a vein.
 t.colour=mix(t.colour,t.colour*vec3(.93,.66,.58),.42*smoothstep(.60,.80,two(w*.55+9.,86.)));
 float vein=1.-smoothstep(.0,.045,abs(.7*two(w*.42,87.)+.3*two(w*1.1,88.)-.5));
 t.colour*=1.-.10*vein*keep(.5);
 vec4 hole=cellNoise(q/3.2,89.,.9);
 float wide=.06+.11*hole.w,rim=hole.x*3.2,soft=max(.03,.7*tissuePixel),in_=step(.55,hole.z)*(1.-smoothstep(wide-.5*soft,wide+.5*soft,rim));
 t.colour=mix(t.colour,t.colour*vec3(.96,.84,.76),.6*step(.55,hole.z)*(1.-smoothstep(wide,wide+.28,rim)));
 t.colour=mix(t.colour,vec3(.17,.040,.030),.9*in_*keep(.35));
 vec3 wave=slopeNoise(w*.5,90.);
 t.slope=.035*wave.yz;t.rough=mix(uLayerRough[8],.36,.5);
 return t;
}
/** Look of the skull.
 * @param {vec2} q - place on the cut face [mm]
 * @param {float} share - depth inside the bone, 0 outer to 1 inner face [none]
 * @param {float} thick - thickness of the bone [mm]
 * @param {float} above - 1 on the outer face of the bone seen from above, 0 on an upright face [none]
 * @returns {Tissue} colour, slope, roughness [none]
 * @equation rounded spaces of 1.5 and 0.7 mm between random walls. Together they fill the share given by \`marrowAt\`:
 *  1 - (1 - large)(1 - small), with small = 0.35 of the whole
 * @source 08 X01; parts see geometry.js limits: skull-parts
 * @limits see limits: tissue-look
 */
Tissue skullAt(vec2 q,float share,float thick,float above){
 if(above>.5)return boneTop(q);
 vec2 w=q+.55*warp(q*.7,63.)+.18*warp(q*2.6,64.),in1,in2,mid1,mid2;
 vec3 large=spaceAt(w/1.5,65.,in1,mid1),small=spaceAt(w/.7+3.7,66.,in2,mid2);
 // A space has one depth, that of its middle, so it is round also where the spaces get rare.
 float f=share+.07*(two(q*.5,61.)-.5),soft=max(.04,.8*tissuePixel),much=marrowAt(f+1.0*mid1.y/thick),few=.35*marrowAt(f+.5*mid2.y/thick);
 // The two faces of the bone stay closed.
 float face=.3*(1.-smoothstep(.02,.14,min(share,1.-share))),most=1.-(1.-much)/(1.-.35*much);
 float wall=wallFor(most)+.16*(two(q*1.3,62.)-.5)+face,rim=wallFor(few)+face;
 float a=mix(most,smoothstep(wall-.5*soft/1.5,wall+.5*soft/1.5,large.x),keep(.9)),b=mix(few,smoothstep(rim-.5*soft/.7,rim+.5*soft/.7,small.x),keep(.45));
 float sponge=marrowAt(f)/.8,hole=1.-(1.-a)*(1.-b),lines=mix(.5,two(vec2(q.x*1.2,q.y*13.),67.),keep(.08));
 vec4 pit=cellNoise(q/1.3,68.,1.);
 float speck=(1.-smoothstep(.02,.06,pit.x*1.3))*step(.6,pit.z)*(1.-sponge);
 Tissue t;
 t.colour=uLayer[8]*(.93+.09*lines+.12*(two(q*.5,69.)-.5));
 t.colour=mix(t.colour,uLayer[8]*vec3(.97,.82,.70),.5*sponge);
 t.colour=mix(t.colour,uLayerTwo[8]*(.45+.55*two(q*3.1,70.)),.92*hole);
 t.colour*=1.-.16*speck;
 t.slope=-.9*keep(.4)*(a>b?in1*a*(1.-a):in2*b*(1.-b));
 t.rough=mix(uLayerRough[8],.34,hole);
 return t;
}
/** Mixes one tissue into another.
 * @param {Tissue} a - first tissue, receives the mix [none]
 * @param {Tissue} b - second tissue [none]
 * @param {float} s - share of the second, 0 to 1 [none]
 * @returns nothing
 * @equation a + s (b - a)
 * @source none, bookkeeping
 * @limits none
 */
void blend(inout Tissue a,Tissue b,float s){a.colour=mix(a.colour,b.colour,s);a.slope=mix(a.slope,b.slope,s);a.rough=mix(a.rough,b.rough,s);}
/** Finds the layer at this pixel and its look.
 * @param {vec2} q - receives the place on the cut face [mm]
 * @returns {Tissue} colour, slope, roughness [none]
 * @equation depth against the local layer borders, borders made wavy by noise
 * @source 01-layers thickness; rete ridges 72 to 136 um from 01
 * @limits see limits: tissue-look
 */
Tissue tissueAt(out vec2 q){
 float above=step(.0005,abs(vCut.y-vCut.z)),d=vCut.z,soft=max(.004,.7*fwidth(d));
 q=mix(vec2(vCut.x,-d),vCut.xy,above);
 tissuePixel=max(length(vec2(dFdx(vCut.x),dFdx(d))),length(vec2(dFdy(vCut.x),dFdy(d))));
 float flat1=1.-above,x=q.x;
 float epi=vNear.x+flat1*.030*(two(vec2(x*8.5,1.),71.)+two(vec2(x*17.,1.),72.)-1.)*keep(.09);
 float dermis=vNear.y+flat1*(.42*(two(vec2(x*.62,2.),73.)-.5)+.22*(two(vec2(x*1.9,2.),74.)-.5));
 float fat=vNear.z+flat1*.16*(two(vec2(x*.4,3.),75.)-.5),galea=vNear.w+flat1*.05*(two(vec2(x*.9,4.),76.)-.5);
 float loose=vFar.x,muscle=vFar.y,lining=vFar.z,skull=vFar.w;
 Tissue t;
 // Outer skin: clear horn, brown body, darkest along its wavy lower edge.
 float part=clamp(d/max(.02,epi),0.,1.);
 t.colour=mix(uLayer[1]*1.25,uLayerTwo[1],smoothstep(.35,.95,part));
 t.colour=mix(uLayer[0],t.colour,max(smoothstep(.12,.24,part),smoothstep(.004,.016,soft)));
 t.slope=vec2(0.);t.rough=uLayerRough[1];
 float s=smoothstep(-soft,soft,d-epi);
 if(s>0.&&d<dermis+soft)blend(t,dermisAt(q,d-epi),s);
 s=smoothstep(-soft,soft,d-dermis);
 if(s>0.&&d<fat+soft){
  blend(t,fatAt(q),s);
  // A few vessels run along the top of the sheet.
  float cell=floor(x/6.5);
  vec3 r=hash32(vec2(cell,5.),77.);
  float radius=.20+.26*r.z;
  vec2 c=vec2((cell+.25+.5*r.y)*6.5,-(vNear.z-.35-radius-.5*r.x)),from=(q-c)*vec2(.78,1.);
  float e=length(from);
  if(r.x<.60&&flat1>.5&&vNear.z-vNear.y>1.2){
   Tissue v;
   v.colour=mix(vec3(.13,.012,.012),vec3(.60,.33,.28),smoothstep(radius*.48,radius*.66,e));
   v.slope=-.5*from/max(.01,e)*smoothstep(radius*.35,radius*.55,e)*(1.-smoothstep(radius*.6,radius*.7,e));v.rough=.24;
   blend(t,v,1.-smoothstep(radius-soft,radius+soft,e));
  }
 }
 s=smoothstep(-soft,soft,d-fat);
 if(s>0.&&d<galea+soft)blend(t,galeaAt(q,above),s);
 s=smoothstep(-soft,soft,d-galea);
 if(s>0.&&d<loose+soft)blend(t,looseAt(q,above),s);
 s=smoothstep(-soft,soft,d-loose);
 if(muscle-loose>.02&&s>0.&&d<muscle+soft)blend(t,muscleAt(q),s);
 s=smoothstep(-soft,soft,d-muscle);
 if(s>0.&&d<lining+soft){
  Tissue l;
  l.colour=mix(uLayerTwo[7],uLayer[7],mix(.5,two(vec2(x*1.6,q.y*30.),79.),keep(.03)));l.slope=vec2(0.);l.rough=uLayerRough[7];
  blend(t,l,s);
 }
 s=smoothstep(-soft,soft,d-lining);
 if(s>0.)blend(t,skullAt(q,(d-lining)/max(.1,skull-lining),max(.1,skull-lining),above),s);
 return t;
}
`

/** Shadow material that moves the same way as the visible one.
 * @param {object} shared - result of scalpUniforms [none]
 * @param {string} name - key for the shader store [none]
 * @param {string} head - GLSL for attributes and uniforms [none]
 * @param {string} share - three GLSL expressions: depth of the point, lower face of the galea and of the loose layer [mm]
 * @param {object} uniforms - further uniforms [none]
 * @returns {object} THREE.MeshDepthMaterial [none]
 * @equation point = rest point + movement at its depth
 * @source none, the same formula as the visible material
 * @limits none
 */
function movingDepth(shared,name,head,share,uniforms={}){
 const depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide})
 /** Moves the shape in the shadow pass too.
  * @param {object} shader - shader of THREE with vertexShader, fragmentShader, uniforms [none]
  * @returns nothing
  * @equation none, text replacement
  * @source three 0.179 shader parts
  * @limits relies on the text of THREE 0.179
  */
 depth.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,shared,uniforms)
  shader.vertexShader='uniform vec2 uGeometryToUnit;uniform vec2 uUnitToMm;\n'+scalpCoordinates+scalpMovement+tissueShare+head+shader.vertexShader
   .replace('#include <begin_vertex>',`vec3 restUnit=vec3(position.x*uGeometryToUnit.x,8.+(position.y-8.)*uGeometryToUnit.y,position.z);
   vec3 transformed=position+tissueShift(restUnit,${share})/vec3(uUnitToMm*uGeometryToUnit,1.);`)
 }
 /** Name of this shader in the store of THREE.
  * @returns {string} name [none]
  * @equation none, text replacement
  * @source three 0.179 shader parts
  * @limits none
  */
 depth.customProgramCacheKey=()=>'scalp-depth-'+name
 return depth
}

/** The material of the cut faces: all layers from the skin down to the bone.
 * @param {object} options - what to build [none]
 * @param {object} [options.settings={}] - scalp settings, skinTone is used [L*]
 * @param {object} [options.shared=scalpUniforms()] - uniforms shared with the skin [none]
 * @param {function} [options.extend=null] - gets the finished shader for further changes [none]
 * @param {string} [options.name=''] - tells apart materials with a different `extend` [none]
 * @returns {object} {material, depthMaterial, uniforms, set, dispose} [none]
 * @equation layer from depth and local thickness; borders made wavy by noise; relief from the picture-space slope of a height
 * @source 01-layers thickness; 08 X01, X12 to X15, K10 colours; see layerLook in geometry.js
 * @limits see limits: tissue-look, tissue-moves
 */
export function createTissue({settings={},shared=scalpUniforms(),extend=null,name=''}={}){
 const uniforms={...shared,uLayer:{value:layerOrder.map(()=>new T.Vector3())},uLayerTwo:{value:layerOrder.map(()=>new T.Vector3())},uLayerRough:{value:layerOrder.map(name=>layerLook[name].rough)}}
 const material=new T.MeshPhysicalMaterial({color:0xffffff,roughness:.4,ior:1.38,side:T.DoubleSide})
 const attributes='attribute vec3 aCut;attribute vec4 aNear;attribute vec4 aFar;\n'
 /** Puts the scalp code into the shader THREE builds.
  * @param {object} shader - shader of THREE with vertexShader, fragmentShader, uniforms [none]
  * @returns nothing
  * @equation none, text replacement
  * @source three 0.179 shader parts
  * @limits relies on the text of THREE 0.179, a test checks every replacement
  */
 material.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,uniforms)
  shader.vertexShader='uniform vec2 uGeometryToUnit;uniform vec2 uUnitToMm;\n'+attributes+'varying vec3 vCut;varying vec4 vNear;varying vec4 vFar;\n'+scalpCoordinates+scalpMovement+tissueShare+shader.vertexShader
   .replace('#include <begin_vertex>',`vCut=aCut;vNear=aNear;vFar=aFar;
   vec3 restUnit=vec3(position.x*uGeometryToUnit.x,8.+(position.y-8.)*uGeometryToUnit.y,position.z);
   vec3 transformed=position+tissueShift(restUnit,aCut.z,aNear.w,aFar.x)/vec3(uUnitToMm*uGeometryToUnit,1.);`)
  shader.fragmentShader=shader.fragmentShader
   .replace('#include <lights_physical_pars_fragment>','#include <lights_physical_pars_fragment>\n'+tissueFragmentHead+wetLight)
   .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
   {
    vec2 q;
    Tissue here=tissueAt(q);
    diffuseColor.rgb=here.colour;wetSoft=1.;
    // Directions of the two pattern axes in picture space, from how place and
    // pattern change between pixels. Both are straight, so no steps appear.
    vec3 px=dFdx(-vViewPosition),py=dFdy(-vViewPosition);
    vec2 qx=dFdx(q),qy=dFdy(q);
    float det=qx.x*qy.y-qy.x*qx.y;
    if(abs(det)>1e-12){
     vec3 ax=(px*qy.y-py*qx.y)/det,ay=(py*qx.x-px*qy.x)/det;
     ax/=max(1e-6,length(ax));ay/=max(1e-6,length(ay));
     vec2 slope=here.slope/max(1.,length(here.slope)/.9);
     normal=normalize(normal-slope.x*ax-slope.y*ay);
    }
    vec3 change=fwidth(normal);
    roughnessFactor=min(.8,here.rough+.35*length(change));
    // The pit gets darker towards its floor.
    diffuseColor.rgb*=1.-.28*smoothstep(0.,1.,vCut.z/max(1.,vFar.w));
   }`)
  extend?.(shader)
 }
 /** Name of this shader in the store of THREE.
  * @returns {string} name [none]
  * @equation none, text replacement
  * @source three 0.179 shader parts
  * @limits none
  */
 material.customProgramCacheKey=()=>'scalp-tissue'+(extend?'-'+(name||extend.toString().length):'')
 const depthMaterial=movingDepth(shared,'tissue',attributes,'aCut.z,aNear.w,aFar.x')
 const api={material,depthMaterial,uniforms,
  /** Apply the skin tone to the outer skin.
   * @param {object} next - scalp settings, skinTone is used [L*]
   * @returns {object} layer colours in use, linear [0-1]
   * @equation see layerColours
   * @source geometry.js layerLook
   * @limits other layers keep their colour
   */
  set(next){
   const rgb=layerColours(next)
   /** Sends the two colours of one layer.
    * @param {string} name - layer key [none]
    * @param {number} k - its place in the order [index]
    * @returns nothing
    * @equation the darker colour of the outer skin is 0.42 x its colour
    * @source assumption: pigment is densest at the lower edge, 08 C25
    * @limits the factor 0.42 is chosen by eye
    */
   layerOrder.forEach((name,k)=>{
    uniforms.uLayer.value[k].fromArray(rgb[name])
    uniforms.uLayerTwo.value[k].fromArray(name==='epidermis'?rgb[name].map(x=>.42*x):hexToLinear(layerLook[name].second))
   })
   return rgb
  },
  /** Free the graphics memory.
   * @returns {void} nothing [none]
   * @equation none, bookkeeping
   * @source none
   * @limits none
   */
  dispose(){material.dispose();depthMaterial.dispose()}
 }
 api.set(settings)
 return api
}

const rootFragmentHead=/* glsl */`
uniform vec3 uRootSkin;
uniform vec3 uRootHair;
varying vec3 vOffset;
varying vec3 vAxis;
varying vec2 vAlong;
varying float vCore;
varying float vPart;
varying vec3 vRestMm;
${noiseFunctions}
`

/** The material of the standing roots: a dark hair in a cloudy sheath, oil glands and small muscles.
 * @param {object} options - what to build [none]
 * @param {object} [options.settings={}] - scalp settings, skinTone is used [L*]
 * @param {object} [options.shared=scalpUniforms()] - uniforms shared with the skin [none]
 * @param {number[]} [options.hair=[.0125,.0085,.0065]] - linear colour of the hair [none]
 * @param {function} [options.extend=null] - gets the finished shader for further changes [none]
 * @param {string} [options.name=''] - tells apart materials with a different `extend` [none]
 * @returns {object} {material, depthMaterial, uniforms, set, setDepths, dispose} [none]
 * @equation sight line at distance h from the middle line passes sqrt(R^2-h^2) - sqrt(r^2-h^2) of sheath; clearness exp(-path/0.16 mm)
 * @source 08 picture 26 (fresh grafts), 03-follicle sizes
 * @limits see limits: root-look, tissue-moves
 */
export function createRoots({settings={},shared=scalpUniforms(),hair=[.0125,.0085,.0065],extend=null,name=''}={}){
 const uniforms={...shared,uRootSkin:{value:new T.Vector3()},uRootHair:{value:new T.Vector3(...hair)},uRootDepths:{value:new T.Vector2(4.6,5.6)}}
 const material=new T.MeshPhysicalMaterial({color:0xffffff,roughness:.33,ior:1.4,side:T.DoubleSide})
 const attributes='attribute vec3 aOffset;attribute vec3 aAxis;attribute vec2 aAlong;attribute float aCore;attribute float aPart;attribute float aDepth;uniform vec2 uRootDepths;\n'
 /** Puts the scalp code into the shader THREE builds.
  * @param {object} shader - shader of THREE with vertexShader, fragmentShader, uniforms [none]
  * @returns nothing
  * @equation none, text replacement
  * @source three 0.179 shader parts
  * @limits relies on the text of THREE 0.179, a test checks every replacement
  */
 material.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,uniforms)
  shader.vertexShader='uniform vec2 uGeometryToUnit;uniform vec2 uUnitToMm;\n'+attributes+'varying vec3 vOffset;varying vec3 vAxis;varying vec2 vAlong;varying float vCore;varying float vPart;varying vec3 vRestMm;\n'+scalpCoordinates+scalpMovement+tissueShare+shader.vertexShader
   .replace('#include <begin_vertex>',`vOffset=normalize(normalMatrix*aOffset)*length(aOffset);vAxis=mat3(modelViewMatrix)*aAxis;vAlong=aAlong;vCore=aCore;vPart=aPart;vRestMm=position;
   vec3 restUnit=vec3(position.x*uGeometryToUnit.x,8.+(position.y-8.)*uGeometryToUnit.y,position.z);
   vec3 transformed=position+tissueShift(restUnit,aDepth,uRootDepths.x,uRootDepths.y)/vec3(uUnitToMm*uGeometryToUnit,1.);`)
  shader.fragmentShader=shader.fragmentShader
   .replace('#include <lights_physical_pars_fragment>','#include <lights_physical_pars_fragment>\n'+rootFragmentHead+wetLight)
   .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
   {
    vec3 sightLine=normalize(vViewPosition),middle=normalize(vAxis),across=cross(sightLine,middle);
    if(isOrthographic)across=cross(vec3(0.,0.,1.),middle);
    float grain=valueNoise(vRestMm*9.),fine=valueNoise(vRestMm*31.),soft=length(vec2(length(dFdx(vRestMm)),length(dFdy(vRestMm))))*.6;
    vec3 colour;
    if(vPart>.5&&vPart<1.5){
     // Oil gland: foamy cream cells, a little pink.
     colour=mix(vec3(.60,.40,.25),vec3(.74,.56,.37),grain)*(.88+.20*fine);
     // Light runs through a lobe, so its edge is warmer.
     colour*=mix(vec3(.92,.66,.50),vec3(1.),smoothstep(.0,.75,abs(dot(normal,sightLine))));
     normal=normalize(normal+.30*(vec3(valueNoise(vRestMm*17.),valueNoise(vRestMm*17.+9.),valueNoise(vRestMm*17.+21.))-.5));roughnessFactor=.34;
    }else if(vPart>1.5&&vPart<2.5){
     // Muscle band: pink with fine lines along it.
     float line=valueNoise2(vec2(vAlong.x*2.,atan(dot(vOffset,vec3(.6,.8,0.)),vOffset.z)*4.),5.);
     colour=mix(vec3(.42,.17,.13),vec3(.60,.32,.25),line);roughnessFactor=.38;
    }else{
     float resting=step(2.5,vPart),outer=length(vOffset),far=min(outer,abs(dot(vOffset,across))/max(.05,length(across)));
     // Sheath: brown like the outer skin at the top, cloudy pink-tan below.
     float top=1.-smoothstep(.12,.85,vAlong.x+.25*(grain-.5));
     vec3 sheath=mix(vec3(.60,.405,.315)*(.86+.24*grain),uRootSkin*(.8+.3*grain),.88*top);
     float layer=smoothstep(vCore+.004,vCore+.016,far)*(1.-smoothstep(vCore+.040,vCore+.062,far));
     sheath=mix(sheath,sheath*1.22,.55*layer*(1.-top));
     // Growing bulb: pigment cap over a pale papilla.
     float cap=smoothstep(.09,.17,vAlong.y+.05*(far/.1))*(1.-smoothstep(.27,.46,vAlong.y))*(1.-smoothstep(.075,.135,far))*(1.-resting);
     float papilla=(1.-smoothstep(.030,.055,far))*(1.-smoothstep(.16,.26,vAlong.y))*(1.-resting);
     sheath=mix(sheath,vec3(.042,.022,.015),.78*cap);
     sheath=mix(sheath,vec3(.52,.31,.25),.70*papilla);
     float path=max(0.,sqrt(max(0.,outer*outer-far*far))-sqrt(max(0.,vCore*vCore-far*far)));
     float dark=(1.-smoothstep(vCore-soft-.004,vCore+soft+.004,far))*exp(-path/.16)*step(.001,vCore);
     vec3 inside=mix(uRootHair,vec3(.30,.20,.14),resting*(1.-smoothstep(.2,.6,vAlong.y)));
     colour=mix(sheath,inside,min(.94,1.25*dark));
     roughnessFactor=mix(.30,.42,top);
    }
    diffuseColor.rgb=colour;wetSoft=1.4;
   }`)
  extend?.(shader)
 }
 /** Name of this shader in the store of THREE.
  * @returns {string} name [none]
  * @equation none, text replacement
  * @source three 0.179 shader parts
  * @limits none
  */
 material.customProgramCacheKey=()=>'scalp-roots'+(extend?'-'+(name||extend.toString().length):'')
 const depthMaterial=movingDepth(shared,'roots',attributes,'aDepth,uRootDepths.x,uRootDepths.y',{uRootDepths:uniforms.uRootDepths})
 const api={material,depthMaterial,uniforms,
  /** Apply the skin tone to the upper end of the roots.
   * @param {object} next - scalp settings, skinTone is used [L*]
   * @returns {number[]} colour in use, linear [0-1]
   * @equation 0.62 x skin colour, as the outer skin in the cutaway
   * @source geometry.js layerColours
   * @limits none
   */
  set(next){const rgb=layerColours(next).epidermis;uniforms.uRootSkin.value.fromArray(rgb);return rgb},
  /** Tell the roots where the galea and the loose layer end, so they move like the tissue round them.
   * @param {number} galea - depth of the lower face of the galea [mm]
   * @param {number} bone - depth of the lower face of the loose layer [mm]
   * @returns {void} nothing [none]
   * @equation see tissueShift
   * @source geometry.js cutaway
   * @limits one pair of depths for all roots of a cut
   */
  setDepths(galea,bone){uniforms.uRootDepths.value.set(galea,bone)},
  /** Free the graphics memory.
   * @returns {void} nothing [none]
   * @equation none, bookkeeping
   * @source none
   * @limits none
   */
  dispose(){material.dispose();depthMaterial.dispose()}
 }
 api.set(settings)
 return api
}
