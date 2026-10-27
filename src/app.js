const $ = selector => document.querySelector(selector);
const Store = window.ArcadeStore;

let state;
let busy = false;
let filter = 'ready';
let pendingId = null;
let toastTimer;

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

  $('#count').textContent = state.coupons.filter(coupon => !coupon.usedAt).length;
  renderRecentCoupons();
  renderCoupons();
}

function navigate(page) {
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

  coupons.forEach(coupon => {
    const card = element('article', `coupon${coupon.usedAt ? ' used' : ''}`);
    card.append(
      element('div', 'coupon-top', 'LITTLE LOVE COUPON  ✦'),
      element('span', 'coupon-icon', '♡'),
      element('h2', '', coupon.title),
      element('p', '', coupon.description)
    );

    const bottom = element('div', 'coupon-bottom');
    const date = new Date(coupon.usedAt || coupon.createdAt).toLocaleDateString(
      undefined,
      { month: 'short', day: 'numeric', year: 'numeric' }
    );
    const dateLabel = coupon.usedAt ? 'Enjoyed' : 'Collected';
    bottom.append(element('span', '', `${dateLabel} ${date}`));

    if (coupon.usedAt) {
      const rip = element('span', 'coupon-rip');
      rip.setAttribute('aria-hidden', 'true');
      card.append(rip);
      card.append(element('span', 'used-stamp', 'USED'));
      bottom.append(element('span', '', 'With love ♡'));
    } else {
      const redeemButton = element('button', 'redeem-button', 'Redeem ↗');
      redeemButton.addEventListener('click', () => {
        pendingId = coupon.id;
        $('#redeem-name').textContent = coupon.title;
        $('#redeem-dialog').showModal();
      });
      bottom.append(redeemButton);
    }

    card.append(bottom);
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
    commit(Store.redeem(state, pendingId, new Date().toISOString()));
    $('#redeem-dialog').close();
    toast('Redeemed with love. Enjoy your little moment ♡');
  } catch (error) {
    toast(`Could not redeem: ${error.message}`);
  }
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
