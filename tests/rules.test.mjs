import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_CONFIG } from '../src/config.js';
import { setorDaPasta, checkNomenclatura, checkPastas, checkSemEnvio, checkNotificacoes, analyze } from '../src/rules.js';

const NOW = new Date('2026-11-25T15:00:00Z');
const cfg = { ...DEFAULT_CONFIG, diasSemEnvio: 30, trained: [] };
const doc = (o = {}) => ({ empresa: 'A', cnpj: '1', pasta: 'Fiscal/2026/11', arquivo: '11-2026 NFE x.pdf', data: '2026-11-20', origem: 'cliente', ...o });

test('setor pela pasta, sem diferenciar acento e maiúscula', () => {
  assert.equal(setorDaPasta('contabil/2026'), 'Contábil');
  assert.equal(setorDaPasta('Fiscal'), 'Fiscal');
  assert.equal(setorDaPasta('Docs Diversos/x'), 'Outro');
});
test('nomenclatura: só cliente, só nomes fora do padrão', () => {
  const r = checkNomenclatura([doc(), doc({ arquivo: 'scan0001.pdf' }), doc({ arquivo: 'qualquer.pdf', origem: 'escritorio' })], cfg);
  assert.equal(r.length, 1);
  assert.equal(r[0].arquivo, 'scan0001.pdf');
  assert.equal(r[0].setor, 'Fiscal');
});
test('nomenclatura: regex inválido não quebra nem acusa tudo', () => {
  assert.deepEqual(checkNomenclatura([doc({ arquivo: 'x' })], { ...cfg, filePattern: '(' }), []);
});
test('pastas: agrupa por empresa e pasta, ignora permitidas e raiz', () => {
  const r = checkPastas([doc({ pasta: 'FISCAL/x' }), doc({ pasta: 'NOVA PASTA' }), doc({ pasta: 'nova pasta/b' }), doc({ pasta: '' })], cfg);
  assert.deepEqual(r, [{ empresa: 'A', cnpj: '1', pasta: 'NOVA PASTA', arquivos: 2 }]);
});
test('sem envio: limite de dias é "maior que", não "maior ou igual"', () => {
  const t = [{ empresa: 'A', cnpj: '1', treinadoEm: '2026-01-01', demanda: ['Fiscal'] }];
  const em = n => [doc({ data: new Date(NOW - n * 864e5).toISOString().slice(0, 10) })];
  assert.equal(checkSemEnvio(em(30), t, cfg, NOW).length, 0);
  const r = checkSemEnvio(em(31), t, cfg, NOW);
  assert.equal(r.length, 1); assert.equal(r[0].dias, 31);
});
test('sem envio: nunca usou desde o treinamento entra depois da carência de 30 dias; recém-treinado fica em carência', () => {
  const t = [
    { empresa: 'Velho', cnpj: '2', treinadoEm: '2026-08-01', demanda: [] },
    { empresa: 'Novo', cnpj: '3', treinadoEm: '2026-11-15', demanda: [] },
    { empresa: 'SemData', cnpj: '4', treinadoEm: '', demanda: [] },
  ];
  const r = checkSemEnvio([], t, cfg, NOW);
  assert.deepEqual(r.map(x => x.empresa), ['Velho', 'SemData']);
  assert.equal(r[0].dias, null);
});
test('sem envio: envio do escritório não conta como envio do cliente', () => {
  const t = [{ empresa: 'A', cnpj: '1', treinadoEm: '2026-01-01', demanda: [] }];
  assert.equal(checkSemEnvio([doc({ origem: 'escritorio' })], t, cfg, NOW).length, 1);
});
test('sem envio: respeita os dias da configuração', () => {
  const t = [{ empresa: 'A', cnpj: '1', treinadoEm: '2026-01-01', demanda: [] }];
  const d = [doc({ data: '2026-11-05' })]; // 20 dias
  assert.equal(checkSemEnvio(d, t, { ...cfg, diasSemEnvio: 15 }, NOW).length, 1);
  assert.equal(checkSemEnvio(d, t, { ...cfg, diasSemEnvio: 25 }, NOW).length, 0);
});
test('notificações: aviso desligado com tarefas; ignora quem não tem tarefa', () => {
  const r = checkNotificacoes([
    { nome: 'A', notificaTarefa: false, tarefasAtivas: 2 }, { nome: 'B', notificaTarefa: true, tarefasAtivas: 9 },
    { nome: 'C', notificaTarefa: false, tarefasAtivas: 0 }, { nome: 'D', notificaTarefa: false, tarefasAtivas: 7 },
  ]);
  assert.deepEqual(r.map(x => x.nome), ['D', 'A']);
});
test('analyze: usa treinados da configuração; se vazio, os do snapshot', () => {
  const snap = { docs: [], trained: [{ empresa: 'S', cnpj: '9', treinadoEm: '2026-01-01', demanda: [] }], users: [] };
  assert.equal(analyze(snap, cfg, NOW).semEnvio[0].empresa, 'S');
  const c2 = { ...cfg, trained: [{ empresa: 'C', cnpj: '8', treinadoEm: '2026-01-01', demanda: [] }] };
  assert.equal(analyze(snap, c2, NOW).semEnvio[0].empresa, 'C');
});

test('pastas: projeto que só entrou pelo nome (sem arquivo lido) conta 0 arquivos', () => {
  const r = checkPastas([doc({ pasta: 'Docs Diversos', arquivo: '', origem: 'sistema' })], cfg);
  assert.deepEqual(r, [{ empresa: 'A', cnpj: '1', pasta: 'Docs Diversos', arquivos: 0 }]);
});

import { demandaDe } from '../src/rules.js';
import { demandaParaMapa } from '../src/hub-treinados.js';
test('demanda do Hub: parada sem demanda não alerta; sem informação do Hub continua alertando', () => {
  const now = new Date('2026-11-26T12:00:00Z');
  const t = [{ empresa: 'A', cnpj: '11222333000181', treinadoEm: '2026-01-01', demanda: ['Pessoal'] }];
  const cfg = { diasSemEnvio: 90 };
  assert.equal(checkSemEnvio([], t, cfg, now).length, 1);                                         // sem Hub: alerta (nunca se presume sem demanda)
  assert.equal(checkSemEnvio([], t, cfg, now, {}, { '11222333': [] }).length, 0);                  // Hub: sem demanda em nenhum setor
  assert.equal(checkSemEnvio([], t, cfg, now, {}, { '11222333': ['Fiscal'] }).length, 1);          // com demanda: alerta
  assert.equal(checkSemEnvio([], t, cfg, now, {}, { '99999999': [] }).length, 1);                  // empresa que o Hub não conhece: alerta
  assert.deepEqual(demandaDe({ '11222333': ['Fiscal'] }, '11.222.333/0002-62'), { comDemanda: true, setoresDemanda: ['Fiscal'] });
  assert.equal(demandaDe(null, '11222333000181').comDemanda, null);
  assert.deepEqual(demandaParaMapa([{ raiz: '11222333', setores: ['Fiscal', 'Financeiro'] }, { raiz: '11222333', setores: ['Pessoal'] }, { raiz: 'x', setores: [] }]), { '11222333': ['Fiscal', 'Pessoal'] });
});

test('pastas fora do padrão: guarda se o Onvio diz que a pasta está vazia (0 arquivos lidos não prova isso)', () => {
  const docs = [
    { empresa: 'A', cnpj: '1', pasta: 'zlkx-c', arquivo: '', origem: 'sistema', pastaId: 'p1', pastaTipo: 'Projects', vazia: true, podeExcluir: true },
    { empresa: 'B', cnpj: '2', pasta: 'zlkx-c', arquivo: '', origem: 'sistema', pastaId: 'p2', pastaTipo: 'Projects', vazia: false, podeExcluir: true },
    { empresa: 'C', cnpj: '3', pasta: 'zlkx-c', arquivo: '', origem: 'sistema', pastaId: 'p3', pastaTipo: 'Projects', vazia: null, podeExcluir: null },
  ];
  const r = checkPastas(docs, { allowedFolders: ['Fiscal'] });
  assert.deepEqual(r.map(x => [x.empresa, x.vazia, x.podeExcluir, x.pastaId]), [['A', true, true, 'p1'], ['B', false, true, 'p2'], ['C', null, null, 'p3']]);
});

// Uso de antes do treinamento não conta (Josué, 30/11/2026): a empresa treinada há 33 dias e com último uso há 142 dias não está "142 dias sem envio"
import { statusEnvio as statusEnvioT, checkSemEnvio as checkSemEnvioT } from '../src/rules.js';
test('treinamento: uso anterior ao treinamento não conta, e os dias vêm do treinamento', () => {
  const agora = new Date('2026-11-30T12:00:00Z');
  const t = [{ empresa: 'Clean Tec', cnpj: '11227086000106', treinadoEm: '2026-10-28', demanda: ['Pessoal'] }];
  const r = statusEnvioT([], t, agora, { '11227086000106': '2026-07-11' })[0];      // último uso em 11/07, treinada em 28/10
  assert.equal(r.dias, null);
  assert.equal(r.semUsoDesdeTreino, true);
  assert.equal(r.desdeTreinoDias, 33);
  assert.equal(r.usoAnteriorDias, 142);
  const cfg = { diasSemEnvio: 90 };
  const alerta = checkSemEnvioT([], t, cfg, agora, { '11227086000106': '2026-07-11' });
  assert.equal(alerta.length, 1, 'nunca usou desde o treinamento e já passou a carência de 30 dias: aparece (limite 90 não vale para isso)');
  assert.equal(checkSemEnvioT([], [{ ...t[0], treinadoEm: '2026-11-15' }], cfg, agora, {}).length, 0, 'treinada há 15 dias: carência');
  assert.equal(checkSemEnvioT([], [{ ...t[0], treinadoEm: '2026-10-31' }], cfg, agora, {}).length, 1, 'treinada há 30 dias: sai da carência');
  assert.equal(alerta[0].desdeTreinoDias, 33);
  const doisNunca = checkSemEnvioT([], [...t, { empresa: 'Antiga', cnpj: '45723174000110', treinadoEm: '2026-06-01', demanda: ['Pessoal'] }], cfg, agora, {});
  assert.equal(doisNunca[0].empresa, 'Antiga', 'treinada há mais tempo e sem uso vem primeiro');
  assert.equal(checkSemEnvioT([], [{ ...t[0], treinadoEm: '2026-10-28' }], cfg, agora, { '11227086000106': '2026-11-20' }).length, 0, 'usou depois do treino, dentro do limite: não aparece');
  const usou = statusEnvioT([], t, agora, { '11227086000106': '2026-11-10' })[0];      // usou depois do treinamento
  assert.equal(usou.dias, 20);
  assert.equal(usou.semUsoDesdeTreino, false);
  const semData = statusEnvioT([], [{ ...t[0], treinadoEm: '' }], agora, { '11227086000106': '2026-07-11' })[0];
  assert.equal(semData.dias, 142, 'sem data de treinamento, todo uso vale');
  assert.equal(semData.desdeTreinoDias, null);
});

test('sem envio: treinada parada sem demanda no Hub não aparece; com demanda aparece; sem a conferência aparece marcada como não conferida', () => {
  const t = [{ empresa: 'A', cnpj: '11222333000181', treinadoEm: '2026-09-01', demanda: ['Pessoal'] }];
  const hoje = new Date('2026-12-02T12:00:00Z'), cfg = { diasSemEnvio: 30, carenciaTreinoDias: 30 };
  const sem = checkSemEnvio([], t, cfg, hoje, {}, { '11222333': [] });
  assert.equal(sem.length, 0);                                            // o Hub diz: nenhum setor com demanda
  const com = checkSemEnvio([], t, cfg, hoje, {}, { '11222333': ['Pessoal', 'Fiscal'] });
  assert.equal(com.length, 1); assert.equal(com[0].comDemanda, true); assert.deepEqual(com[0].setoresDemanda, ['Pessoal', 'Fiscal']);
  const nada = checkSemEnvio([], t, cfg, hoje, {}, null);
  assert.equal(nada.length, 1); assert.equal(nada[0].comDemanda, null);   // não conferida: aparece, e a tela diz que não foi conferida
});
