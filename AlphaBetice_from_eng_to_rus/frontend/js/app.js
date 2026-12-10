let stage = null;
function view() {
  return stage || document.getElementById('legacy-stage') || document.getElementById('app');
}

const IS_EN_RU = BOOK.direction === 'en-ru';

const COURSE = [
  ...BOOK.lessons.map((l) => ({ id: 'l' + l.id, kind: 'lesson', ref: l })),
  ...BOOK.readings.map((r) => ({ id: r.id, kind: 'reading', ref: r })),
];
if (BOOK.final) COURSE.push({ id: 'final', kind: 'final', ref: BOOK.final });

const lessonLetters = (l) => l.letters.flatMap((x) => (IS_EN_RU ? [x.en, x.ru] : [x.en]));

function learnedUpTo(lessonId) {
  return BOOK.lessons.filter((l) => l.id <= lessonId).flatMap(lessonLetters);
}

function wordPool(lessonId) {
  return BOOK.lessons.filter((l) => l.id <= lessonId).flatMap((l) => l.words || []);
}

function isUnlocked(index) {
  if (Store.data.unlockAll || index === 0) return true;
  return !!Store.data.done[COURSE[index - 1].id];
}

function starsFor(mistakes) {
  if (mistakes <= 2) return 3;
  if (mistakes <= 6) return 2;
  return 1;
}

function header() {
  if (window.__REACT_HOME__) {
    const kind = location.hash.replace(/^#\/?/, '').split('/')[0] || '';
    if (!kind || (kind !== 'lesson' && kind !== 'reading' && kind !== 'final')) {
      if (typeof PoemPlayer !== 'undefined') PoemPlayer.stop();
      if (typeof LessonTracker !== 'undefined') LessonTracker.abandon();
    }
    if (!kind) queueMicrotask(enhanceHomeHero);
    if (typeof Fox !== 'undefined') Fox.updateVisibility(kind);
    return;
  }
  const stars = document.getElementById('stars-count');
  if (stars) stars.textContent = Store.stars();
  const sound = document.getElementById('sound-toggle');
  if (sound) sound.textContent = Store.data.sound ? '🔊' : '🔇';
  const unlock = document.getElementById('unlock-all');
  if (unlock) unlock.checked = !!Store.data.unlockAll;
  const box = document.getElementById('user-box');
  if (!box) return;
  if (Auth.user) {
    box.replaceChildren(
      h('a', { class: 'user-name', href: '#/profile', title: L('Личный кабинет', 'Profile') }, '👤 ', Auth.user.login),
      h('button', {
        class: 'btn ghost small', type: 'button',
        onclick: () => { Auth.logout(); go('#/'); route(); },
      }, L('Выйти', 'Log out')));
  } else {
    box.replaceChildren(
      h('a', { class: 'user-name', href: '#/profile', title: L('Локальный кабинет на этом устройстве', 'Local profile on this device') }, '🏅 ', L('Кабинет', 'Profile')),
      h('a', {
        class: 'btn ghost small auth-top', href: '#/auth', title: L('Сохранить прогресс на сервере', 'Save progress on the server'),
      }, L('Войти / Регистрация', 'Sign in / Register')));
  }
}

// ---------- Вход и регистрация ----------

function renderAuth() {
  if (Auth.user) {
    go('#/');
    return;
  }
  let mode = 'login';
  const error = h('div', { class: 'auth-error' });
  const login = h('input', { class: 'auth-input', name: 'login', autocomplete: 'username', placeholder: L('Логин', 'Login'), maxlength: 32, required: true });
  const password = h('input', { class: 'auth-input', name: 'password', type: 'password', autocomplete: 'current-password', placeholder: L('Пароль', 'Password'), maxlength: 72, required: true });
  const submit = h('button', { class: 'btn primary big', type: 'submit' });
  const hint = h('p', { class: 'auth-hint' });
  const tabs = h('div', { class: 'auth-tabs' });

  const setMode = (m) => {
    mode = m;
    error.textContent = '';
    submit.textContent = m === 'login' ? L('Войти ▶', 'Sign in ▶') : L('Зарегистрироваться ▶', 'Register ▶');
    password.setAttribute('autocomplete', m === 'login' ? 'current-password' : 'new-password');
    hint.textContent = m === 'login'
      ? L('Необязательно: войди, чтобы звёзды и кабинет сохранялись на любом устройстве.', 'Optional: sign in to keep stars and your profile on any device.')
      : L('Придумай логин (от 3 символов) и пароль (от 6 символов). Прогресс с этого устройства попадёт в профиль.', 'Choose a login (3+ chars) and password (6+ chars). Progress from this device will merge into your profile.');
    tabs.replaceChildren(
      h('button', { type: 'button', class: m === 'login' ? 'active' : '', onclick: () => setMode('login') }, L('Вход', 'Sign in')),
      h('button', { type: 'button', class: m === 'register' ? 'active' : '', onclick: () => setMode('register') }, L('Регистрация', 'Register')));
  };

  const form = h('form', {
    class: 'auth-form',
    onsubmit: async (e) => {
      e.preventDefault();
      error.textContent = '';
      submit.disabled = true;
      try {
        await Auth.submit(mode, login.value, password.value);
        Sfx.good();
        go('#/');
        route();
      } catch (err) {
        error.textContent = err.message;
        Sfx.bad();
        shake(form);
      } finally {
        submit.disabled = false;
      }
    },
  }, tabs, hint, login, password, error, submit);

  setMode('login');
  view().replaceChildren(h('div', { class: 'auth' },
    h('img', { class: 'auth-img', src: img('hero'), alt: '' }),
    h('div', { class: 'auth-card' },
      h('h1', null, L('Вход и регистрация', 'Sign in')),
      h('p', { class: 'auth-lead' }, L(
        'Уроки можно проходить и без аккаунта. Регистрация нужна, если хочешь сохранить прогресс надолго.',
        'Lessons work without an account. Sign in to save progress on the server.')),
      form,
      h('a', { class: 'link-btn', href: '#/' }, L('← К урокам без регистрации', '← Back to lessons (no sign-in)'))))
  );
  login.focus();
}

// ---------- Главная ----------

function foxVideo() {
  return heroLisaCard();
}

function heroLisaCard() {
  const lines = [
    { text: 'Молодец!', audio: 'assets/audio/fox/good.m4a' },
    { text: 'Ох, ошибка!', audio: 'assets/audio/fox/wrong.m4a' },
  ];
  const bubble = h('div', { class: 'hero-lisa-bubble', role: 'status' });
  const vid = h('video', {
    class: 'hero-img hero-anim',
    src: 'assets/video/lisa-eng-main.mp4?v=3',
    autoplay: true,
    muted: true,
    loop: true,
    playsinline: true,
    disablepictureinpicture: true,
  });
  vid.muted = true;
  vid.defaultMuted = true;
  vid.playsInline = true;
  vid.autoplay = true;
  vid.loop = true;
  vid.setAttribute('muted', '');
  vid.setAttribute('playsinline', '');
  vid.play?.().catch(() => {});

  const prompt = IS_EN_RU ? 'Tap 🔊' : 'Нажми 🔊';
  bubble.textContent = prompt;
  bubble.classList.add('show', 'hint');

  const wrap = h('div', {
    class: 'hero-lisa',
    title: IS_EN_RU ? 'Tap the cloud — Lisa will say a phrase' : 'Нажми на облачко — Лиса скажет фразу',
  }, bubble, vid);

  let last = -1;
  const voice = new Audio();
  voice.preload = 'auto';

  const showPrompt = () => {
    bubble.textContent = prompt;
    bubble.classList.add('hint');
  };

  const speak = () => {
    if (!wrap.isConnected) return;
    let i;
    do { i = Math.floor(Math.random() * lines.length); } while (i === last && lines.length > 1);
    last = i;
    const line = lines[i];
    bubble.textContent = line.text;
    bubble.classList.remove('hint');
    window.__alfaHero = voice;
    if (typeof ClipAudio !== 'undefined' && ClipAudio.hush) ClipAudio.hush();
    voice.onended = showPrompt;
    voice.onerror = showPrompt;
    if (typeof Store === 'undefined' || Store.data.sound) {
      voice.src = line.audio;
      voice.play().catch(showPrompt);
    } else {
      setTimeout(showPrompt, 2200);
    }
  };

  wrap.addEventListener('click', speak);
  return wrap;
}

function enhanceHomeHero() {
  const block = document.querySelector('.hero-block');
  if (!block || block.querySelector('.hero-lisa')) return;
  const old = block.querySelector('video.hero-img');
  if (!old) return;
  old.replaceWith(heroLisaCard());
}

function renderHome() {
  const name = Store.data.name || (Auth.user && Auth.user.login);
  const learned = BOOK.lessons.filter((l) => Store.data.done['l' + l.id]).flatMap(lessonLetters);

  const sections = [];
  let current = null;
  COURSE.forEach((item, index) => {
    const section = item.kind === 'lesson' ? item.ref.section : L('Почитаем', 'Reading');
    if (!current || current.title !== section) {
      current = { title: section, items: [] };
      sections.push(current);
    }
    current.items.push({ item, index });
  });

  const card = ({ item, index }) => {
    const unlocked = isUnlocked(index);
    const stars = Store.data.done[item.id] || 0;
    const badge = item.kind === 'lesson'
      ? (item.ref.badge || item.ref.letters.map((x) => x.en + (x.en.length === 1 ? x.en.toLowerCase() : '')).join(' '))
      : item.kind === 'reading' ? '📖' : '🏆';
    const label = item.kind === 'lesson' ? L(`Урок ${item.ref.id}`, `Lesson ${item.ref.id}`) : item.kind === 'reading' ? L('Чтение', 'Reading') : L('Финал', 'Final');
    return h('a', {
      class: 'lesson-card' + (unlocked ? '' : ' locked') + (stars ? ' done' : ''),
      href: unlocked ? `#/${item.kind}/${item.id}` : null,
      onclick: unlocked ? null : (e) => { e.preventDefault(); toast(L('🔒 Сначала пройди предыдущий урок', '🔒 Complete the previous lesson first')); },
    },
    h('div', { class: 'lc-badge' }, item.kind === 'lesson' ? colorize(badge) : badge),
    h('div', { class: 'lc-body' },
      h('div', { class: 'lc-num' }, label),
      h('div', { class: 'lc-title' }, item.ref.title)),
    h('div', { class: 'lc-stars' }, unlocked ? [1, 2, 3].map((n) => h('span', { class: n <= stars ? 'on' : '' }, '★')) : '🔒'));
  };

  const nextIndex = COURSE.findIndex((c) => !Store.data.done[c.id]);
  const next = nextIndex >= 0 ? COURSE[nextIndex] : null;

  view().replaceChildren(
    h('section', { class: 'hero-block' },
      h('div', { class: 'hero-text' },
        h('h1', null, name ? (IS_EN_RU ? `Hello, ${name}!` : `Привет, ${name}!`) : (IS_EN_RU ? 'Hello!' : 'Привет!')),
        h('p', null, IS_EN_RU
          ? 'Letters A and O build a team to help English speakers learn Cyrillic and start reading Russian. Open lessons, sing vowels, play games, collect stars!'
          : 'Буквы А и О собирают команду, чтобы помочь российским ребятам научиться читать и писать по-английски. Проходи уроки, читай слоги и слова, играй и собирай звёзды!'),
        next ? h('a', { class: 'btn primary big', href: `#/${next.kind}/${next.id}` },
          Store.stars() ? (IS_EN_RU ? 'Continue ▶' : 'Продолжить ▶') : (IS_EN_RU ? 'Start lesson 1 ▶' : 'Начать первый урок ▶'))
          : h('div', { class: 'all-done' }, IS_EN_RU ? '🏆 Starter complete!' : '🏆 Все уроки пройдены!')),
      foxVideo()),
    storyTeaser(),
    h('section', { class: 'team-block' },
      h('div', { class: 'team-title' }, IS_EN_RU ? 'My letter team' : 'Моя команда букв'),
      learned.length ? teamStrip(learned) : h('p', { class: 'muted' }, IS_EN_RU
        ? 'Finish lesson 1 — Aа, Oо, Ээ, Ыы, Ии and Уу join your team.'
        : 'Пройди первый урок, и в команде появятся гласные A O E I U.')),
    h('section', { class: 'games' },
      h('a', { class: 'game-card', href: '#/maze' }, h('span', { class: 'gc-icon' }, '🦊'), h('b', null, IS_EN_RU ? 'Fox maze' : 'Лабиринт Лисы'), h('span', null, IS_EN_RU ? 'Collect a Russian word in the forest' : 'Собери слово из букв в лесу')),
      h('a', { class: 'game-card', href: '#/cubes' }, h('span', { class: 'gc-icon' }, '🎲'), h('b', null, IS_EN_RU ? 'Syllable cubes' : 'Кубики со слогами'), h('span', null, IS_EN_RU ? 'Spin cubes and build words' : 'Крути кубики и собирай слова')),
      h('a', { class: 'game-card', href: '#/alphabet' }, h('span', { class: 'gc-icon' }, '🔤'), h('b', null, IS_EN_RU ? 'Russian alphabet' : 'Русский алфавит'), h('span', null, IS_EN_RU ? 'Letters from the book' : 'Буквы со страниц книги')),
      h('a', { class: 'game-card', href: '#/profile' }, h('span', { class: 'gc-icon' }, '🏅'), h('b', null, IS_EN_RU ? 'Profile' : 'Личный кабинет'), h('span', null, IS_EN_RU ? 'Stars, lessons, motivation' : 'Звёзды, уроки, мотивация и реакция'))),
    h('section', { class: 'map-section' },
      h('div', { class: 'lesson-list row' }, sections.flatMap((s) => s.items).map(card))),
    h('section', { class: 'settings' },
      h('button', {
        class: 'btn ghost small', type: 'button',
        onclick: () => { if (confirm(L('Сбросить весь прогресс и звёзды?', 'Reset all progress and stars?'))) { Store.reset(); header(); renderHome(); } },
      }, L('Сбросить прогресс', 'Reset progress'))),
    h('footer', { class: 'credits' },
      IS_EN_RU
        ? 'Based on «ALFABETICA · FROM ENGLISH TO RUSSIAN · STARTER» by Y.O. Chumakova, Meenakshi Arun Kumar, Kataria Yash Vijay. Art by Russian schoolchildren.'
        : 'По учебно-методическому пособию Ю.О. Чумаковой «АЛФАБЭТИКА. ALFABETICA. От русского к английскому». Иллюстрации выполнены учениками МБОУ СОШ №12 г. Новочеркасска.'));
}

function storyTeaser() {
  const lines = BOOK.lessons[0].story[0].dialogue.slice(0, 3);
  const page = { image: null, dialogue: lines };
  const holder = h('div', { class: 'teaser-dialogue' }, Ex.dialogue(page, { done() {} }));
  return h('section', { class: 'story-teaser' },
    h('div', { class: 'teaser-head' },
      h('h2', null, IS_EN_RU ? 'Meet A and O!' : 'Знакомьтесь: А и О!'),
      h('p', { class: 'muted' }, IS_EN_RU
        ? 'Our heroes. Tap them to say hi. Here is how the story begins:'
        : 'Две главные героини Алфабэтики. Нажми на них — они поздороваются. А вот с чего всё началось:')),
    h('div', { class: 'teaser-heroes' }, Hero('A', { size: 96 }), Hero('O', { size: 96 })),
    holder,
    h('a', { class: 'btn primary', href: '#/lesson/l1' }, IS_EN_RU ? '📖 Read full story' : '📖 Почитать историю целиком'));
}

// ---------- Личный кабинет ----------

const formatDate = (iso) => new Date(iso).toLocaleDateString(IS_EN_RU ? 'en-US' : 'ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });

function courseLabel(item) {
  if (item.kind === 'lesson') return L(`Урок ${item.ref.id}. ${item.ref.title}`, `Lesson ${item.ref.id}. ${item.ref.title}`);
  return item.ref.title;
}

function renderProfile() {
  const done = Store.data.done;
  const dates = Store.data.dates || {};
  const passed = COURSE.filter((c) => done[c.id]);
  const maxStars = COURSE.length * 3;
  const stars = Store.stars();
  const learned = BOOK.lessons.filter((l) => done['l' + l.id]).flatMap(lessonLetters);
  const percent = Math.round((passed.length / COURSE.length) * 100);
  const nextIndex = COURSE.findIndex((c) => !done[c.id]);
  const next = nextIndex >= 0 ? COURSE[nextIndex] : null;
  const lastDate = Object.values(dates).sort().pop();
  const who = Auth.user ? Auth.user.login : L('Гость', 'Guest');

  const stat = (icon, value, label) => h('div', { class: 'stat' },
    h('div', { class: 'stat-icon' }, icon), h('div', { class: 'stat-value' }, value), h('div', { class: 'stat-label' }, label));

  const rows = COURSE.map((item, index) => {
    const s = done[item.id] || 0;
    const unlocked = isUnlocked(index);
    return h('div', { class: 'pr-row' + (s ? ' done' : '') },
      h('div', { class: 'pr-status' }, s ? '✅' : unlocked ? '▶️' : '🔒'),
      h('div', { class: 'pr-title' },
        h('div', null, courseLabel(item)),
        h('div', { class: 'pr-date' }, s && dates[item.id] ? L(`Пройден ${formatDate(dates[item.id])}`, `Completed ${formatDate(dates[item.id])}`) : s ? L('Пройден', 'Completed') : unlocked ? L('Можно проходить', 'Available') : L('Ещё закрыт', 'Locked'))),
      h('div', { class: 'lc-stars' }, [1, 2, 3].map((n) => h('span', { class: n <= s ? 'on' : '' }, '★'))),
      unlocked ? h('a', { class: 'btn ghost small', href: `#/${item.kind}/${item.id}` }, s ? L('Повторить', 'Replay') : L('Пройти', 'Start')) : h('span'));
  });

  view().replaceChildren(h('div', { class: 'page profile' },
    h('div', { class: 'player-head' }, h('a', { class: 'close', href: '#/' }, '✕'), h('div', { class: 'player-title' }, L('Личный кабинет', 'Profile'))),
    h('div', { class: 'profile-head' },
      h('div', { class: 'avatar' }, who[0].toUpperCase()),
      h('div', null,
        h('h1', null, who),
        h('div', { class: 'muted' },
          Auth.user && Auth.user.created_at ? L(`В Алфабэтике с ${formatDate(Auth.user.created_at)}`, `On Alfabetica since ${formatDate(Auth.user.created_at)}`) : L('Занимаешься без регистрации', 'Studying without sign-in'),
          lastDate ? L(` · последний урок ${formatDate(lastDate)}`, ` · last lesson ${formatDate(lastDate)}`) : ''))),
    !Auth.user ? h('div', { class: 'guest-note' },
      L(
        'Это локальный кабинет: звёзды и метрики уже пишутся на этом компьютере. Регистрация нужна, чтобы открыть их с другого устройства.',
        'This is a local profile: stars and metrics are already saved on this computer. Register to open them on another device.'),
      h('a', { class: 'btn primary small', href: '#/auth' }, L('Регистрация', 'Register'))) : null,
    h('div', { class: 'stats' },
      stat('⭐', `${stars} / ${maxStars}`, L('звёзд собрано', 'stars collected')),
      stat('📚', `${passed.length} / ${COURSE.length}`, L('уроков пройдено', 'lessons completed')),
      stat('🔤', learned.length, L('букв в команде', 'letters in team')),
      stat('🎲', Store.data.cubeScore || 0, L('ответов в кубиках', 'cube answers'))),
    profileTabs(summarizeLearning(Store.data)),
    h('div', { class: 'total-progress' },
      h('div', { class: 'tp-label' }, L(`Пройдено ${percent}% Алфабэтики`, `${percent}% of Starter completed`)),
      h('div', { class: 'progress-bar big' }, h('div', { class: 'progress-fill', style: { width: percent + '%' } }))),
    next ? h('a', { class: 'btn primary', href: `#/${next.kind}/${next.id}` }, L(`Дальше: ${courseLabel(next)} ▶`, `Next: ${courseLabel(next)} ▶`)) : h('div', { class: 'all-done' }, L('🏆 Вся Алфабэтика пройдена!', '🏆 Starter complete!')),
    h('div', { class: 'team' },
      h('div', { class: 'team-title' }, L('Моя команда букв', 'My letter team')),
      learned.length ? teamStrip(learned) : h('p', { class: 'muted' }, L('Пока пусто — пройди первый урок!', 'Empty — finish lesson 1!'))),
    h('h2', { class: 'step-title' }, L('Мои уроки', 'My lessons')),
    h('div', { class: 'pr-list' }, rows)));
}

// ---------- Шаги уроков ----------

function bookRemember(lesson, ctx) {
  const name = lesson.signName ? h('input', {
    class: 'name-input',
    placeholder: 'Write your name',
    value: Store.data.name || '',
    maxlength: 24,
    oninput: (e) => { Store.data.name = e.target.value.trim(); Store.save(); },
  }) : null;
  return h('div', null,
    lesson.more ? h('div', { class: 'reading-card' }, lesson.more.map((line) => mixedText(line))) : null,
    name ? h('p', { class: 'task' }, 'Ты кто? Кто ты? _________ (Write your name)') : null,
    name,
    Ex.remember(lesson.remember, ctx, 'Remember. Match the pairs printed in the book.'));
}

const POEM_STEP_TITLE = 'Стихотворение Лисы Лисичкиной';

function poemStep(poem, opts) {
  if (!poem || typeof Ex.poem !== 'function') return null;
  return { title: POEM_STEP_TITLE, closing: !!(opts && opts.closing), render: (ctx) => Ex.poem(poem, ctx, opts) };
}

function insertPoem(lesson, steps) {
  const out = [];
  const hello = poemStep(window.POEMS && window.POEMS[1]);
  if (hello) out.push(hello);
  out.push(...steps);
  const own = lesson.id !== 1 ? (window.POEMS && window.POEMS[lesson.id]) : null;
  if (own) out.push(poemStep(own, { closing: true }));
  const gamePoem = own || (window.POEMS && window.POEMS[1]);
  if (gamePoem && window.POEM_MATCH && window.POEM_MATCH[lesson.id] && typeof Ex.poemFoxLexis === 'function') {
    out.push({
      title: L('Слово с Лисой', 'Word with Lisa'),
      render: (ctx) => Ex.poemFoxLexis(null, gamePoem, ctx, lesson.id),
    });
  }
  return out;
}

function letterFace(lesson) {
  const title = lesson.title || '';
  const m = title.match(/letter\s+\[([^\]]+)\]\s+(\S+)\s+\[([^\]]+)\].*?English\s+(\S+)\s+\[([^\]]+)\]/);
  const letter = (lesson.letters && lesson.letters[0]) || { en: '', ru: '' };
  const twin = (ch) => (ch && ch.length === 1 ? ch + ch.toLowerCase() : ch);
  return {
    name: m ? m[1] : '',
    ruGlyph: m ? twin(m[2]) : twin(letter.ru),
    ruSound: m ? m[3] : '',
    enGlyph: m ? m[4] : twin(letter.en),
    enSound: m ? m[5] : '',
    hint: lesson.hint || '',
  };
}

function lessonSteps(lesson) {
  if (lesson.id === 1) {
    const steps = [
      { title: 'Alphabet', render: (ctx) => Ex.vowelChant(ctx) },
    ];
    lesson.story.forEach((p, n) => steps.push({
      title: n === 0 ? "Let's meet!" : 'Latin and Cyrillic',
      render: (ctx) => Ex.storyPage(p, ctx),
    }));
    steps.push({ title: 'Look!', render: (ctx) => Ex.vowelExamples(lesson.vowelExamples, ctx) });
    return insertPoem(lesson, steps);
  }

  const steps = [];
  if (lesson.hintAudio) {
    steps.push({
      title: L('Буква', 'The letter'),
      render: (ctx) => {
        ctx.done();
        const playClip = (src) => {
          if (typeof Fox !== 'undefined' && Fox.stopVoice) Fox.stopVoice();
          if (src && typeof ClipAudio !== 'undefined') ClipAudio.playThrough(src);
        };
        const play = () => playClip(lesson.hintAudio);
        const sideAudio = (side) => (lesson.letterAudio && lesson.letterAudio[side]) || lesson.hintAudio;
        play();
        const face = letterFace(lesson);
        const slab = (side, kicker, glyph, sound) => h('button', {
          class: 'letter-slab ' + side, type: 'button', onclick: () => playClip(sideAudio(side)),
        },
        h('span', { class: 'letter-kicker' }, kicker),
        h('span', { class: 'letter-glyph' }, colorize(glyph)),
        sound ? h('span', { class: 'letter-sound' }, '[' + sound + ']') : null);
        return h('div', { class: 'letter-stage' },
          face.name ? h('div', { class: 'letter-name' }, L('Буква ', 'Letter ') + face.name) : null,
          h('div', { class: 'letter-pair' },
            slab('en', 'English', face.enGlyph, face.enSound),
            h('div', { class: 'letter-bridge' }, L('звучит как', 'sounds like')),
            slab('ru', 'Russian', face.ruGlyph, face.ruSound)),
          h('p', { class: 'letter-caption' }, face.hint || lesson.hint || ''),
          h('button', { class: 'letter-listen', type: 'button', onclick: play }, '🔊 ', L('Послушать', 'Listen')));
      },
    });
  }
  steps.push(
    { title: '1. Syllable table', render: (ctx) => Ex.syllableTable(lesson.syllables, ctx) },
    { title: '2. Read', render: (ctx) => Ex.wordCards(lesson.words, ctx) },
    { title: '3. Read', render: (ctx) => Ex.reading(lesson, ctx) },
  );
  (lesson.traces || []).forEach((lines, i) => {
    steps.push({
      title: (lesson.traceTitles && lesson.traceTitles[i]) || 'Trace words',
      render: (ctx) => Ex.tracing(lines, ctx, `Lesson ${lesson.id}`),
    });
  });
  if (lesson.readFive) steps.push({ title: '7. Read in Russian 5 times', render: (ctx) => Ex.readFive(lesson.readFive, ctx, lesson.readFiveAudio) });
  if (lesson.crossword) steps.push({ title: '8. Fill the crossword', render: (ctx) => Ex.crossword(lesson.crossword, ctx) });
  if (lesson.remember) steps.push({ title: lesson.rememberTitle || 'Remember', render: (ctx) => bookRemember(lesson, ctx) });
  if (lesson.grid) steps.push({ title: '10. Find Russian words', render: (ctx) => Ex.wordSearch(lesson.grid, ctx, lesson.gridImage) });
  if (lesson.pronouns) steps.push({ title: '11. Он и она', render: (ctx) => Ex.pronounPicture(ctx) });
  return insertPoem(lesson, steps);
}

function avgNums(values) {
  const nums = values.filter((v) => typeof v === 'number' && v >= 0);
  if (!nums.length) return null;
  return nums.reduce((a, b) => a + b, 0) / nums.length;
}

function motivationLabel(score) {
  if (score >= 80) return L('Горит желанием учиться', 'Eager to learn');
  if (score >= 55) return L('Занимается с интересом', 'Learning with interest');
  if (score >= 30) return L('Потихоньку входит во вкус', 'Warming up');
  return L('Нужна поддержка и похвала', 'Needs praise and support');
}

function reactionLabel(ms) {
  if (ms == null) return L('Пока мало данных', 'Not enough data yet');
  if (ms < 1200) return L('Молниеносная', 'Lightning-fast');
  if (ms < 3000) return L('Живая', 'Lively');
  if (ms < 6000) return L('Спокойная', 'Calm');
  return L('Вдумчивая', 'Thoughtful');
}

function speedLabel(ms) {
  if (ms == null) return L('Пока мало данных', 'Not enough data yet');
  if (ms < 2500) return L('Отвечает очень быстро', 'Answers very quickly');
  if (ms < 6000) return L('В своём уверенном темпе', 'Steady, confident pace');
  return L('Не спешит, думает', 'Takes time to think');
}

function formatMs(ms) {
  if (ms == null) return '';
  const sec = ms / 1000;
  return sec < 10 ? `${sec.toFixed(1)} s` : `${Math.round(sec)} s`;
}

function summarizeLearning(data) {
  const total = COURSE.length;
  const done = (data && data.done) || {};
  const lessonsDone = Object.values(done).filter(Boolean).length;
  const sessions = ((data && data.metrics && data.metrics.sessions) || []);
  const finished = sessions.filter((s) => s.completed);
  const abandoned = sessions.filter((s) => !s.completed);
  const reactions = sessions.map((s) => s.avgReactionMs).filter(Boolean);
  const answers = sessions.map((s) => s.avgAnswerMs).filter(Boolean);
  const corrects = sessions.reduce((a, s) => a + (s.corrects || 0), 0);
  const mistakes = sessions.reduce((a, s) => a + (s.mistakes || 0), 0);
  const attempts = corrects + mistakes;
  const accuracy = attempts ? corrects / attempts : null;

  let score = 35;
  if (total) score += 30 * (lessonsDone / total);
  if (accuracy != null) score += 20 * accuracy;
  if (finished.length) score += 10;
  if (abandoned.length && abandoned.length > finished.length) score -= 12;
  const avgDur = avgNums(finished.map((s) => s.durationMs || 0));
  if (finished.length && avgDur && avgDur > 90000) score += 8;
  score = Math.max(0, Math.min(100, Math.round(score)));

  const reactionMs = avgNums(reactions);
  const answerMs = avgNums(answers);
  return {
    lessonsDone,
    lessonsTotal: total,
    motivationScore: score,
    motivationLabel: motivationLabel(score),
    reactionMs: reactionMs == null ? null : Math.round(reactionMs),
    reactionLabel: reactionLabel(reactionMs),
    answerMs: answerMs == null ? null : Math.round(answerMs),
    speedLabel: speedLabel(answerMs),
    sessions: sessions.length,
  };
}

function formatWhen(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString(IS_EN_RU ? 'en-US' : 'ru-RU', {
    day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
  });
}

function formatAvgMs(ms) {
  if (ms == null) return '—';
  const sec = ms / 1000;
  return sec < 10 ? `${sec.toFixed(1)} s` : `${Math.round(sec)} s`;
}

function formatPct(value) {
  if (value == null) return '—';
  return `${Math.round(value * 100)}%`;
}

function formatNum(value, digits) {
  if (value == null) return '—';
  return Number(value).toFixed(digits);
}

function cohortTable(payload) {
  const rows = (payload && payload.snapshots) || [];
  if (!rows.length) {
    return h('p', { class: 'cabinet-lead' }, L(
      'Среза ещё нет. Первая строка появится, когда кто-нибудь сохранит прогресс в аккаунте. Дальше таблица пополняется каждые 5 часов.',
      'No class snapshot yet. The first row appears after someone saves progress in an account. After that, a new row is added every 5 hours.',
    ));
  }
  const ru = ['Когда', 'Учеников', 'Реакция', 'Скорость ответа', 'Точность', 'Мотивация', 'Уроки', 'Звёзды', 'Кубики'];
  const en = ['When', 'Students', 'Reaction', 'Answer speed', 'Accuracy', 'Motivation', 'Lessons', 'Stars', 'Cubes'];
  return h('div', { class: 'cohort-wrap' },
    h('table', { class: 'cohort' },
      h('thead', null, h('tr', null, ru.map((label, i) => h('th', null, L(label, en[i]))))),
      h('tbody', null, rows.map((row) => h('tr', null,
        h('td', null, formatWhen(row.taken_at)),
        h('td', null, String(row.users)),
        h('td', null, formatAvgMs(row.avg_reaction_ms)),
        h('td', null, formatAvgMs(row.avg_answer_ms)),
        h('td', null, formatPct(row.avg_accuracy)),
        h('td', null, formatNum(row.avg_motivation, 0)),
        h('td', null, formatNum(row.avg_lessons_done, 1)),
        h('td', null, formatNum(row.avg_stars, 1)),
        h('td', null, formatNum(row.avg_cube_score, 0)))))));
}

function profileTabs(info) {
  const personal = h('div', { class: 'profile-pane' }, cabinetBlock(info));
  const crowd = h('div', { class: 'profile-pane' });
  crowd.hidden = true;
  let loaded = false;
  const mineBtn = h('button', { type: 'button', class: 'active' }, L('Как ты учишься', 'How you learn'));
  const crowdBtn = h('button', { type: 'button' }, 'Общая аналитика учебы');
  const show = (crowdOn) => {
    personal.hidden = crowdOn;
    crowd.hidden = !crowdOn;
    mineBtn.classList.toggle('active', !crowdOn);
    crowdBtn.classList.toggle('active', crowdOn);
    if (!crowdOn || loaded) return;
    loaded = true;
    crowd.replaceChildren(h('p', { class: 'cabinet-lead' }, L('Считаю общий срез…', 'Loading the class snapshot…')));
    Api.request('GET', '/api/analytics').then((payload) => {
      crowd.replaceChildren(
        h('p', { class: 'cabinet-lead' }, L(
          'Средние значения всех учеников с аккаунтом. Новая строка добавляется раз в 5 часов.',
          'Averages of every student with an account. A new row is added every 5 hours.',
        )),
        cohortTable(payload),
      );
    }).catch((err) => {
      loaded = false;
      const signedOut = err && err.status === 401;
      crowd.replaceChildren(h('p', { class: 'cabinet-lead' }, signedOut
        ? L('Войди, чтобы увидеть общие средние.', 'Sign in to see the class averages.')
        : L(
          'Общая таблица откроется, когда запущен сервер Алфабэтики.',
          'The class table opens when the Alfabetica server is running.',
        )));
    });
  };
  mineBtn.onclick = () => show(false);
  crowdBtn.onclick = () => show(true);
  return h('div', { class: 'profile-tabs' },
    h('div', { class: 'auth-tabs profile-switch' }, mineBtn, crowdBtn),
    personal,
    crowd);
}

function cabinetBlock(info) {
  const local = !Auth.user;
  const card = (icon, title, value, hint) => h('div', { class: 'cabinet-card' },
    h('div', { class: 'cabinet-k' }, icon, ' ', title),
    h('div', { class: 'cabinet-v' }, value),
    hint ? h('div', { class: 'cabinet-h' }, hint) : null);

  return h('div', { class: 'cabinet' },
    h('h2', { class: 'step-title' }, L('Как ты учишься', 'How you learn')),
    h('p', { class: 'cabinet-lead' }, local
      ? L(
        'Без регистрации метрики тоже собираются — тихо, во время уроков, и остаются на этом устройстве.',
        'Metrics are collected without an account too — quietly during lessons, and they stay on this device.')
      : L(
        'Пока идут уроки, Алфабэтика тихо собирает, как ты занимаешься — без оценок и без лишних экранов.',
        'While you work, Alfabetica quietly notes how you learn — no grades, no extra screens.')),
    h('div', { class: 'cabinet-grid' },
      card('🔥', L('Мотивация', 'Motivation'), info.motivationLabel, L(`${info.motivationScore} из 100`, `${info.motivationScore} / 100`)),
      card('⚡', L('Реакция', 'Reaction'), info.reactionLabel, formatMs(info.reactionMs) || L('Пройди урок с заданиями', 'Finish a lesson with tasks')),
      card('⏱️', L('Скорость ответа', 'Answer speed'), info.speedLabel, formatMs(info.answerMs) || L('Появится после первых ответов', 'Appears after the first answers')),
      card('📚', L('Пройдено уроков', 'Lessons completed'), `${info.lessonsDone} / ${info.lessonsTotal}`, info.sessions ? L(`занятий записано: ${info.sessions}`, `sessions logged: ${info.sessions}`) : L('Ещё ни одного занятия', 'No sessions yet'))));
}

const LessonTracker = {
  session: null,
  start(itemId) {
    this.abandon();
    const now = Date.now();
    this.session = {
      id: itemId,
      at: new Date().toISOString(),
      startedAt: now,
      markAt: now,
      reactions: [],
      answers: [],
      corrects: 0,
      mistakes: 0,
      reacted: false,
    };
  },
  step() {
    if (!this.session) return;
    this.session.markAt = Date.now();
  },
  notice() {
    if (!this.session || this.session.reacted) return;
    this.session.reacted = true;
    this.session.reactions.push(Math.max(0, Date.now() - this.session.startedAt));
  },
  correct() { this._answer(true); },
  mistake() { this._answer(false); },
  _answer(ok) {
    if (!this.session) return;
    this.notice();
    const now = Date.now();
    this.session.answers.push(Math.max(0, now - this.session.markAt));
    this.session.markAt = now;
    if (ok) this.session.corrects++;
    else this.session.mistakes++;
  },
  snapshot(completed) {
    if (!this.session) return null;
    const avg = (arr) => (arr.length ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) : null);
    return {
      id: this.session.id,
      at: this.session.at,
      completed,
      durationMs: Date.now() - this.session.startedAt,
      avgReactionMs: avg(this.session.reactions),
      avgAnswerMs: avg(this.session.answers),
      corrects: this.session.corrects,
      mistakes: this.session.mistakes,
    };
  },
  complete() {
    const snap = this.snapshot(true);
    if (snap) Store.recordSession(snap);
    this.session = null;
  },
  abandon() {
    const snap = this.snapshot(false);
    this.session = null;
    if (!snap) return;
    if (snap.durationMs < 4000 && !snap.corrects && !snap.mistakes) return;
    Store.recordSession(snap);
  },
};

function readingSteps(reading) {
  return [
    {
      title: reading.title,
      render: (ctx) => {
        ctx.done();
        return h('div', { class: 'reading' },
          h('img', { class: 'lesson-img', src: img(reading.image), alt: '' }),
          h('p', { class: 'task' }, L('Прочитай текст. Нажимай на английские слова, если забыл, что они значат.', 'Read the text. Tap words if you need a hint.')),
          h('div', { class: 'reading-card' }, reading.text.map(mixedText)));
      },
    },
    { title: L('Вопросы по тексту', 'Questions about the text'), render: (ctx) => Ex.finalQuestions(reading, ctx) },
  ];
}

function finalSteps(fin) {
  return [
    { title: L('Мы готовы!', 'We are ready!'), render: (ctx) => Ex.storyPage({ image: null, dialogue: fin.epilogue }, ctx) },
    { title: 'It is …', render: (ctx) => Ex.sentences(fin.sentences, ctx) },
    {
      title: L('Переведи предложение', 'Translate the sentence'),
      render: (ctx) => Ex.quiz(sample(fin.sentences, 6).map((s) => ({
        prompt: h('span', { class: 'q-sent' }, colorize(s.en)),
        say: s.en,
        answer: s.ru,
        options: [s, ...sample(fin.sentences.filter((x) => x !== s), 2)].map((o) => ({ key: o.ru, label: o.ru })),
      })), ctx, L('Что значит это предложение?', 'What does this sentence mean?')),
    },
    { title: L('Реки и города', 'Rivers and cities'), render: (ctx) => Ex.match(fin.places, ctx, L('Прочитай названия рек и городов России и найди пару для каждого.', 'Read each Russian name and find its English pair.')) },
    { title: L('Напиши своё имя', 'Write your name'), render: (ctx) => Ex.myName(ctx) },
  ];
}

// ---------- Проигрыватель урока ----------

function renderPlayer(kind, id) {
  if (typeof Fox !== 'undefined') Fox.detachLesson();
  const index = COURSE.findIndex((c) => c.id === id);
  const item = COURSE[index];
  if (!item) return go('#/');
  if (!isUnlocked(index)) { toast(L('🔒 Сначала пройди предыдущий урок', '🔒 Complete the previous lesson first')); return go('#/'); }

  const steps = item.kind === 'lesson' ? lessonSteps(item.ref)
    : item.kind === 'reading' ? readingSteps(item.ref) : finalSteps(item.ref);
  let step = 0;
  let mistakes = 0;
  LessonTracker.start(item.id);

  const title = item.kind === 'lesson' ? L(`Урок ${item.ref.id}. ${item.ref.title}`, `Lesson ${item.ref.id}. ${item.ref.title}`) : item.ref.title;
  const progress = h('div', { class: 'progress-bar' }, h('div', { class: 'progress-fill' }));
  const dots = h('div', { class: 'progress-label' });
  const switcher = h('div', { class: 'step-switch' });
  const stage = h('div', { class: 'stage' });
  const stepTitle = h('h2', { class: 'step-title' });
  const cleared = new Set();
  const back = h('button', { class: 'btn ghost', type: 'button', onclick: () => { if (step > 0) { step--; show(); } } }, L('◀ Назад', '◀ Back'));
  const next = h('button', { class: 'btn primary', type: 'button', onclick: () => { step++; show(); } }, L('Дальше ▶', 'Next ▶'));

  const paintSwitcher = () => {
    switcher.replaceChildren(...steps.map((s, i) => h('button', {
      class: 'step-pill' + (i === step ? ' on' : '') + (cleared.has(i) ? ' done' : ''),
      type: 'button',
      title: s.title,
      onclick: () => { if (i !== step) { step = i; show(); } },
    }, String(i + 1))));
  };

  const show = () => {
    if (step >= steps.length) return finish();
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    if (typeof ClipAudio !== 'undefined') ClipAudio.stop();
    if (typeof VowelAudio !== 'undefined') VowelAudio.stop();
    if (typeof PoemPlayer !== 'undefined') PoemPlayer.stop();
    const s = steps[step];
    progress.firstChild.style.width = `${((step + 1) / steps.length) * 100}%`;
    dots.textContent = L(`Шаг ${step + 1} из ${steps.length}`, `Step ${step + 1} of ${steps.length}`);
    stepTitle.textContent = s.title;
    LessonTracker.step();
    next.disabled = !!s.closing;
    next.classList.toggle('pulse', cleared.has(step) && !s.closing);
    back.style.visibility = step > 0 ? 'visible' : 'hidden';
    paintSwitcher();
    const ctx = {
      done: () => { cleared.add(step); next.disabled = false; next.classList.add('pulse'); paintSwitcher(); },
      advance: () => { step++; show(); },
      mistake: () => {
        mistakes++;
        LessonTracker.mistake();
        if (typeof Fox !== 'undefined') Fox.lessonWrong();
      },
      correct: () => {
        LessonTracker.correct();
        if (typeof Fox !== 'undefined') Fox.lessonRight();
      },
    };
    stage.replaceChildren(s.render(ctx));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const finish = () => {
    if (typeof Fox !== 'undefined') {
      Fox.hideWalker();
      Fox.detachLesson({ keepHidden: true });
    }
    LessonTracker.complete();
    const stars = starsFor(mistakes);
    Store.complete(item.id, stars);
    header();
    Sfx.win();
    confetti();
    const after = COURSE[index + 1];
    const newLetters = item.kind === 'lesson' ? lessonLetters(item.ref) : [];
    const foxCheer = typeof Fox !== 'undefined'
      ? Fox.finishPanel({ stars, perfect: mistakes === 0, final: item.kind === 'final' })
      : null;
    view().replaceChildren(h('div', { class: 'finish' },
      foxCheer,
      h('h1', null, item.kind === 'final' ? L('Ура! Ты прошёл всю Алфабэтику!', 'Hooray! You finished Starter!') : L('Урок пройден!', 'Lesson complete!')),
      h('div', { class: 'finish-stars' }, [1, 2, 3].map((n) => h('span', { class: n <= stars ? 'on' : '' }, '★'))),
      h('p', null, mistakes === 0 ? L('Ни одной ошибки! Великолепно!', 'No mistakes! Awesome!') : L(
        `Ошибок: ${mistakes}. ${stars === 3 ? 'Отлично!' : 'Можно пройти ещё раз и получить больше звёзд.'}`,
        `Mistakes: ${mistakes}. ${stars === 3 ? 'Great!' : 'Try again for more stars.'}`)),
      newLetters.length ? h('div', { class: 'team' },
        h('div', { class: 'team-title' }, L('В команду пришли новые буквы!', 'New letters joined the team!')),
        teamStrip(learnedUpTo(item.ref.id), newLetters)) : null,
      h('div', { class: 'finish-actions' },
        h('a', { class: 'btn ghost', href: '#/' }, L('🗺️ К урокам', '🗺️ To lessons')),
        h('button', { class: 'btn ghost', type: 'button', onclick: () => renderPlayer(kind, id) }, L('🔁 Ещё раз', '🔁 Again')),
        after ? h('a', { class: 'btn primary', href: `#/${after.kind}/${after.id}` }, L('Следующий урок ▶', 'Next lesson ▶')) : null)));
  };

  const foxSlot = h('div', { class: 'fox-podium-slot' });
  view().replaceChildren(h('div', { class: 'player' },
    h('div', { class: 'player-head' },
      h('a', { class: 'close', href: '#/', title: L('К урокам', 'To lessons') }, '✕'),
      h('div', { class: 'player-title' }, title)),
    h('div', { class: 'fox-podium' }, foxSlot),
    progress, dots, switcher, stepTitle, stage,
    h('div', { class: 'player-nav' }, back, next)));
  if (typeof Fox !== 'undefined') Fox.attachLesson(foxSlot);
  stage.addEventListener('pointerdown', () => LessonTracker.notice(), { capture: true });
  show();
}

// ---------- Кубики ----------

function cubeSyllableMode() {
  const cubes = BOOK.lessons.filter((l) => l.id > 1).flatMap((l) => l.letters.filter((x) => x.en.length === 1).map((letter) => {
    const faces = l.syllables.filter((s) => s.en[0] === letter.en).slice(0, 6);
    return { letter: letter.en, ru: letter.ru, faces, lesson: l.id };
  }));
  let currentCube = cubes[0];
  let spins = 0;
  let busy = false;
  let score = Store.data.cubeScore || 0;

  const orient = [[0, 0], [0, -90], [0, -180], [0, 90], [-90, 0], [90, 0]];
  const tilt = 'rotateX(-14deg) rotateY(18deg)';
  const cube = h('div', { class: 'cube' });
  const scene = h('div', { class: 'scene' }, cube);
  const question = h('div', { class: 'cube-question' }, L('Нажми «Бросить кубик»!', 'Tap «Roll the cube»!'));
  const scoreBox = h('div', { class: 'cube-score' });
  const updateScore = () => { scoreBox.textContent = L(`⭐ Правильных ответов: ${score}`, `⭐ Correct: ${score}`); };

  const buildCube = () => {
    cube.replaceChildren(...currentCube.faces.map((f, i) => h('div', { class: `face f${i}` }, colorize(f.en))));
    cube.style.transform = `${tilt} rotateX(0deg) rotateY(${360 * spins}deg)`;
    question.replaceChildren(L('Нажми «Бросить кубик»!', 'Tap «Roll the cube»!'));
  };

  const roll = () => {
    if (busy) return;
    busy = true;
    spins++;
    const n = Math.floor(Math.random() * 6);
    const face = currentCube.faces[n];
    const [x, y] = orient[n];
    cube.style.transform = `${tilt} rotateX(${x + 360 * spins}deg) rotateY(${y + 360 * spins}deg)`;
    question.replaceChildren(L('Кубик катится…', 'Rolling…'));
    setTimeout(() => {
      busy = false;
      const opts = uniq([face.ru, ...sample(currentCube.faces.filter((f) => f.ru !== face.ru).map((f) => f.ru), 2)]);
      question.replaceChildren(
        h('div', { class: 'quiz-q' }, L('Как читается ', 'How do you read '), h('b', null, colorize(face.en)), '?'),
        h('div', { class: 'quiz-options' }, shuffle(opts).map((o) => h('button', {
          class: 'option', type: 'button',
          onclick: (e) => {
            if (o === face.ru) {
              e.currentTarget.classList.add('ok'); Sfx.good(); playChunk(face.en);
              score++; Store.data.cubeScore = score; Store.save(); updateScore();
              question.querySelectorAll('.option').forEach((b) => { b.disabled = true; });
            } else {
              e.currentTarget.classList.add('bad'); e.currentTarget.disabled = true; Sfx.bad(); shake(e.currentTarget);
            }
          },
        }, o))));
    }, 1300);
  };

  const picker = h('div', { class: 'cube-picker' }, cubes.map((c) => h('button', {
    class: 'chip' + (c === currentCube ? ' active' : ''), type: 'button',
    onclick: (e) => {
      currentCube = c;
      picker.querySelectorAll('.chip').forEach((n) => n.classList.remove('active'));
      e.currentTarget.classList.add('active');
      buildCube();
    },
  }, colorize(c.letter))));

  buildCube();
  updateScore();
  return h('div', null,
    h('p', { class: 'task' }, L('Выбери кубик с буквой, брось его и прочитай слог, который выпал.', 'Pick a letter cube, roll it, and read the syllable.')),
    picker, scene,
    h('div', { class: 'cube-actions' }, h('button', { class: 'btn primary big', type: 'button', onclick: roll }, L('🎲 Бросить кубик', '🎲 Roll the cube'))),
    question, scoreBox);
}

const CUBE_ORIENT = [[0, 0], [0, -90], [0, -180], [0, 90], [-90, 0], [90, 0]];
const CUBE_TILT = 'rotateX(-14deg) rotateY(18deg)';

// One take of each syllable. The lesson files repeat it, and that repeat was playing on every turn.
const CUBE_SYL = {
  NA: 'assets/audio/cubes/na.m4a', NO: 'assets/audio/cubes/no.m4a', NE: 'assets/audio/cubes/ne.m4a',
  NY: 'assets/audio/cubes/ny.m4a', NI: 'assets/audio/cubes/ni.m4a', NU: 'assets/audio/cubes/nu.m4a',
  TA: 'assets/audio/cubes/ta.m4a', TO: 'assets/audio/cubes/to.m4a', TE: 'assets/audio/cubes/te.m4a',
  TI: 'assets/audio/cubes/ti.m4a', TY: 'assets/audio/cubes/ty.m4a', TU: 'assets/audio/cubes/tu.m4a',
  KA: 'assets/audio/cubes/ka.m4a', KO: 'assets/audio/cubes/ko.m4a', KI: 'assets/audio/cubes/ki.m4a', KU: 'assets/audio/cubes/ku.m4a',
  SA: 'assets/audio/cubes/sa.m4a', SO: 'assets/audio/cubes/so.m4a', SE: 'assets/audio/cubes/se.m4a',
  SI: 'assets/audio/cubes/si.m4a', SU: 'assets/audio/cubes/su.m4a',
  A: 'assets/audio/vowels/a.m4a', O: 'assets/audio/vowels/o.m4a', E: 'assets/audio/vowels/e.m4a',
  I: 'assets/audio/vowels/i.m4a', U: 'assets/audio/vowels/u.m4a',
};
const CUBE_WORD_AUDIO = {
  Anna: 'assets/audio/l2/anna.m4a?v=2',
  Nina: 'assets/audio/l2/nina.m4a?v=2',
  Inna: 'assets/audio/l2/inna.m4a?v=2',
  Nonna: 'assets/audio/l2/nonna.m4a?v=2',
  Nata: 'assets/audio/words/nata.m4a',
  Anton: 'assets/audio/words/anton.m4a',
};

function playChunk(latin) {
  const key = String(latin).toUpperCase();
  const src = CUBE_SYL[key];
  if (src && typeof ClipAudio !== 'undefined') return ClipAudio.playThrough(src);
  return Promise.resolve();
}

function playCubeWord(word) {
  const src = CUBE_WORD_AUDIO[word.ru];
  if (src && typeof ClipAudio !== 'undefined') return ClipAudio.playThrough(src);
  return Promise.resolve();
}

const CUBE_WORDS = [
  ['NA|NA', 'Anna'], ['NI|NA', 'Nina'], ['IN|NA', 'Inna'], ['NO|N|NA', 'Nonna'],
  ['NA|TA', 'Nata'], ['AN|TON', 'Anton'],
].filter(([, ru]) => CUBE_WORD_AUDIO[ru]).map(([parts, ru]) => ({ parts: parts.split('|'), en: parts.replace(/\|/g, ''), ru }));

// Режим «Собери слово»: поворачивай кубики, пока на них не сложится слово.
function cubeWordMode() {
  const allChunks = uniq([
    ...BOOK.lessons.flatMap((l) => (l.syllables || []).map((s) => s.en)),
    ...BOOK.lessons.flatMap((l) => l.letters.map((x) => x.en)),
  ]).filter((x) => x.length <= 2);
  let order = shuffle(CUBE_WORDS);
  let wi = 0;
  let solved = 0;
  const row = h('div', { class: 'word-cubes' });
  const target = h('div', { class: 'wc-target' });
  const status = h('div', { class: 'cube-question' });
  const nextBtn = h('button', { class: 'btn primary', type: 'button', onclick: () => { wi++; build(); } }, L('Следующее слово ▶', 'Next word ▶'));

  const faceSet = (chunk) => {
    const sameType = allChunks.filter((c) => c !== chunk && (c.length === chunk.length || Math.random() < 0.3));
    return shuffle([chunk, ...sample(sameType, 5)]);
  };

  function build() {
    if (wi >= order.length) { order = shuffle(CUBE_WORDS); wi = 0; }
    const word = order[wi];
    nextBtn.style.visibility = 'hidden';
    target.replaceChildren(
      h('span', { class: 'wc-task' }, L(`Собери слово «${word.ru}»`, `Build the word «${word.ru}»`)),
      h('button', { class: 'listen', type: 'button', title: L('Послушать', 'Listen'), onclick: () => playCubeWord(word) }, '🔊'),
      h('span', { class: 'wc-hint' }, L(' — нажимай на кубики, они поворачиваются', ' — tap cubes to rotate them')));
    status.replaceChildren(h('span', { class: 'muted' }, L('Подсказка: послушай слово и найди нужный слог на каждом кубике.', 'Tip: listen to the word and find each syllable on the cubes.')));
    const cubes = word.parts.map((chunk) => {
      const faces = faceSet(chunk);
      let idx = (faces.indexOf(chunk) + 1 + Math.floor(Math.random() * 5)) % 6;
      let laps = 0;
      const cube = h('div', { class: 'cube small' }, faces.map((f, i) => h('div', { class: `face f${i}` }, colorize(f))));
      const set = () => {
        const [x, y] = CUBE_ORIENT[idx];
        cube.style.transform = `${CUBE_TILT} rotateX(${x}deg) rotateY(${y - 360 * laps}deg)`;
      };
      set();
      const scene = h('button', {
        class: 'scene small', type: 'button', title: L('Повернуть кубик', 'Rotate cube'),
        onclick: () => {
          if (row.classList.contains('solved')) return;
          idx = (idx + 1) % 6;
          if (idx === 0) laps++;
          set();
          Sfx.tone([440 + idx * 40], 0.05);
          setTimeout(() => { playChunk(faces[idx]); check(); }, 350);
        },
      }, cube);
      return { scene, chunk, get value() { return faces[idx]; } };
    });
    row.classList.remove('solved');
    row.replaceChildren(...cubes.map((c) => c.scene));

    function check() {
      cubes.forEach((c) => c.scene.classList.toggle('right', c.value === c.chunk));
      if (cubes.every((c) => c.value === c.chunk)) {
        row.classList.add('solved');
        solved++;
        Store.data.cubeScore = (Store.data.cubeScore || 0) + 1;
        Store.save();
        Sfx.good();
        setTimeout(() => playCubeWord(word), 300);
        status.replaceChildren(h('div', { class: 'wc-done' }, '🎉 ', colorize(wordDisplay({ en: word.en, name: /^[A-Z]/.test(word.en) })), L(` — ${word.ru}! Собрано слов: ${solved}`, ` — ${word.ru}! Words built: ${solved}`)));
        nextBtn.style.visibility = 'visible';
        if (solved % 3 === 0) confetti();
      }
    }
    check();
  }

  build();
  return h('div', null, target, row, status, h('div', { class: 'cube-actions' }, nextBtn));
}

function cubePrintMode() {
  const sheets = [
    ['cube_m_n', 'M и N'], ['cube_l_r', 'L и R'], ['cube_d_t', 'D и T'], ['cube_b_p', 'B и P'],
    ['cube_s_f', 'S и F'], ['cube_v_c', 'V и C'], ['cube_g_z', 'G и Z'], ['cube_h_qu', 'H и QU'],
  ];
  return h('div', null,
    h('p', { class: 'task' }, L('Распечатай развёртку, вырежи, согни по линиям и склей настоящий кубик — как в книге!', 'Print the template, cut, fold, and glue a real cube — like in the book!')),
    h('div', { class: 'print-grid' }, sheets.map(([file, label]) => {
      const src = `assets/print/${file}.jpg`;
      return h('div', { class: 'print-card' },
        h('img', { src, alt: `Кубики ${label}`, loading: 'lazy' }),
        h('b', null, `Кубики ${label}`),
        printBtn(L('Распечатать', 'Print'), () => Printer.image(`Cubes ${label}`, src)));
    })));
}

function renderFoxMazePage() {
  view().replaceChildren(h('div', { class: 'page' },
    h('div', { class: 'player-head' }, h('a', { class: 'close', href: '#/' }, '✕'), h('div', { class: 'player-title' }, L('Лабиринт Лисы', 'Fox maze'))),
    h('p', { class: 'task' }, L(
      'Лиса бежит по лесу. Собери буквы по порядку — получится русское слово!',
      'Lisa runs through the forest. Collect the letters in order and make a Russian word!')),
    window.FoxMaze ? window.FoxMaze.mount({ compact: false }) : h('p', { class: 'muted' }, L('Игра ещё загружается.', 'The game is still loading.'))));
}

function renderCubes() {
  const modes = [
    { id: 'word', label: L('🧩 Собери слово', '🧩 Build a word'), render: cubeWordMode },
    { id: 'syl', label: L('🎲 Прочитай слог', '🎲 Read a syllable'), render: cubeSyllableMode },
    { id: 'print', label: L('🖨 Распечатай кубик', '🖨 Print a cube'), render: cubePrintMode },
  ];
  const body = h('div');
  const tabs = h('div', { class: 'tabs' }, modes.map((m, n) => h('button', {
    class: 'tab' + (n === 0 ? ' active' : ''), type: 'button',
    onclick: (e) => {
      tabs.querySelectorAll('.tab').forEach((t) => t.classList.remove('active'));
      e.currentTarget.classList.add('active');
      body.replaceChildren(m.render());
    },
  }, m.label)));
  body.append(modes[0].render());
  view().replaceChildren(h('div', { class: 'page' },
    h('div', { class: 'player-head' }, h('a', { class: 'close', href: '#/' }, '✕'), h('div', { class: 'player-title' }, L('Кубики со слогами', 'Syllable cubes'))),
    tabs, body));
}

// ---------- Алфавит ----------

function renderAlphabet() {
  view().replaceChildren(h('div', { class: 'page' },
    h('div', { class: 'player-head' }, h('a', { class: 'close', href: '#/' }, '✕'), h('div', { class: 'player-title' }, L('Русский алфавит', 'Russian alphabet'))),
    h('p', { class: 'task' }, L(
      'Алфавит со страниц книги. Красные — гласные, синие — согласные, Ъ и Ь — знаки. Нажми букву, чтобы услышать её.',
      'The alphabet printed in the book. Red letters are vowels, blue letters are consonants, Ъ and Ь are signs. Tap a letter to hear it.')),
    h('div', { class: 'abc' }, BOOK.alphabet.map(([up, low, kind]) => h('button', {
      class: 'abc-cell ' + kind, type: 'button',
      onclick: () => Speech.say(up, 'ru'),
    }, h('span', { class: 'abc-l' }, up + low)))),
    h('img', { class: 'lesson-img', src: img('lesson5'), alt: '' })));
}

// ---------- Маршрутизация ----------

function go(hash) { location.hash = hash; }

function route() {
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  if (typeof ClipAudio !== 'undefined') ClipAudio.stop();
  if (typeof VowelAudio !== 'undefined') VowelAudio.stop();
  if (typeof PoemPlayer !== 'undefined') PoemPlayer.stop();
  if (typeof Fox !== 'undefined' && Fox.stopVoice) Fox.stopVoice();
  if (typeof FoxMaze !== 'undefined' && FoxMaze.stopSong) FoxMaze.stopSong();
  const [, kind, id] = location.hash.replace(/^#/, '').split('/');
  const playing = kind === 'lesson' || kind === 'reading' || kind === 'final';
  if (!playing) LessonTracker.abandon();
  if (!kind && window.__REACT_HOME__) {
    if (view()) view().replaceChildren();
    header();
    Mascots.updateVisibility('');
    if (typeof Fox !== 'undefined') Fox.updateVisibility('');
    return;
  }
  if (kind === 'auth') renderAuth();
  else if (kind === 'lesson' || kind === 'reading' || kind === 'final') renderPlayer(kind, id);
  else if (kind === 'maze') renderFoxMazePage();
  else if (kind === 'cubes') renderCubes();
  else if (kind === 'alphabet') renderAlphabet();
  else if (kind === 'profile') renderProfile();
  else renderHome();
  header();
  Mascots.updateVisibility(kind);
  if (typeof Fox !== 'undefined') Fox.updateVisibility(kind);
}

window.Alfa = {
  attach(el) { stage = el; },
  route,
  header,
  course: COURSE,
  unlocked: isUnlocked,
  teaser: storyTeaser,
};

window.Alfa.booted = (async () => {
  Store.load(null);
  Speech.init();
  await Auth.restore();
  if (!Auth.user) Store.load(null);
  if (!window.__REACT_HOME__) {
    const sound = document.getElementById('sound-toggle');
    if (sound) {
      sound.addEventListener('click', () => {
        Store.data.sound = !Store.data.sound;
        if (!Store.data.sound && typeof ClipAudio !== 'undefined' && ClipAudio.hush) ClipAudio.hush();
        Store.save();
        header();
      });
    }
    const unlockAll = document.getElementById('unlock-all');
    if (unlockAll) {
      unlockAll.addEventListener('change', (e) => {
        Store.data.unlockAll = e.target.checked;
        Store.save();
        route();
      });
    }
  }
  window.addEventListener('hashchange', () => {
    if (window.__REACT_HOME__) return;
    route();
  });
  Mascots.mount();
  if (typeof Fox !== 'undefined') Fox.mount();
  window.addEventListener('pagehide', () => LessonTracker.abandon());
  if (!window.__REACT_HOME__) {
    try {
      route();
    } catch (err) {
      console.error(err);
      view().replaceChildren(h('div', { class: 'auth-error' }, 'Boot error: ', String(err.message || err)));
    }
  }
})();
