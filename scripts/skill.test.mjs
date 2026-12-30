import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync, copyFileSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const row = '| [notes](skills/notes/README.md) | 기록 | [v1.0.0](skills/notes/CHANGELOG.md) | `make install skill=notes` |';
const table = [
  '| 스킬 | 용도 | 버전 | 설치 명령 |',
  '| --- | --- | --- | --- |',
  row.replaceAll('notes', 'notes-extra'),
  row,
  '',
  '이전 예제 [v1.0.0](skills/notes/CHANGELOG.md)',
  ''
].join('\n');

function repo(t, readme = table) {
  const cwd = mkdtempSync(join(tmpdir(), 'skill-release-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const run = (cmd, ...args) => execFileSync(cmd, args, { cwd, stdio: 'pipe', encoding: 'utf8' });
  const git = (...args) => run('git', ...args).trim();
  const write = (file, content) => writeFileSync(join(cwd, file), content);
  const read = file => readFileSync(join(cwd, file), 'utf8');
  mkdirSync(join(cwd, 'scripts'));
  mkdirSync(join(cwd, 'skills/notes'), { recursive: true });
  for (const path of ['Makefile', 'scripts/skill.sh']) {
    copyFileSync(new URL('../' + path, import.meta.url), join(cwd, path));
  }
  git('init', '-q');
  git('config', 'user.name', 'Release Test');
  git('config', 'user.email', 'test@example.invalid');
  git('config', 'commit.gpgsign', 'false');
  git('config', 'tag.gpgsign', 'false');
  write('README.md', readme);
  write('skills/notes/SKILL.md', '---\nname: notes\ndescription: 기록\n---\n');
  write('skills/notes/CHANGELOG.md', '# 기록\n\n## 1.1.0\n\n- 검색 추가\n\n## 1.0.0\n\n- 처음 배포\n');
  git('add', '.');
  git('commit', '-qm', 'initial');
  git('tag', 'notes/v1.0.0');
  return { cwd, git, read, write, run, release: () => run('make', 'release', 'skill=notes') };
}

function todoRepo(t) {
  const { cwd, git, write, run } = repo(t, table.replace(row, row.replaceAll('notes', 'todo-map')));
  git('mv', 'skills/notes', 'skills/todo-map');
  write('skills/todo-map/SKILL.md', '---\nname: todo-map\ndescription: 테스트\n---\n');
  mkdirSync(join(cwd, 'skills/todo-map/scripts'));
  write('skills/todo-map/scripts/sync-tokens.mjs', '');
  write('skills/todo-map/scripts/build.mjs', '');
  git('add', 'skills');
  git('commit', '-qm', 'todo-map');
  return {
    git, run, src: realpathSync(join(cwd, 'skills/todo-map')),
    release: () => run('make', 'release', 'skill=todo-map')
  };
}

// 임시 HOME에 설치된 Forma로 실제 배포 명령을 실행한다. 개인 문서에는 접근하지 않는다.
function formaRepo(t) {
  const { git, src } = todoRepo(t);
  const cwd = join(src, '../..');
  const home = mkdtempSync(join(tmpdir(), 'forma home '));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const runtime = join(home, '.agents/skills');
  mkdirSync(join(runtime, 'forma-local'), { recursive: true });
  writeFileSync(join(runtime, 'forma-local/SKILL.md'), '');
  const files = ['tokens.json', 'icons.json', 'template.html'];
  for (const path of [...files, 'scripts/sync-tokens.mjs', 'scripts/icons.mjs', 'scripts/forma.mjs']) {
    copyFileSync(new URL('../skills/todo-map/' + path, import.meta.url), join(src, path));
  }
  const read = path => readFileSync(join(src, path), 'utf8');
  const { tokens, styles } = JSON.parse(read('tokens.json'));
  const board = { id: 'td-type', children: [] };
  for (const [sharedStyle, style] of Object.entries(styles)) {
    const { font, tracking, leading, ...library } = style;
    styles[sharedStyle] = library;
    board.children.push({ type: 'text', sharedStyle, font, tracking, leading, text: 'PRIVATE_SAMPLE' });
  }
  const components = {};
  for (const [id, i] of Object.entries(JSON.parse(read('icons.json')))) {
    const [w, h] = i.scale ?? [1, 1];
    components[id] = { tree: {
      w: i.size, h: i.size, fill: i.background ? '#fff' : 'none', radius: i.radius,
      bindings: { background: i.background },
      children: [{
        type: 'path', w, h, x: i.x, y: i.y, stroke: i.fill ? 'none' : '#fff', strokeWidth: i.width,
        bindings: { background: i.fill, stroke: i.stroke },
        vector: { d: i.d, w: 1, h: 1, cap: 'round', join: 'round', rule: 'nonzero' }
      }]
    } };
  }
  const fixture = {
    tools: { commands: ['list', 'tokens', 'components', 'get'] },
    list: { revision: 'r1', pages: [{ id: 'todo-design-system', layers: [{ id: 'td-type' }] }] },
    tokens: { initialized: true, revision: 'r1', tokens, styles },
    components: { initialized: true, revision: 'r1', components }, get: board
  };
  const cli = join(runtime, 'forma');
  writeFileSync(cli, `#!/usr/bin/env node
    const [cmd, arg] = process.argv.slice(2);
    if (process.env.FORMA_PROJECT !== 'fixture' || process.env.FORMA_COPY || (cmd === 'get' && arg !== 'td-type')) process.exit(2);
    console.log(JSON.stringify(require('./fixture.json')[cmd]));
  `);
  chmodSync(cli, 0o755);
  git('add', 'skills');
  git('commit', '-qm', 'design');
  git('config', '--local', 'todo-map.formaProject', 'fixture');
  const run = (command = 'release') => {
    writeFileSync(join(runtime, 'fixture.json'), JSON.stringify(fixture));
    return execFileSync('make', [command, 'skill=todo-map'], {
      cwd, stdio: 'pipe', encoding: 'utf8',
      env: { ...process.env, HOME: home, FORMA_PROJECT: 'other', FORMA_COPY: 'other' }
    });
  };
  return { fixture, git, run, read, cwd, src };
}

test('릴리스 태그와 워크스페이스에 같은 포르마 토큰, 글자 스타일, 아이콘을 반영한다', t => {
  const { fixture, git, run, read, cwd } = formaRepo(t);
  const workspace = mkdtempSync(join(tmpdir(), 'release workspace '));
  t.after(() => rmSync(workspace, { recursive: true, force: true }));
  git('config', '--local', 'todo-map.workspace', workspace);
  writeFileSync(join(workspace, 'Makefile'), 'build:\n\t@cp "$$TODO_SKILL/template.html" index.html\n');
  fixture.tokens.tokens['color-action-primary'].value = '#135790';
  fixture.tokens.tokens['color-action-primary'].dark = '#ABCDEF';
  fixture.tokens.tokens['color-calendar-edge'].value = '#EEEEEE';
  fixture.tokens.tokens['radius-task'].value = 19;
  fixture.get.children.find(n => n.sharedStyle === 'type-card').tracking = -0.68;
  fixture.components.components['icon-add'].tree.children[0].vector.d = 'M1 5 H9 M5 1 V9';
  writeFileSync(join(cwd, 'other.txt'), 'unrelated');
  git('add', 'other.txt');
  run();
  const tag = 'todo-map/v1.1.0:skills/todo-map/';
  const html = git('show', tag + 'template.html');
  assert.equal(readFileSync(join(workspace, 'index.html'), 'utf8').trim(), html);
  for (const value of ['#135790', '#ABCDEF', '--radius-task:19px', '--type-card-tracking:-0.68px', 'M1 5 H9 M5 1 V9']) {
    assert.ok(html.includes(value), value);
  }
  for (const file of ['tokens.json', 'icons.json', 'template.html']) {
    assert.equal(git('show', tag + file), read(file).trim());
    assert.doesNotMatch(read(file), /PRIVATE_SAMPLE/);
  }
  assert.equal(JSON.parse(read('tokens.json')).tokens['color-calendar-edge'].value, undefined);
  assert.equal(git('diff', '--cached', '--name-only'), 'other.txt');
});

test('포르마 조회 중 변경, 필수 항목 누락, 잘못된 아이콘은 파일이나 태그를 남기지 않는다', t => {
  const { fixture, git, run } = formaRepo(t);
  const head = git('rev-parse', 'HEAD');
  fixture.components.revision = 'r2';
  assert.throws(() => run(), /리비전|변경/);
  fixture.components.revision = 'r1';
  const tokens = fixture.tokens.tokens;
  const radius = tokens['radius-task'];
  delete tokens['radius-task'];
  assert.throws(() => run(), /radius-task/);
  tokens['radius-task'] = radius;
  tokens['radius-task'].value = 22;
  fixture.components.components['icon-add'].tree.children[0].vector.d = '<script>';
  assert.throws(() => run(), /오류|Assertion|아이콘/);
  assert.equal(git('status', '--porcelain'), '');
  assert.equal(git('rev-parse', 'HEAD'), head);
  assert.equal(git('tag', '--list', 'todo-map/v*'), '');
});

test('포르마 값이 같으면 디자인 커밋을 생략하고 수동 동기화는 로컬 작업을 보호한다', t => {
  const { git, src, run, read } = formaRepo(t);
  const head = git('rev-parse', 'HEAD');
  run();
  assert.equal(git('rev-list', '--count', head + '..HEAD'), '1');
  assert.equal(git('diff', '--name-only', head, 'HEAD'), 'README.md');
  const edited = read('template.html') + '\n<!-- local -->\n';
  writeFileSync(join(src, 'template.html'), edited);
  assert.throws(() => run('sync-forma'), /커밋하지 않은 변경/);
  assert.equal(read('template.html'), edited);
});

test('Todo 맵 릴리스는 로컬에 연결된 워크스페이스에 배포할 스킬 경로를 전달한다', t => {
  const { git, src, release, run } = todoRepo(t);
  const workspace = mkdtempSync(join(tmpdir(), '내 일정표 '));
  t.after(() => rmSync(workspace, { recursive: true, force: true }));
  git('config', '--local', 'todo-map.workspace', workspace);
  writeFileSync(join(workspace, 'Makefile'), 'build:\n\t@printf "%s" "$$TODO_SKILL" > index.html\n');
  const output = join(workspace, 'index.html');
  release();
  assert.equal(readFileSync(output, 'utf8'), src);
  assert.equal(git('status', '--porcelain'), '');
  assert.equal(git('tag', '--list', 'todo-map/v*'), 'todo-map/v1.1.0');
  writeFileSync(output, '기존 페이지');
  assert.throws(release, /높은 버전/);
  assert.equal(readFileSync(output, 'utf8'), '기존 페이지');
  run('make', 'refresh-workspace');
  assert.equal(readFileSync(output, 'utf8'), src);
});

test('연결한 워크스페이스 빌드가 실패하면 태그를 만들지 않고 재시도할 수 있다', t => {
  const { git, release } = todoRepo(t);
  const workspace = mkdtempSync(join(tmpdir(), 'workspace-'));
  t.after(() => rmSync(workspace, { recursive: true, force: true }));
  git('config', '--local', 'todo-map.workspace', workspace);
  writeFileSync(join(workspace, 'Makefile'), 'build:\n\t@false\n');
  assert.throws(release, /워크스페이스 갱신 실패/);
  assert.equal(git('tag', '--list', 'todo-map/v*'), '');
  writeFileSync(join(workspace, 'Makefile'), 'build:\n\t@true\n');
  release();
  assert.equal(git('tag', '--list', 'todo-map/v*'), 'todo-map/v1.1.0');
});

test('워크스페이스가 미설정이거나 다른 스킬이면 기존 릴리스를 유지한다', t => {
  const todo = todoRepo(t);
  assert.throws(() => todo.run('make', 'refresh-workspace'), /todo-map.workspace/);
  todo.release();
  assert.equal(todo.git('tag', '--list', 'todo-map/v*'), 'todo-map/v1.1.0');
  const notes = repo(t);
  notes.git('config', '--local', 'todo-map.workspace', join(notes.cwd, 'missing'));
  notes.release();
});

test('선택한 스킬의 버전만 커밋하고 새 태그에 반영한다', t => {
  const { git, write, read, release } = repo(t);
  write('other.txt', '작업 중');
  git('add', 'other.txt');
  release();
  const expected = table.replace(row, row.replace('v1.0.0', 'v1.1.0'));
  assert.equal(read('README.md'), expected);
  assert.equal(git('show', 'notes/v1.1.0:README.md'), expected.trim());
  assert.equal(git('rev-parse', 'notes/v1.1.0^{}'), git('rev-parse', 'HEAD'));
  assert.equal(git('diff', '--name-only', 'HEAD^', 'HEAD'), 'README.md');
  assert.equal(git('diff', '--cached', '--name-only'), 'other.txt');
  assert.throws(release, /높은 버전/);
  assert.equal(git('rev-list', '--count', 'HEAD'), '2');
});

test('버전이 이미 같으면 추가 커밋 없이 태그만 만든다', t => {
  const { git, release } = repo(t, table.replace(row, row.replace('v1.0.0', 'v1.1.0')));
  const head = git('rev-parse', 'HEAD');
  release();
  assert.equal(git('rev-parse', 'notes/v1.1.0^{}'), head);
});

test('README 커밋이 실패하면 이전 커밋에 태그를 붙이지 않는다', t => {
  const { git, release } = repo(t);
  git('config', 'user.name', '');
  assert.throws(release, /README.md 커밋에 실패/);
  assert.equal(git('tag', '--list', 'notes/v1.1.0'), '');
});

test('수정 중인 README와 누락되거나 중복된 행을 보호한다', t => {
  for (const initial of [
    table,
    table.replace(row, ''),
    table + row + '\n',
    table.replace(row, row.replace('CHANGELOG', 'other'))
  ]) {
    const { git, write, read, release } = repo(t, initial);
    if (initial === table) write('README.md', initial + '수정 중\n');
    const before = read('README.md');
    assert.throws(release, /README.md/);
    assert.equal(read('README.md'), before);
    assert.equal(git('tag', '--list', 'notes/v1.1.0'), '');
    assert.equal(git('rev-list', '--count', 'HEAD'), '1');
  }
});
