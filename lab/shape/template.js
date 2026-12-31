// Today's head as the template of every other head: its files, its radius map and its landmarks.
//
// The mesh is mint.glb (CC0), z up, face at -y, millimetres. All landmarks were found on this mesh.
// Does it stand in the Frankfurt plane (ear notch and lower rim of the eye socket level)?
//  - the ear notch (tragion) lies at z = 17.8, the hollow under the eye (orbitale) at about z = 20.5,
//    76 mm further forward: the head would look up by 2.0 degrees
//  - the brow point lies 34.7 mm above the ear notch; soldiers in that plane have 34.8 (09-B23, B17): 0 degrees
// So it stands in the plane within about 2 degrees, less than the two checks can tell apart. No turn is applied.
// A turn of 2 degrees would change the height above the ear by 0.1 mm and ear to back by 1.3 mm.
import data from '../data.js'
import tables from './template-data.js'
const {hypot,max,min}=Math

/** Every cap, guess and simplification in this file.
 * @returns {object[]} entries {id, where, what, why, effect, evidence} [none]
 * @equation none, bookkeeping
 * @source written with the code, see each entry
 * @limits a reviewer should find nothing missing here
 */
export const limits=[
 {id:'template-frankfurt',where:'spots',what:'The mesh is taken to stand upright. Two checks give 2.0 and 0 degrees.',
  why:'The lower rim of the eye socket is bone and can only be guessed on skin.',effect:'Ear to back of the head is uncertain by about 1.3 mm, all other measures by less than 0.2 mm.',evidence:'derived'},
 {id:'template-ear-notch',where:'spots.tragion',what:'The ear notch is the crease between the small flap in front of the ear hole and the rim of the ear: z = 17.8 right, 17.0 left.',
  why:'Older notes of the lab give 14 and 19. The crease is visible on the mesh.',effect:'Heights above the ear can be off by about 2 mm.',evidence:'derived'},
 {id:'template-ear-size',where:'spots',what:'The ears of this mesh are 55 mm long, 1.7 SD shorter than those of Black men (09-A19).',
  why:'The mesh was made that way.',effect:'Ears stay small on every head, they only grow with the factor of their direction.',evidence:'derived'},
 {id:'template-hair-step',where:'template',what:'The mesh carries a carved short haircut: a step of 1 to 2 mm at its own hairline.',
  why:'It is part of mint.glb.',effect:'A lower hairline has hair in front of the step, a higher one bare skin behind it.',evidence:'derived'}
]

/** Point from which every ray starts, the same on every head.
 * @type {number[]} x, y, z [mm]
 * @equation none
 * @source `surface` in lab/grid.js
 * @limits none
 */
export const middle=Object.freeze([0,8,53])

/** Today's radius map and the wider one.
 * @returns {object} {columns, rows, perRadian, startU, startV, endU, endV, before, radii}; `before` is the number of rows in front of today's first row
 * @equation radius every 0.02 rad
 * @source lab/data.js `shell`; the rows before and after it: lab/shape/tables.mjs, rays on the same mesh
 * @limits see limits of tables.mjs: table-ear-bridge
 */
export const todayMap=Object.freeze({columns:135,rows:167,perRadian:50,startU:-1.34,startV:-1.12,endU:1.34,endV:2.2,before:0,radii:data.shell})
const front=tables.front.length/135,back=tables.back.length/135
/** Radii of the scalp on a wider map: lower hairlines and lower napes.
 * @type {object} {columns, rows, before, startU, startV, endU, endV, radii}; `before` = rows in front of today's first row [mm, rad]
 * @equation inside today's range the very numbers of lab/data.js; around it the last hit of a ray from the middle through the head mesh
 * @source lab/shape/tables.mjs
 * @limits see limits
 */
export const wideMap=Object.freeze({...todayMap,rows:front+167+back,startV:-1.12-front/50,endV:2.2+back/50,before:front,radii:Float64Array.from([...tables.front,...data.shell,...tables.back])})

/** The coarse shell of sim-engine.js.
 * @type {Uint16Array} 80 columns around, 41 rows from the top down [quarter mm]
 * @equation none
 * @source copied by lab/shape/tables.mjs; a test compares it with sim-engine.js
 * @limits none
 */
export const todayRing=Uint16Array.from(tables.ring)

/** Landmarks on today's mesh. The nearest corner of the mesh is used.
 * @type {object} name: [x, y, z] [mm]
 * @equation none, read from the mesh
 * @source tragion: crease above the small flap; glabella: most forward point between the brows; tape: just above the brow ridges;
 *  adam: front of the neck where the lower edge of the throat cartilage lies, about half way from the chin corner to the end of the mesh;
 *  lambda: 79 % of the way from nose bridge to the bony point at the back (09-E rows: arcs of the skull); noseBridge: deepest point of the nose root;
 *  nape: deepest point of the hollow between head and neck; brow: outer end of the brow hairs (face.bin); rim: edge of the cut end of the neck
 * @limits see limits: template-ear-notch, template-frankfurt
 */
export const spots=Object.freeze({tragionRight:[-69.9,6.35,17.8],tragionLeft:[69.4,6,17],glabella:[0,-89,52.5],tape:[0,-88,58],adam:[0,-18.5,-105],
 lambda:[0,97.4,87],noseBridge:[0,-86.9,39.5],nape:[0,77.5,-31],top:[-.4,4.3,146.7],back:[-.4,104.8,54.5],browRight:[-47,-66,47],browLeft:[47,-66,47],
 rimFront:[0,-13,-144.5],rimBack:[0,104,-88.5],rimLeft:[82.9,67.3,-101],rimRight:[-82.4,63.8,-103.3]})

/** Points inside the head or in the air that move along with it.
 * @type {object} name: [x, y, z] [mm]
 * @equation none
 * @source agreed with the scalp thread (INTERFACE, section 1)
 * @limits none
 */
export const earHoles=Object.freeze({earHoleLeft:[63,10,8],earHoleRight:[-63,10,8]})

/** Direction of the neck of the mesh.
 * @type {number[]} unit vector, up and forward [none]
 * @equation mean direction of the flat end of the neck, turned round
 * @source mint.glb
 * @limits none
 */
export const neckAxis=Object.freeze([0,-.3665,.9304])

/** Reads the three files of the app into a template.
 * @param {object} files - {head, face, volume}: head.bin and face.bin as ArrayBuffer; `volume` as `readVolume` in lab/volume.js returns it [none]
 * @returns {object} {positions, normals, uv, index, face, volume} [mm]
 * @equation face = packed / 128
 * @source lab/assets.mjs writes these files, src/viewer/head.ts reads them the same way
 * @limits throws when a file is incomplete
 */
export function readTemplate({head,face,volume=null}){
 const [points,corners]=new Uint32Array(head,0,2)
 if(!points||!corners||head.byteLength<8+32*points+2*corners)throw Error('The head could not be loaded completely.')
 const at=8+12*points
 return {positions:new Float32Array(head,8,3*points),normals:new Float32Array(head,at,3*points),uv:new Float32Array(head,at+12*points,2*points),index:new Uint16Array(head,at+20*points,corners),
  face:face?Float32Array.from(new Int16Array(face,0,3*(face.byteLength/7)),v=>v/128):null,volume}
}

/** Corner of the mesh nearest to a place.
 * @param {Float32Array} positions - corners of the mesh [mm]
 * @param {number[]} place - x, y, z [mm]
 * @param {number} most - largest distance that is accepted [mm]
 * @returns {number} number of the corner [none]
 * @equation smallest distance
 * @source none, geometry
 * @limits throws when nothing is near: then it is not today's mesh
 */
export function nearest(positions,place,most=4){
 let best=Infinity,found=-1
 for(let i=0;i<positions.length;i+=3){const d=hypot(positions[i]-place[0],positions[i+1]-place[1],positions[i+2]-place[2]);if(d<best){best=d;found=i/3}}
 if(best>most)throw Error('This is not the head mesh of this app: no corner lies near '+place.join(', ')+'.')
 return found
}

/** Radius of a map at a place, straight mix of the four nearest cells.
 * @param {object} map - {columns, rows, before, radii} [mm]
 * @param {number} u - place from side to side, inside the map [rad]
 * @param {number} v - place from front to back, inside the map [rad]
 * @returns {number} distance from the middle [mm]
 * @equation today's formula in lab/grid.js, counted from the same corner so that every rounding is the same
 * @source `surface` in lab/grid.js
 * @limits none
 */
export function radiusAt(map,u,v){
 const {columns,rows,before,radii:d}=map,X=min(max((u+1.34)*50,0),columns-1-1e-9),Y=min(max((v+1.12)*50,-before),rows-before-1-1e-9)
 const i=Math.floor(X),j=Math.floor(Y),r=X-i,t=Y-j,k=(j+before)*columns+i
 return (1-t)*((1-r)*d[k]+r*d[k+1])+t*((1-r)*d[k+columns]+r*d[k+columns+1])
}

/** Checks that a template is complete enough for a task.
 * @param {object} template - {positions, normals, uv, index, face, volume} [none]
 * @param {string[]} parts - names that must be there [none]
 * @returns {object} the template [none]
 * @equation none, bookkeeping
 * @source none
 * @limits none
 */
export function need(template,parts){
 for(const part of parts)if(!template?.[part])throw Error(`This head needs the file part "${part}" of the template. Call readTemplate first.`)
 return template
}
