// 배포용 읽기 전용 연결. 문서와 레이어 전체를 파일로 저장하지 않는다.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { extractIcons } from './icons.mjs';

function* samples(layer) {
  if (layer.type === 'text' && layer.sharedStyle) yield layer;
  for (const child of layer.children ?? []) yield* samples(child);
}

export function readForma(project, previous) {
  assert(project && /^[a-zA-Z0-9_-]+$/.test(project), '포르마 프로젝트 ID를 확인하세요.');
  const skill = realpathSync(join(homedir(), '.agents/skills/forma-local/SKILL.md'));
  const cli = join(dirname(skill), '..', 'forma');
  const env = { ...process.env, FORMA_PROJECT: project };
  delete env.FORMA_COPY;
  function read(command, ...args) {
    const output = execFileSync(cli, [command, ...args], {
      env, encoding: 'utf8', stdio: 'pipe', maxBuffer: 16 << 20, timeout: 30000
    });
    return JSON.parse(output);
  }

  const { commands } = read('tools');
  for (const cmd of ['list', 'get', 'tokens', 'components']) {
    assert(commands.includes(cmd), '포르마 문서 조회 권한을 확인하세요. ' + cmd);
  }
  const { revision, pages } = read('list', '--page', 'todo-design-system');
  const page = pages.find(p => p.id === 'todo-design-system');
  assert(page?.layers.some(l => l.id === 'td-type'), 'Todo 맵 디자인 시스템을 찾을 수 없습니다.');
  const library = read('tokens');
  const typography = read('get', 'td-type');
  const assets = read('components');
  assert(revision && library.revision === revision && assets.revision === revision,
    '조회 중 포르마 문서가 변경되었습니다. 다시 실행하세요.');
  assert(library.initialized && assets.initialized && typography.id === 'td-type', '포르마 라이브러리를 확인하세요.');

  const tokens = {}, styles = {};
  for (const [id, old] of Object.entries(previous.tokens)) {
    assert.equal(library.tokens[id]?.type, old.type, '필수 토큰 누락 또는 종류 변경: ' + id);
  }
  for (const [id, { type, name, value, dark, alias }] of Object.entries(library.tokens)) {
    // CLI는 별칭에 해석한 값도 돌려준다. 참조 관계만 기록해야 모드가 바뀔 때 함께 바뀐다.
    tokens[id] = alias ? { name, type, alias } : { type, value, name, dark };
  }
  const examples = new Map([...samples(typography)].map(layer => [layer.sharedStyle, layer]));
  for (const id of Object.keys(previous.styles)) {
    const style = library.styles[id], sample = examples.get(id);
    assert(style?.props && sample, '글자 스타일 또는 견본 누락: ' + id);
    const { fontSize, weight } = style.props;
    const { font, tracking, leading } = sample;
    styles[id] = { name: style.name, props: { fontSize, weight }, font, tracking, leading };
  }
  return { tokens, styles, icons: extractIcons(assets) };
}
