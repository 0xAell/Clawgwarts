import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
const source = readFileSync(new URL('../src/game/direction.ts',import.meta.url),'utf8')
const {frame, face, choose, settle, corners, travelPosition} = await import('data:text/javascript;base64,'+Buffer.from(stripTypeScriptTypes(source)).toString('base64'))

test('the tour uses roster IDs, never rank or a random draw', () => {
  const ids=['a','b','c']
  assert.equal(choose('tour',7999,ids), 'a')
  assert.equal(choose('tour',8000,ids), 'b')
  assert.equal(choose('tour',24000,ids), 'a')
  assert.equal(choose('missing',8000,ids), '')
  assert.equal(choose('c',8000,ids), 'c')
  assert.equal(choose('tour',0,[]), '')
})

test('a camera lead leaves room for the actor in a 1280 by 720 frame and looks toward the task',()=>{
  for (const dx of [-1600,-72,0,1600]) for (const dy of [-900,-48,0,900]) {
    const view=frame(450,215,dx,dy,'moving',false)
    assert.ok(Math.abs(view.x-450)*view.zoom<510)
    assert.ok(Math.abs(view.y-215)*view.zoom<280)
    assert.equal(Math.sign(view.x-450),Math.sign(dx))
    assert.equal(Math.sign(view.y-215),Math.sign(dy))
    assert.equal(frame(450,215,dx,dy,'moving',true).zoom,frame(450,215,0,0,'working',true).zoom)
  }
  assert.ok(frame(10,5,0,0,'working',false).zoom>frame(10,5,30,0,'moving',false).zoom)
})

test('a single frame or four substeps converge equally and motion can be reduced',()=>{
  for(const ms of [8,32,120]) {
    let progress=0
    for(let i=0;i<4;i++)progress+=(1-progress)*settle(ms/4,false)
    assert.ok(Math.abs(progress-settle(ms,false))<1e-12)
  }
  assert.equal(settle(16,true),1)
  assert.deepEqual(face('idle',0,-1,0,true),face('idle',1200,-1,0,true))
  assert.ok(face('moving',0,-1,0,false).x<0)
})

test('arrival is a pure sample of time even if the rendering frame was skipped',()=>{
  const leg=t=>travelPosition(2,3,{x:3,y:3},40,160,t)
  assert.deepEqual(leg(0),{x:2,y:3})
  assert.deepEqual(leg(100),{x:2.5,y:3})
  assert.deepEqual(leg(160),leg(900))
  assert.deepEqual(leg(900),{x:3,y:3})
  assert.deepEqual(travelPosition(7,8,undefined,0,0,999),{x:7,y:8})
})

test('path keeps the current leg, the corner and the exact destination',()=>{
  const data=[{x:1,y:1},{x:2,y:1},{x:3,y:1},{x:3,y:2},{x:3,y:3}]
  assert.deepEqual(corners(data),[data[0],data[2],data[4]])
  assert.deepEqual(corners(data.slice(-1)),[data[4]])
  assert.deepEqual(corners([]),[])
  assert.equal(data.length,5)
})
