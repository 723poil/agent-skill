import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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
  return { git, read, write, release: () => run('make', 'release', 'skill=notes') };
}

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
