
window.FoxMaze = {
  SONG: 'assets/audio/maze/song.mp3',
  song: null,
  songVolume: 0.32,
  _needGesture: false,
  _songBound: false,

  coins: 0,
  stars: 0,

  inventory: {
    hint: 0,
    speed: 0,
    magnet: 0,
  },

  onMaze() {
    return location.hash.replace(/^#\/?/, '').split('/')[0] === 'maze';
  },

  soundOn() {
    return typeof Store === 'undefined' || !Store.data || Store.data.sound !== false;
  },

  stopSong() {
    const audio = this.song;
    this.song = null;
    this._needGesture = false;
    if (!audio) return;
    audio.onended = null;
    audio.onerror = null;
    audio.pause();
    try { audio.src = ''; audio.load(); } catch (e) { /* ignore */ }
  },

  bindSong() {
    if (this._songBound) return;
    this._songBound = true;
    const sync = () => this.syncSong();
    window.addEventListener('alfa-progress', sync);
    window.addEventListener('hashchange', sync);
    window.addEventListener('pointerdown', () => {
      if (this.onMaze()) this.unlockSong();
    });
  },

  startSong() {
    this.bindSong();
    this.stopSong();
    if (!this.soundOn() || !this.onMaze()) return;

    const audio = new Audio(this.SONG);
    audio.loop = true;
    audio.volume = this.songVolume;
    audio.preload = 'auto';
    this.song = audio;
    audio.play().then(() => {
      if (this.song === audio) this._needGesture = false;
    }).catch(() => {
      if (this.song === audio) this._needGesture = true;
    });
  },

  unlockSong() {
    if (!this.soundOn() || !this.onMaze()) {
      this.stopSong();
      return;
    }
    if (!this.song) {
      this.startSong();
      return;
    }
    if (!this.song.paused && !this._needGesture) return;
    this.song.play().then(() => {
      this._needGesture = false;
    }).catch(() => {
      this._needGesture = true;
    });
  },

  syncSong() {
    if (!this.soundOn() || !this.onMaze()) {
      this.stopSong();
      return;
    }
    if (!this.song) this.startSong();
    else if (this.song.paused) this.unlockSong();
  },

  WORDS: [
    { ru: 'ОНА', en: 'she' },
    { ru: 'ОНИ', en: 'they' },
    { ru: 'ОН', en: 'he' },
    { ru: 'ОНО', en: 'it' },
    { ru: 'НА', en: 'on / take' },
    { ru: 'НО', en: 'but' },
    { ru: 'АННА', en: 'Anna' },
    { ru: 'НИНА', en: 'Nina' },
    { ru: 'ИННА', en: 'Inna' },
    { ru: 'НОННА', en: 'Nonna' },
    { ru: 'НАТА', en: 'Nata' },
    { ru: 'АНТОН', en: 'Anton' },
    { ru: 'ТУТ', en: 'here' },
    { ru: 'ТЫ', en: 'you' },
  ],

  voicedWords() {
    const speak = (typeof BOOK !== 'undefined' && BOOK.speak) || {};
    return this.WORDS.filter((w) => speak[String(w.ru || '').toUpperCase()]);
  },

  SHOP: [
    {
      id: 'hint',
      icon: '🔦',
      name: 'Hint',
      description: 'Shows the path to the next letter',
      price: 8,
    },
    {
      id: 'speed',
      icon: '⚡',
      name: 'Speed potion',
      description: 'Lisa moves faster for 20 seconds',
      price: 12,
    },
    {
      id: 'magnet',
      icon: '🧲',
      name: 'Magnet',
      description: 'Pulls nearby coins to Lisa',
      price: 15,
    },
  ],

  mount(opts = {}) {
    const compact = !!opts.compact;

    const cols = compact ? 11 : 15;
    const rows = compact ? 9 : 13;

    const voiced = this.voicedWords();
    let word = voiced[
      Math.floor(Math.random() * voiced.length)
    ];

    let collected = 0;
    let px = 1;
    let py = 1;
    let face = 1;
    let busy = false;

    let maze = [];
    let letters = [];
    let treasures = [];
    let seen = new Set();

    let holdTimer = 0;
    // Таймер ограничения скорости движения.
    // Объявляется здесь, а не внутри tryMove().
    let lastMoveAt = 0;

    let speedUntil = 0;
    let magnetUntil = 0;
    let hintUntil = 0;

    let shopOpen = false;
    let currentHintPath = [];

    const title = h('div', { class: 'maze-title' });
    const focus = h('div', { class: 'maze-focus' });
    const slots = h('div', { class: 'maze-slots' });

    const board = h('div', {
      class: 'maze-board',
      tabindex: '0',
    });

    const status = h('p', { class: 'maze-status' });

    const wallet = h('div', { class: 'maze-wallet' });
    const inventoryBox = h('div', { class: 'maze-inventory' });
    const shop = h('div', { class: 'maze-shop hide' });

    const starsBox = h('div', { class: 'maze-stars' });

    const nextBtn = h('button', {
      class: 'btn primary maze-next hide',
      type: 'button',
      onclick: () => {
        nextBtn.classList.add('hide');

        word = this.pickWord(word.ru);
        buildLevel();
      },
    }, 'Next word ▶');

    const shopBtn = h('button', {
      class: 'maze-shop-toggle',
      type: 'button',
      onclick: () => {
        shopOpen = !shopOpen;
        shop.classList.toggle('hide', !shopOpen);
        shopBtn.textContent = shopOpen
          ? '✕ Close shop'
          : '🛒 Shop';

        paintShop();
      },
    }, '🛒 Shop');

    const pad = h('div', { class: 'maze-pad' });

    const keyOf = (x, y) => `${x},${y}`;

    const randomItem = (arr) => arr[
      Math.floor(Math.random() * arr.length)
    ];

    this.pickWord = (prev) => {
      const all = this.voicedWords();
      const pool = all.filter((w) => w.ru !== prev);
      return randomItem(pool.length ? pool : all);
    };

    const neighbors = (x, y) => [
      [x + 1, y],
      [x - 1, y],
      [x, y + 1],
      [x, y - 1],
    ].filter(([nx, ny]) =>
      nx >= 0 &&
      ny >= 0 &&
      nx < cols &&
      ny < rows &&
      maze[ny][nx] === 0
    );

    const carve = () => {
      const grid = Array.from(
        { length: rows },
        () => Array(cols).fill(1)
      );

      const dirs = [
        [0, -2],
        [0, 2],
        [-2, 0],
        [2, 0],
      ];

      const walk = (x, y) => {
        grid[y][x] = 0;

        for (const [dx, dy] of shuffle(dirs)) {
          const nx = x + dx;
          const ny = y + dy;

          if (
            nx > 0 &&
            ny > 0 &&
            nx < cols - 1 &&
            ny < rows - 1 &&
            grid[ny][nx] === 1
          ) {
            grid[y + dy / 2][x + dx / 2] = 0;
            walk(nx, ny);
          }
        }
      };

      walk(1, 1);
      return grid;
    };

    const findPath = (grid, sx, sy, ex, ey) => {
      const queue = [[sx, sy]];
      const previous = new Map();

      previous.set(keyOf(sx, sy), null);

      while (queue.length) {
        const [x, y] = queue.shift();

        if (x === ex && y === ey) break;

        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          const nx = x + dx;
          const ny = y + dy;

          if (
            nx < 0 ||
            ny < 0 ||
            nx >= cols ||
            ny >= rows ||
            grid[ny][nx] === 1
          ) continue;

          const key = keyOf(nx, ny);

          if (previous.has(key)) continue;

          previous.set(key, [x, y]);
          queue.push([nx, ny]);
        }
      }

      const end = keyOf(ex, ey);

      if (!previous.has(end)) return [];

      const result = [];
      let current = [ex, ey];

      while (current) {
        result.push(current);
        current = previous.get(keyOf(current[0], current[1]));
      }

      return result.reverse();
    };

    const openCells = () => {
      const result = [];

      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          if (maze[y][x] === 0) result.push([x, y]);
        }
      }

      return result;
    };

    const chooseNearby = (from, used) => {
      const distances = new Map();
      const queue = [[from[0], from[1], 0]];

      distances.set(keyOf(from[0], from[1]), 0);

      while (queue.length) {
        const [x, y, distance] = queue.shift();

        for (const [nx, ny] of neighbors(x, y)) {
          const key = keyOf(nx, ny);

          if (distances.has(key)) continue;

          distances.set(key, distance + 1);
          queue.push([nx, ny, distance + 1]);
        }
      }

      const candidates = openCells()
        .filter(([x, y]) => !used.has(keyOf(x, y)))
        .map(([x, y]) => ({
          x,
          y,
          distance: distances.get(keyOf(x, y)),
        }))
        .filter((p) =>
          p.distance !== undefined &&
          p.distance >= 2
        );

      if (!candidates.length) return null;

      const nearby = candidates.filter(
  (p) => p.distance >= 10 && p.distance <= 20
);

      const pool = nearby.length
        ? nearby
        : candidates
          .sort((a, b) => a.distance - b.distance)
          .slice(0, 5);

      return randomItem(pool);
    };

    const letterAt = (x, y) =>
      letters.find((l) =>
        !l.got && l.x === x && l.y === y
      );

    const treasureAt = (x, y) =>
      treasures.find((t) =>
        !t.got && t.x === x && t.y === y
      );

    const isTarget = (letter) =>
      letter &&
      letter.need &&
      letter.order === collected;

    const updateWallet = () => {
      const stat = (icon, value) => h('span', { class: 'maze-stat' },
        h('i', { class: icon }),
        h('b', null, String(value)),
      );
      wallet.replaceChildren(
        stat('maze-coin', this.coins),
        stat('maze-star', this.stars),
      );

      if (shopOpen) paintShop();
    };

    const paintInventory = () => {
      inventoryBox.replaceChildren(
        h('span', { class: 'maze-inventory-title' }, '🎒 Bag')
      );

      for (const item of this.SHOP) {
        const count = this.inventory[item.id] || 0;

        const countBadge = h('span', {
          class: 'item-count',
        }, String(count));

        const btn = h('button', {
          class: 'maze-item-button',
          type: 'button',
          disabled: count <= 0,
          title: `${item.name}: ${item.description}`,
          onclick: () => useItem(item.id),
        },
          h('span', null, item.icon),
          countBadge
        );

        inventoryBox.append(btn);
      }
    };

    const paintShop = () => {
      shop.replaceChildren();

      shop.append(
        h('div', { class: 'maze-shop-header' },
          h('strong', null, '🦊 Lisa’s shop'),
          h('span', { class: 'maze-wallet-coins' }, h('i', { class: 'maze-coin' }), String(this.coins))
        )
      );

      this.SHOP.forEach((item) => {
        const button = h('button', {
          class: 'maze-shop-buy',
          type: 'button',
          disabled: this.coins < item.price,
          onclick: () => {
            if (this.coins < item.price) return;

            this.coins -= item.price;
            this.inventory[item.id] =
              (this.inventory[item.id] || 0) + 1;

            updateWallet();
            paintInventory();
            paintShop();

            status.textContent =
              `${item.icon} Bought: ${item.name}!`;

            if (typeof Sfx !== 'undefined') {
              Sfx.tone([600, 750, 900], 0.06);
            }
          },
        }, 'Buy');

        const card = h('div', {
          class: 'maze-shop-item',
        },
          h('span', { class: 'maze-shop-icon' }, item.icon),

          h('span', { class: 'maze-shop-info' },
            h('strong', null, item.name),
            h('small', null, item.description)
          ),

          h('span', { class: 'maze-shop-price' },
            `🪙 ${item.price}`,
            button
          )
        );

        shop.append(card);
      });
    };

    const useItem = (id) => {
      if (!this.inventory[id]) return;

      if (id === 'hint') {
        const target = letters.find((l) => isTarget(l));

        if (!target) return;

        currentHintPath = findPath(
          maze,
          px,
          py,
          target.x,
          target.y
        );

        if (!currentHintPath.length) return;

        this.inventory[id]--;
        hintUntil = Date.now() + 7000;

        status.textContent =
          '🔦 The torch shows the path to the next letter!';

        paintBoard();

        setTimeout(() => {
          if (!wrap.isConnected) return;

          if (Date.now() >= hintUntil) {
            currentHintPath = [];
            paintBoard();
          }
        }, 7100);
      }

      else if (id === 'speed') {
        this.inventory[id]--;

        speedUntil = Date.now() + 20000;

        status.textContent =
          '⚡ Lisa is faster for 20 seconds!';

        board.classList.add('maze-speed-active');

        setTimeout(() => {
          if (!wrap.isConnected) return;

          if (Date.now() >= speedUntil) {
            board.classList.remove('maze-speed-active');
          }
        }, 20100);
      }

      else if (id === 'magnet') {
        this.inventory[id]--;

        magnetUntil = Date.now() + 30000;

        status.textContent =
          '🧲 Magnet on for 30 seconds!';
      }

      paintInventory();
      paintBoard();
    };

    const createTreasures = (used) => {
      treasures = [];

      const routeCells = [];
      const routeUsed = new Set();

      let previous = [1, 1];

      for (const letter of letters.filter((l) => l.need)) {
        const path = findPath(
          maze,
          previous[0],
          previous[1],
          letter.x,
          letter.y
        );

        for (const [x, y] of path) {
          const key = keyOf(x, y);

          if (
            (x === 1 && y === 1) ||
            (x === letter.x && y === letter.y) ||
            letters.some((l) => l.x === x && l.y === y) ||
            routeUsed.has(key)
          ) continue;

          routeUsed.add(key);
          routeCells.push([x, y]);
        }

        previous = [letter.x, letter.y];
      }

      const coinStep = compact ? 3 : 2;

      routeCells.forEach(([x, y], index) => {
        if (index % coinStep !== 0) return;

        treasures.push({
          x,
          y,
          type: 'coin',
          got: false,
        });

        used.add(keyOf(x, y));
      });

      const free = openCells().filter(([x, y]) =>
        !used.has(keyOf(x, y))
      );

      const nearRoute = free.filter(([x, y]) => {
        return routeCells.some(([rx, ry]) =>
          Math.abs(rx - x) + Math.abs(ry - y) <= 2
        );
      });

      shuffle(nearRoute);

      const rewards = nearRoute.length ? nearRoute : free;

      const addReward = (type) => {
        if (!rewards.length) return;

        const [x, y] = rewards.pop();

        treasures.push({
          x,
          y,
          type,
          got: false,
        });

        used.add(keyOf(x, y));
      };

      addReward('gift');
      addReward('gift');
      addReward('chest');
    };

    const openTreasure = (treasure) => {
      treasure.got = true;

      if (treasure.type === 'coin') {
        this.coins += 1;
        status.textContent = '🪙 You found a coin! +1';
      }

      if (treasure.type === 'gift') {
        const reward = randomItem([
          { coins: 5, text: 'The gift had 5 coins!' },
          { coins: 8, text: 'Wow! 8 coins inside!' },
          { item: 'hint', text: 'The gift had a hint!' },
          { item: 'speed', text: 'The gift had a speed potion!' },
          { item: 'magnet', text: 'The gift had a magnet!' },
        ]);

        if (reward.coins) {
          this.coins += reward.coins;
        }

        if (reward.item) {
          this.inventory[reward.item]++;
        }

        status.textContent = `🎁 ${reward.text}`;
      }

      if (treasure.type === 'chest') {
        const reward = Math.random();

        if (reward < 0.5) {
          this.coins += 15;
          status.textContent = '💎 A chest! You found 15 coins!';
        } else {
          const id = randomItem(['hint', 'speed', 'magnet']);
          this.inventory[id]++;

          const item = this.SHOP.find((i) => i.id === id);

          status.textContent =
            `🎁 Chest! Inside: ${item.name}!`;
        }

        if (typeof Sfx !== 'undefined') Sfx.win();
      }

      updateWallet();
      paintInventory();
    };

    const paintHud = () => {
      const next = word.ru[
        Math.min(collected, word.ru.length - 1)
      ];

      title.replaceChildren(
        h('span', { class: 'maze-kicker' }, 'Lisa’s forest'),
        h('strong', null, colorize(word.ru)),
        h('span', { class: 'maze-en' }, word.en)
      );

      focus.replaceChildren(
        h('span', { class: 'maze-focus-label' },
          collected >= word.ru.length
            ? 'Word complete!'
            : 'Find the next letter'
        ),

        h('span', { class: 'maze-focus-letter' },
          collected >= word.ru.length
            ? '🏆'
            : colorize(next)
        ),

        h('span', { class: 'maze-focus-count' },
          `${collected} / ${word.ru.length}`
        )
      );

      starsBox.replaceChildren();

      slots.replaceChildren(
        ...word.ru.split('').map((ch, i) =>
          h('span', {
            class: 'maze-slot' +
              (i < collected ? ' got' :
                i === collected ? ' next' : ''),
          }, i < collected ? colorize(ch) : '·')
        )
      );
    };

    const paintBoard = () => {
      board.style.gridTemplateColumns =
        `repeat(${cols}, 1fr)`;

      board.style.gridTemplateRows =
        `repeat(${rows}, 1fr)`;

      const cells = [];

      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          const wall = maze[y][x] === 1;
          const here = px === x && py === y;

          const letter = letterAt(x, y);
          const target = isTarget(letter);
          const treasure = treasureAt(x, y);

          const visited =
            !wall && seen.has(keyOf(x, y));

          const hintCell =
            Date.now() < hintUntil &&
            currentHintPath.some(
              (p) => p[0] === x && p[1] === y
            );

          const cell = h('div', {
            class: 'maze-cell' +
              (wall ? ' wall' : ' path') +
              (visited ? ' seen' : '') +
              (here ? ' fox' : '') +
              (letter ? ' letter' : '') +
              (letter && !target ? ' dim' : '') +
              (target ? ' target' : '') +
              (hintCell ? ' hint-path' : ''),
          });

          if (wall) {
            cell.append(
              h('span', { class: 'maze-bush' }, '🌳')
            );
          } else if (here) {
            cell.append(
              h('video', {
                class: 'maze-player' + (face < 0 ? ' flip' : ''),
    src: 'assets/video/fox-dance.mp4',
    autoplay: true,
    loop: true,
    muted: true,
    playsinline: true,
    draggable: 'false',
              })
            );
          } else if (letter) {
            cell.append(
              h('span', {
                class: 'maze-letter' +
                  (target ? ' target' : ''),
              }, colorize(letter.ch))
            );
          } else if (treasure) {
            if (treasure.type === 'coin') {
              cell.append(h('i', { class: 'maze-coin', title: 'coin' }));
            } else {
              cell.append(h('span', { class: 'maze-treasure' }, treasure.type === 'gift' ? '🎁' : '★'));
            }
          }

          cells.push(cell);
        }
      }

      board.replaceChildren(...cells);
    };

    const win = () => {
      busy = true;

      this.stars += 3;
      this.coins += 5;

      paintHud();
      updateWallet();
      paintInventory();

      status.textContent =
        `🎉 Yes! ${word.ru} — ${word.en}. +5 coins and +3 stars!`;

      nextBtn.classList.remove('hide');

      if (typeof Sfx !== 'undefined') Sfx.win();
      if (typeof confetti === 'function') confetti();

      if (typeof Fox !== 'undefined' && Fox.runOnce) {
        setTimeout(() => {
          Fox.runOnce({
            reverse: Math.random() > 0.45,
            quick: false,
          });
        }, 400);
      }
    };

    const collectAtPlayer = () => {
      const treasure = treasureAt(px, py);

      if (treasure) {
        openTreasure(treasure);
      }

      if (Date.now() < magnetUntil) {
        let collectedCoins = 0;

        treasures.forEach((item) => {
          if (item.got || item.type !== 'coin') return;

          const distance =
            Math.abs(item.x - px) +
            Math.abs(item.y - py);

          if (distance <= 2) {
            item.got = true;
            this.coins += 1;
            collectedCoins++;
          }
        });

        if (collectedCoins > 0) {
          status.textContent =
            `🧲 The magnet pulled ${collectedCoins} coins!`;

          updateWallet();
        }
      }
    };

    const tryMove = (dx, dy) => {
      if (busy) return;

      const now = Date.now();
      const moveDelay = now < speedUntil ? 55 : 105;

      // Ограничиваем частоту повторных перемещений.
      if (now - lastMoveAt < moveDelay) return;

      lastMoveAt = now;

      const nx = px + dx;
      const ny = py + dy;

      if (
        nx < 0 ||
        ny < 0 ||
        nx >= cols ||
        ny >= rows
      ) return;

      if (maze[ny][nx] === 1) {
        board.classList.add('bump');

        setTimeout(() => {
          board.classList.remove('bump');
        }, 180);

        if (this.coins > 0) {
          this.coins -= 1;
          status.textContent = 'You hit a tree. −1 coin';
          updateWallet();
        } else {
          status.textContent = 'You hit a tree.';
        }

        return;
      }

      if (dx) face = dx;

      px = nx;
      py = ny;

      seen.add(keyOf(px, py));

      collectAtPlayer();

      const hit = letterAt(px, py);

      if (hit) {
        const next = word.ru[collected];

        if (
          hit.need &&
          hit.order === collected &&
          hit.ch === next
        ) {
          hit.got = true;
          collected++;

          this.coins += 2;

          paintHud();
          updateWallet();

          slots.classList.add('pop');

          setTimeout(() => {
            slots.classList.remove('pop');
          }, 280);

          if (typeof Sfx !== 'undefined') {
            Sfx.tone([620, 740, 880], 0.07);
          }

          if (collected >= word.ru.length) {
            paintBoard();
            win();
            if (typeof playEnglishWordEn === 'function') {
              playEnglishWordEn(word.ru);
            }
            return;
          }

          status.textContent =
            `✨ Great! +2 coins. Now you need ${word.ru[collected]}`;
        } else {
          status.textContent =
            `Almost! You need the letter ${word.ru[collected]}`;
        }
      }

      paintBoard();
    };

    const stopHold = () => {
      if (holdTimer) {
        clearTimeout(holdTimer);
        holdTimer = 0;
      }
    };

    const startHold = (dx, dy) => {
      stopHold();

      const move = () => {
        tryMove(dx, dy);

        const delay = Date.now() < speedUntil ? 65 : 145;

        holdTimer = setTimeout(move, delay);
      };

      move();
    };

    [
      ['▲', 0, -1],
      ['◀', -1, 0],
      ['▶', 1, 0],
      ['▼', 0, 1],
    ].forEach(([label, dx, dy], i) => {
      const btn = h('button', {
        class: 'maze-dir d' + i,
        type: 'button',
        'aria-label': label,
      }, label);

      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        btn.setPointerCapture(e.pointerId);
        startHold(dx, dy);
      });

      btn.addEventListener('pointerup', stopHold);
      btn.addEventListener('pointercancel', stopHold);
      btn.addEventListener('lostpointercapture', stopHold);

      pad.append(btn);
    });

    // Управление с клавиатуры.
    // Работает без клика по игровому полю.
    const onKey = (e) => {
      if (!wrap.isConnected) {
        window.removeEventListener('keydown', onKey);
        stopHold();
        return;
      }

      const target = e.target;

      // Не перехватываем ввод текста.
      if (
        target instanceof HTMLElement &&
        (
          target.isContentEditable ||
          target.closest(
            'input, textarea, select, [contenteditable="true"]'
          )
        )
      ) return;

      if (e.ctrlKey || e.altKey || e.metaKey) return;

      const map = {
        ArrowUp: [0, -1],
        ArrowDown: [0, 1],
        ArrowLeft: [-1, 0],
        ArrowRight: [1, 0],

        w: [0, -1],
        a: [-1, 0],
        s: [0, 1],
        d: [1, 0],

        W: [0, -1],
        A: [-1, 0],
        S: [0, 1],
        D: [1, 0],
      };

      const step = map[e.key];

      if (!step) return;

      e.preventDefault();

      tryMove(step[0], step[1]);
    };

    window.addEventListener('keydown', onKey);

    // Останавливаем удержание кнопки, если пользователь
    // переключился на другую вкладку или окно.
    window.addEventListener('blur', stopHold);

    let touch = null;

    board.addEventListener('pointerdown', (e) => {
      touch = {
        x: e.clientX,
        y: e.clientY,
      };
    });

    board.addEventListener('pointerup', (e) => {
      if (!touch) return;

      const dx = e.clientX - touch.x;
      const dy = e.clientY - touch.y;

      touch = null;

      if (
        Math.abs(dx) < 18 &&
        Math.abs(dy) < 18
      ) return;

      if (Math.abs(dx) > Math.abs(dy)) {
        tryMove(dx > 0 ? 1 : -1, 0);
      } else {
        tryMove(0, dy > 0 ? 1 : -1);
      }
    });

    const buildLevel = () => {
      collected = 0;
      busy = false;

      px = 1;
      py = 1;
      face = 1;

      lastMoveAt = 0;

      currentHintPath = [];
      hintUntil = 0;

      const needed = word.ru.split('');

      maze = carve();

      const used = new Set([keyOf(1, 1)]);
      const positions = [];

      let previous = [1, 1];

      for (let i = 0; i < needed.length; i++) {
        let spot = chooseNearby(previous, used);

        if (!spot) {
          const available = openCells().filter(([x, y]) =>
            !used.has(keyOf(x, y))
          );

          if (!available.length) break;

          const [x, y] = randomItem(available);
          spot = { x, y };
        }

        positions.push(spot);

        used.add(keyOf(spot.x, spot.y));
        previous = [spot.x, spot.y];
      }

      letters = positions.map((p, i) => ({
        x: p.x,
        y: p.y,
        ch: needed[i],
        need: true,
        order: i,
        got: false,
      }));

      const alphabet = [...'АБВГДЕЖЗИКЛМНОПРСТУФХЦЧШЩЫЭЮЯ']
        .filter((ch) => !needed.includes(ch));

      const decoys = shuffle(alphabet)
        .slice(0, compact ? 2 : 4);

      const free = openCells().filter(([x, y]) =>
        !used.has(keyOf(x, y))
      );

      shuffle(free)
        .slice(0, decoys.length)
        .forEach(([x, y], i) => {
          letters.push({
            x,
            y,
            ch: decoys[i],
            need: false,
            order: -1,
            got: false,
          });
        });

      createTreasures(used);

      seen = new Set([keyOf(1, 1)]);

      nextBtn.classList.add('hide');

      paintHud();
      paintBoard();

      status.textContent =
        `Find the letter ${word.ru[0]} and collect the word!`;
    };

    const wrap = h(
      'div',
      { class: 'fox-maze' + (compact ? ' compact' : '') },

      title,
      focus,
      slots,

      h('div', { class: 'maze-topbar' },
        wallet,
        shopBtn,
        starsBox
      ),

      inventoryBox,
      shop,

      board,
      status,
      nextBtn,
      pad
    );

    wrap.addEventListener(
      'pointerdown',
      () => this.unlockSong(),
      { once: true }
    );

    this.startSong();

    updateWallet();
    paintInventory();
    paintShop();

    buildLevel();

    return wrap;
  },
};
