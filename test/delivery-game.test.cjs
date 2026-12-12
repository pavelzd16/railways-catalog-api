const test = require('node:test')
const assert = require('node:assert/strict')
const { DeliveryGameService, replay } = require('../dist/src/delivery-game/delivery-game.service')
const { FINISH, SUTKI, imyaIgroka } = require('../dist/src/delivery-game/igra')

test('Rally v1 replays a known run, including Monday coffee, identically to the client', () => {
  assert.equal(FINISH, 10500)
  assert.equal(SUTKI, 1500)
  assert.deepEqual(replay(42, [], 30000), {score:3898,km:3073})
  assert.throws(() => replay(42, [], 1000), {status:400})
  for (const log of [null, [[1,-1]], [[0,0],[0.2,0]], [[120,0],[15,0]], [[10111,0]], Array(1201).fill([10,1])])
    assert.throws(() => replay(42,log,300000), {status:400})
})

test('the name is public, so contact details and markup cannot be entered', () => {
  for (const bad of ['','9','@ник','test.com','<b>привет','Анна 9001234567','AAA+111'])assert.equal(imyaIgroka(bad),'')
  assert.equal(imyaIgroka('  Водитель  Р65 '),'Водитель Р65')
})

test('a session is single-use, cannot submit raw scores or replay immediately', async () => {
  const service = new DeliveryGameService({})
  const ip='test'
  const start = () => service.start(ip,{version:1,name:'Водитель'})
  assert.throws(()=>service.start(ip,{version:2,name:'Водитель'}),{status:400})
  const {id}=start()
  await assert.rejects(service.finish(ip,{id,inputs:[],score:10}),{status:400})
  await assert.rejects(service.finish(ip,{id,inputs:[]}),{status:400})
  await assert.rejects(service.finish(ip,{id,inputs:[]}),{status:410})
  for(let i=0;i<35;i++)start()
  assert.throws(start,{status:429})
  assert.ok(service.start('another',{version:1,name:'Водитель'}).id)
})

test('both leaderboards expose at most five names and scores, ordered independently',async()=>{
  const queries=[]
  const service=new DeliveryGameService({
    deliveryRecord:{findMany:(query)=>{queries.push(query);return []}},
    $transaction:async values=>values,
  })
  assert.deepEqual(await service.records(),{recent:[],best:[]})
  assert.equal(queries[0].orderBy[0].reachedAt,'desc')
  assert.equal(queries[1].orderBy[0].score,'desc')
  for(const q of queries) {
    assert.equal(q.take,5)
    assert.deepEqual(q.select,{name:true,score:true,km:true})
  }
})
