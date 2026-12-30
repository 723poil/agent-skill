import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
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
