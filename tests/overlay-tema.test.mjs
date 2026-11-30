import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// O aviso de carregando tem de ter as duas aparências (Josué, 30/11/2026: "deixe a cor clara no modo claro"). Na 0.39.6 as regras do tema claro
// foram apagadas por engano ao mexer na posição; este teste impede que isso volte a passar sem aviso.
const css = readFileSync(new URL('../src/overlay.js', import.meta.url), 'utf8');
test('aviso de carregando: regras do tema claro presentes e depois das regras base', () => {
  const base = css.indexOf('#cv{pointer-events:auto'), claro = css.indexOf('#cv[data-t="light"]{background:#fff');
  assert.ok(base > 0, 'regra base do aviso');
  assert.ok(claro > base, 'tema claro depois da base');
  assert.match(css, /#cv\[data-t="light"\] \.cvs\{/);
});
test('aviso de carregando: só o anel girando, sem texto nem barra (Josué, 30/11/2026)', () => {
  assert.match(css, /<div id="cv"[^>]*><div class="cvs" aria-hidden="true"><\/div><\/div>/);
  assert.doesNotMatch(css, /id="cvt"|id="cvb"/);
  assert.match(css, /cv\.addEventListener\('click'/);
});
test('aviso de carregando: o painel guarda o tema e a camada o aplica', () => {
  assert.match(css, /monitor-tema/);
  assert.match(css, /cv\.dataset\.t = /);
  const hub = readFileSync(new URL('../hub/hub.js', import.meta.url), 'utf8');
  assert.match(hub, /'monitor-tema'/);
  assert.match(hub, /guardarTemaParaCamada\(\);/);
});
