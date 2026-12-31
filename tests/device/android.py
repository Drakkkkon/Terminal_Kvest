"""Настоящий APK на эмуляторе: обновление поверх 1.5.1, игра касаниями, клавиатура, фон, убийство процесса, поворот."""
import json, os, re, subprocess, sys, time
import xml.etree.ElementTree as ET

name, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
PKG = 'kz.drakkkkon.terminalkvest'
results = []


def adb(*a, binary=False, t=60):
    r = subprocess.run(['adb', *a], capture_output=True, timeout=t)
    return r.stdout if binary else r.stdout.decode('utf8', 'replace')


def sh(c, **k):
    return adb('shell', c, **k)


def shot(n):
    open(f'{out}/{n}.png', 'wb').write(adb('exec-out', 'screencap', '-p', binary=True))


def nodes():
    for _ in range(4):
        sh('uiautomator dump /sdcard/w.xml')
        x = adb('exec-out', 'cat', '/sdcard/w.xml')
        try:
            res = []
            for n in ET.fromstring(x[x.index('<?xml'):].encode()).iter('node'):
                b = list(map(int, re.findall(r'-?\d+', n.get('bounds'))))
                res.append(((n.get('text') or n.get('content-desc') or '').strip(), b, n.get('class')))
            return res
        except Exception:
            time.sleep(1)
    return []


def screen():
    return ' | '.join(t for t, _, _ in nodes() if t)


def tap(text, tries=12):
    for _ in range(tries):
        hit = [(t, b) for t, b, c in nodes() if text.lower() in t.lower() and b[2] > b[0] and b[3] > b[1]]
        exact = [h for h in hit if h[0].lower() == text.lower()] or hit
        if exact:
            b = min(exact, key=lambda h: (h[1][2] - h[1][0]) * (h[1][3] - h[1][1]))[1]
            sh(f'input tap {(b[0] + b[2]) // 2} {(b[1] + b[3]) // 2}')
            time.sleep(.7)
            return
        time.sleep(1)
    raise AssertionError(f'нет «{text}» на экране: {screen()[:500]}')


def wait(text, s=40):
    end = time.time() + s
    while time.time() < end:
        x = screen()
        if text.lower() in x.lower():
            return x
        time.sleep(1)
    raise AssertionError(f'не дождались «{text}»: {screen()[:500]}')


def step(title):
    def deco(f):
        t = time.time()
        try:
            note = f()
            results.append(dict(name=title, status='PASS', ms=int((time.time() - t) * 1000), note=note or ''))
            print('PASS', title, note or '', flush=True)
        except Exception as e:
            shot('fail-%02d' % len(results))
            log = adb('logcat', '-d', '-v', 'time', '-t', '4000')
            keep = [l for l in log.splitlines() if re.search(r'ActivityTaskManager|ActivityManager|AndroidRuntime|WindowManager|lowmemorykiller|chromium|' + re.escape(PKG), l)]
            open(f'{out}/fail-%02d.log' % len(results), 'w').write('\n'.join(keep[-400:]))
            ev = [l for l in adb('logcat', '-d', '-v', 'time', '-b', 'events').splitlines() if re.search(r'am_|wm_|killinfo', l) and (PKG in l or 'webview' in l or 'launcher' in l.lower())]
            open(f'{out}/fail-%02d-events.log' % len(results), 'w').write('\n'.join(ev[-150:]))
            results.append(dict(name=title, status='FAIL', note=str(e)[:600]))
            print('FAIL', title, e, flush=True)
        json.dump(results, open(f'{out}/results.json', 'w'), ensure_ascii=False, indent=1)
    return deco


def start():
    return sh(f'am start -W -n {PKG}/.MainActivity')


def keyboard():
    return 'mInputShown=true' in sh('dumpsys input_method')


# на свежем эмуляторе сервисы Google перезапускаются и закрывают приложения, которые брали у них шрифты
time.sleep(90)
sh('wm dismiss-keyguard')
sh('settings put secure show_ime_with_hard_keyboard 1')
print('Android', sh('getprop ro.build.version.release').strip(), sh('wm size').strip(), re.findall(r'versionName=\S+', sh('dumpsys package com.google.android.webview'))[:1], flush=True)


@step('1.5.1 ставится, в ней создан квест')
def _():
    adb('install', '-r', 'old.apk', t=180)
    start(); wait('НАСТРОЙКИ', 120); time.sleep(3)
    for _ in range(4):
        tap('+ КВЕСТ'); time.sleep(1.5)
        if 'Отмена' in screen():
            break
    sh('input text UPGRADE'); time.sleep(1.5)
    if keyboard():
        sh('input keyevent 66')
    else:
        tap('ОК')
    wait('UPGRADE'); time.sleep(2)
    sh('input keyevent 3'); time.sleep(1); sh(f'am force-stop {PKG}')


@step('Обновление поверх 1.5.1, квест на месте')
def _():
    r = adb('install', '-r', 'new.apk', t=180)
    assert 'Success' in r, r
    start(); wait('Начать кампанию', 120); time.sleep(2); shot('01-menu'); tap('Мастерская'); x = wait('Новый квест'); shot('02-workshop'); tap('Назад'); assert 'UPGRADE' in x, x[:300]


@step('Кампания касаниями')
def _():
    tap('Начать кампанию'); wait('Идти к станции'); time.sleep(4); shot('03-game')
    tap('Идти к станции'); wait('Войти в тамбур'); tap('Войти в тамбур'); wait('Идти в коридор')
    tap('Идти в коридор'); wait('Подойти к люку'); time.sleep(3); shot('04-corridor'); tap('Подойти к люку'); wait('Вернуться в коридор')


@step('Экранная клавиатура и тайный код')
def _():
    # строка команд стоит сразу над первой клавишей; старый WebView не всегда отдаёт её дереву доступности
    ns = nodes(); box = [b for t, b, c in ns if c.endswith('EditText')]
    if box:
        x, y = (box[0][0] + box[0][2]) // 2, (box[0][1] + box[0][3]) // 2
    else:
        key = [b for t, b, c in ns if t.endswith('Вернуться в коридор')][0]; dpi = int(re.findall(r'(\d+)', sh('wm density'))[-1]) / 160
        x, y = (key[0] + key[2]) // 2, int(key[1] - 45 * dpi)
    sh(f'input tap {x} {y}'); time.sleep(2.5); shot('05-keyboard')
    shown = keyboard()
    sh('input text 0441'); sh('input keyevent 66'); time.sleep(1.5); shot('06-warning'); assert 'Спуститься' not in screen()
    # пока открыта клавиатура, клавиши игры спрятаны: сначала убираем её
    sh('input text 0440'); sh('input keyevent 66'); time.sleep(1.5); shot('06-code')
    if keyboard():
        sh('input keyevent 4')
    wait('Спуститься')
    return 'клавиатура ' + ('показана' if shown else 'не показана')


@step('Кнопка «Назад»: клавиатура, карта, меню')
def _():
    if keyboard():
        sh('input keyevent 4'); time.sleep(1)
    tap('Карта'); time.sleep(1); shot('07-map'); sh('input keyevent 4'); time.sleep(1)
    assert 'Спуститься' in screen(), screen()[:300]
    sh('input keyevent 4'); wait('Продолжить'); shot('08-menu-continue'); tap('Продолжить'); wait('Спуститься')


@step('Фон, блокировка экрана и возврат')
def _():
    sh('input keyevent 3'); time.sleep(3); start(); wait('Спуститься')
    sh('input keyevent 26'); time.sleep(2); sh('input keyevent 224'); sh('wm dismiss-keyguard'); time.sleep(2); wait('Спуститься')


@step('Система убила процесс в фоне')
def _():
    sh('input keyevent 3'); time.sleep(1); sh(f'am kill {PKG}'); time.sleep(1)
    dead = not sh(f'pidof {PKG}').strip()
    start(); time.sleep(4)
    if 'Спуститься' not in screen():
        tap('Продолжить')
    wait('Спуститься')
    return 'процесс ' + ('был убит' if dead else 'система не убила')


@step('Принудительная остановка посреди игры')
def _():
    sh(f'am force-stop {PKG}'); start(); wait('Продолжить', 90); tap('Продолжить'); wait('Спуститься')


@step('Поворот экрана')
def _():
    sh('settings put system accelerometer_rotation 0')
    was = int((re.findall(r'\d', sh('settings get system user_rotation')) or ['0'])[0])
    sh(f'settings put system user_rotation {(was + 1) % 2}'); time.sleep(3)
    x = screen(); shot('09-rotated')
    sh(f'settings put system user_rotation {was}'); time.sleep(3)
    assert 'Спуститься' in x, x[:300]
    assert 'Спуститься' in screen()


@step('Настройки')
def _():
    tap('Меню'); tap('Настройки'); tap('Оформление'); time.sleep(1); shot('10-settings'); tap('Назад')


@step('Рост памяти за 40 переходов')
def _():
    def pss():
        return int((re.findall(r'TOTAL(?: PSS:)?\s+(\d+)', sh(f'dumpsys meminfo {PKG}')) or ['0'])[0]) // 1024
    tap('Продолжить'); wait('Спуститься'); a = pss()
    for i in range(40):
        tap('Вернуться в коридор' if i % 2 == 0 else 'Подойти к люку')
    return f'{a} → {pss()} МБ (без процесса отрисовки)'


@step('Холодный запуск, 10 раз')
def _():
    t = []
    for _ in range(10):
        sh(f'am force-stop {PKG}'); time.sleep(.6); t.append(int(re.findall(r'TotalTime: (\d+)', start())[0]))
    return f'медиана {sorted(t)[5]} мс до окна (эмулятор)'


@step('Нет падений и зависаний')
def _():
    bad = [l for l in adb('logcat', '-d', '-b', 'crash').splitlines() if PKG in l]
    assert not bad, '\n'.join(bad[:5])
    assert 'ANR in ' + PKG not in adb('logcat', '-d')


bad = [r for r in results if r['status'] != 'PASS']
print(f'Итог {name}: {len(results) - len(bad)} из {len(results)}')
sys.exit(1 if bad else 0)
