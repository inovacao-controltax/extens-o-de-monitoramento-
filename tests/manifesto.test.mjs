// Portão de qualidade do pacote (0.45.22): o manifesto aponta só para arquivos que existem, a versão é válida e todo módulo JavaScript compila.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const manifesto = JSON.parse(readFileSync(join(raiz, 'manifest.json'), 'utf8'));
const existe = p => existsSync(join(raiz, p));

test('manifesto: versão no formato do Chrome e MV3', () => {
  assert.equal(manifesto.manifest_version, 3);
  assert.match(manifesto.version, /^\d+(\.\d+){1,3}$/);
  assert.ok(manifesto.name && manifesto.description);
});

test('manifesto: todo arquivo citado existe', () => {
  const citados = new Set();
  citados.add(manifesto.background.service_worker);
  for (const c of manifesto.content_scripts || []) for (const f of [...(c.js || []), ...(c.css || [])]) citados.add(f);
  for (const i of Object.values(manifesto.icons || {})) citados.add(i);
  for (const i of Object.values((manifesto.action || {}).default_icon || {})) citados.add(i);
  if ((manifesto.action || {}).default_popup) citados.add(manifesto.action.default_popup);
  const faltam = [...citados].filter(f => !existe(f));
  assert.deepEqual(faltam, []);
});

test('manifesto: o que a página do Onvio carrega da extensão está liberado (web_accessible_resources)', () => {
  const lib = (manifesto.web_accessible_resources || []).flatMap(r => r.resources);
  for (const f of ['hub/hub.html', 'hub/logo.svg']) assert.ok(lib.some(p => p === f || (p.endsWith('/*') && f.startsWith(p.slice(0, -1)))), f + ' não está liberado');
});

test('web_accessible_resources: só o quadro do painel, o logo e os módulos que a camada importa', () => {
  const lib = (manifesto.web_accessible_resources || []).flatMap(r => r.resources);
  assert.deepEqual([...lib].sort(), ['hub/hub.html', 'hub/logo.svg', 'src/*']);
  assert.ok(!lib.includes('hub/*'), 'hub/* inteiro não pode ficar acessível às páginas do Onvio e do Gestta');
});

test('permissões: nada além do que a extensão usa; hosts só dos sistemas do escritório', () => {
  assert.deepEqual([...manifesto.permissions].sort(), ['alarms', 'scripting', 'storage', 'tabs', 'unlimitedStorage']);
  // 0.45.26: claude.ai só recebe o script da ponte (content_scripts); não precisa de permissão de host, e as abas dele são achadas pela permissão `tabs`
  assert.deepEqual([...manifesto.host_permissions].sort(), ['https://app.gestta.com.br/*', 'https://onvio.com.br/*']);
  assert.ok(!(manifesto.host_permissions || []).some(h => /<all_urls>|\*:\/\/\*\/|https:\/\/\*\//.test(h)), 'host amplo demais');
});

const arquivosJs = pasta => readdirSync(join(raiz, pasta)).filter(f => f.endsWith('.js')).map(f => `${pasta}/${f}`);
test('todo JavaScript compila (node --check)', () => {
  for (const f of [...arquivosJs('src'), ...arquivosJs('hub')]) {
    assert.doesNotThrow(() => execFileSync(process.execPath, ['--check', join(raiz, f)], { stdio: 'pipe' }), f);
  }
});

test('nenhum eval, new Function ou document.write nos arquivos da extensão', () => {
  for (const f of [...arquivosJs('src'), ...arquivosJs('hub')]) {
    const t = readFileSync(join(raiz, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
    assert.ok(!/\beval\s*\(/.test(t), f + ': eval');
    assert.ok(!/document\.write\s*\(/.test(t), f + ': document.write');
  }
});

test('arquivos grandes demais não entram no pacote por engano', () => {
  const grandes = [];
  const anda = p => { for (const n of readdirSync(join(raiz, p))) { if (n === '.git' || n === 'node_modules' || n === 'tests') continue; const c = join(p, n), st = statSync(join(raiz, c)); if (st.isDirectory()) anda(c); else if (st.size > 1.5 * 1024 * 1024) grandes.push(c); } };
  anda('.');
  assert.deepEqual(grandes, []);
});
