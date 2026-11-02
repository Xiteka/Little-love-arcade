(function (root) {
  const KEY = 'little-love-arcade-v1';
  const defaults = () => ({
    version: 1,
    greeting: 'For my favorite person. A little something, just for you.',
    rewards: [
      {
        title: '10 min head massage',
        description: 'Close your eyes. Let me take care of you.'
      },
      {
        title: '5 min lap pillow',
        description: 'Your favorite spot. My lap, all yours.'
      }
    ],
    coupons: [],
    specialDates: []
  });

  function validate(state) {
    if (
      !state ||
      state.version !== 1 ||
      typeof state.greeting !== 'string' ||
      !Array.isArray(state.rewards) ||
      !state.rewards.length ||
      !Array.isArray(state.coupons)
    ) {
      throw new Error('Your saved arcade could not be read. No data has been overwritten.');
    }

    for (const reward of [...state.rewards, ...state.coupons]) {
      if (
        !reward ||
        typeof reward.title !== 'string' ||
        !reward.title.trim() ||
        typeof reward.description !== 'string'
      ) {
        throw new Error('Invalid saved reward. No data has been overwritten.');
      }
    }

    const ids = new Set();
    for (const coupon of state.coupons) {
      if (
        typeof coupon.id !== 'string' ||
        ids.has(coupon.id) ||
        !Number.isFinite(Date.parse(coupon.createdAt)) ||
        (coupon.usedAt !== null && !Number.isFinite(Date.parse(coupon.usedAt)))
      ) {
        throw new Error('Invalid saved coupon. No data has been overwritten.');
      }

      ids.add(coupon.id);
    }

    return state;
  }

  function read(storage) {
    const value = storage.getItem(KEY);
    return value === null ? defaults() : validate(JSON.parse(value));
  }

  function save(storage, state) {
    validate(state);
    storage.setItem(KEY, JSON.stringify(state));
    return state;
  }

  function draw(state, random, id, now) {
    const reward = state.rewards[
      Math.min(state.rewards.length - 1, Math.floor(random * state.rewards.length))
    ];

    if (!reward || random < 0 || random >= 1) {
      throw new Error('Invalid draw');
    }

    return {
      ...state,
      coupons: [{ ...reward, id, createdAt: now, usedAt: null }, ...state.coupons]
    };
  }

  function redeem(state, id, now) {
    const coupon = state.coupons.find(item => item.id === id);
    if (!coupon || coupon.usedAt) {
      throw new Error('This coupon has already been used or is unavailable.');
    }

    return {
      ...state,
      coupons: state.coupons.map(item =>
        item.id === id ? { ...item, usedAt: now } : item
      )
    };
  }

  // Group the display only: every earned coupon keeps its own ID and dates.
  function groupCoupons(coupons) {
    const groups = new Map();
    for (const coupon of coupons) {
      const key = JSON.stringify([coupon.title, coupon.description, Boolean(coupon.usedAt)]);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(coupon);
    }
    return [...groups.values()];
  }

  const api = { KEY, defaults, validate, read, save, draw, redeem, groupCoupons };
  if (typeof module !== 'undefined') {
    module.exports = api;
  } else {
    root.ArcadeStore = api;
  }
})(globalThis);
