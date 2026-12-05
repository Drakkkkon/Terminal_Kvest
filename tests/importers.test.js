// Запуск: node tests/importers.test.js
const assert = require('assert');
const dir = '../app/src/main/assets/www/';
require(dir + 'script.js'); require(dir + 'model.js'); require(dir + 'importers.js');
const run = (n, t) => Importers.run(n, new TextEncoder().encode(t));
const by = (q, name) => q.scenes.find(s => s.name === name);
function follow(q, from, i) { const s = by(q, from); return q.scenes.find(x => x.id === s.choices[i].to).name; }

let r = run('a.twee', ':: StoryTitle\nЛес\n\n:: StoryData\n{"start":"Опушка"}\n\n:: Опушка {"position":"1,1"}\nТы в лесу.\n[[Идти->Дом]]\n[[Ждать|Опушка]]\n\n:: Дом [tag]\nКонец.');
assert.equal(r.format, 'Twee'); assert.equal(r.quest.name, 'Лес'); assert.equal(r.quest.scenes.length, 2);
assert.equal(follow(r.quest, 'Опушка', 0), 'Дом'); assert.equal(by(r.quest, 'Дом').end, 'win');

r = run('b.html', '<tw-storydata name="Х" startnode="2"><tw-passagedata pid="1" name="B">end</tw-passagedata><tw-passagedata pid="2" name="A" tags="">hi [[go-&gt;B]]</tw-passagedata></tw-storydata>');
assert.equal(r.quest.start, by(r.quest, 'A').id); assert.equal(follow(r.quest, 'A', 0), 'B');

r = run('c.ink', '-> cave\n=== cave ===\nТемно.\n* [Войти] -> hall\n* Уйти\n  Ты ушёл.\n  -> END\n=== hall ===\nЗал.\n-> END');
assert.equal(r.quest.scenes.find(s => s.id === r.quest.start).name, 'cave');
assert.equal(follow(r.quest, 'cave', 0), 'hall'); assert.equal(follow(r.quest, 'cave', 1), 'Уйти');
assert.equal(follow(r.quest, 'Уйти', 0), 'Конец');

r = run('d.qst', ':start\npln Привет\ninv+ ключ\nbtn two, Дальше\nend\n:two\npln Пока\nend');
assert.equal(r.format, 'URQ'); assert.equal(by(r.quest, 'start').give, 'ключ'); assert.equal(follow(r.quest, 'start', 0), 'two');

r = run('e.qsps', "# начало\n*pl 'Ты тут'\nact 'Идти': gt 'конец'\nact 'Смотреть':\n  'Пусто'\nend\n--- начало ---\n# конец\n'Всё'\n--- конец ---");
assert.equal(r.format, 'QSP'); assert.equal(follow(r.quest, 'начало', 0), 'конец'); assert.equal(follow(r.quest, 'начало', 1), 'Смотреть');

r = run('f.txt', 'Старт.\n*choice\n  #Да\n    Ура.\n    *goto fin\n  #Нет\n    Жаль.\n    *finish\n*label fin\nФинал.\n*finish');
assert.equal(r.format, 'ChoiceScript'); assert.equal(follow(r.quest, 'Начало', 0), 'Да'); assert.equal(follow(r.quest, 'Да', 0), 'fin');

r = run('g.txt', 'Мой квест\n# Раз\nтекст\n> Дальше -> Два\n# Два\nфинал');
assert.equal(r.quest.name, 'Мой квест'); assert.equal(follow(r.quest, 'Раз', 0), 'Два');

r = run('h.json', JSON.stringify(Model.sample())); assert.equal(r.quest.scenes.length, 6);
assert.deepStrictEqual(Model.check(Model.sample()), []);

// Windows-1251
r = Importers.run('w.qst', Uint8Array.from([0x3a,0x61,0x0a,0x70,0x6c,0x6e,0x20,0xcf,0xf0,0xe8]));
assert.equal(r.quest.scenes[0].text, 'При');
// нечитаемую для редактора игру всё равно можно запустить родным движком
r = Importers.run('x.qsp', new Uint8Array(Buffer.from('12\r\nстарый формат', 'utf16le'))); assert.equal(r.quest.original, 'qsp'); assert(r.original.bytes.length);
assert.throws(() => run('x.qsp', 'x'));
// скомпилированный .qsp
const enc = s => Array.from(s, c => String.fromCharCode(c.charCodeAt(0) === 5 ? 0xFFFB : (c.charCodeAt(0) - 5) & 0xFFFF)).join('');
const qsp = pass => new Uint8Array(Buffer.from(['QSPGAME', '5.8', enc(pass), enc('2'), enc('a'), enc('Раз'), enc(''), enc('1'), enc(''), enc('Идти'), enc("gt 'b'"), enc('b'), enc('Два'), enc(''), enc('0'), ''].join('\r\n'), 'utf16le'));
r = Importers.run('q.qsp', qsp('No')); assert.equal(r.quest.scenes.length, 2); assert.equal(follow(r.quest, 'a', 0), 'b');
r = Importers.run('q.qsp', qsp('secret')); assert.equal(r.quest.scenes.length, 1); assert.equal(r.quest.original, 'qsp');
// скрипты
const st = Script.state();
let o = Script.run('золото = 5\nзолото + 10\nдать меч, щит\nзабрать щит\nесли есть меч и золото >= 15: сказать Богач: {золото}; перейти 3\nпобеда', st);
assert.deepStrictEqual([o.goto, o.end, o.say, st.items, st.vars['золото']], [3, '', ['Богач: 15'], ['меч'], 15]);
assert(Script.test('нет щит или золото < 1', st)); assert(!Script.test('есть щит', st));
assert.equal(Script.problems('прыгнуть\nперейти 9', 3).length, 2);
assert.equal(Script.renumber('перейти 3\nперейти 2', 2), 'перейти 2\nперейти 0');
assert.deepStrictEqual(Model.check(Model.demo()), []);
assert.equal(Model.normalize(Model.demo()).scenes[1].enemy, 'гоблин');
// архивы: из каждого достаются все игры
const fs = require('fs'), cp = require('child_process');
global.SevenZipFactory = require(dir + '7zz.umd.js');
(async () => {
  cp.execSync('rm -rf /tmp/tkz && mkdir -p /tmp/tkz/sub && cd /tmp/tkz && printf "# A\\ntext\\n> go -> B\\n# B\\nend\\n" > readme.txt && printf ":: Start\\n[[a->B]]\\n:: B\\nend\\n" > one.twee && printf ":start\\npln hi\\nend\\n" > sub/two.qst && zip -qr g.zip one.twee sub readme.txt && zip -qr outer.zip g.zip');
  const read = f => new Uint8Array(fs.readFileSync('/tmp/tkz/' + f));
  let z = await Importers.open('g.zip', read('g.zip')); assert.deepStrictEqual(z.games.map(g => g.format).sort(), ['Twee', 'URQ']);
  z = await Importers.open('outer.zip', read('outer.zip')); assert.equal(z.games.length, 2);
  const seven = await SevenZipFactory({ print() {}, printErr() {} });
  seven.FS.writeFile('/a.twee', fs.readFileSync('/tmp/tkz/one.twee')); seven.FS.writeFile('/б.qst', fs.readFileSync('/tmp/tkz/sub/two.qst'));
  seven.callMain(['a', '/g.7z', '/a.twee', '/б.qst']);
  z = await Importers.open('g.7z', seven.FS.readFile('/g.7z')); assert.equal(z.games.length, 2);
  console.log('OK: zip, вложенный zip, 7z');
})().catch(e => { console.error(e); process.exit(1); });
