import test from 'node:test';
import assert from 'node:assert/strict';
import { treinadosParaConfig, MOTIVOS } from '../src/hub-treinados.js';

test('resposta do Hub vira lista da configuração: CNPJ válido, setores conhecidos, sem repetir', () => {
  const { rows, descartadas } = treinadosParaConfig([
    { empresa: 'Alfa', cnpj: '11.222.333/0001-81', treinadoEm: '2026-10-09', demanda: ['Pessoal', 'Fiscal', 'Outro'] },
    { empresa: 'Alfa de novo', cnpj: '11222333000181', treinadoEm: '2026-10-10', demanda: ['Fiscal'] },
    { empresa: 'Sem CNPJ', cnpj: '123', demanda: ['Fiscal'] },
    { empresa: 'Sem data', cnpj: '12.ABC.345/01DE-35', treinadoEm: 'ontem', demanda: [] },
  ]);
  assert.deepEqual(rows.map(r => [r.empresa, r.cnpj, r.treinadoEm, r.demanda]), [
    ['Alfa', '11222333000181', '2026-10-09', ['Pessoal', 'Fiscal']],
    ['Sem data', '12ABC34501DE35', '', []],
  ]);
  assert.deepEqual(descartadas, ['Sem CNPJ']);
});
test('entrada inválida não quebra', () => {
  assert.deepEqual(treinadosParaConfig(null), { rows: [], descartadas: [] });
  assert.deepEqual(treinadosParaConfig([null, {}]).rows, []);
});
test('todo motivo de falha tem texto em português para a tela', () => {
  for (const m of ['sem-codigo', 'sem-hub', 'sem-ponte', 'token', 'sem-resposta', 'acao']) assert.ok(MOTIVOS[m] && MOTIVOS[m].length > 20, m);
});

// Josué, 30/11/2026: "a Technort nem está treinada, pois está sem contato do cliente"; "só treinadas 100%"; "e com contatos cadastrados"
import { conferirTreinada, puxarTreinados } from '../src/hub-treinados.js';
test('treinada = contato em todo setor com demanda e todos com o treinamento concluído', () => {
  const row = { empresa: 'X', cnpj: '05276701000171', demanda: ['Pessoal'] };
  const pessoal = { setores: ['Pessoal'], treinado: true };
  assert.deepEqual(conferirTreinada(row, [pessoal], ['Pessoal', 'Fiscal']), { ok: false, motivo: 'sem contato do cliente em Fiscal' });
  assert.equal(conferirTreinada(row, [], ['Pessoal']).motivo, 'sem contato do cliente cadastrado');
  assert.equal(conferirTreinada(row, [pessoal, { setores: ['Fiscal'], treinado: false }], ['Pessoal', 'Fiscal']).motivo, '1 contato sem o treinamento concluído');
  assert.equal(conferirTreinada(row, [pessoal, { setores: ['Fiscal', 'Pessoal'], treinado: true }], ['Pessoal', 'Fiscal']).ok, true);
  assert.equal(conferirTreinada(row, [pessoal], []).ok, true);                          // sem a demanda do Hub: valem os setores que o Hub mandou
});
test('puxar do Hub: quem não fecha a regra fica de fora (com o motivo) e a lista pode ficar vazia', async () => {
  const guardado = { 'monitor-config': { hubCodigo: 'abc', trained: [{ empresa: 'Antiga', cnpj: '11222333000181' }] } };
  const respostas = {
    'puxar-treinados': { ok: true, treinados: [{ empresa: 'TECHNORT SOLUTIONS LTDA', cnpj: '05.276.701/0001-71', treinadoEm: '2026-10-20', demanda: ['Pessoal'] }] },
    'puxar-demanda': { ok: true, demanda: [{ raiz: '05276701', setores: ['Pessoal', 'Fiscal'] }] },
    'puxar-contatos': { ok: true, contatos: [{ nome: 'A', email: 'a@x.com', setores: ['Pessoal'], treinado: true }] },
  };
  globalThis.chrome = {
    runtime: { sendMessage: async m => respostas[m.tipo] },
    storage: { local: { get: async k => { const ks = Array.isArray(k) ? k : [k]; return Object.fromEntries(ks.filter(x => x in guardado).map(x => [x, guardado[x]])); }, set: async o => Object.assign(guardado, o) } },
  };
  const r = await puxarTreinados();
  assert.equal(r.ok, true); assert.equal(r.n, 0); assert.equal(r.regra, 3); assert.equal(r.fonte, 'contatos');
  assert.deepEqual(r.fora.map(f => [f.empresa, f.motivo]), [['TECHNORT SOLUTIONS LTDA', 'sem contato do cliente em Fiscal']]);
  assert.deepEqual(guardado['monitor-config'].trained, []);                              // a Technort não fica, e a lista antiga não volta
});

// Hub 471 (Josué, 01/12/2026: "a lista está no Hub, ela vai pegar da lista do Hub as empresas e ver se elas utilizaram o portal")
test('lista "Só as 100%" do Portal: vale como está, sem a conferência dos contatos', async () => {
  const guardado = { 'monitor-config': { hubCodigo: 'abc', trained: [] } };
  const respostas = {
    'puxar-treinados': { ok: true, fonte: 'portal', listaEm: '2026-12-01T10:00:00.000Z', treinados: [{ empresa: 'EMPRESA GAMA LTDA', cnpj: '11.222.333/0001-81', treinadoEm: '2026-11-10', demanda: ['Pessoal', 'Fiscal'] }] },
    'puxar-demanda': { ok: true, demanda: [{ raiz: '11222333', setores: ['Pessoal', 'Fiscal', 'Contábil'] }] },
    'puxar-contatos': { ok: true, contatos: [] },                                         // nem é perguntado: a lista do Portal manda
  };
  let pediuContatos = 0;
  globalThis.chrome = {
    runtime: { sendMessage: async m => { if (m.tipo === 'puxar-contatos') pediuContatos++; return respostas[m.tipo]; } },
    storage: { local: { get: async k => { const ks = Array.isArray(k) ? k : [k]; return Object.fromEntries(ks.filter(x => x in guardado).map(x => [x, guardado[x]])); }, set: async o => Object.assign(guardado, o) } },
  };
  const r = await puxarTreinados();
  assert.equal(r.ok, true, JSON.stringify(r)); assert.equal(r.fonte, 'portal'); assert.equal(r.n, 1); assert.equal(r.regra, 3); assert.equal(pediuContatos, 0);
  assert.deepEqual(guardado['monitor-config'].trained.map(t => [t.empresa, t.treinadoEm]), [['EMPRESA GAMA LTDA', '2026-11-10']]);
});
test('lista do Portal vazia: vale vazia (nenhuma empresa 100% agora), não mantém a antiga', async () => {
  const guardado = { 'monitor-config': { hubCodigo: 'abc', trained: [{ empresa: 'Antiga', cnpj: '11222333000181' }] } };
  globalThis.chrome = {
    runtime: { sendMessage: async m => ({ 'puxar-treinados': { ok: true, fonte: 'portal', treinados: [] }, 'puxar-demanda': { ok: true, demanda: [] } })[m.tipo] },
    storage: { local: { get: async k => { const ks = Array.isArray(k) ? k : [k]; return Object.fromEntries(ks.filter(x => x in guardado).map(x => [x, guardado[x]])); }, set: async o => Object.assign(guardado, o) } },
  };
  const r = await puxarTreinados();
  assert.equal(r.ok, true); assert.equal(r.n, 0); assert.deepEqual(guardado['monitor-config'].trained, []);
});
