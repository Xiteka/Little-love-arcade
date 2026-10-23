const {test} = require('node:test');
const assert = require('node:assert/strict');
const S = require('../src/ArcadeStore.js');
const now = '2026-10-11T12:00:00Z';
test('random endpoints select both rewards and snapshot the won reward', () => {
  const initial = S.defaults();
  const first = S.draw(initial,0,'a',now); const last = S.draw(initial,.999999,'b',now);
  assert.equal(first.coupons[0].title,initial.rewards[0].title);
  assert.equal(last.coupons[0].title,initial.rewards[1].title);
  initial.rewards[0].title = 'Changed'; assert.equal(first.coupons[0].title,'10 min head massage');
  assert.equal(initial.coupons.length,0);
});
test('redemption is persisted and cannot happen twice', () => {
  let raw; const storage = {getItem:()=>raw ?? null,setItem:(_key,value)=>raw=value};
  const won = S.draw(S.read(storage),.1,'a',now); S.save(storage,won);
  const used = S.redeem(S.read(storage),'a',now); S.save(storage,used);
  assert.equal(S.read(storage).coupons[0].usedAt,now);
  assert.throws(()=>S.redeem(used,'a',now)); assert.throws(()=>S.redeem(used,'missing',now));
  assert.equal(won.coupons[0].usedAt,null);
});
test('bad stored data is not overwritten', () => {
  const storage = {getItem:()=>'{broken',setItem:()=>assert.fail('must not overwrite')};
  assert.throws(()=>S.read(storage));
  assert.throws(()=>S.validate({...S.defaults(),rewards:[]}));
});
test('storage failure does not mutate prior state', () => {
  const state=S.defaults();const next=S.draw(state,.5,'a',now);
  assert.throws(()=>S.save({setItem:()=>{throw Error('full')}},next));
  assert.equal(state.coupons.length,0);
});
