window.FoxMaze = {
  SONG: 'assets/audio/maze/alfavit.mp3',
  song: null,
  songVolume: 0.32,
  _needGesture: false,
  _songBound: false,

  stopSong() {
    const audio = this.song;
    this.song = null;
    this._needGesture = false;
    if (!audio) return;
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
  },

  bindSong() {
    if (this._songBound) return;
    this._songBound = true;
    window.addEventListener('alfabetica-store', () => this.syncSong());
  },

  startSong() {
    this.bindSong();
    this.stopSong();
    if (typeof Store !== 'undefined' && Store.data && !Store.data.sound) return;
    const audio = new Audio(this.SONG);
    audio.loop = true;
    audio.volume = this.songVolume;
    audio.preload = 'auto';
    this.song = audio;
    const play = () => {
      if (this.song !== audio) return;
      audio.play().catch(() => { this._needGesture = true; });
    };
    if (audio.readyState >= 2) play();
    else audio.addEventListener('canplay', play, { once: true });
    play();
  },

  unlockSong() {
    if (!this._needGesture || !this.song) return;
    this._needGesture = false;
    this.song.play().catch(() => {});
  },

  syncSong() {
    const on = typeof Store === 'undefined' || !Store.data || Store.data.sound;
    const kind = location.hash.replace(/^#/, '').split('/')[1];
    if (!on || kind !== 'maze') {
      if (this.song) this.song.pause();
      return;
    }
    if (!this.song) this.startSong();
    else this.song.play().catch(() => { this._needGesture = true; });
  },

  WORDS: [
    { en: 'ОНА', ru: 'she' },
    { en: 'ОНИ', ru: 'they' },
    { en: 'КОТ', ru: 'cat' },
    { en: 'КТО', ru: 'who' },
    { en: 'СЫР', ru: 'cheese' },
    { en: 'ПАРК', ru: 'park' },
    { en: 'СПОРТ', ru: 'sport' },
    { en: 'ЭХО', ru: 'echo' },
    { en: 'УТКА', ru: 'duck' },
    { en: 'КОНИ', ru: 'horses' },
    { en: 'НИКА', ru: 'Nika' },
    { en: 'ФИКУС', ru: 'ficus' },
  ],

  mount(opts = {}) {
    const compact = !!opts.compact;
    const cols = compact ? 11 : 15;
    const rows = compact ? 9 : 13;
    const pickWord = (prev) => {
      const pool = this.WORDS.filter((w) => w.en !== prev);
      return (pool.length ? pool : this.WORDS)[Math.floor(Math.random() * (pool.length || this.WORDS.length))];
    };
    let word = pickWord('');
    let collected = 0;
    let stars = 0;
    let px = 1;
    let py = 1;
    let face = 1;
    let busy = false;
    let maze = [];
    let letters = [];
    let seen = new Set();
    let holdTimer = 0;
    let sayGen = 0;

    const title = h('div', { class: 'maze-title' });
    const focus = h('div', { class: 'maze-focus' });
    const slots = h('div', { class: 'maze-slots' });
    const starsBox = h('div', { class: 'maze-stars' });
    const board = h('div', { class: 'maze-board', tabindex: '0' });
    const status = h('p', { class: 'maze-status' });
    const nextBtn = h('button', {
      class: 'btn primary maze-next hide',
      type: 'button',
      onclick: () => {
        sayGen++;
        nextBtn.classList.add('hide');
        word = pickWord(word.en);
        buildLevel();
        board.focus();
      },
    }, typeof L === 'function' ? L('Ещё слово ▶', 'Another word ▶') : 'Another word ▶');
    const pad = h('div', { class: 'maze-pad' });

    const keyOf = (x, y) => x + ',' + y;

    const carve = () => {
      const g = Array.from({ length: rows }, () => Array(cols).fill(1));
      const dirs = [[0, -2], [0, 2], [-2, 0], [2, 0]];
      const walk = (x, y) => {
        g[y][x] = 0;
        for (const [dx, dy] of shuffle(dirs)) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx > 0 && ny > 0 && nx < cols - 1 && ny < rows - 1 && g[ny][nx] === 1) {
            g[y + dy / 2][x + dx / 2] = 0;
            walk(nx, ny);
          }
        }
      };
      walk(1, 1);
      return g;
    };

    const pathTo = (g, sx, sy, ex, ey) => {
      const q = [[sx, sy]];
      const prev = { [keyOf(sx, sy)]: null };
      while (q.length) {
        const [x, y] = q.shift();
        if (x === ex && y === ey) break;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx;
          const ny = y + dy;
          if (ny < 0 || nx < 0 || ny >= rows || nx >= cols || g[ny][nx] === 1) continue;
          const k = keyOf(nx, ny);
          if (k in prev) continue;
          prev[k] = [x, y];
          q.push([nx, ny]);
        }
      }
      const end = keyOf(ex, ey);
      if (!(end in prev)) return [];
      const out = [];
      let cur = [ex, ey];
      while (cur) {
        out.push(cur);
        cur = prev[keyOf(cur[0], cur[1])];
      }
      return out.reverse();
    };

    const openCells = (g) => {
      const cells = [];
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          if (g[y][x] === 0) cells.push([x, y]);
        }
      }
      return cells;
    };

    const manh = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);

    const pathNeighbors = (g, x, y) => [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => {
      const nx = x + dx;
      const ny = y + dy;
      return ny >= 0 && nx >= 0 && ny < rows && nx < cols && g[ny][nx] === 0;
    }).length;

    const addLoops = (g, n) => {
      const candidates = [];
      for (let y = 1; y < rows - 1; y++) {
        for (let x = 1; x < cols - 1; x++) {
          if (g[y][x] !== 1) continue;
          const horiz = g[y][x - 1] === 0 && g[y][x + 1] === 0;
          const vert = g[y - 1][x] === 0 && g[y + 1][x] === 0;
          if (horiz !== vert) candidates.push([x, y]);
        }
      }
      shuffle(candidates).slice(0, n).forEach(([x, y]) => { g[y][x] = 0; });
    };

    const pickSpread = (pool, count, banned) => {
      const rest = pool.filter((p) => !banned.has(keyOf(p[0], p[1])));
      if (!rest.length) return [];
      const picked = [];
      const start = rest.reduce((best, p) => (manh(p, [1, 1]) > manh(best, [1, 1]) ? p : best), rest[0]);
      picked.push(start);
      while (picked.length < count) {
        let best = null;
        let bestScore = -1;
        for (const p of rest) {
          if (picked.some((q) => q[0] === p[0] && q[1] === p[1])) continue;
          const score = Math.min(...picked.map((q) => manh(p, q)));
          if (score > bestScore) {
            bestScore = score;
            best = p;
          }
        }
        if (!best) break;
        picked.push(best);
      }
      return picked;
    };

    const buildLevel = () => {
      collected = 0;
      busy = false;
      const lettersNeeded = word.en.split('');
      for (let tries = 0; tries < 24; tries++) {
        maze = carve();
        addLoops(maze, compact ? 3 : 6);
        if (pathTo(maze, 1, 1, cols - 2, rows - 2).length >= lettersNeeded.length + 3) break;
      }
      px = 1;
      py = 1;
      letters = [];
      const used = new Set([keyOf(1, 1)]);
      const cells = openCells(maze).filter((p) => !(p[0] === 1 && p[1] === 1));
      const dead = cells.filter(([x, y]) => pathNeighbors(maze, x, y) === 1);
      const branches = cells.filter(([x, y]) => pathNeighbors(maze, x, y) >= 3);
      const far = cells.filter((p) => manh(p, [1, 1]) >= 3);
      const preferred = uniq([...dead, ...branches, ...far].map((p) => keyOf(p[0], p[1])))
        .map((k) => k.split(',').map(Number));
      const pool = preferred.length >= lettersNeeded.length ? preferred : cells;
      const spots = pickSpread(pool, lettersNeeded.length, used);
      lettersNeeded.forEach((ch, i) => {
        const spot = spots[i];
        if (!spot) return;
        letters.push({ x: spot[0], y: spot[1], ch, need: true, order: i, got: false });
        used.add(keyOf(spot[0], spot[1]));
      });
      const taken = new Set(word.en.split(''));
      const alphabet = [...'АБВГДЕЗИКЛМНОПРСТУФХЦЧШЫЭЮЯ'].filter((ch) => !taken.has(ch));
      const decoyCount = Math.min(compact ? 3 : 4, alphabet.length);
      const decoyLetters = shuffle(alphabet).slice(0, decoyCount);
      pickSpread(cells, decoyLetters.length, used).forEach((p, i) => {
        letters.push({ x: p[0], y: p[1], ch: decoyLetters[i], need: false, order: -1, got: false });
        used.add(keyOf(p[0], p[1]));
      });
      seen = new Set([keyOf(1, 1)]);
      nextBtn.classList.add('hide');
      paintHud();
      paintBoard();
      status.textContent = (typeof L === 'function' ? L(`Одна цель: буква ${word.en[0]}`, `One goal: letter ${word.en[0]}`) : `One goal: letter ${word.en[0]}`);
    };

    const letterAt = (x, y) => letters.find((L) => !L.got && L.x === x && L.y === y);
    const isTarget = (lettr) => lettr && lettr.need && lettr.order === collected;

    const paintHud = () => {
      const next = word.en[Math.min(collected, word.en.length - 1)];
      title.replaceChildren(
        h('span', { class: 'maze-kicker' }, typeof L === 'function' ? L('Собери слово', 'Collect the word') : 'Collect the word'),
        h('strong', null, word.ru),
        h('span', { class: 'maze-en' }, colorize(word.en)),
      );
      focus.replaceChildren(
        h('span', { class: 'maze-focus-label' }, collected >= word.en.length
          ? (typeof L === 'function' ? L('Слово собрано!', 'Word complete!') : 'Word complete!')
          : (typeof L === 'function' ? L('Сейчас найди', 'Find this letter') : 'Find this letter')),
        collected >= word.en.length
          ? h('span', { class: 'maze-focus-letter' }, '★')
          : h('span', { class: 'maze-focus-letter' }, colorize(next)),
        h('span', { class: 'maze-focus-count' }, `${collected} / ${word.en.length}`),
      );
      starsBox.textContent = stars ? `⭐ ${stars}` : '';
      slots.replaceChildren(...word.en.split('').map((ch, i) => h('span', {
        class: 'maze-slot' + (i < collected ? ' got' : i === collected ? ' next' : ''),
      }, i <= collected ? colorize(ch) : '·')));
    };

    const paintBoard = () => {
      board.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;
      board.style.gridTemplateRows = `repeat(${rows}, 1fr)`;
      const cells = [];
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          const wall = maze[y][x] === 1;
          const here = px === x && py === y;
          const lettr = letterAt(x, y);
          const target = isTarget(lettr);
          const visited = !wall && seen.has(keyOf(x, y));
          const cell = h('div', {
            class: 'maze-cell'
              + (wall ? ' wall' : ' path')
              + (visited ? ' seen' : '')
              + (here ? ' fox' : '')
              + (lettr ? ' letter' : '')
              + (lettr && !target ? ' dim' : '')
              + (target ? ' target' : ''),
          });
          if (wall) cell.append(h('span', { class: 'maze-bush' }, '🌳'));
          else if (here) {
            cell.append(h('img', {
              class: 'maze-fox' + (face < 0 ? ' flip' : ''),
              src: 'assets/img/fox-mascot.png',
              alt: 'Лиса',
            }));
          } else if (lettr) {
            cell.append(h('span', { class: 'maze-letter' + (target ? ' target' : '') }, colorize(lettr.ch)));
          }
          cells.push(cell);
        }
      }
      board.replaceChildren(...cells);
    };

    const win = () => {
      busy = true;
      stars += 3;
      paintHud();
      status.textContent = (typeof L === 'function' ? L(`Ура! ${word.en} — ${word.ru}`, `Yay! ${word.en} — ${word.ru}`) : `Yay! ${word.en} — ${word.ru}`);
      nextBtn.classList.remove('hide');
      if (typeof Sfx !== 'undefined') Sfx.win();
      if (typeof confetti === 'function') confetti();
      if (typeof Fox !== 'undefined' && Fox.runOnce) {
        setTimeout(() => Fox.runOnce({ reverse: Math.random() > 0.45, quick: false }), 400);
      }
    };

    const tryMove = (dx, dy) => {
      if (busy) return;
      const nx = px + dx;
      const ny = py + dy;
      if (ny < 0 || nx < 0 || ny >= rows || nx >= cols) return;
      if (maze[ny][nx] === 1) {
        board.classList.add('bump');
        setTimeout(() => board.classList.remove('bump'), 180);
        return;
      }
      if (dx) face = dx;
      px = nx;
      py = ny;
      seen.add(keyOf(px, py));
      const hit = letterAt(px, py);
      if (hit) {
        const next = word.en[collected];
        if (hit.need && hit.order === collected && hit.ch === next) {
          hit.got = true;
          collected++;
          stars += 1;
          paintHud();
          slots.classList.add('pop');
          setTimeout(() => slots.classList.remove('pop'), 280);
          if (typeof Sfx !== 'undefined') Sfx.tone([620, 740, 880], 0.07);
          if (collected >= word.en.length) {
            paintBoard();
            win();
            const gen = ++sayGen;
            const letter = typeof playAlphabetName === 'function'
              ? playAlphabetName(hit.ch, { wait: true })
              : Promise.resolve();
            Promise.resolve(letter)
              .then(() => new Promise((r) => setTimeout(r, 1000)))
              .then(() => {
                if (gen !== sayGen) return;
                if (typeof playKnown === 'function') playKnown(word.en, 'ru');
                else if (typeof Speech !== 'undefined') Speech.say(word.en, 'ru');
              });
            return;
          }
          if (typeof playAlphabetName === 'function') playAlphabetName(hit.ch);
          else if (typeof Speech !== 'undefined') Speech.say(hit.ch, 'ru');
          status.textContent = typeof L === 'function'
            ? L(`Есть ${hit.ch}! Теперь ${word.en[collected]}`, `Got ${hit.ch}! Now ${word.en[collected]}`)
            : `Got ${hit.ch}! Now ${word.en[collected]}`;
        } else {
          status.textContent = typeof L === 'function'
            ? L(`Не эта. Нужна ${word.en[collected]} — жёлтая`, `Not that one. Need the yellow ${word.en[collected]}`)
            : `Not that one. Need the yellow ${word.en[collected]}`;
          board.classList.add('bump');
          setTimeout(() => board.classList.remove('bump'), 180);
        }
      }
      paintBoard();
    };

    const stopHold = () => {
      if (holdTimer) {
        clearInterval(holdTimer);
        holdTimer = 0;
      }
    };
    const startHold = (dx, dy) => {
      board.focus();
      tryMove(dx, dy);
      stopHold();
      holdTimer = setInterval(() => tryMove(dx, dy), 150);
    };

    [['▲', 0, -1], ['◀', -1, 0], ['▶', 1, 0], ['▼', 0, 1]].forEach(([label, dx, dy], i) => {
      const btn = h('button', {
        class: 'maze-dir d' + i,
        type: 'button',
        'aria-label': label,
      }, label);
      btn.addEventListener('pointerdown', (e) => { e.preventDefault(); btn.setPointerCapture(e.pointerId); startHold(dx, dy); });
      btn.addEventListener('pointerup', stopHold);
      btn.addEventListener('pointercancel', stopHold);
      btn.addEventListener('lostpointercapture', stopHold);
      pad.append(btn);
    });

    const onKey = (e) => {
      if (!wrap.isConnected) {
        window.removeEventListener('keydown', onKey);
        return;
      }
      if (!board.contains(document.activeElement) && document.activeElement !== board) return;
      const map = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], w: [0, -1], a: [-1, 0], s: [0, 1], d: [1, 0] };
      const step = map[e.key];
      if (!step) return;
      e.preventDefault();
      tryMove(step[0], step[1]);
    };
    window.addEventListener('keydown', onKey);

    let touch = null;
    board.addEventListener('pointerdown', (e) => {
      board.focus();
      touch = { x: e.clientX, y: e.clientY };
    });
    board.addEventListener('pointerup', (e) => {
      if (!touch) return;
      const dx = e.clientX - touch.x;
      const dy = e.clientY - touch.y;
      touch = null;
      if (Math.abs(dx) < 18 && Math.abs(dy) < 18) return;
      if (Math.abs(dx) > Math.abs(dy)) tryMove(dx > 0 ? 1 : -1, 0);
      else tryMove(0, dy > 0 ? 1 : -1);
    });

    const wrap = h('div', { class: 'fox-maze' + (compact ? ' compact' : '') },
      title, focus, slots, starsBox, board, status, nextBtn, pad);
    wrap.addEventListener('pointerdown', () => this.unlockSong(), { once: true });
    this.startSong();
    buildLevel();
    if (!compact) setTimeout(() => board.focus(), 50);
    return wrap;
  },
};
