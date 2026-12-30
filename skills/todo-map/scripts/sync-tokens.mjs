// 포르마 토큰을 독립 실행형 HTML 안에 넣는다. 배포 검사에서는 파일을 쓰지 않는다.
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { extractIcons, renderIcons } from './icons.mjs';

const source = new URL('../tokens.json', import.meta.url);
const target = new URL('../template.html', import.meta.url);
const iconSource = new URL('../icons.json', import.meta.url);
const saved = readFileSync(source, 'utf8'), savedIcons = readFileSync(iconSource, 'utf8');
const before = readFileSync(target, 'utf8');
const previous = JSON.parse(saved);
const project = process.argv.indexOf('--forma-project');
const from = process.argv.indexOf('--from-forma');
assert(project < 0 || from < 0, '포르마 입력을 하나만 지정하세요.');
const live = project < 0 ? null
  : (await import('./forma.mjs')).readForma(process.argv[project + 1], previous);
const { tokens, styles } = live ?? previous;
const icons = live?.icons ?? (from < 0 ? JSON.parse(savedIcons)
  : extractIcons(JSON.parse(readFileSync(process.argv[from + 1], 'utf8'))));
const light = [], dark = [];
const units = { size: 'px', measure: 'px', space: 'px', radius: 'px', stroke: 'px', text: 'px', weight: '' };

function ref(id, type) {
  assert.equal(tokens[id]?.type, type, id);
  return `var(--${id})`;
}
for (const [id, token] of Object.entries(tokens)) {
  const { type, value, alias } = token;
  assert.match(id, /^[a-z][a-z0-9-]*$/);
  if (alias) {
    const seen = new Set([id]);
    for (let key = alias; key; key = tokens[key].alias) {
      assert(!seen.has(key) && tokens[key]?.type === type, id);
      seen.add(key);
    }
    light.push(`--${id}:${ref(alias, type)};`);
  } else if (type === 'color') {
    for (const color of [value, token.dark]) assert.match(color, /^#[0-9a-f]{6}$/i);
    light.push(`--${id}:${value};`);
    dark.push(`--${id}:${token.dark};`);
  } else {
    assert(Object.hasOwn(units, type) && Number.isFinite(value), id);
    light.push(`--${id}:${value}${units[type]};`);
  }
}
light.push('--fallback:Pretendard,"Apple SD Gothic Neo","Noto Sans KR",system-ui,sans-serif;');
for (const [id, { props, font, leading, tracking }] of Object.entries(styles)) {
  assert.match(id, /^type-[a-z-]+$/);
  assert.match(font, /^[a-zA-Z0-9 -]+$/);
  assert(Number.isFinite(leading) && Number.isFinite(tracking), id);
  const size = ref(props.fontSize, 'text'), weight = ref(props.weight, 'weight');
  light.push(`--${id}:${weight} ${size}/${leading} "${font}",var(--fallback);`,
    `--${id}-tracking:${tracking}px;`);
}
const block = /\/\* tokens:start \*\/[\s\S]*?\/\* tokens:end \*\//;
assert.match(before, block);
const css = `/* tokens:start */
/* tokens.json에서 생성. 수정 후 node scripts/sync-tokens.mjs 실행 */
:root{
  ${light.join('\n  ')}
}
@media(prefers-color-scheme:dark){
  :root{
    ${dark.join('\n    ')}
  }
}
/* tokens:end */`;
const { favicon, sheet } = renderIcons(icons, tokens);
const iconBlock = /<template id="todo-icons">[\s\S]*?<\/template>/;
const iconLink = /<link rel="icon" [^>]+>/;
assert.match(before, iconBlock);
assert.match(before, iconLink);
const after = before.replace(block, () => css)
  .replace(iconBlock, () => `<template id="todo-icons">\n${sheet}\n</template>`)
  .replace(iconLink, () => `<link rel="icon" type="image/svg+xml" sizes="any" href="${favicon}">`);
function rows(items, indent, spaced = false) {
  return Object.entries(items).map(([id, item]) => {
    // 기존 파일처럼 항목 하나를 한 줄에 유지한다.
    const value = spaced ? JSON.stringify(item, null, 2).replace(/,\n */g, ', ').replace(/\n */g, '')
      : JSON.stringify(item);
    return ' '.repeat(indent) + JSON.stringify(id) + ': ' + value;
  }).join(',\n');
}
const changes = [];
if (live) {
  const json = `{\n  "tokens": {\n${rows(tokens, 4, true)}\n  },\n  "styles": {\n${rows(styles, 4, true)}\n  }\n}\n`;
  if (json !== saved) changes.push([source, json]);
  console.log(`Forma · 토큰 ${Object.keys(tokens).length}개, 글자 스타일 ${Object.keys(styles).length}개, 아이콘 ${Object.keys(icons).length}개`);
}
if (live || from >= 0) {
  const json = `{\n${rows(icons, 2)}\n}\n`;
  if (json !== savedIcons) changes.push([iconSource, json]);
}
if (before !== after) changes.push([target, after]);
if (process.argv.includes('--check')) {
  assert(!changes.length, '토큰이나 아이콘 원본과 템플릿을 동기화하세요.');
} else {
  // 모든 토큰 참조와 SVG 검증을 마친 뒤에만 기록한다.
  if (live) {
    for (const [file, original] of [[source, saved], [iconSource, savedIcons], [target, before]]) {
      assert(readFileSync(file, 'utf8') === original, '조회 중 로컬 파일이 변경되었습니다. 다시 확인하세요.');
    }
  }
  for (const [file, content] of changes) writeFileSync(file, content);
}
