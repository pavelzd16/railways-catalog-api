const test = require('node:test')
const assert = require('node:assert/strict')
const { DeliveryGameService, replay } = require('../dist/src/delivery-game/delivery-game.service')
const { NEDELYA, SUTKI, imyaIgroka } = require('../dist/src/delivery-game/igra')

test('Rally v9 replays a known run, including Monday coffee, identically to the client', () => {
  assert.equal(NEDELYA, 10500)
  assert.equal(SUTKI, 1500)
  assert.deepEqual(replay(42, [], 30000), {score:6841,km:5616})
  assert.deepEqual(replay(42, [[0,2],[930,5]], 30000), {score:36799,km:29374})
  // Газ, отпускание и уход вправо к инспектору. Включает однократное списание 200 очков.
  assert.deepEqual(replay(2, [[0,2],[930,5],[1110,1]], 31000), {score:35774,km:30599})
  assert.throws(() => replay(42, [[0,6]], 30000), {status:400})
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
  const start = () => service.start(ip,{version:9})
  await assert.rejects(service.start(ip,{version:8}),{status:400})
  const {id}=await start()
  await assert.rejects(service.finish(ip,{id,inputs:[],score:10}),{status:400})
  await assert.rejects(service.finish(ip,{id,inputs:[]}),{status:400})
  await assert.rejects(service.finish(ip,{id,inputs:[]}),{status:410})
  for(let i=0;i<35;i++)await start()
  await assert.rejects(start,{status:429})
  assert.ok((await service.start('another',{version:9})).id)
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

test('replay keeps the five-second oil timer and raw steering inputs across checkpoints', async () => {
  const service=new DeliveryGameService({})
  const {id}=await service.start('local',{version:9})
  const race=service.races.get(id)
  race.seed=8
  race.created-=30000
  const to=(frame,inputs=[])=>{
    service.progress('local',{id,frame,inputs})
    return service.races.get(id).game
  }
  assert.equal(to(886).maslo,300)
  assert.equal(to(905,[[886,0]]).polosa,2)
  assert.equal(to(1185,[[905,1]]).maslo,1)
  assert.equal(to(1186).maslo,0)
  assert.equal(to(1205,[[1186,0]]).polosa,0)
})

test('a long run can continue from a verified checkpoint, without a weekly finish', async () => {
  const {novayaIgra,shag,upravlyat,pregrada,KOMANDY,skorost,predel,legkovaya,PROEZD} = require('../dist/src/delivery-game/igra')
  const service=new DeliveryGameService({})
  const {id,seed}=await service.start('local',{version:9})
  const game=novayaIgra(seed)
  const inputs=[]
  service.races.get(id).created-=1800000
  for(let n=0;n<60000;n++){
    const jam=game.probka
    const target=jam ? (game.kadr-jam.start<PROEZD?game.cel:jam.put[jam.ryad]) : game.plan.find(p=>!pregrada(p.vid)).polosa
    if(target!==game.cel){
      const k=game.cel<target?'pravo':'levo'
      inputs.push([game.kadr,KOMANDY.indexOf(k)])
      upravlyat(game,k)
    }
    shag(game)
    if(game.kadr%1800===0){
      const {frame}=service.progress('local',{id,frame:game.kadr,inputs:inputs.splice(0)})
      assert.equal(frame,game.kadr)
      const saved=service.races.get(id).game
      assert.equal(saved.km,game.km)
      assert.equal(saved.kofe,game.kofe)
      assert.equal(saved.ochki,game.ochki)
      assert.equal(saved.rashody,game.rashody)
      assert.equal(saved.obezdy,game.obezdy)
      assert.equal(skorost(saved),skorost(game))
      assert.ok(skorost(saved)<=predel(saved))
      assert.deepEqual(legkovaya(saved),legkovaya(game))
      assert.deepEqual(saved.probka,game.probka)
      if(frame%(240*60)===0) assert.equal(saved.probka.start,frame)
      if(frame%(240*60)===120*60) assert.equal(legkovaya(saved).fraza,'мне надо!')
      if(frame>=280*60) assert.equal(predel(saved),136)
    }
  }
  assert.ok(game.km>10*NEDELYA && !game.konec)
})

test('only a verified, strictly higher global score may be named once', async () => {
  let best = 6841
  const writes = []
  const db = {
    deliveryRecord: {
      findMany: () => best ? [{score:best}] : [],
      findFirst: () => ({score:best}),
      upsert: ({create}) => writes.push(create),
    },
    $executeRaw: async () => {},
    $transaction: async action => typeof action === 'function' ? action(db) : action,
  }
  const service = new DeliveryGameService(db)
  const run = async () => {
    const {id} = await service.start('ip',{version:9})
    const race = service.races.get(id)
    race.seed = 42
    race.created -= 30000
    const {improved} = await service.finish('ip',{id,inputs:[]})
    assert.equal(improved, best < 6841)
    return {id,name:'Лёша'}
  }
  for (best of [6841,7000]) {
    const body = await run()
    await assert.rejects(service.save('ip',body),{status:410})
  }
  best = 100
  const late = await run()
  best = 8000
  assert.equal((await service.save('ip',late)).saved,false)
  best = 0
  const body = await run()
  await assert.rejects(service.save('ip',{...body,name:' '}),{status:400})
  await assert.rejects(service.save('ip',{...body,score:99999}),{status:400})
  assert.equal((await service.save('ip',body)).saved,true)
  await assert.rejects(service.save('ip',body),{status:410})
  assert.deepEqual(writes,[{playerKey:'леша',name:'Лёша',score:6841,km:5616}])
})
