# База данных ALFABETICA

Схема объявлена классами SQLAlchemy в `backend/app/models.py`. Отдельных файлов миграций в каталоге нет.

## Подключение

`DATABASE_URL` читается в `backend/app/config.py`. Если переменной нет, используется `sqlite:///./alfabetica.db` относительно текущего каталога процесса.

Для строки, которая начинается с `sqlite`, в движок передаётся `check_same_thread: false`. Для остальных адресов этот аргумент не задаётся. `pool_pre_ping` включён.

Docker Compose подставляет адрес PostgreSQL:

`postgresql+psycopg://alfabetica:<пароль>@db:5432/alfabetica`

Образ базы в `docker-compose.yml` — `postgres:16-alpine`, база и пользователь `alfabetica`, данные в томе `db-data`. Порт Postgres наружу не опубликован. Пароль берётся только из `POSTGRES_PASSWORD`.

JSON-колонки объявлены как `JSON` с вариантом `JSONB` для PostgreSQL.

## Как появляются таблицы

`init_db()` вызывает `Base.metadata.create_all`. Это создаёт отсутствующие таблицы и не добавляет новые колонки в уже существующие, кроме одного случая: если таблица `users` есть, а колонки `token_version` нет, выполняется

`ALTER TABLE users ADD COLUMN token_version INTEGER NOT NULL DEFAULT 0`.

При ошибке соединения старт повторяется до 15 раз с паузой 2 секунды.

Комментарий в `schemas.py` говорит, что SQLite не хранит часовой пояс и что наивные значения `DateTime` при отдаче наружу помечаются как UTC (`as_utc`).

## Таблицы

### users

| Колонка | Смысл в модели |
| --- | --- |
| id | Целый первичный ключ. |
| login | Строка до 32 символов, уникальная, с индексом. В приложение попадает уже в нижнем регистре. |
| password_hash | Строка до 128 символов, хеш bcrypt. |
| token_version | Целое, по умолчанию 0. Растёт на 1 при `POST /api/logout`. |
| created_at | Время создания, `server_default=now()`. |

Связь один-к-одному с `progress`. При удалении пользователя прогресс удаляется каскадом (`ondelete="CASCADE"` на внешнем ключе и `delete-orphan` на связи).

### progress

| Колонка | Смысл в модели |
| --- | --- |
| user_id | Первичный ключ и внешний ключ на `users.id`. |
| data | JSON. Форма после `sanitize_progress` описана ниже. |
| updated_at | Время обновления, с `onupdate`. |

При регистрации создаётся строка с пустым объектом.

После сохранения объект содержит только:

- `done` — карта `l1`…`l5` в звёзды 1, 2 или 3. Ноль и чужие id отбрасываются.
- `dates` — строки дат не длиннее 40 символов и только для уроков, которые остались в `done`.
- `name` — строка до 32 символов или пустая строка.
- `unlockAll` — всегда `false`.
- `sound` — `false` только если во входном JSON было именно `false`, иначе `true`.
- `cubeScore` — целое от 0 до 2000.
- `metrics.sessions` — не больше 50 объектов с полями `id`, `at`, `completed`, `durationMs` (до 7 200 000 мс), `corrects` и `mistakes` (до 80), необязательно `avgReactionMs` (150–120 000) и `avgAnswerMs` (150–180 000).

Размер JSON после очистки не больше `MAX_PROGRESS_BYTES` (200 000). Иначе `PUT` отвечает 413 и кодом `payload_too_large`.

### profile_stats

Одна строка на пользователя. Первичный ключ `user_id`, внешний ключ на `users.id` с `ON DELETE CASCADE`.

| Колонка | Откуда берётся |
| --- | --- |
| reaction_ms | Среднее `avgReactionMs` по сессиям, округлённое, либо NULL. |
| answer_ms | Среднее `avgAnswerMs`, либо NULL. |
| accuracy | Доля верных среди верных и ошибок, три знака, либо NULL. |
| motivation_score | Целое 0–100 по формуле в `stats.py`. |
| lessons_done | Число уроков с ненулевыми звёздами, не больше 5. |
| stars | Сумма звёзд, не больше 15. |
| sessions | Число сессий в JSON. |
| cube_score | `cubeScore` из JSON. |
| updated_at | Время перезаписи. |

Строка перезаписывается в `remember_profile` при каждом успешном `PUT /api/progress`. Отдельного ручного редактора этих цифр нет.

### auth_hits

| Колонка | Смысл |
| --- | --- |
| id | Целый первичный ключ. |
| bucket | Строка до 80 символов, индекс. Значения вида `ip:<адрес>` и `login:<логин>`. |
| at | Число с плавающей точкой, `time.time()` в секундах, индекс. |

При каждой попытке регистрации или входа удаляются строки старше 600 секунд. Если за окно уже 8 строк этого логина или 80 строк этого адреса, запрос отвечает 429 и кодом `rate_limited`. Иначе добавляются две строки: на адрес и на логин.

Адрес берётся из `request.client.host`. В `backend/Dockerfile` uvicorn запущен с `--proxy-headers` и `--forwarded-allow-ips 127.0.0.1`.

### cohort_snapshots

| Колонка | Смысл |
| --- | --- |
| id | Целый первичный ключ. |
| taken_at | Время снимка, индекс. |
| users | Число строк `profile_stats` в момент снимка. В ответ `GET /api/analytics` это число не копируется. |
| avg_reaction_ms | Среднее ненулевых `reaction_ms`. |
| avg_answer_ms | Среднее ненулевых `answer_ms`. |
| avg_accuracy | Среднее ненулевых `accuracy`. |
| avg_motivation | Среднее `motivation_score`, включая нули. |
| avg_lessons_done | Среднее `lessons_done`. |
| avg_stars | Среднее `stars`. |
| avg_sessions | Среднее `sessions`. |
| avg_cube_score | Среднее `cube_score`. |

Новая строка не создаётся, пока строк `profile_stats` меньше 5. При пяти и больше новая строка появляется, если последнего снимка нет, ему больше 5 часов, или у последнего снимка `users` меньше 5.

`GET /api/analytics` дополнительно сам проверяет число строк `profile_stats` и отдаёт только снимки с `users >= 5`, не больше 24 последних (`list_snapshots`).

## Чего в схеме нет

Нет таблицы классов, ролей, сброса пароля, отдельных ответов на задания и журнала миграций. Удаления аккаунта в `backend/app/routers/auth.py` нет.
