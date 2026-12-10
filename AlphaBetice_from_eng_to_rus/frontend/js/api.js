const msg = (ru, en) => (typeof BOOK !== 'undefined' && BOOK.direction === 'en-ru' ? en : ru);

const ERROR_TEXT = {
  password_short: ['Пароль должен быть не короче 6 символов.', 'Password must be at least 6 characters.'],
  password_long: ['Пароль слишком длинный.', 'That password is too long.'],
  login_invalid: ['Логин: от 3 до 32 символов — буквы, цифры, точка, дефис или подчёркивание.', 'Use 3 to 32 characters: letters, digits, dot, hyphen, or underscore.'],
  missing_fields: ['Заполните логин и пароль.', 'Enter a login and a password.'],
  bad_payload: ['Неверный формат данных.', 'Those fields are not in the right format.'],
  bad_credentials: ['Неверный логин или пароль.', 'Wrong login or password.'],
  register_failed: ['Не удалось зарегистрироваться. Выберите другой логин или войдите.', 'Could not register. Choose another login or sign in.'],
  rate_limited: ['Слишком много попыток. Подождите десять минут.', 'Too many attempts. Wait ten minutes.'],
  need_login: ['Нужно войти.', 'Sign in to continue.'],
  session_expired: ['Сессия устарела, войдите снова.', 'Your session expired. Sign in again.'],
  payload_too_large: ['Слишком большой прогресс.', 'That progress is too large to save.'],
};

const Api = {
  tokenKey: 'alfabetica-enru-token',
  get token() { return localStorage.getItem(this.tokenKey); },
  set token(value) {
    if (value) localStorage.setItem(this.tokenKey, value);
    else localStorage.removeItem(this.tokenKey);
  },
  async request(method, url, body) {
    const headers = { 'Content-Type': 'application/json' };
    if (this.token) headers.Authorization = `Bearer ${this.token}`;
    let res;
    try {
      res = await fetch(url, { method, headers, body: body ? JSON.stringify(body) : undefined });
    } catch (e) {
      const err = new Error(msg('Сервер недоступен. Проверьте, что приложение запущено.', 'Server unavailable. Check that the app is running.'));
      err.offline = true;
      throw err;
    }
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      const pair = ERROR_TEXT[json.code];
      const err = new Error(pair ? msg(pair[0], pair[1]) : msg('Ошибка сервера', 'Something went wrong. Try again.'));
      err.status = res.status;
      err.code = json.code || '';
      throw err;
    }
    return json;
  },
};

const Auth = {
  user: null,
  guest: true,
  lastUserKey: 'alfabetica-last-user',

  async restore() {
    if (!Api.token) {
      this.user = null;
      this.guest = true;
      return;
    }
    try {
      const user = await Api.request('GET', '/api/me');
      await this.start(user);
    } catch (err) {
      const last = localStorage.getItem(this.lastUserKey);
      if (err.offline && last) {
        this.user = { login: last };
        this.guest = false;
        Store.load(last);
      } else {
        Api.token = null;
        this.user = null;
        this.guest = true;
      }
    }
  },

  async start(user) {
    this.user = user;
    this.guest = false;
    localStorage.setItem(this.lastUserKey, user.login);
    Store.load(user.login);
    const { data } = await Api.request('GET', '/api/progress');
    Store.applyServer(data);
  },

  async submit(mode, login, password) {
    const guestSnapshot = this.user ? null : {
      ...Store.data,
      done: { ...Store.data.done },
      dates: { ...Store.data.dates },
      metrics: Store.data.metrics ? JSON.parse(JSON.stringify(Store.data.metrics)) : { sessions: [] },
    };
    const { token, user } = await Api.request('POST', mode === 'register' ? '/api/register' : '/api/login', { login, password });
    Api.token = token;
    await this.start(user);
    const hadGuest = guestSnapshot && (
      Object.keys(guestSnapshot.done || {}).length
      || guestSnapshot.cubeScore
      || ((guestSnapshot.metrics && guestSnapshot.metrics.sessions) || []).length
    );
    if (hadGuest) {
      for (const [id, stars] of Object.entries(guestSnapshot.done || {})) {
        Store.data.done[id] = Math.max(Store.data.done[id] || 0, stars);
      }
      Store.data.dates = { ...guestSnapshot.dates, ...Store.data.dates };
      Store.data.cubeScore = Math.max(Store.data.cubeScore || 0, guestSnapshot.cubeScore || 0);
      Store.mergeMetrics(guestSnapshot.metrics);
      Store.save();
    }
  },

  logout() {
    const token = Api.token;
    clearTimeout(Store.syncTimer);
    Api.token = null;
    this.user = null;
    this.guest = true;
    localStorage.removeItem(this.lastUserKey);
    Store.load(null);
    if (token) {
      fetch('/api/logout', { method: 'POST', headers: { Authorization: `Bearer ${token}` } }).catch(() => {});
    }
  },

  expired() {
    this.logout();
    toast(msg('Сессия устарела, войди ещё раз', 'Session expired — please sign in again'));
    route();
  },
};
