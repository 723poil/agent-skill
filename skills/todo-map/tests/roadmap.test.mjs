import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { renderIcons } from '../scripts/icons.mjs';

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

const design = JSON.parse(readFileSync(join(root, 'tokens.json'), 'utf8'));
const icons = JSON.parse(readFileSync(join(root, 'icons.json'), 'utf8'));
test('포르마 로고와 아이콘이 외부 참조 없이 HTML에 포함된다', () => {
  const html = build(example());
  const { favicon, sheet } = renderIcons(icons, design.tokens);
  assert.ok(html.includes(favicon) && html.includes(sheet));
  assert.equal(Object.keys(icons).filter(id => id.startsWith('icon-')).length, 26);
  assert.throws(() => renderIcons({}, design.tokens), /누락된 아이콘/);
  assert.throws(() => renderIcons({ ...icons, 'icon-add': { ...icons['icon-add'], d: '<script>' } }, design.tokens));
});

test('배포 템플릿에 포르마 토큰과 글자 스타일이 동기화되어 있다', () => {
  execFileSync(process.execPath, [join(root, 'scripts/sync-tokens.mjs'), '--check']);
  const html = build(example());
  for (const id of Object.keys(design.styles)) {
    assert.ok(html.includes(`font:var(--${id})`), id);
    assert.ok(html.includes(`letter-spacing:var(--${id}-tracking)`), id);
  }
});

// 이 함수는 생성한 일정표 안에서 실행한다. 선언뿐 아니라 적용된 스타일도 확인한다.
function verifyDesign({ tokens, styles }, dark) {
  const root = getComputedStyle(document.documentElement);
  const css = (selector, pseudo) => getComputedStyle(document.querySelector(selector), pseudo);
  const equal = (actual, expected, name) => {
    if (actual !== expected) throw Error(name + ' ' + actual + ' ≠ ' + expected);
  };
  equal(matchMedia('(prefers-color-scheme: dark)').matches, dark, '테마');
  const panel = document.querySelector('.panel');
  const padding = parseFloat(css('main').paddingLeft);
  equal(panel.offsetWidth, document.documentElement.clientWidth - 2 * padding, '차트가 화면 너비를 채움');
  if (panel.scrollWidth === panel.clientWidth) {
    const days = document.querySelectorAll('.dates .day');
    const last = days[days.length - 1];
    equal(last.offsetLeft + last.offsetWidth + days[0].offsetLeft,
      document.querySelector('.dates').offsetWidth, '날짜 열이 차트 너비를 채움');
  }
  for (const [id, token] of Object.entries(tokens)) {
    const value = root.getPropertyValue('--' + id).trim();
    const expected = token.alias ? root.getPropertyValue('--' + token.alias).trim()
      : token.type === 'color' ? (dark ? token.dark : token.value)
      : token.value + (token.type === 'weight' ? '' : 'px');
    equal(value, expected, id);
  }
  const targets = {
    page: 'h1', domain: '.zone h2', card: '.top .t', day: '.day b', child: '.subtask .t',
    action: '#new-task', field: '.legend button', filter: 'nav button', manage: '#edit-fields',
    detail: '.child-controls button', date: '.when', owner: '.by span'
  };
  for (const [role, selector] of Object.entries(targets)) {
    const { props, font, leading, tracking } = styles['type-' + role];
    const actual = css(selector), size = tokens[props.fontSize].value;
    equal(actual.fontSize, size + 'px', role);
    equal(actual.fontWeight, String(tokens[props.weight].value), role);
    equal(actual.fontFamily.startsWith(font), true, role);
    equal(actual.letterSpacing, tracking ? tracking + 'px' : 'normal', role);
    equal(Math.abs(parseFloat(actual.lineHeight) - leading * size) < 0.01, true, role);
  }
  const rgb = id => {
    const hex = root.getPropertyValue('--color-' + id).trim();
    return 'rgb(' + hex.slice(1).match(/../g).map(v => parseInt(v, 16)).join(', ') + ')';
  };
  const task = '[data-id="draft"]';
  equal(css(task).borderRadius, tokens['radius-task'].value + 'px', '카드 반경');
  equal(css('.subtask').marginLeft, tokens['space-indent'].value + 'px', '부 작업 들여쓰기');
  equal(css(task).backgroundColor, rgb('field-f1-bg'), '주 작업');
  equal(css(task + ' .when').color, rgb('date-f1'), '마감일');
  equal(css('.subtask.done').backgroundColor, rgb('task-proof-bg'), '완료 부 작업');
  equal(css('[data-id="illustrations"]').borderTopColor, rgb('task-art-border'), '부 작업 테두리');
  equal(css('.day.sat').backgroundColor, rgb('calendar-sat-bg'), '토요일');
  equal(css('.day.sun').backgroundColor, rgb('calendar-sun-bg'), '일요일');
  equal(css('#new-task path').stroke, rgb('text-inverse'), '추가 아이콘');
  equal(css('.zone svg path').stroke, rgb('text-muted'), '도메인 폴더');
  for (const name of ['signup', 'bell', 'sliders', 'search']) {
    equal(css('.zone [data-icon="icon-' + name + '"] path').stroke, rgb('text-primary'), name);
  }
  equal(css(task + ' .when path').stroke, rgb('date-f1'), '분야별 달력');
  equal(css('.board marker path').stroke, rgb('line-link'), '기본 연결 화살표');
  // 행 상자의 중심과 실제 글자의 중심은 다르므로 기준선에서 글리프 위아래를 잰다.
  const context = document.createElement('canvas').getContext('2d');
  const checkLabels = selector => {
    for (const button of document.querySelectorAll(selector)) {
      const label = button.querySelector('span');
      if (!label) throw Error(button.textContent + ' 라벨 누락');
      const style = getComputedStyle(label);
      context.font = style.fontWeight + ' ' + style.fontSize + ' ' + style.fontFamily;
      const metrics = context.measureText(label.firstChild.textContent);
      const marker = document.createElement('i');
      marker.style.display = 'inline-block';
      label.append(marker);
      const baseline = marker.getBoundingClientRect().top;
      marker.remove();
      const middle = baseline + (metrics.actualBoundingBoxDescent - metrics.actualBoundingBoxAscent) / 2;
      const rect = button.getBoundingClientRect();
      const offset = middle - (rect.top + rect.bottom) / 2;
      if (Math.abs(offset) > 1) throw Error(label.textContent + ' 세로 중심 오차 ' + offset + 'px');
    }
  };
  checkLabels('header .actions button, .toolbar button');
  for (const button of document.querySelectorAll('header .actions button')) {
    equal(button.offsetHeight, tokens['height-button'].value, button.id + ' 높이');
  }
  const fields = document.querySelectorAll('.legend button');
  equal(fields.length, 7, '사용자 분야');
  for (let i = 0; i < 6; i++) {
    equal(getComputedStyle(fields[i]).backgroundColor, rgb('field-f' + i + '-bg'), '분야 ' + i);
  }
  equal(getComputedStyle(fields[6]).backgroundColor !== 'rgba(0, 0, 0, 0)', true, '일곱 번째 분야');
  const gradient = css('[data-id="cover"]').backgroundImage;
  equal(gradient.includes(rgb('field-f1-bg')) && gradient.includes(rgb('field-f3-bg')), true, '여러 분야');
  document.querySelector('#export-image').click();
  checkLabels('#image-export button');
  equal(css('#image-export strong path').stroke, rgb('action-primary'), '이미지 저장 모드');
  equal(css('#image-export .primary path').stroke, rgb('text-inverse'), 'PNG 다운로드');
  equal(css('.dates', '::before').backgroundColor, rgb('range-fill'), '기간 선택 배경');
  equal(css('.range-grip').height, tokens['height-grip'].value + 'px', '기간 조절점');
  document.querySelector('#image-export .cancel').click();
}

function run(hash = '', profile = 'profile', flags = [], width = 1280) {
  const dom = execFileSync(chrome, [
    '--headless=new', '--disable-gpu', '--no-first-run', '--disable-background-networking',
    '--user-data-dir=' + join(tmp, profile), '--virtual-time-budget=120000', '--window-size=' + width + ',720',
    ...flags, '--dump-dom', pathToFileURL(output).href + hash
  ], { encoding: 'utf8', timeout: 30000, stdio: 'pipe', maxBuffer: 8 << 20 });
  assert.equal(dom.match(/data-test="([^"]*)"/)?.[1], 'passed');
  return dom;
}

test('라이트·다크 모드에서 토큰과 컴포넌트의 실제 스타일을 비교한다', { skip: !chrome && 'CHROME_PATH 필요' }, () => {
  const data = example();
  data.fields.push('기획', '검수', 'MLOps');
  for (const name of ['회원가입', '알림', '계정 설정', '검색']) data.groups.push({ name, todos: [] });
  data.groups[1].todos[0].field = ['집필', '제작'];
  const html = build(data);
  const verify = `<script>
    document.fonts.ready.then(() => {
      try {
        (${verifyDesign})(${JSON.stringify(design).replaceAll('<', '\\u003c')}, location.hash === '#dark');
        document.body.dataset.test = 'passed';
      } catch (error) {
        document.body.dataset.test = error.message;
      }
    });
  </script></body>`;
  writeFileSync(output, html.replace('</body>', () => verify));
  run('#light', 'light', ['--force-light-mode'], 1920);
  run('#dark', 'dark', ['--force-dark-mode']);
});

// 독립된 브라우저 프로필에서 생성한 HTML의 공개 컨트롤을 누른다.
async function exercise() {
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
    check(/data-icon="logo-(34|64)"/.test(decodeURIComponent(icon.currentSrc)), '제목용 로고 선택');
    const mark = new DOMParser().parseFromString(decodeURIComponent(favicon.href.split(',')[1]), 'image/svg+xml');
    const shape = document.importNode(mark.documentElement, true);
    document.body.append(shape);
    const centered = svg => {
      const path = svg.querySelector('path').getBoundingClientRect(), frame = svg.getBoundingClientRect();
      return Math.abs(path.left + path.right - frame.left - frame.right) < 0.2 &&
        Math.abs(path.top + path.bottom - frame.top - frame.bottom) < 0.2;
    };
    check(shape.viewBox.baseVal.width === 16 && centered(shape), '탭 로고 체크 중앙 정렬');
    shape.remove();
    for (const svg of document.querySelectorAll('svg[data-icon]')) {
      if (!svg.getClientRects().length) continue;
      check(centered(svg), '아이콘 중앙 정렬 ' + svg.dataset.icon);
    }
    check(getComputedStyle(query('.board marker path')).fill !== 'none', '긴 일정의 채운 연결 화살표');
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
      check(query('.inline-editor [data-icon="icon-edit"]') && query('.inline-editor [data-icon="icon-enter"]') &&
        query('.choose [data-icon="icon-dropdown"]'), '편집 행 아이콘');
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
      scroll(0);
      click(main + '[aria-expanded]');
      check(!query(child + '.by') && !query(cover), '이미지 저장 전 접기와 필터');
      const beforeExport = JSON.stringify(saved());
      click('#export-image');
      check(!query('dialog[open]') && query(child + '.by') && query(cover), '차트에서 모든 작업자와 부 작업 표시');
      const timeline = query('.dates');
      const pickRange = (a, b, edge = '') => {
        const start = timeline.querySelector(edge || '[title="' + a + '"]');
        const end = timeline.querySelector('[title="' + b + '"]');
        const emit = (type, target) => {
          const rect = target.getBoundingClientRect();
          start.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 1, clientX: rect.left + rect.width / 2 }));
        };
        emit('pointerdown', start);
        emit('pointermove', end);
        emit('pointerup', end);
        return [...timeline.querySelectorAll('.day:not(.outside)')].map(button => button.title);
      };
      const weekend = ['2027-01-02', '2027-01-03'];
      check(pickRange('2027-01-01', '2027-01-04').length === 4, '토·일 포함 기간 선택');
      const band = getComputedStyle(timeline, '::before');
      for (const [index, day] of weekend.entries()) {
        const cell = timeline.querySelector('[title="' + day + '"]');
        const label = cell.querySelector('span');
        check(cell.matches(index ? '.sun' : '.sat') && !cell.matches('.outside,.endpoint'), '선택 중간의 주말');
        check(Number(band.zIndex) > 0 && Number(getComputedStyle(label).zIndex) > Number(band.zIndex),
          '주말 배경 위에 선택 범위와 날짜 표시');
        if (!cell.matches('.nowday')) {
          check(getComputedStyle(label).color === getComputedStyle(cell.querySelector('b')).color, '주말 요일과 날짜 색상');
        }
      }
      check(pickRange(...weekend).join() === weekend.join(), '토요일부터 일요일까지 선택');
      const endpoints = [...timeline.querySelectorAll('.endpoint')];
      check(endpoints.length === 2 && getComputedStyle(endpoints[0].querySelector('span')).color !==
        getComputedStyle(endpoints[1].querySelector('span')).color, '양끝의 토요일과 일요일 색상 구분');
      for (const cell of endpoints) {
        check(getComputedStyle(cell.querySelector('b')).backgroundColor !== 'rgba(0, 0, 0, 0)', '주말 선택 양끝 강조');
      }
      const weekendImage = imageChart(...weekend.map(day => num(day))).body;
      check(weekendImage.querySelector('.day.sat') && weekendImage.querySelector('.day.sun') &&
        !weekendImage.querySelector('.range-line,.outside,.endpoint'), '저장 이미지의 주말과 선택 표시 분리');
      check(pickRange('2027-01-01', '2026-12-31').join() === '2026-12-31,2027-01-01', '연도를 넘긴 역방향 드래그');
      check(pickRange('2026-12-31', '2026-12-31').length === 1, '하루만 선택');
      check(query('#image-export output small').textContent === '1일 · 일정 7개', '선택 범위의 일정 수');
      check(pickRange(null, '2026-12-29', '.range-grip.start').length === 3, '시작점 조절');
      check(pickRange(null, '2027-01-01', '.range-grip.end').length === 4, '종료점을 바로 다음 날로 조절');
      pickRange('2026-12-31', '2026-12-31');
      const oneDay = imageChart(num('2026-12-31'), num('2026-12-31')).body;
      check(oneDay.querySelector('.when svg path') && oneDay.querySelector('.zone svg path'), 'PNG용 차트 벡터');
      check(oneDay.querySelectorAll('.day').length === 1 && oneDay.querySelectorAll('.todo').length === 7,
        '기간에 걸친 작업, 숨은 작업자, 접힌 부 작업 포함');
      check(oneDay.querySelectorAll(main + '.by span').length === 3 && oneDay.querySelectorAll('.done').length === 1,
        '전체 작업자와 완료 상태');
      check(oneDay.querySelector(cover + '.when').textContent === '12/30~1/17' && !oneDay.querySelector('.wire'),
        '원래 기간 표시, 범위 밖 연결 제외');
      // 실제 다운로드 직전 파일을 받아 로컬 HTML에서도 PNG 인코딩이 되는지 확인한다.
      const originalDownload = download;
      // Chrome 가상 시간이 비동기 이미지 처리 도중 바로 종료 시점까지 뛰지 않게 한다.
      const error = query('#image-export .dialog-error');
      const pending = setInterval(() => {
        if (!error.hidden) document.body.dataset.test = error.textContent;
      }, 4);
      try {
        const [png, name] = await new Promise(resolve => {
          download = (blob, filename) => resolve([blob, filename]);
          click('#image-export .primary');
        });
        check(name === 'publishing_2026-12-31_2026-12-31.png' && png.type === 'image/png', '선택한 날짜와 PNG 파일명');
        const bitmap = await createImageBitmap(png);
        check(bitmap.width > 0 && bitmap.height > 0 && query('#image-export').hidden, 'PNG 디코딩 및 저장 완료');
        bitmap.close();
      } finally {
        clearInterval(pending);
        download = originalDownload;
      }
      click('#export-image');
      scroll(max);
      check(pickRange('2027-01-19', '2027-01-31').length === 13, '스크롤한 날짜에서 정방향 드래그');
      click('#all-days');
      check(timeline.querySelectorAll('.day:not(.outside)').length === 35, '전체 기간 복원');
      const full = imageChart(num('2026-12-28'), num('2027-01-31'));
      check(full.width > innerWidth && full.height > innerHeight && full.body.querySelectorAll('.todo').length === 10,
        '스크롤 밖의 가로·세로 전체 출력');
      check(full.body.querySelector('.wire[data-a="cover"][data-b="send"]'), '편집한 연결 반영');
      click('#image-export .cancel');
      check(panel.scrollLeft === 0 && !query('.range-grip'), '취소 후 스크롤 복원 및 선택 표시 제거');
      check(!query(child + '.by') && !query(cover), '필터·접힘 유지');
      check(JSON.stringify(saved()) === beforeExport, '저장 데이터 유지');
      click('nav button');
      click(child + '.by');
      const selectedCheck = query('#quick input:checked + [data-icon="icon-check"]');
      check(selectedCheck && (matchMedia('(forced-colors:active)').matches || selectedCheck.getBoundingClientRect().width === 16),
        '선택된 작업자의 체크 아이콘');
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

test('기간 표시와 조절, 분야 정렬, 선행 작업 연결, 공동 작업, 기간별 PNG, 저장·복원', { skip: !chrome && 'CHROME_PATH 필요' }, () => {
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
  const dom = run();
  run('#reload');
  build(JSON.parse(decodeURIComponent(dom.match(/data-saved="([^"]+)"/)[1])));
});
