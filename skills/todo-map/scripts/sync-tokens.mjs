// 포르마 토큰을 독립 실행형 HTML 안에 넣는다. 배포 검사에서는 파일을 쓰지 않는다.
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { extractIcons, renderIcons } from './icons.mjs';

const source = new URL('../tokens.json', import.meta.url);
const target = new URL('../template.html', import.meta.url);
const { tokens, styles } = JSON.parse(readFileSync(source, 'utf8'));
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
const before = readFileSync(target, 'utf8');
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
const iconSource = new URL('../icons.json', import.meta.url);
const from = process.argv.indexOf('--from-forma');
const icons = from < 0 ? JSON.parse(readFileSync(iconSource, 'utf8'))
  : extractIcons(JSON.parse(readFileSync(process.argv[from + 1], 'utf8')));
const { favicon, sheet } = renderIcons(icons, tokens);
const iconBlock = /<template id="todo-icons">[\s\S]*?<\/template>/;
const iconLink = /<link rel="icon" [^>]+>/;
assert.match(before, iconBlock);
assert.match(before, iconLink);
const after = before.replace(block, () => css)
  .replace(iconBlock, () => `<template id="todo-icons">\n${sheet}\n</template>`)
  .replace(iconLink, () => `<link rel="icon" type="image/svg+xml" sizes="any" href="${favicon}">`);
if (process.argv.includes('--check')) {
  assert(before === after, '토큰이나 아이콘 변경 후 node scripts/sync-tokens.mjs를 실행하세요.');
} else {
  if (from >= 0) {
    const rows = Object.entries(icons).map(([id, icon]) => `  "${id}": ${JSON.stringify(icon)}`);
    writeFileSync(iconSource, '{\n' + rows.join(',\n') + '\n}\n');
  }
  if (before !== after) writeFileSync(target, after);
}
