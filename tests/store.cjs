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

test('matching coupon copies form stacks without mixing descriptions or used status', () => {
  const first = Object.freeze({
    id: 'a', title: 'A little massage', description: '10 minutes together',
    createdAt: now, usedAt: null
  });
  const second = Object.freeze({ ...first, id: 'b' });
  const used = Object.freeze({ ...first, id: 'c', usedAt: now });
  const differentReward = Object.freeze({ ...first, id: 'd', description: '20 minutes together' });
  const coupons = Object.freeze([first, differentReward, second, used]);
  const groups = S.groupCoupons(coupons);

  assert.deepEqual(groups.map(group => group.map(coupon => coupon.id)), [['a', 'b'], ['d'], ['c']]);
  assert.equal(groups[0][0], first);
  assert.equal(coupons.length, 4);
  assert.deepEqual(S.groupCoupons([]), []);
});

test('redeeming from a stack uses just one copy and preserves the other saved coupons', () => {
  let state = S.defaults();
  for (const id of ['a', 'b', 'c']) state = S.draw(state, 0, id, now);
  const stack = S.groupCoupons(state.coupons)[0];
  const next = S.redeem(state, stack[0].id, now);
  const readyGroups = S.groupCoupons(next.coupons.filter(coupon => !coupon.usedAt));
  const usedGroups = S.groupCoupons(next.coupons.filter(coupon => coupon.usedAt));

  assert.equal(readyGroups.length, 1);
  assert.equal(readyGroups[0].length, 2);
  assert.equal(usedGroups[0].length, 1);
  assert.equal(next.coupons.length, 3);
  assert.equal(state.coupons.filter(coupon => !coupon.usedAt).length, 3);
  let saved;
  const storage = { setItem: (_key, value) => { saved = value; }, getItem: () => saved };
  S.save(storage, next);
  assert.deepEqual(S.read(storage), next);
});
