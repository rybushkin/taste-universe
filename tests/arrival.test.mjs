import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera} from 'three'
import {Pilot,V,arrivalShot,viewpoint,random} from '../src/world.mjs'
import {makeChance} from '../src/flyby.mjs'

test('arrival angles vary without clipping the planet or losing the central target',()=>{
  const rand=random(131),a={p:V(30,-3,-1),base:5}
  let prev
  for(let i=0;i<220;i++){
    const pose=arrivalShot(prev,rand()-.5,rand()-.5,rand)
    if(prev)assert.ok(Math.abs(pose.bank-prev.bank)>.36)
    prev=pose
    for(const aspect of [.44,.56,1,1.3,1.78,2.4]){
      const offset=viewpoint(a,aspect,pose).sub(a.p)
      assert.ok(Math.hypot(offset.x,offset.y)<a.base,'centre hits the artist')
      assert.ok((Math.abs(offset.x)+a.base*1.1)<offset.z*.52*aspect)
      assert.ok((Math.abs(offset.y)+a.base*1.1)<offset.z*.52)
    }
  }
})

test('camera travels directly to the chosen shot, retaining it at docking and resize',()=>{
  const a={p:V(4,4,-35),base:4},b={p:V(9,8,-40),base:2}
  const camera=new PerspectiveCamera(55,1.63,.04,1850)
  const pilot=new Pilot(camera,a),pose=arrivalShot(null,5,4,random(20))
  const origin=camera.position.clone(),target=viewpoint(b,camera.aspect,pose)
  const dir=target.clone().sub(origin).normalize()
  pilot.fly(b,false,pose)
  for(let i=0;i<120&&pilot.trip;i++){
    pilot.step(1/60,V(),1,a,false,false)
    assert.ok(camera.position.clone().sub(origin).cross(dir).length()<1e-6)
  }
  assert.equal(pilot.shot,pose)
  assert.ok(camera.position.equals(target))
  camera.aspect=.49
  pilot.park(b)
  assert.ok(camera.position.equals(viewpoint(b,.49,pose)))
})
test('flyby chance is six percent per eligible arrival with at least 150s between visits',()=>{
  const samples=[.06,.059,.4,.02,.99]
  const pick=makeChance(()=>samples.shift())
  assert.equal(pick(0,[]),undefined)
  assert.equal(pick(1,['a']),undefined)
  assert.equal(pick(2,['a','b']),'a')
  assert.equal(pick(151,['a']),undefined)
  assert.equal(pick(152,['a','b']),'b')
})
