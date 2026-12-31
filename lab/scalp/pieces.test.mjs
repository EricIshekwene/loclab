// Hair that no longer belongs to the head: does it fall as fast as a hair falls, does it
// keep its length, does it stay out of the head, and can every moment be saved?
//
//   node --test lab/scalp/pieces.test.mjs
import assert from 'node:assert/strict'
import test from 'node:test'
import '../../sim-engine.js'
import {Simulation} from '../simulation.js'
import {addPiece,choices,makePiece,part,pointsFor,stepPieces,validPieces} from './pieces.js'

const {abs,cos,exp,hypot,max,sin}=Math,dt=1/90,still={position:[0,0,0],quaternion:[0,0,0,1]},middle=[0,8,53],R=90
/** A round head, so that the depth of a point can be told exactly. */
const ball=(p,r)=>{const way=p.map((x,k)=>x-middle[k]),far=hypot(...way),deep=R+r-far;if(!(deep>0))return 0;for(let k=0;k<3;k++)p[k]=middle[k]+way[k]/far*(R+r);return deep}
const depth=(piece,at=p=>p)=>max(...piece.line.map(p=>ball(at(p).slice(),piece.radius)))
const stretched=piece=>max(...piece.lengths.map((x,i)=>abs(hypot(...piece.line[i+1].map((v,k)=>v-piece.line[i][k]))-x)))
/** A curly hair that stands on the ball, `sunk` mm of it below the skin. */
const hair=(sunk=0,where=[0,8,53+R],count=60)=>makePiece({id:'P1',kind:'hair',owner:'L01.06',serial:3,radius:.03,bulb:true,line:Array.from({length:count},(_,i)=>[where[0]+1.2*cos(i*.55),where[1]+1.2*sin(i*.55),where[2]-sunk+.45*i])})
const run=(pieces,steps,touch,each=()=>{},hand=null)=>{for(let k=0;k<steps;k++){stepPieces(pieces,still,still,9.81,dt,hand,touch);each(k)}}

test('a loose hair sinks at 0.33 m/s, a cut loc falls as the formula with drag says',()=>{
 const one=hair(0,[0,300,300]),loc=makePiece({id:'P2',kind:'loc',owner:'L01.06',radius:3,line:Array.from({length:9},(_,i)=>[0,300,300+5*i])}),pieces=[one,loc]
 run(pieces,27,null)
 assert.ok(abs(one.velocity[10][2]+1000*9.81/choices.hairDrag)<3,'the hair falls at '+one.velocity[10][2]+' mm/s')
 // The formula of a fall with drag, after 0.3 s. Freely it would be 2943 mm/s.
 const expected=-9810/choices.locDrag*(1-exp(-choices.locDrag*.3))
 assert.ok(abs(loc.velocity[4][2]/expected-1)<.002,'the loc falls at '+loc.velocity[4][2]+' mm/s instead of '+expected)
})

test('a hair that falls on the head keeps its length and stays out of it, and every moment can be saved',()=>{
 const one=hair(0,[25,30,53+R+4]),pieces=[one];let worst=0,deep=0
 run(pieces,400,ball,()=>{if(!pieces.length)return;assert.ok(validPieces(JSON.parse(JSON.stringify(pieces))),'a file with this moment would be refused');worst=max(worst,stretched(one));deep=max(deep,depth(one))})
 assert.ok(worst<=3*choices.dip,'a piece of it was '+worst+' mm too long or too short');assert.ok(deep<=choices.dip+1e-9,'it was '+deep+' mm in the skin')
})

test('the root of a hair that has just come out leaves the skin within a few pictures and is not thrown up',()=>{
 const one=hair(3.5),pieces=[one];let out=-1,fastest=0
 run(pieces,60,ball,k=>{if(out<0&&depth(one)<=choices.dip+1e-9)out=k+1;if(k<20)fastest=max(fastest,...one.velocity.map(v=>v[2]));assert.ok(stretched(one)<=3*choices.dip)})
 assert.ok(out>0&&out<=6,'it was out after '+out+' pictures');assert.ok(fastest<200,'it was thrown up at '+fastest+' mm/s')
})

test('a hand leads its point at a bounded speed and the rest hangs from it',()=>{
 const one=hair(0,[0,300,300]),pieces=[one],from=one.line[59].slice(),target=[from[0]+60,from[1],from[2]]
 run(pieces,1,null,()=>{},{id:'P1',index:59,target});assert.ok(abs(one.line[59][0]-from[0]-choices.grip*dt)<1e-6)
 run(pieces,90,null,()=>{},{id:'P1',index:59,target});assert.ok(hypot(...one.line[59].map((x,k)=>x-target[k]))<1e-9);assert.ok(one.line[0][2]<target[2]-15,'its other end hangs below the hand');assert.equal(one.gone,false)
})

test('hair on a turned head falls down in the room, not towards the chin',()=>{
 const turned={position:[0,0,0],quaternion:[Math.SQRT1_2,0,0,Math.SQRT1_2]},one=hair(0,[0,300,300]),start=one.line.map(p=>p.slice())
 for(let k=0;k<30;k++)stepPieces([one],turned,turned,9.81,dt)
 // The head is turned by a quarter about x: down in the room is -y of the head there.
 const way=one.line[30].map((x,k)=>x-start[30][k]);assert.ok(way[1]<-50&&abs(way[2])<5&&abs(way[0])<5,way.join())
})

test('pieces are parted, counted and refused as described',()=>{
 const line=[[0,0,0],[0,0,2],[0,0,5]],{near,far}=part(line,3)
 assert.deepEqual(near.at(-1),[0,0,3]);assert.deepEqual(far[0],[0,0,3]);assert.equal(part(line,9).far,null);assert.equal(part(line,0).near,null)
 assert.equal(pointsFor(10,4.6),4);assert.equal(pointsFor(.5,4.6),3)
 assert.throws(()=>makePiece({id:'a',kind:'hair',owner:'x',line:[[0,0,0],[0,0,0]],radius:.03}),RangeError)
 const many=[];for(let k=0;k<choices.most+5;k++)addPiece(many,{id:k});assert.equal(many.length,choices.most);assert.equal(many[0].id,5)
 const one=hair(),file=JSON.parse(JSON.stringify([one]));assert.ok(validPieces(file))
 for(const spoil of [p=>{p.lengths[4]*=1.5},p=>{p.line[3]=[0,0]},p=>{p.velocity.pop()},p=>{p.turn=[0,0,0,2]},p=>{p.kind='wool'}]){const [p]=JSON.parse(JSON.stringify(file));spoil(p);assert.equal(validPieces([p]),false)}
})

test('hairs that are plucked from a loc in the simulator can be saved at every step while they fall',()=>{
 const sim=new Simulation(globalThis.LabEngine,'pair').open();let seen=0
 for(const serial of [40,77,410]){
  sim.pluck(serial)
  for(let k=0;k<60;k++){if(!sim.playing)sim.stir();sim.integrate();seen+=sim.living.pieces.length;assert.ok(validPieces(JSON.parse(JSON.stringify(sim.living.pieces))),`hair ${serial}, step ${k}`)}
 }
 assert.ok(seen>60,'hardly any piece was loose')
})
