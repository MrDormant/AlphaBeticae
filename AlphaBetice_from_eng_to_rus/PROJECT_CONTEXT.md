# Контекст проекта ALFABETICA

Документ описывает каталог `AlphaBetice_from_eng_to_rus` по коду и файлам, которые в нём лежат. Рядом есть текст `О ПРОЕКТЕ.md` и краткая инструкция `README.md`. Если они расходятся с кодом, ниже указано, что делает код.

## Что это

Веб-приложение к пособию **ALFABETICA FROM ENGLISH TO RUSSIAN STARTER** (в `README.md` указаны Chumakova et al.). Английский интерфейс курса задан в `frontend/js/data.js`: `direction` равен `en-ru`. Ученик проходит стартовые уроки кириллицы, слушает записи, играет и может сохранить прогресс на сервере.

Отдельного описания ролей «учитель» и «родитель» в моделях нет. У таблицы `users` нет поля роли.

## Состав курса в данных

В `frontend/js/data.js` пять уроков:

| id | section | title |
| --- | --- | --- |
| 1 | Lesson 1 | Let's meet! The Russian vowels! |
| 2 | Lesson 2 | The Russian letter [en] Н [н] sounds like English Nn [n] |
| 3 | Lesson 3 | The Russian letter [te] Т [т] sounds like English Tt [t] |
| 4 | Lesson 4 | The Russian letter [ka] К [к] sounds like English Kk [k] |
| 5 | Lesson 5 | The Russian letter [es] Сс [s] sounds like English Ss [s] |

`README.md` пишет, что в PDF страница К тоже помечена как урок 3, а приложение держит порядок букв: урок 3 — Т, урок 4 — К, урок 5 — С. Кроссворд № 2 в приложение не входит, потому что в этом PDF страница пустая. Кроссворд № 1 урока 2 и поиск слов в данных есть.

`readings` — пустой массив. `final` — `null`. Маршруты `#/reading/...` и `#/final` в `frontend/js/app.js` есть, содержимого для них в `data.js` нет.

## Что умеет открытый интерфейс

Маршруты — хэш в адресе. Их разбирает `route()` в `frontend/js/app.js`.

- `#/` — главная. При `window.__REACT_HOME__` её рисует React (`frontend/src/Home.jsx`). Флаг выставляется в начале `frontend/js/data.js`.
- `#/auth` — вход и регистрация.
- `#/lesson/l1` … `#/lesson/l5` — плеер урока.
- `#/maze` — лабиринт лисы.
- `#/cubes` — кубики слогов: собрать слово, прочитать слог, печать кубика.
- `#/alphabet` — русский алфавит из строки в `data.js`.
- `#/profile` — кабинет: звёзды, список уроков, вкладки «Как ты учишься» и «Общая аналитика учебы».

Урок 1 открыт сразу. Следующий открывается, если у предыдущего в `Store.data.done` есть звёзды (`isUnlocked` в `app.js`). Поле `unlockAll` клиент для этого не читает. Сервер при сохранении всегда записывает `unlockAll: false` (`backend/app/progress_guard.py`). В `frontend/src/Header.jsx` переключателя всех уроков нет.

`О ПРОЕКТЕ.md` всё ещё говорит, что для преподавателя есть переключатель, который открывает весь курс. В текущем `Header.jsx` такого элемента нет.

Звук выключается кнопкой в шапке. Записи лежат в `frontend/assets/audio`. Если клипа нет, часть кнопок вызывает `speechSynthesis` (`frontend/js/ui.js`, функция `Speech`).

Гость занимается без аккаунта. Прогресс тогда пишется в `localStorage`. Регистрация и вход необязательны для уроков. Текст формы в `renderAuth` говорит, что вход нужен, чтобы хранить прогресс на сервере.

## Учётная запись

Регистрация: логин 3–32 символа по шаблону в `backend/app/schemas.py` (латиница, кириллица, цифры, точка, дефис, подчёркивание), пароль от 6 символов и не длиннее 72 байт. Логин приводится к нижнему регистру.

Вход тот же логин, но длина пароля на входе не проверяется. Это позволяет войти со старым коротким паролем, если такая запись уже есть в базе. Проверка есть в `backend/tests/test_api.py`.

Токен JWT HS256. Срок — `TOKEN_TTL_DAYS`, по умолчанию 1 день (`backend/app/config.py`). В токене есть `ver`. Выход увеличивает `users.token_version`, после этого старый токен не принимается.

Сервер не стартует, если `JWT_SECRET` пустой, короче 32 символов или совпадает с одной из строк в `PUBLISHED_JWT_SECRETS` (`backend/app/security.py`): `dev-secret-change-me`, `change-me-to-a-long-random-string`, `замените-на-длинную-случайную-строку`.

На `POST /api/register` и `POST /api/login` действует лимит: 8 попыток на логин и 80 на адрес клиента за 10 минут (`backend/app/ratelimit.py`). Записи лежат в таблице `auth_hits`.

## Кабинет и общая таблица

Для вошедшего ученика вкладка «Как ты учишься» запрашивает `GET /api/stats`. Числа считает `summarize()` в `backend/app/stats.py`. Гость видит звёзды на странице профиля и текст, что мотивация считается после входа. Отдельной копии формулы мотивации в `app.js` нет.

«Общая аналитика учебы» запрашивает `GET /api/analytics`. Ответ с `available: false` и пустым списком, пока строк в `profile_stats` меньше 5 (`MIN_COHORT_USERS` в `backend/app/cohort.py`). Поле `users` в ответе снимка не заполняется.

## Как запускается

Локально, как в `README.md`: из каталога `backend` виртуальное окружение, `pip install -r requirements.txt`, свой `JWT_SECRET`, uvicorn на порту 8001. Сервер отдаёт и API, и каталог `frontend`.

Тесты: `pip install -r requirements-dev.txt`, затем `pytest tests` из `backend`.

Docker: `docker-compose.yml`, образ `postgres:16-alpine` и приложение из `backend/Dockerfile` (Python 3.12). `JWT_SECRET` и `POSTGRES_PASSWORD` в compose обязательны, значений по умолчанию у них нет.

## Чего в этом каталоге нет

В дереве `AlphaBeticae` нет файлов `.github` с workflow. Отдельного согласованного плана развития в репозитории нет: незакрытые места перечислены в `ROADMAP.md` только там, где их видно в коде или в `README.md`.
