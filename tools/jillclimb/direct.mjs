import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { asScript, replay } from './engine.mjs'

const code = stripTypeScriptTypes(readFileSync(new URL('../../src/game/direction.ts',import.meta.url),'utf8'))
const driver = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'))
const ids = ['creators','builders','degens'].flatMap(h => [0,1,2].map(i => h+'-'+i))
function sample(input, reduced, lib) {
  const {state,dx,dy,ms,ids} = input
  const who = lib.choose('tour',ms,ids)
  const snap = n => Math.round(n*10000)
  const eye = lib.face(state,ms,dx,dy,reduced)
  const path = lib.corners([{x:0,y:0},{x:1,y:0},{x:2,y:0},{x:2,y:1}])
  const p = lib.travelPosition(3,7,{x:4,y:7},0,144,ms%250)
  const view = lib.frame(p.x*32,p.y*32,dx,dy,state,reduced)
  return [who,path.length,...[p.x,view.x,view.y,view.zoom,eye.x,eye.y,eye.eye,eye.smile,lib.settle(16,reduced)].map(snap)]
}

const setup = [
  asScript(code),String(sample),
  'const lib={choose,frame,face,corners,travelPosition,settle};let current=null;function watch(i){if(current)throw Error("prior subject");current=i;return sample(i,false,lib)}'
]
const branches=[],truth=[]
for(let i=0;i<ids.length;i++) {
  for(const offset of [0,1,7999,8000]) {
    const ms = 8000*i+offset
    const state = offset === 0 ? 'idle' : offset === 7999 ? 'working' : 'moving'
    const input = {ids,ms,dx:(i-4)*240,dy:(i%3-1)*620,state}
    const a = sample(input,false,driver), b=sample(input,true,driver)
    assert.equal(a[0],ids[(i+Number(offset===8000))%ids.length])
    assert.equal(a[0],b[0])
    assert.equal(b[5],20000)
    assert.equal(a[1],3)
    truth.push([a,b])
    branches.push({name:ids[i]+'/'+offset,expr:'watch('+JSON.stringify(input)+')',then:'sample(current,true,lib)'})
  }
}
const result=replay({setup,branches})
assert.deepEqual(result,replay({setup,branches}))
assert.deepEqual(result.rows.map(row=>[row.value,row.next]),truth)
console.log(JSON.stringify({subjects:ids.length,cuts:branches.length,frames:2*branches.length,plan:result.planHash,engine:result.engineHash,fuel:result.totalFuel}))
