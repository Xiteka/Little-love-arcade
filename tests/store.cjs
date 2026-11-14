const {test} = require('node:test');
const assert = require('node:assert/strict');
const S = require('../src/ArcadeStore.js');
const now = '2026-10-11T12:00:00Z';
test('random endpoints select both rewards and snapshot the won reward', () => {
  const initial = S.defaults();
  const first = S.draw({...initial,arcadeCoins:1},0,'a',now);
  const last = S.draw({...initial,arcadeCoins:1},.999999,'b',now);
  assert.equal(first.coupons[0].title,initial.rewards[0].title);
  assert.equal(last.coupons[0].title,initial.rewards[1].title);
  initial.rewards[0].title = 'Changed'; assert.equal(first.coupons[0].title,'10 min head massage');
  assert.equal(initial.coupons.length,0);
});
test('redemption is persisted and cannot happen twice', () => {
  let raw; const storage = {getItem:()=>raw ?? null,setItem:(_key,value)=>raw=value};
  S.save(storage, { ...S.defaults(), arcadeCoins: 1 });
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
  const state=S.defaults();const next=S.draw({...state,arcadeCoins:1},.5,'a',now);
  assert.throws(()=>S.save({setItem:()=>{throw Error('full')}},next));
  assert.equal(state.coupons.length,0);
});

test('one daily piece can be claimed per date and four pieces become a coin', () => {
  let state = S.defaults();
  for (const date of ['2026-10-11', '2026-10-12', '2026-10-13']) {
    state = S.claimDailyPiece(state, date);
  }
  assert.equal(state.dailyPieces, 3);
  assert.equal(state.arcadeCoins, 0);
  assert.throws(() => S.claimDailyPiece(state, '2026-10-13'), /already collected/);

  state = S.claimDailyPiece(state, '2026-10-14');
  assert.equal(state.dailyPieces, 0);
  assert.equal(state.arcadeCoins, 1);
});

test('playing spends one coin and cannot unlock a coupon without a coin', () => {
  const ready = { ...S.defaults(), arcadeCoins: 1 };
  const played = S.draw(ready, 0.2, 'coin-play', now);
  assert.equal(played.arcadeCoins, 0);
  assert.equal(played.coupons.length, 1);
  assert.throws(() => S.draw(played, 0.2, 'no-coin', now), /need an arcade coin/);
});

test('Stini birthday adds five coins without changing daily progress, once per year', () => {
  let state = S.defaults();
  state = S.claimDailyPiece(state, '2026-11-21');
  state = S.claimDailyPiece(state, '2026-11-22');
  const bonus = S.grantBirthdayBonus(state, '2026-11-23');

  assert.equal(bonus.arcadeCoins, 5);
  assert.equal(bonus.dailyPieces, 2);
  assert.equal(bonus.lastDailyPieceDate, '2026-11-22');
  assert.equal(bonus.birthdayBonusYear, 2026);
  assert.equal(S.grantBirthdayBonus(bonus, '2026-11-23'), bonus);

  const nextBirthday = S.grantBirthdayBonus(bonus, '2027-11-23');
  assert.equal(nextBirthday.arcadeCoins, 10);
  assert.equal(nextBirthday.dailyPieces, 2);
  assert.equal(nextBirthday.lastDailyPieceDate, '2026-11-22');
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
  let state = { ...S.defaults(), arcadeCoins: 3 };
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
