// The publishable key is designed for app/browser use. Coupon data stays
// protected by the signed-in user's database policies.
(function (root) {
  const URL = 'https://ifyxpqnifnqrwjupinfv.supabase.co';
  const KEY = 'sb_publishable_Rx3gVrh-8yHv_1lcOoWfMA_hktFFcYT';
  const SESSION_KEY = 'little-love-arcade-supabase-session';

  let session = readSession();
  let refreshPromise = null;

  function readSession() {
    try {
      const saved = localStorage.getItem(SESSION_KEY);
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  }

  function saveSession(next) {
    session = next;
    if (next) localStorage.setItem(SESSION_KEY, JSON.stringify(next));
    else localStorage.removeItem(SESSION_KEY);
  }

  async function request(path, { method = 'GET', body, token, headers: extraHeaders = {} } = {}) {
    const headers = { apikey: KEY, ...extraHeaders };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (token) headers.Authorization = `Bearer ${token}`;

    const response = await fetch(`${URL}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    const content = await response.text();
    let result = null;
    try { result = content ? JSON.parse(content) : null; } catch { result = content; }

    if (!response.ok) {
      const message = result?.msg || result?.message || result?.error_description || result?.error || 'Supabase request failed.';
      throw new Error(message);
    }
    return result;
  }

  async function storeTokens(tokens) {
    if (!tokens?.access_token || !tokens?.refresh_token) return null;
    const next = {
      access_token: tokens.access_token,
      refresh_token: tokens.refresh_token,
      expires_at: Date.now() + Number(tokens.expires_in || 3600) * 1000,
      user: tokens.user || session?.user || null
    };
    saveSession(next);
    return next;
  }

  async function currentSession() {
    if (!session) return null;
    if (session.expires_at > Date.now() + 30000) return session;
    if (!refreshPromise) {
      refreshPromise = request('/auth/v1/token?grant_type=refresh_token', {
        method: 'POST',
        body: { refresh_token: session.refresh_token }
      }).then(storeTokens).catch(error => {
        saveSession(null);
        throw error;
      }).finally(() => { refreshPromise = null; });
    }
    return refreshPromise;
  }

  async function signUp(email, password, username) {
    const result = await request('/auth/v1/signup', {
      method: 'POST',
      body: { email, password, data: { username } }
    });
    if (result?.access_token) await storeTokens(result);
    return result;
  }

  async function signIn(email, password) {
    const result = await request('/auth/v1/token?grant_type=password', {
      method: 'POST',
      body: { email, password }
    });
    return storeTokens(result);
  }

  async function signOut() {
    const active = await currentSession();
    if (active) {
      try {
        await request('/auth/v1/logout', { method: 'POST', token: active.access_token });
      } finally {
        saveSession(null);
      }
    }
  }

  async function listCoupons() {
    const active = await currentSession();
    if (!active) throw new Error('Please sign in again to sync your coupons.');
    return request('/rest/v1/coupons?select=*&order=created_at.desc', {
      token: active.access_token
    });
  }

  async function saveCoupons(coupons) {
    const active = await currentSession();
    if (!active?.user?.id) throw new Error('Please sign in again to sync your coupons.');
    if (!coupons.length) return;

    const rows = coupons.map(coupon => ({
      id: coupon.id,
      user_id: active.user.id,
      title: coupon.title,
      description: coupon.description,
      created_at: coupon.createdAt,
      used_at: coupon.usedAt,
      timer_remaining_ms: coupon.timerRemainingMs ?? null,
      timer_running: Boolean(coupon.timerRunning),
      timer_started_at: coupon.timerStartedAt ?? null,
      timer_ends_at: coupon.timerEndsAt ?? null
    }));

    await request('/rest/v1/coupons?on_conflict=id', {
      method: 'POST',
      token: active.access_token,
      body: rows,
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }
    });
  }

  async function updateUsername(username) {
    return updateProfileData({ username });
  }

  async function updateProfileData(updates) {
    const active = await currentSession();
    if (!active) throw new Error('Please sign in again to update your profile.');
    const data = { ...active.user?.user_metadata, ...updates };
    const user = await request('/auth/v1/user', {
      method: 'PUT',
      token: active.access_token,
      body: { data }
    });
    if (session) saveSession({ ...session, user });
    return user;
  }

  async function changePassword(email, currentPassword, newPassword) {
    const active = await signIn(email, currentPassword);
    await request('/auth/v1/user', {
      method: 'PUT',
      token: active.access_token,
      body: { password: newPassword }
    });
  }

  async function deleteCoupons() {
    const active = await currentSession();
    if (!active?.user?.id) throw new Error('Please sign in again to delete your arcade data.');
    await request(`/rest/v1/coupons?user_id=eq.${encodeURIComponent(active.user.id)}`, {
      method: 'DELETE',
      token: active.access_token,
      headers: { Prefer: 'return=minimal' }
    });
  }

  async function deleteCoupon(couponId) {
    const active = await currentSession();
    if (!active?.user?.id) throw new Error('Please sign in again to delete this coupon.');
    if (!couponId) throw new Error('This coupon could not be identified. Please refresh and try again.');
    await request(`/rest/v1/coupons?id=eq.${encodeURIComponent(couponId)}&user_id=eq.${encodeURIComponent(active.user.id)}`, {
      method: 'DELETE',
      token: active.access_token,
      headers: { Prefer: 'return=minimal' }
    });
  }

  root.ArcadeCloud = {
    signUp, signIn, signOut, currentSession, listCoupons, saveCoupons,
    updateUsername, updateProfileData, changePassword, deleteCoupons, deleteCoupon
  };
})(globalThis);
