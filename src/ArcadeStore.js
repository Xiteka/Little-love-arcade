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
      },
      {
        title: '15 min your choice',
        description: 'Write what you would like to do together when you redeem this coupon.'
      }
    ],
    todoTasks: [],
    coupons: [],
    specialDates: [],
    dailyPieces: 0,
    arcadeCoins: 0,
    lastDailyPieceDate: null,
    birthdayBonusYear: null
  });

  function validate(state) {
    if (
      !state ||
      state.version !== 1 ||
      typeof state.greeting !== 'string' ||
      !Array.isArray(state.rewards) ||
      !state.rewards.length ||
      !Array.isArray(state.coupons) ||
      (state.todoTasks !== undefined && !Array.isArray(state.todoTasks))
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

    const dailyPieces = state.dailyPieces ?? 0;
    const arcadeCoins = state.arcadeCoins ?? 0;
    const lastDailyPieceDate = state.lastDailyPieceDate ?? null;
    const birthdayBonusYear = state.birthdayBonusYear ?? null;
    if (
      !Number.isInteger(dailyPieces) || dailyPieces < 0 || dailyPieces > 3 ||
      !Number.isInteger(arcadeCoins) || arcadeCoins < 0 ||
      (lastDailyPieceDate !== null && !/^\d{4}-\d{2}-\d{2}$/.test(lastDailyPieceDate)) ||
      (birthdayBonusYear !== null && (!Number.isInteger(birthdayBonusYear) || birthdayBonusYear < 2000))
    ) {
      throw new Error('Invalid daily arcade progress. No data has been overwritten.');
    }

    const todoTasks = state.todoTasks ?? [];
    const taskIds = new Set();
    for (const task of todoTasks) {
      if (
        !task ||
        typeof task.id !== 'string' ||
        !task.id ||
        taskIds.has(task.id) ||
        typeof task.title !== 'string' ||
        !task.title.trim() ||
        typeof task.completed !== 'boolean'
      ) {
        throw new Error('Invalid saved to-do list. No data has been overwritten.');
      }
      taskIds.add(task.id);
    }

    const hasYourChoiceReward = state.rewards.some(reward =>
      reward.title.trim().toLowerCase() === '15 min your choice'
    );
    const rewards = hasYourChoiceReward
      ? state.rewards
      : [...state.rewards, defaults().rewards.find(reward => reward.title === '15 min your choice')];

    return { ...state, rewards, todoTasks, dailyPieces, arcadeCoins, lastDailyPieceDate, birthdayBonusYear };
  }

  function read(storage) {
    const value = storage.getItem(KEY);
    return value === null ? defaults() : validate(JSON.parse(value));
  }

  function save(storage, state) {
    const validState = validate(state);
    storage.setItem(KEY, JSON.stringify(validState));
    return validState;
  }

  function draw(state, random, id, now) {
    if ((state.arcadeCoins ?? 0) < 1) {
      throw new Error('You need an arcade coin to play. Collect four daily pieces to make one.');
    }
    const reward = state.rewards[
      Math.min(state.rewards.length - 1, Math.floor(random * state.rewards.length))
    ];

    if (!reward || random < 0 || random >= 1) {
      throw new Error('Invalid draw');
    }

    return {
      ...state,
      arcadeCoins: state.arcadeCoins - 1,
      coupons: [{ ...reward, id, createdAt: now, usedAt: null }, ...state.coupons]
    };
  }

  function claimDailyPiece(state, date) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      throw new Error('Invalid date for daily piece.');
    }
    if (state.lastDailyPieceDate === date) {
      throw new Error('You have already collected today’s piece.');
    }

    const collectedPieces = (state.dailyPieces ?? 0) + 1;
    const earnsCoin = collectedPieces === 4;
    return {
      ...state,
      dailyPieces: earnsCoin ? 0 : collectedPieces,
      arcadeCoins: (state.arcadeCoins ?? 0) + (earnsCoin ? 1 : 0),
      lastDailyPieceDate: date
    };
  }

  function grantBirthdayBonus(state, date) {
    if (!/^\d{4}-11-23$/.test(date)) return state;
    const year = Number(date.slice(0, 4));
    if (state.birthdayBonusYear === year) return state;
    return {
      ...state,
      arcadeCoins: (state.arcadeCoins ?? 0) + 5,
      birthdayBonusYear: year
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

  const api = { KEY, defaults, validate, read, save, draw, claimDailyPiece, grantBirthdayBonus, redeem, groupCoupons };
  if (typeof module !== 'undefined') {
    module.exports = api;
  } else {
    root.ArcadeStore = api;
  }
})(globalThis);
