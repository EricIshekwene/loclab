// Ready scenes for the tests and the timing: a patch of rooted coils under a rubbing roller.
import {coilOf,scaleFriction} from './solver.js'

/** A patch of held 4C coils and a roller that rubs over them.
 * @param {object} [wish] - {side, length, segment, spacing, friction, press, reach, beat}: hairs per side, hair length [mm], node distance [mm], pore distance [mm], friction with the scales [ratio], how deep the roller sits [mm], way to each side [mm], rubs per second [1/s]
 * @returns {object} scene for `open`, with `hold(s)` to hold the roots, `lower(s)` and `rub(s)` to press the roller down and make it swing, and `coil` with radius and pitch [mm]
 * @equation curvature 0.91 per mm, twist 0.388 rad per mm: radius 0.93 mm, rise 2.49 mm per turn, rest length 39 % of the hair
 * @source PLAN 3.2 (0.91 per mm, 0.93 mm), 11-R91 (0.25 mm segments), 03-FRI-030, 047 (friction), pore distance from about 1.9 hairs per mm2
 * @limits all coils start side by side in the same phase, so that none overlap; a real head never does
 */
export function patch({side=5,length=20,segment=.25,spacing=.72,friction=.18,press=1.2,reach=2,beat=2}={}){
 const nodes=Math.round(length/segment)+1,curvature=.91,twist=.388,hairs=[],w=Math.hypot(curvature,twist)
 // The coil axis is curvature x second + twist x first edge direction; both are turned so that it points up.
 const up=twist/w,flat=curvature/w
 for(let i=0;i<side;i++)for(let j=0;j<side;j++)hairs.push({length,nodes,from:[i*spacing,j*spacing,0],along:[flat,0,up],second:[0,1,0],curvature:[curvature,0],twist,...scaleFriction(friction,2.1*friction)})
 const wide=(side-1)*spacing,top=length*up
 return {scene:{hairs,inertia:.01,drag:2e4,gravity:[0,0,-9810],tolerance:1e-4,rounds:100,newtonSteps:2,
  tools:[{kind:'cylinder',from:[wide/2,-5,top+2.06],to:[wide/2,wide+5,top+2.06],radius:2,friction:.3,scales:0}]},
  coil:coilOf(curvature,twist),nodes,
  hold(s){for(let h=0;h<side*side;h++){const o=h*nodes;s.hold(o).hold(o+1).holdSpin(o)}return s},
  // The roller comes down first (20 mm/s), then it swings.
  lower(s){s.tool(0,{velocity:[0,0,-20]});s.advance((press+.06)/20,1e-3);s.tool(0,{velocity:[0,0,0]});return s},
  rub(s){s.tool(0,{swing:[reach,0,0],frequency:beat,phase:-2*Math.PI*beat*s.state().time});return s}}
}
