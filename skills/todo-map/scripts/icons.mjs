// Forma 컴포넌트 조회 결과에서 벡터와 토큰 참조만 가져온다.
import assert from 'node:assert/strict';

export function extractIcons({ components }) {
  const result = {};
  for (const [id, { tree }] of Object.entries(components)) {
    if (!/^(?:todo-logo|logo-\d+|icon-[a-z0-9-]+)$/.test(id)) continue;
    const [path] = tree.children;
    assert(tree.w === tree.h && tree.children.length === 1 && path.type === 'path', id);
    const { vector, x, y, w, h, strokeWidth, bindings } = path;
    assert(vector.cap === 'round' && vector.join === 'round' && vector.rule === 'nonzero', id);
    result[id] = {
      size: tree.w, x, y, d: vector.d,
      ...(w !== vector.w || h !== vector.h ? { scale: [w / vector.w, h / vector.h] } : {}),
      ...(tree.fill !== 'none' ? { background: tree.bindings.background, radius: tree.radius } : {}),
      ...(path.stroke === 'none' ? { fill: bindings.background } :
        { stroke: bindings.stroke, width: bindings.strokeWidth ?? strokeWidth })
    };
  }
  return result;
}

export function renderIcons(icons, tokens) {
  for (const id of ['todo-logo', 'logo-16', 'logo-34', 'logo-64',
    ...('folder signup bell sliders search calendar-f0 calendar-f1 calendar-f2 next arrow ' +
      'add insert sub enter check done edit more prev-day next-day collapse expand dropdown image photo download')
      .split(' ').map(name => 'icon-' + name)]) {
    assert(Object.hasOwn(icons, id), '누락된 아이콘 ' + id);
  }
  const color = (id, dark = false) => {
    while (tokens[id]?.alias) id = tokens[id].alias;
    assert.equal(tokens[id]?.type, 'color', id);
    return dark ? tokens[id].dark : tokens[id].value;
  };
  const svg = id => {
    const { size, x, y, d, scale, stroke, width, fill, background, radius } = icons[id];
    assert.match(id, /^[a-z0-9-]+$/);
    assert.match(d, /^[MmLlHhVvCcSsQqTtAaZz0-9., +eE-]+$/);
    assert([size, x, y, ...(scale ?? [])].every(Number.isFinite), id);
    const transform = `translate(${x} ${y})` + (scale ? ` scale(${scale.join(' ')})` : '');
    const token = stroke ?? fill;
    color(token);
    let paint = `var(--icon-color,var(--${token}))`;
    let body = '';
    if (background) {
      // 로고는 독립 이미지로 열리므로 CSS 변수를 실제 색으로 변환한다.
      assert(Number.isFinite(radius), id);
      body = `<style>@media(prefers-color-scheme:dark){rect{fill:${color(background,true)}}path{stroke:${color(token,true)}}}</style>` +
        `<rect width="${size}" height="${size}" rx="${radius}" fill="${color(background)}"/>`;
      paint = color(token);
    }
    let attrs = `fill="${paint}"`;
    if (stroke) {
      if (!Number.isFinite(width)) assert.equal(tokens[width]?.type, 'stroke', id);
      const weight = Number.isFinite(width) ? width : `var(--${width})`;
      attrs = `fill="none" stroke="${paint}" stroke-width="${weight}" stroke-linecap="round" stroke-linejoin="round"`;
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" data-icon="${id}" aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${body}<path d="${d}" transform="${transform}" ${attrs}/></svg>`;
  };
  const favicon = 'data:image/svg+xml,' + encodeURIComponent(svg('logo-16'));
  const sheet = Object.keys(icons).filter(id => id !== 'logo-16').map(svg).join('\n');
  return { favicon, sheet };
}
