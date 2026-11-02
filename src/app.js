const $ = selector => document.querySelector(selector);
const Store = window.ArcadeStore;

let state;
let busy = false;
let filter = 'ready';
let pendingId = null;
let activeTimerId = null;
let toastTimer;
let timerInterval = null;

function toast(message) {
  $('#toast').textContent = message;
  $('#toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    $('#toast').hidden = true;
  }, 5500);
}

try {
  state = Store.read(localStorage);
  activeTimerId = state.activeTimerId || null;
} catch (error) {
  state = null;
  $('#grab').disabled = true;
  $('#settings-open').disabled = true;
  $('#status').textContent = `Could not load your saved arcade. ${error.message}`;
}

function commit(next) {
  Store.save(localStorage, next);
  state = next;
  refresh();
}

function refresh() {
  if (!state) return;

  activeTimerId = state.activeTimerId || null;
  $('#count').textContent = state.coupons.filter(coupon => !coupon.usedAt).length;
  renderRecentCoupons();
  renderCoupons();
}

function navigate(page) {
  if (page === 'timer') showActiveTimer();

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

$('#grab').addEventListener('click', async () => {
  if (busy || !state) return;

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
    $('#grab').disabled = false;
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
  $('#grab').disabled = false;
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
    if (quantity > 1) {
      const badge = element('span', 'coupon-quantity', `×${quantity}`);
      badge.setAttribute('aria-label', `${quantity} matching coupons`);
      card.append(badge);
    }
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
      bottom.append(element('span', '', 'With love ♡'));
    } else {
      const redeemButton = element('button', 'redeem-button', quantity > 1 ? 'Redeem 1 ↗' : 'Redeem ↗');
      redeemButton.addEventListener('click', () => {
        pendingId = coupon.id;
        $('#redeem-name').textContent = quantity > 1
          ? `${coupon.title} · 1 of ${quantity} available`
          : coupon.title;
        $('#redeem-dialog').showModal();
      });
      bottom.append(redeemButton);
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

$('#settings-open').addEventListener('click', () => {
  $('#rewards-input').value = state.rewards
    .map(reward => `${reward.title} | ${reward.description}`)
    .join('\n');
  $('#settings-error').textContent = '';
  $('#settings-dialog').showModal();
});

$('#settings-form').addEventListener('submit', event => {
  event.preventDefault();

  const rewards = $('#rewards-input').value
    .split('\n')
    .filter(line => line.trim())
    .map(line => {
      const [title, ...description] = line.split('|');
      return {
        title: title.trim(),
        description: description.join('|').trim() || 'A little moment, just for you.'
      };
    });
  const hasInvalidReward = rewards.some(reward => {
    return !reward.title || reward.title.length > 90;
  });
  if (!rewards.length || hasInvalidReward || rewards.length > 40) {
    $('#settings-error').textContent = 'Add 1–40 rewards, each with a title up to 90 characters.';
    return;
  }

  try {
    commit({ ...state, rewards });
    $('#settings-dialog').close();
    toast('Your little arcade, personalized ♡');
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
