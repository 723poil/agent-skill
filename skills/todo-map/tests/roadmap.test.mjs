import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';

const root = fileURLToPath(new URL('../', import.meta.url));
const tmp = mkdtempSync(join(tmpdir(), 'todo-map-test-'));
after(() => rmSync(tmp, { recursive: true, force: true }));
const output = join(tmp, 'map.html');
const example = () => JSON.parse(readFileSync(join(root, 'examples/publishing.json'), 'utf8'));
function build(data) {
  const input = join(tmp, 'map.json');
  writeFileSync(input, JSON.stringify(data));
  execFileSync(process.execPath, [join(root, 'scripts/build.mjs'), input, '-o', output], { stdio: 'pipe' });
  return readFileSync(output, 'utf8');
}

test('기존 일정과 부 작업을 모두 지원하고 잘못된 연결은 거부한다', () => {
  build(JSON.parse(readFileSync(join(root, 'examples/todo-map.json'), 'utf8')));
  const map = example();
  const parent = map.groups[0].todos[1], child = parent.subtasks[0];
  build(map);
  parent.subtasks[0] = { ...child, start: parent.start, end: parent.end };
  build(map);
  for (const patch of [{ id: parent.id }, { start: '2026-12-30' }, { start: '2027-01-01' }, { start: 'invalid' }, { end: '2026-12-30' }, { end: '2027-01-01' }, { end: '2026-12-32' }, { by: [] }, { field: ['없는 분야'] }]) {
    parent.subtasks[0] = { ...child, ...patch };
    assert.throws(() => build(map), /부 작업/);
  }
  parent.subtasks[0] = child;
  parent.after = [child.id];
  assert.throws(() => build(map), /부 작업.*주 작업/);
});

const chrome = [
  process.env.CHROME_PATH, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
].find(path => path && existsSync(path));

// 독립된 브라우저 프로필에서 생성한 HTML의 공개 컨트롤을 누른다.
function exercise() {
  const query = selector => document.querySelector(selector);
  const click = selector => query(selector).click();
  const main = '[data-id="draft"] ';
  const child = '[data-id="illustrations"] ';
  const check = (ok, label) => { if (!ok) throw Error(label); };
  const day = index => {
    const rect = document.querySelectorAll('.day')[index].getBoundingClientRect();
    return rect.left + rect.width / 2;
  };
  const checkSpan = (id, start, end) => {
    const card = query('[data-id="' + id + '"]').getBoundingClientRect();
    const first = query('.day[title="' + start + '"]').getBoundingClientRect();
    const last = query('.day[title="' + end + '"]').getBoundingClientRect();
    check(card.left >= first.left && card.left < first.left + first.width / 2, id + ' 시작일 위치');
    check(card.right <= last.right && card.right > last.right - last.width / 2, id + ' 종료일 위치');
  };
  const drag = (selector, index, cancel = false, prefix = main) => {
    const target = query(prefix + selector);
    const rect = target.getBoundingClientRect();
    const emit = (name, x) => target.dispatchEvent(new PointerEvent(name, {
      bubbles: true, pointerId: 1, clientX: x, clientY: rect.top + 8
    }));
    emit('pointerdown', rect.left + rect.width / 2);
    emit('pointermove', day(index));
    check(query('.drag-preview'), '기간 미리보기');
    if (cancel) document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    emit('pointerup', day(index));
  };
  try {
    const icon = query('.page-icon');
    const favicon = query('link[rel=icon]');
    check(icon.complete && icon.naturalWidth && icon.src === favicon.href, '제목과 탭의 페이지 아이콘');
    const mark = new DOMParser().parseFromString(decodeURIComponent(favicon.href.split(',')[1]), 'image/svg+xml');
    const shape = document.importNode(mark.documentElement, true);
    document.body.append(shape);
    const tick = shape.querySelector('path').getBBox();
    check(tick.x + tick.width / 2 === 16 && tick.y + tick.height / 2 === 16, '페이지 체크 중앙 정렬');
    shape.remove();
    for (const path of document.querySelectorAll('.zone svg path,.check path,.controls path,.button-icon path')) {
      if (!path.getClientRects().length) continue;
      const box = path.getBBox(), view = path.ownerSVGElement.viewBox.baseVal;
      check(Math.abs(box.x + box.width / 2 - view.width / 2) < 0.01 &&
        Math.abs(box.y + box.height / 2 - view.height / 2) < 0.01, '아이콘 중앙 정렬 ' + path.getAttribute('d'));
    }
    checkSpan('cover', '2026-12-30', '2027-01-17');
    checkSpan('proof', '2027-01-04', '2027-01-04');
    check(query('[data-id="send"] .when').textContent === '1/31까지', '마감 문구');
    const center = el => el.getBoundingClientRect().top + el.offsetHeight / 2;
    const manage = query('#edit-fields');
    const badges = [...document.querySelectorAll('.legend button')];
    check(badges.length === 4 && badges.every(b => Math.abs(center(b) - center(manage)) < 1
      && Math.abs(center(b.querySelector('span')) - center(manage.querySelector('span'))) < 1), '작업 분야 정렬');
    const linked = () => query('.wire[data-a="cover"][data-b="send"]');
    const saved = () => JSON.parse(localStorage.getItem('todo-map-editor:publishing')).data;
    const parent = () => saved().groups[0].todos[1];
    if (location.hash === '#reload') {
      check(query(child + '.when').textContent === '12/31~1/1', '부 작업 기간 복원');
      check(linked(), '선행 작업 연결 복원');
      checkSpan('send', '2027-01-18', '2027-01-31');
      check(query('.total span').textContent.startsWith('11개'), '브라우저 복원');
      check(parent().subtasks.at(-1).title === '제목 다듬기', '부 작업 복원');
    } else {
      check(!linked(), '지정하지 않은 선행 작업');
      checkSpan('send', '2026-12-28', '2027-01-31');
      const panel = query('.panel');
      const scroll = x => {
        panel.scrollLeft = x;
        panel.dispatchEvent(new Event('scroll'));
      };
      const inView = selector => {
        const rect = query(selector).getBoundingClientRect();
        return rect.width > 0 && rect.left >= query('.domains').getBoundingClientRect().right - 1
          && rect.right <= panel.getBoundingClientRect().right + 1;
      };
      const send = '[data-id="send"] ';
      const width = query(send).offsetWidth;
      const max = panel.scrollWidth - panel.clientWidth;
      check(max > 0, '스크롤이 필요한 일정표');
      for (const x of [0, max / 2, max]) {
        scroll(x);
        for (const part of ['.t', '.when', '.by', '.check']) {
          check(inView(send + part), '스크롤 중 카드 정보 ' + part);
        }
        check(query(send).offsetWidth === width, '스크롤 중 카드 기간 유지');
      }
      const cover = '[data-id="cover"] ';
      scroll(query(cover).getBoundingClientRect().right - query('.domains').getBoundingClientRect().right + panel.scrollLeft - 350);
      check(inView(cover + '[data-away]'), '부 작업 보기 버튼');
      click(cover + '[data-away]');
      scroll(panel.scrollLeft);
      check(inView('[data-id="confirm"] .t') && inView('[data-id="review"] .t'), '화면 밖 부 작업으로 이동');
      scroll(0);
      click('[data-id="send"] .more');
      check(!query('dialog[open]') && inView('.inline-editor'), '차트 상세 수정');
      click('.inline-editor .deps');
      click('#quick input[value="cover"]');
      click('#quick .primary');
      click('.inline-editor .primary');
      check(linked() && saved().groups[1].todos[1].after.includes('cover'), '선행 작업 연결 및 저장');
      checkSpan('send', '2027-01-18', '2027-01-31');
      check(query('.total span').textContent === '10개 중 2개 완료', '공동 작업 개수');
      check(query(main + '.rest').textContent === '+1', '작업자 축약');
      click(main + '[aria-expanded]');
      check(!query(child + '.by'), '접기');
      click('nav button:last-child');
      check(query(child + '.by') && query(main + '.t'), '부 작업만 담당하는 사람의 필터');
      click('nav button');
      click(child + '.by');
      click('#quick input[value="준호"]');
      click('#quick .primary');
      check(parent().subtasks[1].by.length === 3, '여러 작업자 추가');
      click('#notice button');
      check(parent().subtasks[1].by.length === 2, '실행 취소');
      drag('[data-edge=end]', 4);
      check(parent().end === '2027-01-01', '마감일 이동');
      drag('[data-edge=start]', 2);
      check(parent().start === '2026-12-30', '시작일 이동');
      checkSpan('draft', '2026-12-30', '2027-01-01');
      click(child + '.more');
      const due = query('.inline-editor input[name=end]');
      check(due.min === '2026-12-30' && due.max === '2027-01-01', '부 작업 마감일 범위');
      due.value = '2026-12-31';
      click('.inline-editor .primary');
      check(parent().subtasks[1].end === '2026-12-31' && parent().end === '2027-01-01', '별도 부 작업 마감일');
      checkSpan('illustrations', '2026-12-30', '2026-12-31');
      drag('[data-edge=start]', 3, false, child);
      checkSpan('illustrations', '2026-12-31', '2026-12-31');
      drag('[data-edge=end]', 4, false, child);
      checkSpan('illustrations', '2026-12-31', '2027-01-01');
      drag('[data-edge=start]', 0, false, child);
      check(parent().subtasks[1].start === '2026-12-31', '부 작업 시작 범위 보호');
      drag('[data-edge=end]', 5, true);
      check(parent().end === '2027-01-01', '드래그 취소');
      drag('[data-edge=end]', 8);
      check(parent().end === '2027-01-01', '후속 작업 마감 보호');
      click(main + '.child-controls button:last-child');
      const input = query('.inline-editor input[name=title]');
      input.value = '제목 다듬기';
      input.dispatchEvent(new Event('input'));
      click('.inline-editor .people');
      click('#quick input[value="서연"]');
      click('#quick .primary');
      click('.inline-editor .primary');
      check(parent().subtasks.at(-1).by.join() === '민지,준호', '새 부 작업 작업자');
      const hover = (date, selector) => {
        const card = query(selector).getBoundingClientRect();
        const target = query('.day[title="' + date + '"]').getBoundingClientRect();
        query('.board').dispatchEvent(new MouseEvent('mousemove', {
          clientX: target.left + target.width / 2, clientY: card.top + card.height / 2
        }));
        const add = query('.day-add');
        const icon = add.querySelector('svg').getBoundingClientRect(), rect = add.getBoundingClientRect();
        check(!add.hidden && rect.width === 28 && rect.height === 28, '날짜 추가 표시');
        check(Math.abs(icon.left + icon.right - rect.left - rect.right) < 1 &&
          Math.abs(icon.top + icon.bottom - rect.top - rect.bottom) < 1, '추가 아이콘 중앙 정렬');
        return add;
      };
      scroll(0);
      const noOverlap = date => {
        const add = hover(date, '.empty-add').getBoundingClientRect();
        const empty = query('.empty-add').getBoundingClientRect();
        check(empty.right <= add.left || empty.left >= add.right ||
          empty.bottom <= add.top || empty.top >= add.bottom, '빈 도메인의 일정 추가 버튼 겹침');
      };
      noOverlap('2026-12-28');
      const target = query('.day[title="2027-01-05"]').getBoundingClientRect();
      scroll(target.left - query('.domains').getBoundingClientRect().right);
      noOverlap('2027-01-05');
      click('.day-add');
      check(query('.inline-editor [name=domain]').value === '2' &&
        query('.inline-editor [name=start]').value === '2027-01-05', '스크롤 후 빈 도메인 날짜 선택');
      click('.inline-editor .cancel');
      click('.empty-add');
      check(query('.inline-editor [name=domain]').value === '2' &&
        !query('.inline-editor [name=start]').value, '빈 도메인에서 날짜 없이 추가');
      click('.inline-editor .cancel');
      scroll(0);
      check(!hover('2027-01-03', main).hasAttribute('data-busy'), '빈 칸 추가');
      click('.day-add');
      check(query('.inline-editor [name=start]').value === '2027-01-03', '빈 날짜 자동 선택');
      click('.inline-editor .cancel');
      const busy = hover('2026-12-31', main);
      check(busy.hasAttribute('data-busy'), '기존 일정 사이에 추가');
      check(busy.getBoundingClientRect().top >= query('.stack:has(' + main.trim() + ')').getBoundingClientRect().bottom, '카드 묶음 아래에 삽입');
      click('.day-add');
      const form = query('.inline-editor');
      check(form.elements.start.value === '2026-12-31' && form.elements.end.value === '2026-12-31' && form.elements.domain.value === '0', '같은 날짜와 도메인 유지');
      const rect = form.getBoundingClientRect();
      for (const el of document.querySelectorAll('.todo')) {
        const box = el.getBoundingClientRect();
        check(box.bottom <= rect.top || box.top >= rect.bottom, '입력 행과 카드 겹침');
      }
      form.elements.namedItem('title').value = '사진 선정';
      form.elements.note.value = '메모';
      click('.inline-editor .people');
      click('#quick input[value="준호"]');
      click('#quick input[value="민지"]');
      click('#quick .primary');
      click('.inline-editor .primary');
      const added = saved().groups[0].todos.find(t => t.title === '사진 선정');
      check(added?.by.length === 2 && added.note === '메모' && added.start === added.end, '같은 날짜에 독립 일정 저장');
      check(parent().subtasks.length === 3, '부 작업과 구분');
      click('[data-id="' + added.id + '"] .t');
      click('.inline-editor .details .danger');
      click('.inline-editor .confirm .danger');
      check(!saved().groups[0].todos.some(t => t.id === added.id), '차트에서 삭제');
      click('#new-task');
      check(query('.board .inline-editor') && !query('dialog[open]'), '상단에서 일정 추가');
      click('.inline-editor .cancel');
      document.body.dataset.saved = encodeURIComponent(JSON.stringify(saved()));
    }
    document.body.dataset.test = 'passed';
  } catch (error) {
    document.body.dataset.test = error.message + ' ' + error.stack;
  }
}

test('기간 표시와 조절, 분야 정렬, 선행 작업 연결, 공동 작업, 저장·복원', { skip: !chrome && 'CHROME_PATH 필요' }, () => {
  const data = example();
  data.groups.push({ name: '빈 도메인', todos: [] });
  const cover = data.groups[1].todos.find(t => t.id === 'cover');
  cover.end = '2027-01-17';
  cover.subtasks = [
    { id: 'confirm', title: '일정 확인', end: '2027-01-02', by: ['민지'] },
    { id: 'review', title: '검토', end: '2027-01-02', by: ['준호'] }
  ];
  const send = data.groups[1].todos.find(t => t.id === 'send');
  delete send.start;
  send.end = '2027-01-31';
  send.after = [];
  const html = build(data);
  writeFileSync(output, html.replace('</body>', () =>
    '<script>document.fonts.ready.then(() => setTimeout(' + exercise.toString() + ', 100))</script></body>'));
  function run(hash = '') {
    const dom = execFileSync(chrome, [
      '--headless=new', '--disable-gpu', '--no-first-run', '--disable-background-networking',
      '--user-data-dir=' + join(tmp, 'profile'), '--virtual-time-budget=1500', '--window-size=1280,720',
      '--dump-dom', pathToFileURL(output).href + hash
    ], { encoding: 'utf8', timeout: 30000, stdio: 'pipe', maxBuffer: 8 << 20 });
    assert.equal(dom.match(/data-test="([^"]*)"/)?.[1], 'passed');
    return dom;
  }
  const dom = run();
  run('#reload');
  build(JSON.parse(decodeURIComponent(dom.match(/data-saved="([^"]+)"/)[1])));
});
