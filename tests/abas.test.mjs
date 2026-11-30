import test from 'node:test';
import assert from 'node:assert/strict';

// Chrome simulado: abas em memória; a aba criada "carrega" na hora no endereço pedido (ou no login, se `semLogin`)
function chromeFalso({ abas = [], semLogin = false, desligado = false } = {}) {
  let id = 100; const criadas = [], sess = {};
  globalThis.chrome = {
    tabs: {
      query: async ({ url }) => abas.filter(t => new RegExp('^' + url.replace(/[.]/g, '\\.').replace('*', '.*')).test(t.url)),
      create: async ({ url, active }) => { const t = { id: ++id, url: semLogin ? (url.includes('gestta') ? 'https://app.gestta.com.br/#/login' : 'https://auth.exemplo.com/login') : url, status: 'complete', active }; abas.push(t); criadas.push(t); return t; },
      update: async () => ({}), get: async i => abas.find(t => t.id === i),
    },
    storage: { session: { get: async k => ({ [k]: sess[k] }), set: async o => Object.assign(sess, o) },
      local: { get: async () => ({ 'monitor-config': desligado ? { abasPorTras: false } : undefined }) } },
  };
  return { criadas };
}
const carregar = async () => import('../src/abas.js?' + Math.random());

test('sem aba do sistema: abre por trás (sem foco) e devolve a aba; com aba, usa a que existe', async () => {
  const c = chromeFalso({ abas: [{ id: 1, url: 'https://onvio.com.br/br-portal-do-cliente/', status: 'complete', active: true }] });
  const { garantirAba, avisoAba } = await carregar();
  const g = await garantirAba('gestta', { esperaMs: 3000 });
  assert.equal(c.criadas.length, 1); assert.equal(c.criadas[0].active, false); assert.equal(g.aberta, true); assert.ok(!g.login);
  assert.match(avisoAba('gestta', g), /Abri o Gestta numa aba por trás/);
  const o = await garantirAba('onvio');
  assert.equal(o.aberta, false); assert.equal(o.tab.id, 1); assert.equal(c.criadas.length, 1);
});
test('dois pedidos juntos abrem uma aba só', async () => {
  const c = chromeFalso();
  const { garantirAba } = await carregar();
  await Promise.all([garantirAba('gestta', { esperaMs: 3000 }), garantirAba('gestta', { esperaMs: 3000 })]);
  assert.equal(c.criadas.length, 1);
});
test('caiu no login: avisa e não finge que deu certo', async () => {
  chromeFalso({ semLogin: true });
  const { garantirAba, avisoAba } = await carregar();
  const g = await garantirAba('gestta', { esperaMs: 3000 });
  assert.equal(g.login, true); assert.match(avisoAba('gestta', g), /pede login/);
});
test('desligado em Coleta: não abre nada', async () => {
  const c = chromeFalso({ desligado: true });
  const { garantirAba, avisoAba } = await carregar();
  const g = await garantirAba('onvio', { esperaMs: 3000 });
  assert.equal(c.criadas.length, 0); assert.equal(g.erro, 'desligado'); assert.match(avisoAba('onvio', g), /desligado/);
});
