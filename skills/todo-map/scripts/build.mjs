#!/usr/bin/env node
// Todo 맵 데이터(JSON)를 검사하고 HTML 한 장으로 만든다. 외부 패키지와 네트워크가 필요 없다.
// 사용법: node build.mjs <map.json> [-o map.html] [--png map.png]
import { readFileSync, writeFileSync, existsSync, mkdtempSync, rmSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { tmpdir } from 'node:os';

const args = process.argv.slice(2);
const option = (name) => {
  const i = args.indexOf(name);
  if (i < 0) return undefined;
  const [, value] = args.splice(i, 2);
  if (!value) fail([`${name} 뒤에 경로가 필요하다`]);
  return resolve(value);
};
function fail(errors) {
  console.error(errors.map((e) => `오류: ${e}`).join('\n'));
  process.exit(1);
}

const outArg = option('-o');
const png = option('--png');
if (args.length !== 1) fail(['사용법: node build.mjs <map.json> [-o map.html] [--png map.png]']);
const input = resolve(args[0]);
const out = outArg ?? input.replace(/\.json$/, '') + '.html';
if (out === input) fail(['입력 파일과 출력 파일이 같다']);

let map;
try {
  map = JSON.parse(readFileSync(input, 'utf8'));
} catch (e) {
  fail([`${input}을 읽을 수 없다: ${e.message}`]);
}
const errors = validate(map);
if (errors.length) fail(errors);

const template = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'template.html'), 'utf8');
// 제목에 태그가 들어 있어도 스크립트가 깨지지 않게 <를 이스케이프한다
const data = JSON.stringify(map, null, 2).replaceAll('<', '\\u003c');
const html = template.replace(/(<script type="application\/json" id="data">\n)[\s\S]*?(\n<\/script>)/, (_, a, b) => a + data + b);
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, html);
console.log(`HTML: ${out}`);
if (png) capture();

function validate(m) {
  const e = [];
  const text = (v) => typeof v === 'string' && v.trim() !== '';
  const list = (v) => Array.isArray(v) && v.length > 0 && v.every(text);
  const date = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v ?? '') && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().startsWith(v);
  const unknown = (o, keys, at) => Object.keys(o).filter((k) => !keys.includes(k)).forEach((k) => e.push(`${at}: 모르는 항목 "${k}"`));
  if (m === null || typeof m !== 'object' || Array.isArray(m)) return ['최상위는 객체여야 한다'];
  unknown(m, ['id', 'title', 'from', 'fields', 'groups'], '맵');
  if (!/^[a-z0-9][a-z0-9-]*$/.test(m.id ?? '')) e.push('id: 영문 소문자, 숫자, -만 쓴다');
  if (!text(m.title)) e.push('title이 필요하다');
  if (!date(m.from)) e.push('from: YYYY-MM-DD 날짜가 필요하다');
  if (!list(m.fields) || m.fields.length > 6) e.push('fields: 분야 이름이 1~6개 필요하다');
  if (!Array.isArray(m.groups) || !m.groups.length) return [...e, 'groups가 비어 있다'];
  const todos = new Map();
  for (const [i, g] of m.groups.entries()) {
    if (!g || !text(g.name)) e.push(`groups[${i}]: name이 필요하다`);
    if (!Array.isArray(g?.todos) || !g.todos.length) { e.push(`groups[${i}]: todos가 비어 있다`); continue; }
    unknown(g, ['name', 'todos'], `groups[${i}]`);
    for (const t of g.todos) {
      const at = `Todo "${t?.id ?? t?.title}"`;
      if (!text(t?.id)) { e.push(`${at}: id가 필요하다`); continue; }
      if (todos.has(t.id)) e.push(`${at}: id가 겹친다`);
      todos.set(t.id, t);
      unknown(t, ['id', 'title', 'field', 'by', 'start', 'end', 'drawFrom', 'after', 'note', 'done'], at);
      if (!text(t.title)) e.push(`${at}: title이 필요하다`);
      if (!list(t.by)) e.push(`${at}: by(작업자)가 필요하다`);
      if (!list(t.field)) e.push(`${at}: field(분야)가 필요하다`);
      else t.field.filter((f) => !m.fields?.includes(f)).forEach((f) => e.push(`${at}: 분야 "${f}"를 fields에서 찾을 수 없다`));
      if (!date(t.end)) e.push(`${at}: end는 YYYY-MM-DD 날짜여야 한다`);
      for (const k of ['start', 'drawFrom']) if (t[k] !== undefined && (!date(t[k]) || t[k] > t.end)) e.push(`${at}: ${k}는 end보다 늦지 않은 날짜여야 한다`);
      if (t.start === undefined && t.end < m.from) e.push(`${at}: end가 맵 시작일(from)보다 빠르다`);
      if (t.after !== undefined && !Array.isArray(t.after)) e.push(`${at}: after는 id 배열이어야 한다`);
      if (t.note !== undefined && !text(t.note)) e.push(`${at}: note는 비어 있지 않은 글이어야 한다`);
      if (t.done !== undefined && typeof t.done !== 'boolean') e.push(`${at}: done은 true 또는 false다`);
    }
  }
  if (e.length) return e;
  for (const t of todos.values()) for (const id of t.after ?? []) {
    if (!todos.has(id)) e.push(`Todo "${t.id}": after에 적은 "${id}"를 찾을 수 없다`);
    else if (todos.get(id).end > t.end) e.push(`Todo "${t.id}": 먼저 끝나야 하는 "${id}"의 마감이 더 늦다`);
  }
  // 순환 연결 검사
  const state = new Map();
  const visit = (id, path) => {
    if (state.get(id) === 2 || !todos.has(id)) return;
    if (state.get(id) === 1) { e.push(`연결이 돌고 돈다: ${[...path, id].join(' -> ')}`); return; }
    state.set(id, 1);
    (todos.get(id).after ?? []).forEach((p) => visit(p, [...path, id]));
    state.set(id, 2);
  };
  todos.forEach((_, id) => visit(id, []));
  return e;
}

// 크롬으로 열어 넘친 글자와 겹친 카드를 세고 전체 화면을 저장한다
function capture() {
  const chrome = [
    process.env.CHROME_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  ].find((p) => p && existsSync(p));
  if (!chrome) { console.error('건너뜀: 크롬을 찾지 못해 화면을 확인하지 못했다. HTML은 정상으로 만들어졌다.'); return; }
  const dir = mkdtempSync(join(tmpdir(), 'todo-map-'));
  try {
    const probe = `<script>document.fonts.ready.then(()=>setTimeout(()=>{
const T=[...document.querySelectorAll('.todo')].map(e=>[e,e.getBoundingClientRect()]);let over=0,hit=0;
T.forEach(([e,R],i)=>{e.querySelectorAll('.t,.when,.note,.check,.by span').forEach(c=>{const q=c.getBoundingClientRect();if(q.right>R.right+1||q.bottom>R.bottom+1)over++});
T.slice(i+1).forEach(([,b])=>{if(R.left<b.right&&b.left<R.right&&R.top<b.bottom&&b.top<R.bottom)hit++})});
const P=document.querySelector('.panel');
document.documentElement.dataset.probe=[T.length,document.querySelectorAll('.wire').length,over,hit,Math.ceil(document.querySelector('main').getBoundingClientRect().height),P.scrollWidth>P.clientWidth+1?1:0].join()},50))</script></body>`;
    const page = join(dir, 'probe.html');
    writeFileSync(page, html.replace('</body>', () => probe));
    const run = (...extra) => execFileSync(chrome, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', `--user-data-dir=${join(dir, 'profile')}`, ...extra], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 60000, maxBuffer: 1 << 26 });
    const dom = run('--window-size=1440,1000', '--virtual-time-budget=3000', '--dump-dom', pathToFileURL(page).href);
    const found = dom.match(/data-probe="([\d,]+)"/);
    if (!found) throw new Error('화면이 그려지지 않았다');
    const [cards, wires, over, hit, height, scroll] = found[1].split(',').map(Number);
    mkdirSync(dirname(png), { recursive: true });
    run(`--window-size=1440,${Math.min(height + 20, 8000)}`, '--force-device-scale-factor=1.5', '--virtual-time-budget=3000', `--screenshot=${png}`, pathToFileURL(out).href);
    console.log(`PNG: ${png}`);
    console.log(`Todo ${cards}개, 연결 ${wires}개, 넘친 글자 ${over}개, 겹친 카드 ${hit}개${scroll ? ', 가로 스크롤 있음' : ''}`);
    if (over || hit) process.exitCode = 1;
  } catch (e) {
    console.error(`화면 확인 실패: ${e.message}`);
    process.exitCode = 1;
  } finally {
    rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}
