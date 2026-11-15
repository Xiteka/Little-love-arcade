const $ = selector => document.querySelector(selector);
const Store = window.ArcadeStore;
const CLOUD_OWNER_KEY = 'little-love-arcade-cloud-owner';
const GUEST_STATE_KEY = 'little-love-arcade-guest-state';
const recurringSpecialDates = [
  { id: 'annual-valentines-day', monthDay: '02-14', title: 'Valentine’s Day', recurring: true },
  { id: 'annual-white-day', monthDay: '03-14', title: 'White Day', recurring: true },
  { id: 'annual-anniversary', monthDay: '10-14', title: 'Our anniversary', recurring: true },
  { id: 'annual-girlfriend-birthday', monthDay: '11-23', title: 'Stini Birthday <3', recurring: true },
  { id: 'annual-christmas', monthDay: '12-24', title: 'Christmas', recurring: true }
];

let state;
let signedInUser = null;
let authMode = 'signin';
let busy = false;
let filter = 'all';
let pendingId = null;
let pendingDeleteId = null;
let editingRewardIndex = null;
let activeTimerId = null;
let toastTimer;
let timerInterval = null;
let walletSyncPromise = Promise.resolve();
let calendarViewDate = new Date();
let selectedCalendarDate = localDateKey(new Date());
let calendarEditing = false;

function toast(message) {
  $('#toast').textContent = message;
  $('#toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    $('#toast').hidden = true;
  }, 5500);
}

try {
  const savedState = Store.read(localStorage);
  const savedGuestState = localStorage.getItem(GUEST_STATE_KEY);
  state = savedGuestState
    ? Store.validate(JSON.parse(savedGuestState))
    : localStorage.getItem(CLOUD_OWNER_KEY)
      ? Store.defaults()
      : savedState;
  Store.save(localStorage, state);
  if (!localStorage.getItem(CLOUD_OWNER_KEY) && !savedGuestState) {
    localStorage.setItem(GUEST_STATE_KEY, JSON.stringify(state));
  }
  activeTimerId = state.activeTimerId || null;
} catch (error) {
  state = null;
  $('#grab').disabled = true;
  $('#settings-open').disabled = true;
  $('#status').textContent = `Could not load your saved arcade. ${error.message}`;
}

function commit(next) {
  const walletChanged = !state ||
    next.dailyPieces !== state.dailyPieces ||
    next.arcadeCoins !== state.arcadeCoins ||
    next.lastDailyPieceDate !== state.lastDailyPieceDate ||
    next.birthdayBonusYear !== state.birthdayBonusYear;
  state = Store.save(localStorage, next);
  refresh();
  if (signedInUser) {
    window.ArcadeCloud.saveCoupons(state.coupons).catch(error => {
      toast(`Your change is saved on this device, but cloud sync needs attention: ${error.message}`);
    });
    if (walletChanged) syncDailyWallet(state);
  } else {
    localStorage.setItem(GUEST_STATE_KEY, JSON.stringify(next));
  }
}

function syncDailyWallet(wallet) {
  if (!signedInUser) return;
  const ownerId = signedInUser.id;
  const snapshot = {
    arcade_daily_pieces: wallet.dailyPieces,
    arcade_coins: wallet.arcadeCoins,
    arcade_last_piece_date: wallet.lastDailyPieceDate,
    arcade_birthday_bonus_year: wallet.birthdayBonusYear
  };
  walletSyncPromise = walletSyncPromise.catch(() => {}).then(async () => {
    if (signedInUser?.id !== ownerId) return;
    try {
      const updatedUser = await window.ArcadeCloud.updateProfileData(snapshot);
      if (signedInUser?.id === ownerId) signedInUser = updatedUser;
    } catch (error) {
      if (signedInUser?.id === ownerId) {
        toast(`Your daily progress is saved on this device, but cloud sync needs attention: ${error.message}`);
      }
    }
  });
}

function showAuth(message = '') {
  $('#main-app').hidden = true;
  $('#auth-screen').hidden = false;
  $('#auth-message').textContent = message;
}

function mergeCoupons(remoteRows, localCoupons) {
  const remoteCoupons = remoteRows.map(row => ({
    id: row.id,
    title: row.title,
    description: row.description || '',
    createdAt: row.created_at,
    usedAt: row.used_at,
    timerRemainingMs: row.timer_remaining_ms === null ? null : Number(row.timer_remaining_ms),
    timerRunning: Boolean(row.timer_running),
    timerStartedAt: row.timer_started_at === null ? null : Number(row.timer_started_at),
    timerEndsAt: row.timer_ends_at
  }));
  const byId = new Map(remoteCoupons.map(coupon => [coupon.id, coupon]));
  localCoupons.forEach(coupon => {
    if (!byId.has(coupon.id)) byId.set(coupon.id, coupon);
  });
  return [...byId.values()].sort((left, right) => Date.parse(right.createdAt) - Date.parse(left.createdAt));
}

function localDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function normalizeSpecialDates(values) {
  if (!Array.isArray(values)) return [];
  return values.filter(mark =>
    mark && typeof mark.id === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(mark.date) &&
    Number.isFinite(Date.parse(`${mark.date}T00:00:00`)) &&
    typeof mark.title === 'string' && mark.title.trim()
  ).map(mark => ({ id: mark.id, date: mark.date, title: mark.title.trim().slice(0, 60) }));
}

function mergeSpecialDates(remoteDates, localDates) {
  const marks = new Map();
  [...normalizeSpecialDates(remoteDates), ...normalizeSpecialDates(localDates)].forEach(mark => {
    if (!marks.has(mark.id)) marks.set(mark.id, mark);
  });
  return [...marks.values()].sort((left, right) => left.date.localeCompare(right.date));
}

function specialDatesForDate(dateKey, customDates = normalizeSpecialDates(state?.specialDates)) {
  const monthDay = dateKey.slice(5);
  return [
    ...customDates.filter(mark => mark.date === dateKey),
    ...recurringSpecialDates.filter(mark => mark.monthDay === monthDay)
  ];
}

function renderMachineDate() {
  const now = new Date();
  const isBirthday = now.getMonth() === 10 && now.getDate() === 23;
  const isChristmas = now.getMonth() === 11;
  const isValentines = now.getMonth() === 1 && now.getDate() === 14;
  document.body.classList.toggle('birthday-theme', isBirthday);
  document.body.classList.toggle('christmas-theme', isChristmas);
  document.body.classList.toggle('valentines-theme', isValentines);
  $('#machine-marquee-title').textContent = isBirthday ? 'HAPPY BIRTHDAY!' : isChristmas ? 'MERRY CHRISTMAS!' : isValentines ? 'LOVE IS IN THE AIR' : 'THE LOVE MACHINE';
  $('#machine-day-number').textContent = String(now.getDate());
  $('#machine-month-name').textContent = now.toLocaleDateString('en-US', {
    month: 'short'
  }).toUpperCase();
  const specialTitles = specialDatesForDate(localDateKey(now)).map(mark => mark.title);
  if (isChristmas && specialTitles.length === 0) specialTitles.push('Christmas time ♡');
  const specialLabel = $('#machine-special-day');
  specialLabel.textContent = specialTitles.join(' · ');
  specialLabel.hidden = specialTitles.length === 0;
}

function renderDailyWallet() {
  if (!state) return;
  const today = localDateKey(new Date());
  const pieces = state.dailyPieces ?? 0;
  const coins = state.arcadeCoins ?? 0;
  const alreadyCollected = state.lastDailyPieceDate === today;
  const coinReady = coins > 0 && pieces === 0;
  const displayedPieces = coinReady ? 4 : pieces;

  $('#daily-piece-count').textContent = `${displayedPieces} / 4 pieces`;
  $('#daily-coin-count').textContent = `${coins} ${coins === 1 ? 'coin' : 'coins'}`;
  document.querySelectorAll('.daily-piece-track').forEach(track => {
    track.classList.toggle('complete', coinReady);
    track.querySelectorAll('i').forEach((piece, index) => {
      piece.classList.toggle('earned', index < displayedPieces);
    });
  });

  const claimButton = $('#claim-daily-piece');
  claimButton.hidden = coins === 0 || alreadyCollected;
  claimButton.disabled = busy;
  claimButton.textContent = 'Collect today’s piece';
  $('#claim-daily-piece-panel').hidden = claimButton.hidden;

  $('#grab').disabled = busy || (coins === 0 && alreadyCollected);
  $('#grab-label').textContent = coins > 0
    ? 'USE COIN'
    : alreadyCollected ? 'COLLECTED TODAY' : 'COLLECT TODAY';
  $('#grab').setAttribute('aria-label', $('#grab-label').textContent);
}

function claimDailyPiece() {
  if (!state) return;
  const previousCoins = state.arcadeCoins;
  try {
    const next = Store.claimDailyPiece(state, localDateKey(new Date()));
    commit(next);
    if (next.arcadeCoins > previousCoins) {
      toast('Four pieces make a coin! Use it to unlock a coupon. ♡');
    } else {
      toast('Your daily coupon piece is saved.');
    }
  } catch (error) {
    toast(error.message);
  }
}

function applyBirthdayBonusIfDue() {
  if (!state) return;
  const next = Store.grantBirthdayBonus(state, localDateKey(new Date()));
  if (next === state) return;
  commit(next);
  toast('Stini Birthday <3 bonus: 5 free coins! ♡');
}

async function openForAccount(session) {
  const localState = Store.read(localStorage);
  const savedGuestState = localStorage.getItem(GUEST_STATE_KEY);
  const previousOwner = localStorage.getItem(CLOUD_OWNER_KEY);
  const guestState = savedGuestState ? Store.validate(JSON.parse(savedGuestState)) : null;
  const guestCoupons = savedGuestState
    ? guestState.coupons
    : previousOwner ? [] : localState.coupons;
  const localCalendarState = previousOwner === session.user.id ? localState : (guestState || localState);
  const localWalletState = previousOwner && previousOwner !== session.user.id
    ? (guestState || Store.defaults())
    : localState;
  const profile = session.user.user_metadata || {};
  const profileWalletIsValid =
    Number.isInteger(profile.arcade_daily_pieces) && profile.arcade_daily_pieces >= 0 && profile.arcade_daily_pieces <= 3 &&
    Number.isInteger(profile.arcade_coins) && profile.arcade_coins >= 0 &&
    (profile.arcade_last_piece_date === null || /^\d{4}-\d{2}-\d{2}$/.test(profile.arcade_last_piece_date));
  const profileBirthdayBonusYear = Number.isInteger(profile.arcade_birthday_bonus_year)
    ? profile.arcade_birthday_bonus_year
    : localWalletState.birthdayBonusYear;
  const dailyWallet = profileWalletIsValid
    ? {
        dailyPieces: profile.arcade_daily_pieces,
        arcadeCoins: profile.arcade_coins,
        lastDailyPieceDate: profile.arcade_last_piece_date,
        birthdayBonusYear: profileBirthdayBonusYear
      }
    : {
        dailyPieces: localWalletState.dailyPieces,
        arcadeCoins: localWalletState.arcadeCoins,
        lastDailyPieceDate: localWalletState.lastDailyPieceDate,
        birthdayBonusYear: localWalletState.birthdayBonusYear
      };
  const walletNeedsSync = !profileWalletIsValid ||
    profile.arcade_birthday_bonus_year !== (dailyWallet.birthdayBonusYear ?? null);
  const localSpecialDates = previousOwner && previousOwner !== session.user.id
    ? []
    : normalizeSpecialDates(localCalendarState.specialDates);
  const remoteSpecialDates = normalizeSpecialDates(session.user.user_metadata?.calendar_dates);
  const specialDates = mergeSpecialDates(remoteSpecialDates, localSpecialDates);
  const remoteRows = await window.ArcadeCloud.listCoupons();
  const coupons = mergeCoupons(remoteRows, guestCoupons);

  state = Store.save(localStorage, { ...localState, ...dailyWallet, coupons, specialDates });
  signedInUser = session.user;
  activeTimerId = state.activeTimerId || null;
  refresh();

  if (guestCoupons.length) {
    try {
      await window.ArcadeCloud.saveCoupons(coupons);
    } catch (error) {
      signedInUser = null;
      throw error;
    }
  }

  if (localSpecialDates.some(mark => !remoteSpecialDates.some(remote => remote.id === mark.id))) {
    try {
      signedInUser = await window.ArcadeCloud.updateProfileData({ calendar_dates: specialDates });
    } catch (error) {
      toast(`Your special dates are saved on this device, but cloud sync needs attention: ${error.message}`);
    }
  }

  if (walletNeedsSync) syncDailyWallet(state);

  localStorage.setItem(CLOUD_OWNER_KEY, session.user.id);
  localStorage.removeItem(GUEST_STATE_KEY);
  $('#auth-screen').hidden = true;
  $('#main-app').hidden = false;
  $('#account-action').classList.add('is-signed-in');
  $('#account-action').setAttribute('aria-label', 'Open profile');
  $('#account-action').title = `Open profile for ${session.user.user_metadata?.username || 'your account'}`;
  renderProfile();
  $('#auth-message').textContent = '';
  applyBirthdayBonusIfDue();
}

function updateAuthLabels() {
  const signingUp = authMode === 'signup';
  $('#auth-title').textContent = signingUp ? 'Make a little account.' : 'Your pocket, wherever you go.';
  $('#auth-submit').textContent = signingUp ? 'Create account ♡' : 'Sign in ♡';
  $('#auth-password').autocomplete = signingUp ? 'new-password' : 'current-password';
  $('#auth-username-row').hidden = !signingUp;
  $('#auth-username').required = signingUp;
  $('#auth-switch-copy').textContent = signingUp ? 'Already have an account?' : 'New here?';
  $('#auth-switch').textContent = signingUp ? 'Sign in' : 'Create an account';
}

$('#auth-switch').addEventListener('click', () => {
  authMode = authMode === 'signin' ? 'signup' : 'signin';
  updateAuthLabels();
  $('#auth-message').textContent = '';
});

$('#auth-form').addEventListener('submit', async event => {
  event.preventDefault();
  const button = $('#auth-submit');
  const email = $('#auth-email').value.trim();
  const password = $('#auth-password').value;
  const username = $('#auth-username').value.trim();
  button.disabled = true;
  $('#auth-message').textContent = authMode === 'signup' ? 'Creating your account…' : 'Signing in…';

  try {
    if (authMode === 'signup') {
      const result = await window.ArcadeCloud.signUp(email, password, username);
      if (!result.access_token) {
        $('#auth-password').value = '';
        $('#auth-message').textContent = 'Check your email and confirm your account. Then come back here and sign in.';
        return;
      }
      await openForAccount(await window.ArcadeCloud.currentSession());
      return;
    }

    const session = await window.ArcadeCloud.signIn(email, password);
    await openForAccount(session);
  } catch (error) {
    $('#auth-message').textContent = error.message || 'Could not connect. Please try again.';
  } finally {
    button.disabled = false;
  }
});

$('#auth-back').addEventListener('click', () => {
  $('#auth-screen').hidden = true;
  $('#main-app').hidden = false;
  $('#auth-message').textContent = '';
});

$('#account-action').addEventListener('click', () => {
  if (signedInUser) {
    navigate('profile');
    return;
  }

  showAuth();
  $('#auth-email').focus();
});

$('#profile-sign-out').addEventListener('click', async () => {
  try {
    await window.ArcadeCloud.signOut();
  } catch (error) {
    toast(`Signed out on this device. ${error.message}`);
  }
  signedInUser = null;
  state = Store.save(localStorage, {
    ...state,
    coupons: [],
    specialDates: [],
    activeTimerId: null,
    dailyPieces: 0,
    arcadeCoins: 0,
    lastDailyPieceDate: null,
    birthdayBonusYear: null
  });
  localStorage.setItem(GUEST_STATE_KEY, JSON.stringify(state));
  activeTimerId = null;
  $('#auth-password').value = '';
  $('#account-action').classList.remove('is-signed-in');
  $('#account-action').setAttribute('aria-label', 'Log in');
  $('#account-action').title = 'Sign in to sync your coupons';
  refresh();
  navigate('play');
  toast('Signed out. You can keep playing here, or log in to sync coupons.');
});

function refresh() {
  if (!state) return;

  activeTimerId = state.activeTimerId || null;
  $('#count').textContent = state.coupons.filter(coupon => !coupon.usedAt).length;
  renderDailyWallet();
  renderRecentCoupons();
  renderCoupons();
  renderInfo();
  renderCalendar();
  renderMachineDate();
}

function navigate(page) {
  if (page === 'timer') showActiveTimer();
  if (page === 'profile') renderProfile();
  if (page === 'calendar') renderCalendar();

  document.querySelectorAll('.page').forEach(element => {
    element.hidden = element.id !== page;
  });

  document.querySelectorAll('.nav').forEach(element => {
    const isCurrentPage = element.dataset.page === page;
    element.classList.toggle('active', isCurrentPage);

    if (isCurrentPage) {
      element.setAttribute('aria-current', 'page');
    } else {
      element.removeAttribute('aria-current');
    }
  });
}

function renderProfile() {
  if (!signedInUser) return;
  const savedUsername = signedInUser.user_metadata?.username || '';
  const avatar = signedInUser.user_metadata?.avatar_image || '';
  const safeAvatar = avatar.startsWith('data:image/jpeg;base64,') ? avatar : '';
  $('#profile-name').textContent = savedUsername || 'Arcade friend';
  $('#profile-username').value = savedUsername;
  $('#username-form').hidden = Boolean(savedUsername);
  $('#username-edit-open').hidden = !savedUsername;
  $('#username-edit-open').textContent = savedUsername ? 'Change username' : 'Add a username';
  $('#username-edit-cancel').hidden = !savedUsername;
  $('#profile-avatar-image').src = safeAvatar;
  $('#profile-avatar-image').hidden = !safeAvatar;
  $('#header-avatar-image').src = safeAvatar;
  $('#header-avatar-image').hidden = !safeAvatar;
  $('#account-action').classList.toggle('has-avatar', Boolean(safeAvatar));
}

function formatTotalTime(milliseconds) {
  if (!milliseconds) return '—';
  const totalMinutes = Math.floor(milliseconds / 60_000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  const seconds = Math.floor((milliseconds % 60_000) / 1000);
  if (hours) return `${hours}h ${minutes}m`;
  if (totalMinutes) return `${totalMinutes}m`;
  return `${seconds}s`;
}

function renderInfo() {
  if (!state) return;
  const usedCoupons = state.coupons.filter(coupon => coupon.usedAt);
  const durationOf = coupon => readCouponDuration(`${coupon.title} ${coupon.description}`) || 0;
  const allTime = state.coupons.reduce((total, coupon) => total + durationOf(coupon), 0);
  const enjoyedTime = usedCoupons.reduce((total, coupon) => total + durationOf(coupon), 0);
  $('#info-collected').textContent = state.coupons.length;
  $('#info-used').textContent = usedCoupons.length;
  $('#info-total-time').textContent = formatTotalTime(allTime);
  $('#info-used-time').textContent = formatTotalTime(enjoyedTime);
}

function renderCalendar() {
  if (!state || !$('#calendar-days')) return;

  const year = calendarViewDate.getFullYear();
  const month = calendarViewDate.getMonth();
  $('#calendar-month').textContent = calendarViewDate.toLocaleDateString(undefined, {
    month: 'long', year: 'numeric'
  });

  const todayKey = localDateKey(new Date());
  const firstDay = new Date(year, month, 1);
  const mondayOffset = (firstDay.getDay() + 6) % 7;
  const gridStart = new Date(year, month, 1 - mondayOffset);
  const markedDates = normalizeSpecialDates(state.specialDates);
  const usedCoupons = state.coupons.filter(coupon => coupon.usedAt && Number.isFinite(Date.parse(coupon.usedAt)));
  const usedDates = new Set(usedCoupons.map(coupon => localDateKey(new Date(coupon.usedAt))));
  const days = $('#calendar-days');
  days.replaceChildren();

  for (let index = 0; index < 42; index += 1) {
    const date = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + index);
    const key = localDateKey(date);
    const special = specialDatesForDate(key, markedDates).length > 0;
    const hasCoupon = usedDates.has(key);
    const classes = [
      'calendar-day',
      date.getMonth() !== month ? 'outside-month' : '',
      key === todayKey ? 'today' : '',
      key === selectedCalendarDate ? 'selected' : '',
      special ? 'special-date' : '',
      hasCoupon ? 'coupon-date' : ''
    ].filter(Boolean).join(' ');
    const day = element('button', classes, String(date.getDate()));
    day.type = 'button';
    day.setAttribute('role', 'gridcell');
    day.setAttribute('aria-selected', String(key === selectedCalendarDate));
    const labels = [date.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })];
    if (special) labels.push('special date');
    if (hasCoupon) labels.push('coupon used');
    day.setAttribute('aria-label', labels.join(', '));
    day.addEventListener('click', () => {
      selectedCalendarDate = key;
      calendarEditing = false;
      $('#calendar-mark-date').value = key;
      $('#calendar-message').textContent = '';
      renderCalendar();
      $('#calendar-day-dialog').showModal();
    });
    days.append(day);
  }

  const selectedDate = new Date(`${selectedCalendarDate}T00:00:00`);
  $('#calendar-selected-date').textContent = selectedDate.toLocaleDateString(undefined, {
    weekday: 'long', month: 'long', day: 'numeric', year: 'numeric'
  });
  $('#calendar-mark-date').value = selectedCalendarDate;

  const specialList = $('#calendar-special-list');
  specialList.replaceChildren();
  const selectedMarks = specialDatesForDate(selectedCalendarDate, markedDates);
  $('#calendar-mark-form').hidden = !calendarEditing;
  $('#calendar-edit-toggle').textContent = calendarEditing ? 'Done editing' : 'Edit this day';
  if (!selectedMarks.length) {
    specialList.append(element('p', 'calendar-empty-note', 'No special date marked yet.'));
  }
  selectedMarks.forEach(mark => {
    const item = element('div', 'calendar-special-item');
    const title = element('span', '', mark.title);
    const remove = element('button', 'calendar-special-remove', '×');
    remove.type = 'button';
    remove.hidden = !calendarEditing || mark.recurring;
    remove.setAttribute('aria-label', `Remove ${mark.title}`);
    remove.addEventListener('click', () => {
      saveSpecialDates(markedDates.filter(candidate => candidate.id !== mark.id), 'Special date removed.');
    });
    item.append(title, remove);
    specialList.append(item);
  });

  const usedOnSelectedDate = usedCoupons.filter(coupon => localDateKey(new Date(coupon.usedAt)) === selectedCalendarDate);
  const couponsList = $('#calendar-used-coupons');
  couponsList.replaceChildren();
  if (!usedOnSelectedDate.length) {
    couponsList.append(element('p', '', 'No coupons used on this date yet.'));
    return;
  }
  const list = element('div', 'calendar-used-list');
  usedOnSelectedDate.forEach(coupon => {
    const item = element('div', 'calendar-used-item');
    const title = element('span', '', coupon.title);
    const time = element('small', '', new Date(coupon.usedAt).toLocaleTimeString(undefined, {
      hour: 'numeric', minute: '2-digit'
    }));
    item.append(title, time);
    list.append(item);
  });
  couponsList.append(list);
}

$('#calendar-edit-toggle').addEventListener('click', () => {
  calendarEditing = !calendarEditing;
  $('#calendar-message').textContent = '';
  renderCalendar();
  if (calendarEditing) $('#calendar-mark-title').focus();
});

$('#calendar-day-dialog').addEventListener('close', () => {
  calendarEditing = false;
  renderCalendar();
});

async function saveSpecialDates(specialDates, successMessage) {
  const cleanDates = normalizeSpecialDates(specialDates);
  const next = { ...state, specialDates: cleanDates };
  $('#calendar-message').textContent = 'Saving…';

  if (signedInUser) {
    try {
      signedInUser = await window.ArcadeCloud.updateProfileData({ calendar_dates: cleanDates });
    } catch (error) {
      $('#calendar-message').textContent = `Could not sync this date: ${error.message}`;
      return;
    }
  }

  try {
    state = Store.save(localStorage, next);
  } catch (error) {
    $('#calendar-message').textContent = `Could not save this date: ${error.message}`;
    return;
  }
  if (!signedInUser) localStorage.setItem(GUEST_STATE_KEY, JSON.stringify(state));
  renderCalendar();
  renderMachineDate();
  $('#calendar-message').textContent = successMessage;
}

$('#calendar-previous').addEventListener('click', () => {
  calendarViewDate = new Date(calendarViewDate.getFullYear(), calendarViewDate.getMonth() - 1, 1);
  selectedCalendarDate = localDateKey(calendarViewDate);
  renderCalendar();
});

$('#calendar-next').addEventListener('click', () => {
  calendarViewDate = new Date(calendarViewDate.getFullYear(), calendarViewDate.getMonth() + 1, 1);
  selectedCalendarDate = localDateKey(calendarViewDate);
  renderCalendar();
});

$('#calendar-mark-date').addEventListener('change', event => {
  const nextDate = new Date(`${event.currentTarget.value}T00:00:00`);
  if (!Number.isFinite(nextDate.getTime())) return;
  selectedCalendarDate = localDateKey(nextDate);
  calendarViewDate = new Date(nextDate.getFullYear(), nextDate.getMonth(), 1);
  renderCalendar();
});

$('#calendar-mark-form').addEventListener('submit', async event => {
  event.preventDefault();
  const title = $('#calendar-mark-title').value.trim();
  const date = $('#calendar-mark-date').value;
  if (!title || !date) return;
  const button = $('#calendar-mark-form button[type="submit"]');
  button.disabled = true;
  const mark = { id: crypto.randomUUID(), date, title };
  try {
    await saveSpecialDates([...(state.specialDates || []), mark], 'Special date saved ♡');
    $('#calendar-mark-title').value = '';
  } finally {
    button.disabled = false;
  }
});

$('#username-form').addEventListener('submit', async event => {
  event.preventDefault();
  if (!signedInUser) return;
  const username = $('#profile-username').value.trim();
  if (!username) return;
  const button = $('#username-form button[type="submit"]');
  button.disabled = true;
  $('#profile-message').textContent = 'Saving…';
  try {
    signedInUser = await window.ArcadeCloud.updateUsername(username);
    renderProfile();
    $('#account-action').title = `Open profile for ${username}`;
    $('#profile-message').textContent = 'Username saved.';
  } catch (error) {
    $('#profile-message').textContent = error.message;
  } finally {
    button.disabled = false;
  }
});

$('#username-edit-open').addEventListener('click', () => {
  $('#username-form').hidden = false;
  $('#username-edit-open').hidden = true;
  $('#profile-message').textContent = '';
  $('#profile-username').focus();
});

$('#username-edit-cancel').addEventListener('click', () => {
  renderProfile();
  $('#profile-message').textContent = '';
});

$('#avatar-pick').addEventListener('click', () => $('#avatar-upload').click());

$('#avatar-upload').addEventListener('change', async event => {
  const file = event.currentTarget.files?.[0];
  if (!file || !signedInUser) return;
  const button = $('#avatar-pick');
  button.disabled = true;
  $('#avatar-message').textContent = 'Preparing your picture…';

  try {
    if (!file.type.startsWith('image/')) throw new Error('Please choose an image file.');
    if (file.size > 12 * 1024 * 1024) throw new Error('Choose a picture smaller than 12 MB.');
    const bitmap = await createImageBitmap(file);
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext('2d');
    const cropSize = Math.min(bitmap.width, bitmap.height);
    const cropX = (bitmap.width - cropSize) / 2;
    const cropY = (bitmap.height - cropSize) / 2;
    context.drawImage(bitmap, cropX, cropY, cropSize, cropSize, 0, 0, size, size);
    bitmap.close();
    const avatarImage = canvas.toDataURL('image/jpeg', 0.68);
    $('#avatar-message').textContent = 'Saving your picture…';
    signedInUser = await window.ArcadeCloud.updateProfileData({ avatar_image: avatarImage });
    renderProfile();
    $('#avatar-message').textContent = 'Profile picture saved.';
  } catch (error) {
    $('#avatar-message').textContent = error.message || 'Could not save that picture. Please try another.';
  } finally {
    button.disabled = false;
    event.currentTarget.value = '';
  }
});

$('#password-open').addEventListener('click', () => {
  $('#password-form').reset();
  $('#password-message').textContent = '';
  $('#password-dialog').showModal();
});

$('#password-form').addEventListener('submit', async event => {
  event.preventDefault();
  if (!signedInUser?.email) return;
  const newPassword = $('#new-password').value;
  if (newPassword !== $('#confirm-password').value) {
    $('#password-message').textContent = 'The new passwords do not match.';
    return;
  }
  const button = $('#password-form button[type="submit"]');
  button.disabled = true;
  $('#password-message').textContent = 'Updating password…';
  try {
    await window.ArcadeCloud.changePassword(
      signedInUser.email,
      $('#current-password').value,
      newPassword
    );
    $('#password-dialog').close();
    toast('Your password has been changed.');
  } catch (error) {
    $('#password-message').textContent = error.message;
  } finally {
    button.disabled = false;
  }
});

$('#delete-data-open').addEventListener('click', () => {
  $('#delete-data-message').textContent = '';
  $('#delete-data-dialog').showModal();
});

$('#delete-data-confirm').addEventListener('click', async () => {
  const button = $('#delete-data-confirm');
  button.disabled = true;
  $('#delete-data-message').textContent = 'Deleting your arcade data…';
  try {
    signedInUser = await window.ArcadeCloud.updateProfileData({
      calendar_dates: [],
      arcade_daily_pieces: 0,
      arcade_coins: 0,
      arcade_last_piece_date: null,
      arcade_birthday_bonus_year: null
    });
    await window.ArcadeCloud.deleteCoupons();
    state = Store.save(localStorage, Store.defaults());
    localStorage.removeItem(GUEST_STATE_KEY);
    activeTimerId = null;
    refresh();
    $('#delete-data-dialog').close();
    navigate('play');
    toast('Your arcade data has been deleted. Your account is still active.');
  } catch (error) {
    $('#delete-data-message').textContent = error.message;
  } finally {
    button.disabled = false;
  }
});

$('#delete-coupon-confirm').addEventListener('click', async () => {
  const couponId = pendingDeleteId;
  const button = $('#delete-coupon-confirm');
  if (!couponId || !state) return;

  button.disabled = true;
  $('#delete-coupon-message').textContent = 'Deleting this coupon…';
  try {
    if (signedInUser) await window.ArcadeCloud.deleteCoupon(couponId);

    const nextCoupons = state.coupons.filter(coupon => coupon.id !== couponId);
    commit({
      ...state,
      coupons: nextCoupons,
      activeTimerId: state.activeTimerId === couponId ? null : state.activeTimerId
    });
    if (activeTimerId === couponId) activeTimerId = null;
    $('#delete-coupon-dialog').close();
    toast('Coupon deleted.');
  } catch (error) {
    $('#delete-coupon-message').textContent = error.message;
  } finally {
    button.disabled = false;
  }
});

$('#delete-coupon-dialog').addEventListener('close', () => {
  pendingDeleteId = null;
  $('#delete-coupon-message').textContent = '';
});

document.querySelectorAll('[data-page]').forEach(button => {
  button.addEventListener('click', () => navigate(button.dataset.page));
});

$('.brand').addEventListener('click', event => {
  event.preventDefault();
  navigate('play');
});

$('#recent-view-all').addEventListener('click', () => navigate('collection'));

document.querySelectorAll('[data-close]').forEach(button => {
  button.addEventListener('click', () => {
    document.getElementById(button.dataset.close).close();
  });
});

$('#claim-daily-piece').addEventListener('click', () => {
  claimDailyPiece();
});

$('#grab').addEventListener('click', async () => {
  if (busy || !state) return;
  if (state.arcadeCoins < 1) {
    if (state.lastDailyPieceDate !== localDateKey(new Date())) claimDailyPiece();
    return;
  }

  busy = true;
  $('#grab').disabled = true;

  let next;
  try {
    const random = crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296;
    next = Store.draw(state, random, crypto.randomUUID(), new Date().toISOString());

    // Save before animation: closing the app cannot lose an earned coupon.
    commit(next);
  } catch {
    toast('Your coupon could not be saved. Please check that local storage is available and try again.');
    busy = false;
    renderDailyWallet();
    return;
  }

  $('#status').textContent = 'Picking a little happiness…';
  $('#machine').classList.add('drawing');

  const animationDuration = matchMedia('(prefers-reduced-motion: reduce)').matches
    ? 150
    : 3100;
  await new Promise(resolve => setTimeout(resolve, animationDuration));

  const prize = next.coupons[0];
  $('#prize-title').textContent = prize.title;
  $('#prize-description').textContent = prize.description;
  $('#machine').classList.remove('drawing');
  $('#status').textContent = 'A little love, saved in your pocket. Play again whenever you like.';
  $('#prize-dialog').showModal();

  busy = false;
  renderDailyWallet();
});

$('#view-prize').addEventListener('click', () => {
  $('#prize-dialog').close();
  filter = 'ready';
  renderCoupons();
  navigate('collection');
});

function element(tag, className, text) {
  const newElement = document.createElement(tag);
  newElement.className = className;

  if (text !== undefined) {
    newElement.textContent = text;
  }

  return newElement;
}

function renderRecentCoupons() {
  const container = $('#recent-coupons');
  container.replaceChildren();

  const recentCoupons = state.coupons.slice(0, 8);
  if (!recentCoupons.length) {
    container.append(element('p', 'recent-empty', 'Play to collect your first coupon.'));
    return;
  }

  recentCoupons.forEach(coupon => {
    const card = element('article', 'recent-coupon');
    const details = element('div', 'recent-coupon-details');
    const date = new Date(coupon.createdAt).toLocaleDateString(
      undefined,
      { month: 'short', day: 'numeric' }
    );

    details.append(
      element('h3', '', coupon.title),
      element('span', '', `Collected ${date}`)
    );
    card.append(
      details,
      element('span', `recent-status${coupon.usedAt ? ' used' : ''}`, coupon.usedAt ? 'USED' : 'READY')
    );
    container.append(card);
  });
}

function renderCoupons() {
  const container = $('#coupons');
  container.replaceChildren();

  if (!state) return;

  document.querySelectorAll('[data-filter]').forEach(element => {
    const isActive = element.dataset.filter === filter;
    element.classList.toggle('active', isActive);
    element.setAttribute('aria-pressed', String(isActive));
  });

  const coupons = state.coupons.filter(coupon => {
    return filter === 'all' || (filter === 'used' ? !!coupon.usedAt : !coupon.usedAt);
  });

  $('#collection-total').textContent = `${coupons.length} little ${coupons.length === 1 ? 'moment' : 'moments'}`;

  if (!coupons.length) {
    const empty = element('div', 'empty');
    const emptyMessage = filter === 'used'
      ? 'Good moments are ahead.'
      : 'Your pocket is waiting.';
    const emptyDescription = filter === 'used'
      ? 'Redeemed coupons will stay here as little memories.'
      : 'There’s a little surprise in the machine with your name on it.';

    empty.append(
      element('span', '', '♡'),
      element('h2', '', emptyMessage),
      element('p', '', emptyDescription)
    );

    const playButton = element('button', 'primary', 'Visit the machine ↗');
    playButton.onclick = () => navigate('play');
    empty.append(playButton);
    container.append(empty);
    return;
  }

  Store.groupCoupons(coupons).forEach(group => {
    const coupon = group[0];
    const quantity = group.length;
    const stackClass = quantity > 2 ? ' stacked stacked-many' : quantity > 1 ? ' stacked' : '';
    const card = element('article', `coupon${coupon.usedAt ? ' used' : ''}${stackClass}`);
    // Each ticket behind the front one has its own paper and detachable stub.
    for (let layerIndex = 0; layerIndex < Math.min(quantity - 1, 2); layerIndex++) {
      const layer = element('div', `coupon-layer${layerIndex ? ' coupon-layer-deep' : ''}`);
      layer.setAttribute('aria-hidden', 'true');
      layer.append(element('span', 'coupon-layer-main'), element('span', 'coupon-layer-stub'));
      card.append(layer);
    }
    if (quantity > 1) {
      const badge = element('span', 'coupon-quantity', `×${quantity}`);
      badge.setAttribute('aria-label', `${quantity} matching coupons`);
      card.append(badge);
    }
    const deleteButton = element('button', 'coupon-delete', '×');
    deleteButton.type = 'button';
    deleteButton.setAttribute('aria-label', `Delete ${coupon.title}${quantity > 1 ? ', one of ' + quantity : ''}`);
    deleteButton.title = 'Delete this coupon';
    deleteButton.addEventListener('click', event => {
      event.stopPropagation();
      pendingDeleteId = coupon.id;
      $('#delete-coupon-title').textContent = coupon.title;
      $('#delete-coupon-copy').textContent = quantity > 1
        ? `Delete one of your ${quantity} matching coupons? The other copies will stay in your pocket.`
        : 'This coupon will be removed from your pocket.';
      $('#delete-coupon-message').textContent = '';
      $('#delete-coupon-dialog').showModal();
    });
    deleteButton.addEventListener('keydown', event => event.stopPropagation());
    const content = element('div', 'coupon-main');
    content.append(
      element('div', 'coupon-top', 'LITTLE LOVE COUPON  ✦'),
      element('span', 'coupon-icon', '♡'),
      element('h2', '', coupon.title),
      element('p', '', coupon.description)
    );
    card.append(content);

    const bottom = element('div', 'coupon-bottom');
    const date = new Date(coupon.usedAt || coupon.createdAt).toLocaleDateString(
      undefined,
      { month: 'short', day: 'numeric', year: 'numeric' }
    );
    const dateLabel = coupon.usedAt ? 'Enjoyed' : 'Collected';
    bottom.append(element('span', '', `${dateLabel} ${date}`));
    const actions = element('div', 'coupon-actions');

    if (coupon.usedAt) {
      card.append(element('span', 'used-stamp', 'USED'));
      card.tabIndex = 0;
      card.setAttribute('role', 'button');
      card.setAttribute('aria-label', `${coupon.title}, ${quantity} used ${quantity === 1 ? 'coupon' : 'coupons'}. Click to tear off the barcode stub.`);
      card.setAttribute('aria-pressed', 'false');
      const toggleTear = () => {
        const open = card.classList.toggle('ripped');
        card.setAttribute('aria-pressed', String(open));
      };
      card.addEventListener('click', toggleTear);
      card.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          toggleTear();
        }
      });
      actions.append(deleteButton);
      bottom.append(element('span', '', 'With love ♡'), actions);
    } else {
      const redeemButton = element('button', 'redeem-button', quantity > 1 ? 'Redeem 1 ↗' : 'Redeem ↗');
      redeemButton.addEventListener('click', () => {
        pendingId = coupon.id;
        $('#redeem-name').textContent = quantity > 1
          ? `${coupon.title} · 1 of ${quantity} available`
          : coupon.title;
        $('#redeem-dialog').showModal();
      });
      actions.append(redeemButton, deleteButton);
      bottom.append(actions);
    }

    content.append(bottom);
    const stub = element('div', 'coupon-stub');
    stub.setAttribute('aria-hidden', 'true');
    stub.append(element('span', 'coupon-barcode'));
    card.append(stub);
    container.append(card);
  });
}

document.querySelectorAll('[data-filter]').forEach(button => {
  button.addEventListener('click', () => {
    filter = button.dataset.filter;
    renderCoupons();
  });
});

$('#confirm-redeem').addEventListener('click', () => {
  try {
    const coupon = state.coupons.find(item => item.id === pendingId);
    const durationMs = coupon ? readCouponDuration(`${coupon.title} ${coupon.description}`) : null;
    const now = new Date();
    let redeemed = Store.redeem(state, pendingId, now.toISOString());
    redeemed = {
      ...redeemed,
      activeTimerId: pendingId,
      coupons: redeemed.coupons.map(item =>
        item.id === pendingId ? {
          ...item,
          timerRemainingMs: durationMs,
          timerRunning: false,
          timerStartedAt: null,
          timerEndsAt: null
        } : item
      )
    };
    activeTimerId = pendingId;
    commit(redeemed);
    $('#redeem-dialog').close();
    navigate('timer');
  } catch (error) {
    toast(`Could not redeem: ${error.message}`);
  }
});

function readCouponDuration(text) {
  const units = { s: 1000, sec: 1000, second: 1000, seconds: 1000,
    m: 60_000, min: 60_000, mins: 60_000, minute: 60_000, minutes: 60_000,
    h: 3_600_000, hr: 3_600_000, hrs: 3_600_000, hour: 3_600_000, hours: 3_600_000 };
  const matches = [...text.matchAll(/(\d+(?:\.\d+)?)\s*(seconds?|secs?|s|minutes?|mins?|m|hours?|hrs?|h)\b/gi)];
  if (!matches.length) return null;

  return Math.round(matches.reduce((total, match) => {
    return total + Number(match[1]) * units[match[2].toLowerCase()];
  }, 0));
}

function timerIsRunning(coupon) {
  if (typeof coupon.timerRunning === 'boolean') return coupon.timerRunning;
  return Boolean(coupon.timerEndsAt);
}

function timerRemainingMs(coupon) {
  if (timerIsRunning(coupon) && coupon.timerEndsAt) {
    return Math.max(0, Date.parse(coupon.timerEndsAt) - Date.now());
  }

  if (Number.isFinite(coupon.timerRemainingMs)) {
    const elapsed = timerIsRunning(coupon) && Number.isFinite(coupon.timerStartedAt)
      ? Date.now() - coupon.timerStartedAt
      : 0;
    return Math.max(0, coupon.timerRemainingMs - elapsed);
  }

  if (coupon.timerEndsAt) {
    return Math.max(0, Date.parse(coupon.timerEndsAt) - Date.now());
  }

  return null;
}

function updateTimerButton(coupon, remainingMs) {
  const running = coupon && timerIsRunning(coupon);
  const timerUnavailable = !coupon || remainingMs === null || remainingMs <= 0;
  $('#timer-start').disabled = timerUnavailable || running;
  $('#timer-pause').disabled = timerUnavailable || !running;
}

function startCountdown(coupon) {
  clearInterval(timerInterval);
  timerInterval = null;
  const display = $('#countdown');
  const message = $('#timer-message');

  if (!coupon) {
    display.textContent = '--:--';
    message.textContent = '';
    updateTimerButton(null, null);
    return;
  }

  const tick = () => {
    const currentCoupon = state?.coupons.find(item => item.id === coupon.id) || coupon;
    const remainingMs = timerRemainingMs(currentCoupon);
    if (remainingMs === null) {
      display.textContent = '--:--';
      message.textContent = '';
      updateTimerButton(currentCoupon, null);
      return;
    }

    const secondsLeft = Math.ceil(remainingMs / 1000);
    const hours = Math.floor(secondsLeft / 3600);
    const minutes = Math.floor((secondsLeft % 3600) / 60);
    const seconds = secondsLeft % 60;
    display.textContent = hours > 0
      ? `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
      : `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;

    if (secondsLeft === 0) {
      if (timerIsRunning(currentCoupon)) {
        const finished = {
          ...state,
          coupons: state.coupons.map(item => item.id === currentCoupon.id
            ? { ...item, timerRemainingMs: 0, timerRunning: false, timerStartedAt: null, timerEndsAt: null }
            : item)
        };
        commit(finished);
      }

      message.textContent = 'Your little moment is complete. Hope it felt lovely ♡';
      clearInterval(timerInterval);
      timerInterval = null;
      updateTimerButton(currentCoupon, 0);
    } else if (timerIsRunning(currentCoupon)) {
      message.textContent = 'Time for a little moment together ♡';
      updateTimerButton(currentCoupon, remainingMs);
    } else {
      message.textContent = 'Press Start when you are ready to begin ♡';
      updateTimerButton(currentCoupon, remainingMs);
    }
  };

  tick();
  const currentCoupon = state?.coupons.find(item => item.id === coupon.id) || coupon;
  if (timerIsRunning(currentCoupon) && timerRemainingMs(currentCoupon) > 0) {
    timerInterval = setInterval(tick, 250);
  }
}

function showActiveTimer() {
  const coupon = state?.coupons.find(item => item.id === activeTimerId)
    || state?.coupons.find(item => item.usedAt);

  if (!coupon) {
    $('#timer-title').textContent = '';
    $('#timer-description').textContent = '';
    startCountdown(null);
    return;
  }

  $('#timer-title').textContent = coupon.title;
  $('#timer-description').textContent = coupon.description;
  startCountdown(coupon);
}

function setTimerRunning(running) {
  const coupon = state?.coupons.find(item => item.id === activeTimerId);
  if (!coupon) return;

  const remainingMs = timerRemainingMs(coupon);
  if (remainingMs === null || remainingMs <= 0 || timerIsRunning(coupon) === running) return;

  const now = Date.now();
  const updated = {
    ...state,
    coupons: state.coupons.map(item => item.id === coupon.id
      ? {
        ...item,
        timerRemainingMs: remainingMs,
        timerRunning: running,
        timerStartedAt: running ? now : null,
        timerEndsAt: running ? new Date(now + remainingMs).toISOString() : null
      }
      : item)
  };

  try {
    commit(updated);
    showActiveTimer();
  } catch (error) {
    toast(`Could not save the timer: ${error.message}`);
  }
}

$('#timer-start').addEventListener('click', () => setTimerRunning(true));
$('#timer-pause').addEventListener('click', () => setTimerRunning(false));

$('#timer-done').addEventListener('click', () => {
  filter = 'used';
  navigate('collection');
  renderCoupons();
});

function splitRewardTitle(title) {
  const match = title.match(/^(\d+(?:\.\d+)?)\s*(minutes?|mins?|m)\s+(.+)$/i);
  return match ? { minutes: match[1], title: match[3] } : { minutes: '', title };
}

function resetRewardForm() {
  editingRewardIndex = null;
  $('#settings-form').reset();
  $('#reward-save').textContent = 'Add reward';
  $('#reward-cancel').hidden = true;
  $('#settings-error').textContent = '';
}

function renderSavedRewards() {
  const list = $('#reward-list');
  list.replaceChildren();
  $('#reward-list-toggle').textContent = `See all rewards (${state.rewards.length})`;

  state.rewards.forEach((reward, index) => {
    const card = element('article', 'saved-reward');
    const details = element('div', 'saved-reward-details');
    details.append(element('h3', '', reward.title));
    if (reward.description) details.append(element('p', '', reward.description));

    const actions = element('div', 'saved-reward-actions');
    const edit = element('button', 'pixel-button', 'Edit');
    edit.type = 'button';
    edit.addEventListener('click', () => {
      const fields = splitRewardTitle(reward.title);
      editingRewardIndex = index;
      $('#reward-minutes').value = fields.minutes;
      $('#reward-title').value = fields.title;
      $('#reward-message').value = reward.description;
      $('#reward-save').textContent = 'Save changes';
      $('#reward-cancel').hidden = false;
      $('#settings-error').textContent = '';
      $('#saved-rewards-dialog').close();
      $('#settings-dialog').showModal();
      $('#reward-title').focus();
    });

    const remove = element('button', 'text-button saved-reward-delete', 'Delete');
    remove.type = 'button';
    remove.addEventListener('click', () => {
      if (state.rewards.length === 1) {
        $('#settings-error').textContent = 'Keep at least one reward in your arcade.';
        return;
      }
      const rewards = state.rewards.filter((_, rewardIndex) => rewardIndex !== index);
      try {
        commit({ ...state, rewards });
        if (editingRewardIndex === index) resetRewardForm();
        else if (editingRewardIndex !== null && editingRewardIndex > index) editingRewardIndex -= 1;
        renderSavedRewards();
        toast('Reward removed from the machine.');
      } catch {
        $('#settings-error').textContent = 'Could not remove that reward. Please try again.';
      }
    });

    actions.append(edit, remove);
    card.append(details, actions);
    list.append(card);
  });
}

$('#settings-open').addEventListener('click', () => {
  resetRewardForm();
  renderSavedRewards();
  $('#settings-dialog').showModal();
});

$('#reward-list-toggle').addEventListener('click', () => {
  renderSavedRewards();
  $('#settings-dialog').close();
  $('#saved-rewards-dialog').showModal();
});

$('#reward-cancel').addEventListener('click', resetRewardForm);

$('#settings-form').addEventListener('submit', event => {
  event.preventDefault();
  const minutes = $('#reward-minutes').value.trim();
  const title = $('#reward-title').value.trim();
  const message = $('#reward-message').value.trim();
  const reward = { title: `${minutes} min ${title}`, description: message };
  if (reward.title.length > 90) {
    $('#settings-error').textContent = 'Keep the title, including its minutes, under 90 characters.';
    return;
  }
  if (editingRewardIndex === null && state.rewards.length >= 40) {
    $('#settings-error').textContent = 'You can keep up to 40 rewards in the machine.';
    return;
  }

  try {
    const wasEditing = editingRewardIndex !== null;
    const rewards = [...state.rewards];
    if (editingRewardIndex === null) rewards.push(reward);
    else rewards[editingRewardIndex] = reward;
    commit({ ...state, rewards });
    resetRewardForm();
    renderSavedRewards();
    if (wasEditing) {
      $('#settings-dialog').close();
      $('#saved-rewards-dialog').showModal();
      toast('Reward updated ♡');
    } else {
      toast('Reward added to the machine ♡');
    }
  } catch {
    $('#settings-error').textContent = 'Could not save your changes. Please check local storage and try again.';
  }
});

window.addEventListener('storage', event => {
  if (event.key !== Store.KEY) return;

  try {
    state = Store.read(localStorage);
    refresh();
  } catch {
    toast('Saved data changed but could not be read. Please reopen the app.');
  }
});

refresh();
navigate('play');
setInterval(() => {
  renderMachineDate();
  applyBirthdayBonusIfDue();
}, 60_000);

window.ArcadeCloud.currentSession().then(session => {
  return session ? openForAccount(session) : applyBirthdayBonusIfDue();
}).catch(error => {
  toast(`Could not reconnect to your account. Your local arcade is ready; log in to sync: ${error.message}`);
});
