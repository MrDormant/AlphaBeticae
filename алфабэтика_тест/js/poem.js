const PoemPlayer = {
  audio: null,
  forest: null,
  stop(opts = {}) {
    const audio = this.audio;
    this.audio = null;
    if (audio) {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    }
    if (!opts.keepForest && this.forest) {
      this.forest.pause();
      this.forest.removeAttribute('src');
      this.forest.load();
      this.forest = null;
    }
  },
  startForest() {
    if (!this.forest) {
      const forest = new Audio('assets/audio/poems/les.mp3');
      forest.loop = true;
      forest.volume = 0.18;
      forest.preload = 'auto';
      this.forest = forest;
    }
    const play = () => this.forest && this.forest.play().catch(() => {});
    if (this.forest.readyState >= 2) play();
    else this.forest.addEventListener('canplay', play, { once: true });
    play();
  },
};

Ex.poem = (poem, ctx, opts = {}) => {
  if (!opts.closing) ctx.done();
  PoemPlayer.stop({ keepForest: true });
  if (typeof Fox !== 'undefined' && Fox.stopVoice) Fox.stopVoice();
  if (typeof ClipAudio !== 'undefined') ClipAudio.stop();
  if (typeof VowelAudio !== 'undefined') VowelAudio.stop();

  const words = poem.words || [];
  const nodes = words.map((word) => h('span', { class: 'poem-word' }, word.w));
  const lines = [];
  let line = h('span', { class: 'poem-line' });
  words.forEach((word, i) => {
    if (word.br && line.childNodes.length) {
      lines.push(line);
      line = h('span', { class: 'poem-line' });
    }
    line.append(nodes[i], ' ');
  });
  if (line.childNodes.length) lines.push(line);

  const heading = h(
    'div',
    { class: 'poem-heading' },
    'Стихотворение Лисы Лисичкиной. Слушай и повторяй',
  );
  const caption = h('div', { class: 'poem-caption' }, lines);
  const video = h('video', {
    class: 'poem-video',
    src: poem.video,
    autoplay: true,
    loop: true,
    muted: true,
    playsinline: true,
  });
  video.muted = true;

  const playBtn = h('button', { class: 'poem-play', type: 'button' }, '▶ Слушать стих');
  const raw = poem.audio || '';
  const slash = raw.lastIndexOf('/');
  const src = slash >= 0 ? raw.slice(0, slash + 1) + encodeURIComponent(raw.slice(slash + 1)) : raw;
  const audio = new Audio();
  audio.preload = 'auto';
  PoemPlayer.audio = audio;
  let heardMs = 0;
  let playingSince = 0;
  let finished = false;

  const paint = () => {
    const t = audio.currentTime || 0;
    let active = -1;
    for (let i = 0; i < words.length; i++) {
      if (words[i].t <= t + 0.05) active = i;
    }
    nodes.forEach((node, i) => node.classList.toggle('sung', i <= active));
  };

  const start = () => {
    if (PoemPlayer.audio !== audio) return;
    playBtn.classList.add('hide');
    video.play().catch(() => {});
    PoemPlayer.startForest();
    const go = () => {
      if (PoemPlayer.audio !== audio) return;
      audio.play().catch(() => playBtn.classList.remove('hide'));
    };
    if (audio.readyState >= 2) go();
    else audio.addEventListener('canplay', go, { once: true });
  };

  playBtn.onclick = () => {
    if (audio.paused) start();
    else {
      audio.pause();
      playBtn.classList.remove('hide');
      playBtn.textContent = '▶ Продолжить';
    }
  };

  audio.addEventListener('playing', () => {
    playingSince = Date.now();
    playBtn.classList.add('hide');
  });
  audio.addEventListener('pause', () => {
    if (playingSince) heardMs += Date.now() - playingSince;
    playingSince = 0;
  });
  audio.addEventListener('timeupdate', paint);
  audio.addEventListener('error', () => {
    playBtn.textContent = '▶ Слушать стих';
    playBtn.classList.remove('hide');
  });
  audio.addEventListener('ended', () => {
    if (playingSince) heardMs += Date.now() - playingSince;
    playingSince = 0;
    const pos = audio.currentTime || 0;
    const dur = Number.isFinite(audio.duration) ? audio.duration : 0;
    nodes.forEach((node) => node.classList.add('sung'));
    playBtn.textContent = '▶ Ещё раз';
    playBtn.classList.remove('hide');
    try { audio.currentTime = 0; } catch (e) { /* ignore */ }
    if (!opts.closing || finished) return;
    if (heardMs < 800 && pos < 0.5 && dur < 1) return;
    finished = true;
    ctx.done();
    setTimeout(() => {
      if (PoemPlayer.audio === audio && typeof ctx.advance === 'function') ctx.advance();
    }, 700);
  });
  audio.addEventListener('play', () => playBtn.classList.add('hide'));
  audio.src = src;
  audio.load();

  PoemPlayer.startForest();
  const screen = h('div', { class: 'poem-screen' }, video, heading, caption, playBtn);
  start();
  return screen;
};

function poemWordKey(word) {
  return String(word.w || word)
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[^a-zа-я0-9]+/g, '');
}

function poemMatchHits(key, stems) {
  if (!key) return false;
  return (stems || []).some((stem) => {
    const s = poemWordKey(stem);
    if (!s) return false;
    if (key === s) return true;
    // «лягушка» к основе «лягушк», но не «я» внутри «друзья»
    if (s.length >= 3 && key.startsWith(s)) return true;
    return false;
  });
}

function poemMatchPairs(lessonId) {
  const all = (window.POEM_MATCH && window.POEM_MATCH[lessonId]) || [];
  return all.filter((pair) => pair && pair.en && pair.ru && pair.ru.length);
}

function playFoxDance(host) {
  const old = host.querySelector('.fox-dance-inline');
  if (old) old.remove();
  const video = h('video', {
    class: 'fox-dance-inline',
    src: 'assets/video/fox-dance.mp4?v=4',
    autoplay: true,
    muted: true,
    loop: true,
    playsinline: true,
    preload: 'auto',
  });
  video.muted = true;
  video.loop = true;
  video.playsInline = true;
  video.setAttribute('playsinline', '');
  video.setAttribute('muted', '');
  video.setAttribute('loop', '');
  host.append(video);
  video.play().catch(() => {});
}

Ex.poemHunt = (enPoem, ruPoem, ctx, lessonId) => {
  PoemPlayer.stop();
  if (typeof Fox !== 'undefined' && Fox.stopVoice) Fox.stopVoice();
  const pairs = poemMatchPairs(lessonId);
  const words = ruPoem?.words || [];
  if (!pairs.length || !words.length) {
    ctx.done();
    return h('p', { class: 'task' }, 'Стих прослушан.');
  }

  let at = 0;
  let finished = false;

  const hint = h('p', { class: 'task' }, 'Лиса сказала это слово по-английски. Найди в стихе, что оно значит.');
  const enBtn = h('button', { class: 'poem-task-en', type: 'button' }, '');
  const say = h('p', { class: 'poem-task-say' }, 'Нажми слово в стихе');
  const counter = h('p', { class: 'poem-hunt-count' }, '');
  const poemBox = h('div', { class: 'poem-hunt-poem' });
  const wrap = h('div', { class: 'poem-hunt-wrap' },
    hint,
    h('div', { class: 'poem-task-focus' }, enBtn),
    say,
    poemBox,
    counter,
  );

  const playTarget = () => {
    const pair = pairs[at];
    if (pair && typeof playEnglishWordEn === 'function') playEnglishWordEn(pair.en);
  };

  const showTarget = () => {
    const pair = pairs[at];
    if (!pair) return;
    enBtn.textContent = pair.en.toUpperCase();
    counter.textContent = `Слово ${at + 1} из ${pairs.length}`;
    say.textContent = 'Нажми слово в стихе';
    playTarget();
  };

  enBtn.onclick = () => playTarget();

  const celebrate = () => {
    if (finished) return;
    finished = true;
    hint.textContent = 'Молодец! Ты нашёл все слова.';
    say.textContent = '';
    enBtn.disabled = true;
    counter.remove();
    ctx.done();
    if (typeof ctx.correct === 'function') ctx.correct();
    playFoxDance(wrap);
  };

  const onWord = (item, node) => {
    if (finished || node.disabled) return;
    const pair = pairs[at];
    if (!pair) return;
    if (poemMatchHits(item.key, pair.ru)) {
      node.classList.add('ok');
      node.disabled = true;
      if (typeof Sfx !== 'undefined' && Sfx.good) Sfx.good();
      at += 1;
      if (at >= pairs.length) celebrate();
      else {
        say.textContent = 'Верно! Следующее слово…';
        setTimeout(showTarget, 450);
      }
    } else {
      node.classList.add('bad');
      if (typeof answerBad === 'function') answerBad(ctx);
      setTimeout(() => node.classList.remove('bad'), 450);
    }
  };

  let line = h('p', { class: 'poem-hunt-line' });
  words.forEach((word) => {
    const item = {
      w: String(word.w || ''),
      key: poemWordKey(word),
      br: !!word.br,
    };
    if (item.br && line.childNodes.length) {
      poemBox.append(line);
      line = h('p', { class: 'poem-hunt-line' });
    }
    if (!item.key) {
      line.append(h('span', { class: 'poem-hunt-punct' }, item.w), ' ');
      return;
    }
    const btn = h('button', {
      class: 'poem-hunt-word',
      type: 'button',
      onclick: (e) => onWord(item, e.currentTarget),
    }, item.w);
    line.append(btn, ' ');
  });
  if (line.childNodes.length) poemBox.append(line);

  showTarget();
  return wrap;
};

const FOX_ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

function poemEnLetters(en) {
  return String(en || '').toUpperCase().replace(/[^A-Z]/g, '');
}

Ex.poemFoxLexis = (enPoem, ruPoem, ctx, lessonId) => {
  PoemPlayer.stop();
  if (typeof Fox !== 'undefined' && Fox.stopVoice) Fox.stopVoice();
  const words = ruPoem?.words || [];
  const pairs = poemMatchPairs(lessonId).filter((pair) => {
    const letters = poemEnLetters(pair.en);
    return letters.length >= 2 && words.some((word) => poemMatchHits(poemWordKey(word), pair.ru));
  });
  if (!pairs.length) {
    ctx.done();
    return h('p', { class: 'task' }, 'Стих прослушан.');
  }

  let at = 0;
  let collected = 0;
  let phase = 'letters';
  let finished = false;
  const foundIdx = new Set();

  const hero = h('img', { class: 'fox-lexis-mascot', src: 'assets/img/fox-mascot.png', alt: 'Лиса' });
  const hint = h('p', { class: 'task' }, '');
  const enBtn = h('button', { class: 'poem-task-en', type: 'button' }, '');
  const say = h('p', { class: 'poem-task-say' }, '');
  const slots = h('div', { class: 'maze-slots fox-lexis-slots' });
  const abcBox = h('div', { class: 'fox-abc', role: 'group', 'aria-label': 'Алфавит' });
  const poemBox = h('div', { class: 'poem-hunt-poem' });
  const counter = h('p', { class: 'poem-hunt-count' }, '');
  const wrap = h('div', { class: 'fox-lexis' },
    h('div', { class: 'fox-lexis-hero' }, hero),
    hint,
    h('div', { class: 'poem-task-focus' }, enBtn),
    slots,
    say,
    abcBox,
    poemBox,
    counter,
  );

  const lettersOf = () => poemEnLetters(pairs[at].en);

  const celebrate = () => {
    if (finished) return;
    finished = true;
    hint.textContent = 'Молодец! Ты собрал слова из стиха.';
    say.textContent = '';
    abcBox.hidden = true;
    poemBox.hidden = false;
    enBtn.disabled = true;
    counter.remove();
    ctx.done();
    if (typeof ctx.correct === 'function') ctx.correct();
    playFoxDance(wrap);
  };

  const paintSlots = () => {
    const letters = lettersOf();
    slots.replaceChildren(...letters.split('').map((ch, i) => h('span', {
      class: 'maze-slot' + (i < collected ? ' got' : phase === 'letters' && i === collected ? ' next' : ''),
    }, i < collected ? colorize(ch) : (phase === 'letters' && i === collected ? colorize(ch) : '·'))));
  };

  const paintAbc = () => {
    const need = lettersOf()[collected];
    abcBox.replaceChildren(...FOX_ABC.split('').map((ch) => {
      const target = phase === 'letters' && ch === need;
      const btn = h('button', {
        class: 'fox-abc-letter' + (target ? ' target' : ' dim'),
        type: 'button',
        'aria-label': ch,
        onclick: () => onLetter(ch),
      }, colorize(ch));
      if (target) {
        btn.append(h('img', {
          class: 'fox-abc-hero',
          src: 'assets/img/fox-mascot.png',
          alt: '',
        }));
      }
      return btn;
    }));
  };

  const paintPoem = () => {
    const pair = pairs[at];
    poemBox.replaceChildren();
    let line = h('p', { class: 'poem-hunt-line' });
    let marked = false;
    words.forEach((word, i) => {
      const item = { w: String(word.w || ''), key: poemWordKey(word), br: !!word.br, i };
      if (item.br && line.childNodes.length) {
        poemBox.append(line);
        line = h('p', { class: 'poem-hunt-line' });
      }
      if (!item.key) {
        line.append(h('span', { class: 'poem-hunt-punct' }, item.w), ' ');
        return;
      }
      const ok = foundIdx.has(i);
      const hit = phase === 'ru' && !ok && poemMatchHits(item.key, pair.ru);
      const target = hit && !marked;
      if (target) marked = true;
      const btn = h('button', {
        class: 'poem-hunt-word'
          + (ok ? ' ok' : '')
          + (target ? ' target' : '')
          + (phase === 'ru' && !ok && !target ? ' dim' : ''),
        type: 'button',
        disabled: ok || phase !== 'ru',
        onclick: (e) => onRu(item, e.currentTarget),
      }, item.w);
      line.append(btn, ' ');
    });
    if (line.childNodes.length) poemBox.append(line);
  };

  const showLetters = () => {
    phase = 'letters';
    collected = 0;
    const pair = pairs[at];
    const letters = lettersOf();
    hint.textContent = 'Веди Лису по алфавиту. Нажимай жёлтую букву и собери английское слово из стиха.';
    enBtn.textContent = pair.en.toUpperCase();
    say.textContent = `Сейчас буква ${letters[0]}`;
    counter.textContent = `Слово ${at + 1} из ${pairs.length}`;
    abcBox.hidden = false;
    poemBox.hidden = true;
    paintSlots();
    paintAbc();
  };

  const showRu = () => {
    phase = 'ru';
    hint.textContent = 'Слово собрано! Найди в стихе жёлтый русский ответ.';
    say.textContent = 'Нажми жёлтое слово';
    abcBox.hidden = true;
    poemBox.hidden = false;
    paintSlots();
    paintPoem();
  };

  const onLetter = (ch) => {
    if (finished || phase !== 'letters') return;
    const letters = lettersOf();
    const need = letters[collected];
    if (ch !== need) {
      if (typeof answerBad === 'function') answerBad(ctx);
      abcBox.classList.add('bump');
      setTimeout(() => abcBox.classList.remove('bump'), 180);
      say.textContent = `Нужна жёлтая ${need}`;
      return;
    }
    collected += 1;
    if (typeof Sfx !== 'undefined' && Sfx.good) Sfx.good();
    slots.classList.add('pop');
    setTimeout(() => slots.classList.remove('pop'), 280);
    if (collected >= letters.length) {
      paintSlots();
      paintAbc();
      say.textContent = 'Слово собрано!';
      if (typeof ctx.correct === 'function') ctx.correct();
      setTimeout(showRu, 450);
      return;
    }
    say.textContent = `Есть ${ch}! Теперь ${letters[collected]}`;
    paintSlots();
    paintAbc();
  };

  const onRu = (item, node) => {
    if (finished || phase !== 'ru' || node.disabled) return;
    const pair = pairs[at];
    if (poemMatchHits(item.key, pair.ru)) {
      foundIdx.add(item.i);
      node.classList.add('ok');
      node.classList.remove('target', 'dim');
      node.disabled = true;
      if (typeof Sfx !== 'undefined' && Sfx.good) Sfx.good();
      if (typeof ctx.correct === 'function') ctx.correct();
      at += 1;
      if (at >= pairs.length) celebrate();
      else {
        say.textContent = 'Верно! Следующее слово…';
        setTimeout(showLetters, 500);
      }
    } else {
      node.classList.add('bad');
      if (typeof answerBad === 'function') answerBad(ctx);
      setTimeout(() => node.classList.remove('bad'), 450);
    }
  };

  showLetters();
  return wrap;
};
