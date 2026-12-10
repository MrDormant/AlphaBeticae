# Архитектура ALFABETICA

Описание текущего каталога `AlphaBetice_from_eng_to_rus`. Имена файлов и маршрутов взяты из кода.

## Процесс

Один процесс uvicorn загружает `app.main:app`.

При старте `lifespan` в `backend/app/main.py`:

1. `assert_jwt_secret(JWT_SECRET)`.
2. `init_db()` — `create_all` и, если в уже существующей таблице `users` нет колонки `token_version`, один `ALTER TABLE`.
3. Фоновая задача `cohort_loop()` из `backend/app/cohort.py`. Она спит 15 минут (`CHECK_SECONDS`) и вызывает `maybe_snapshot`.

Дальше те же маршруты обслуживают JSON API с префиксом `/api` и, если каталог существует, статику фронтенда. Каталог по умолчанию — `frontend` на два уровня выше `backend/app/config.py`. Переменная `FRONTEND_DIR` его подменяет. В Docker это `/app/frontend`.

`GET /api/health` выполняет `SELECT 1` и возвращает `{"ok": true}`.

Документация OpenAPI включается только при `ALFABETICA_DOCS=1`: тогда есть `/api/docs` и `/api/openapi.json`. Иначе этих маршрутов нет. `redoc_url` всегда `None`.

На каждый ответ middleware ставит `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options` и `Content-Security-Policy`. В CSP скрипты только со своего источника. Стили разрешают `'unsafe-inline'` и `https://fonts.googleapis.com`, шрифты — `https://fonts.gstatic.com`. Страница `frontend/index.html` подключает Nunito с Google Fonts.

## API

Ошибки HTTP, у которых есть код, клиент получает как `{"error": "...", "code": "..."}`. Тексты кодов лежат в `backend/app/errors.py`. Клиент `frontend/js/api.js` по коду выбирает русскую или английскую фразу. Для этого курса `BOOK.direction === 'en-ru'`, поэтому берётся английская.

| Метод и путь | Кто вызывает | Что делает |
| --- | --- | --- |
| POST /api/register | гость | Создаёт `users` и пустой `progress`. Ответ 201: `token`, `user`. |
| POST /api/login | гость | Проверяет пароль bcrypt. Ответ 200: `token`, `user`. |
| POST /api/logout | вошедший | Увеличивает `token_version`. |
| GET /api/me | вошедший | Логин и `created_at`. |
| GET /api/progress | вошедший | JSON прогресса. |
| PUT /api/progress | вошедший | Обрезает JSON, пишет `progress` и `profile_stats`, при условиях пишет `cohort_snapshots`. |
| GET /api/stats | вошедший | Результат `summarize()` по сохранённому JSON. |
| GET /api/analytics | вошедший | Снимки средних или `available: false`. |
| GET /api/health | кто угодно | Проверка базы. |

Пароль сравнивается и для неизвестного логина, через запасной хеш в `backend/app/security.py`.

Токен кладётся в `localStorage` под ключом `alfabetica-enru-token` и уходит заголовком `Authorization: Bearer`.

## Фронтенд

`frontend/index.html` подключает классические скрипты по порядку, затем модуль `js/shell.js`.

Классические скрипты:

- `js/data.js` — курс и флаг `__REACT_HOME__`.
- `js/ui.js` — DOM-хелпер `h`, `Store`, упражнения `Ex`, речь.
- `js/vowel-audio.js` — `ClipAudio` и `VowelAudio`.
- `js/heroes.js` — герои А и О, печать `Printer`.
- `js/api.js` — `Api` и `Auth`.
- `js/mascots.js`, `js/fox.js`, `js/poem.js`, `js/poems.js`, `js/maze.js`.
- `js/app.js` — маршруты, плеер, кабинет. Наружу отдаётся `window.Alfa`.

`js/shell.js` — сборка Vite из `frontend/src` (`frontend/vite.config.js`: библиотека в формате ES, файл `shell.js`, `emptyOutDir: false`). Исходники оболочки:

- `src/main.jsx` ждёт `window.Alfa.booted` и монтирует React в `#root`.
- `src/App.jsx` по хэшу показывает `Home` или `LegacyStage`.
- `src/Header.jsx` — шапка: логотип, баннер гласных, имя или ссылка на вход, звёзды, звук.
- `src/Home.jsx` — главная.
- `src/LegacyStage.jsx` вызывает `Alfa.attach` и `Alfa.route()` для всех страниц, кроме пустого хэша.

Пока флаг `__REACT_HOME__` истинен, главную рисует React. Уроки, лабиринт, кубики, алфавит, вход и профиль рисует `app.js` внутрь `#legacy-stage`. Функция `renderHome` в `app.js` остаётся веткой на случай, если флаг выключен.

Сборка оболочки: в каталоге `frontend` команда `npm run build` (`package.json`, React 19, Vite 7). Пока `src` не собран заново, сайт продолжает отдавать уже лежащий `js/shell.js`.

Версии в query-строке (`app.js?v=33` и соседние) прописаны вручную в `index.html`.

## Прогресс

`Store` в `frontend/js/ui.js` хранит объект в `localStorage`:

- без входа: ключ `alfabetica-enru-progress-v1`;
- после входа: `alfabetica-enru-user-` плюс логин.

Поля, которые сервер согласен сохранить (`sanitize_progress`): `done` (только `l1`–`l5`, звёзды 1–3), `dates` для этих уроков, `name` до 32 символов, `unlockAll` всегда `false`, `sound`, `cubeScore` 0–2000, `metrics.sessions` не больше 50 записей. У сессии обрезаются длительность, число верных и ошибок, средняя реакция и среднее время ответа.

Клиент после `PUT` подставляет ответ сервера в `Store` и не шлёт его повторно из этого же обработчика. При входе локальные звёзды и сессии сливаются с серверными: берётся большее число звёзд (`applyServer`).

`LessonTracker` в `app.js` пишет сессию в `Store.recordSession`: id урока, время, длительность, средние миллисекунды, число верных и ошибок, флаг завершения.

Отдельного API «один ответ ученика» нет. Сервер не видит задания по отдельности. Он хранит уже собранный JSON и пересчитывает из него `profile_stats`.

## Мотивация

`summarize()` в `backend/app/stats.py`, константа `LESSONS_TOTAL = 5`:

- старт 35;
- плюс 30, умноженные на долю пройденных уроков;
- плюс 20, умноженные на долю верных ответов среди верных и ошибок, если ответы были;
- плюс 10, если есть хотя бы одна завершённая сессия;
- минус 12, если незавершённых сессий больше, чем завершённых;
- итог ограничивается 0–100.

Длительность сессии в балл не входит. Подписи мотивации, реакции и скорости — английские строки в том же файле. Реакция и скорость в балл не добавляются, они только подписываются.

## Срез класса

`remember_profile` переписывает строку `profile_stats` при каждом `PUT /api/progress`.

`maybe_snapshot` сначала дописывает `profile_stats` тем, у кого есть `progress`, но ещё нет статистики. Если таких строк меньше 5, снимок не создаётся. Иначе новый `cohort_snapshots` пишется, когда прошлого снимка нет, он старше 5 часов, или в прошлом снимке `users` меньше 5. Тот же вызов делает фоновый цикл.

`GET /api/analytics` отдаёт снимки только если строк `profile_stats` не меньше 5, и только снимки с `users >= 5`. В JSON для браузера число учеников не кладётся (`_public_snapshot`).

## Звук

`ClipAudio` в `frontend/js/vowel-audio.js` останавливает текущий клип, `speechSynthesis`, лису, стих и лабиринт перед новым воспроизведением. `VowelAudio` режет `assets/audio/vowel-chant.wav` на шесть букв A O E Y I U. Отдельный путь `assets/audio/vowels/y.wav` указан в `VOWEL_AUDIO` внутри `data.js`.

В `SYL_AUDIO` нет ключей `KE`, `KY`, `SY`. Комментарий в `data.js` говорит, что записи этих слогов нет и срабатывает речь.

## Печать

`Printer` в `frontend/js/heroes.js` открывает новое окно через `document.write`. Заголовок и символы прописей проходят через `escHtml`.

## Макет, не подключённый к странице

`design/forest-path.html` лежит в каталоге. `index.html` и скрипты на него не ссылаются.

## Зависимости сервера

`backend/requirements.txt`: fastapi, uvicorn, sqlalchemy, psycopg, pyjwt, bcrypt. Версии заданы нижней границей, без закреплённого lock-файла. Тестовые пакеты — в `backend/requirements-dev.txt` (pytest, httpx).
