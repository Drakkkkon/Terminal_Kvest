# Терминал Квест

Редактор текстовых квестов для Android в стиле консоли Windows.

- Картинки мест и персонажей: из галереи или рисунок пальцем
- Квесты, сцены, выборы, предметы, концовки, проверка ошибок, прохождение
- Импорт: Twine (.html, .twee), Ink, URQ (.qst), QSP (.qsp без пароля, .qsps), ChoiceScript, текст, .zip; экспорт в .json и .twee
- Скачивание квестов внутри приложения: qsp.org, urq.plut.info, db.crem.xyz, forum.ifiction.ru, ifdb.org, ifarchive.org
- Темы, шрифты, размер и стиль; общий аккаунт Firebase

## Как собрать
Откройте папку в Android Studio и нажмите Run. Или из консоли: `gradle assembleDebug`.
Подписанная версия: задайте переменные `TK_KEYSTORE`, `TK_PASSWORD` и запустите `gradle assembleRelease`.
Ключ подписи в репозиторий не кладётся.

## Где что лежит
- `app/src/main/assets/www` — интерфейс (HTML, CSS, JavaScript) и шрифты
- `app/src/main/java` — оболочка Android
- `tests` — проверки: `cd tests && node importers.test.js`

## Версии
**1.4.0** (5 декабря 2026) — свои картинки в квестах: из галереи или нарисованные пальцем, в точечном стиле (чёрно-белом или зелёном), для мест и персонажей.

**1.3.0** (5 декабря 2026) — скрипты, инвентарь, оружие и враги (жизнь одна); импортированные QSP, URQ, Ink и Twine (.html) играются на родных движках.

**1.2.0** (5 декабря 2026) — обновление приложения через облако.

**1.1.0** (5 декабря 2026) — архивы zip, rar, 7z с несколькими играми; скачивание квестов внутри приложения; настройки по категориям; кнопки внизу; темы «Туман» и «Песок».

**1.0.0** (5 декабря 2026) — первая версия.

## Как выпустить обновление
1. Увеличить `versionCode` и `versionName`, собрать APK тем же ключом.
2. Положить APK в ветку `archives` репозитория `maymani`, папка `terminalkvest/`.
3. После этого обновить `updates/terminalkvest.json` в ветке `main` (`version`, `versionCode`, `url`, `sha256`, `notes`).

## Сторонние компоненты
Движок QSP (`@qsp/wasm-engine`, `@qsp/converters`) — `LICENSE-qsp.txt`; Ink (`inkjs`) — `LICENSE-ink.txt`.

7-Zip (сборка 7z-wasm), лицензии LGPL и unRAR — файлы `LICENSE-7zip.txt`, `LICENSE-unrar.txt`.
