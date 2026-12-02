import test from 'node:test';
import assert from 'node:assert/strict';
import { planejarAviso, textoDoAviso, textoDoResumo, noHorario, avisosDe, estadoNovo, AVISOS_PADRAO } from '../src/avisos.js';
import { atualizarHistorico, textoDe } from '../src/historico.js';

const QUA_10H = new Date(2026, 11, 2, 10, 0), SAB_10H = new Date(2026, 11, 5, 10, 0), QUA_20H = new Date(2026, 11, 2, 20, 0);
const mais = (d, min) => new Date(d.getTime() + min * 60000);
const nova = (k, key, texto, extra = {}) => ({ k, key, texto, em: '2026-12-02T12:00:00.000Z', visto: false, ...extra });
const cfg = (a = {}) => ({ avisos: { ligado: true, ...a } });
const plano = (o) => planejarAviso({ hist: { novas: [] }, cfg: cfg(), agora: QUA_10H, leituraEm: 0, estado: estadoNovo({ iniciado: true }), ...o });

test('desligado: nunca avisa e não mexe no estado', () => {
  const r = planejarAviso({ estado: null, hist: { novas: [nova('semEnvio', 'a', 'A: 40 dias sem envio')] }, cfg: { avisos: { ligado: false } }, agora: QUA_10H });
  assert.equal(r.aviso, null); assert.equal(r.motivo, 'desligado'); assert.equal(r.estado.iniciado, false);
});
test('ao ligar, o que já existe não vira aviso; só o que aparecer depois', () => {
  const h1 = { novas: [nova('semEnvio', 'a', 'A: 40 dias sem envio')] };
  const r1 = planejarAviso({ estado: null, hist: h1, cfg: cfg(), agora: QUA_10H });
  assert.equal(r1.aviso, null); assert.equal(r1.motivo, 'inicio'); assert.ok(r1.estado.chaves.a);
  const h2 = { novas: [...h1.novas, nova('semEnvio', 'b', 'B: 50 dias sem envio')] };
  const r2 = planejarAviso({ estado: r1.estado, hist: h2, cfg: cfg(), agora: mais(QUA_10H, 5) });
  assert.equal(r2.motivo, 'novidades'); assert.match(r2.aviso.mensagem, /1 empresa treinada passou do prazo sem usar o portal: B/);
  assert.equal(r2.aviso.titulo, 'Hub de Monitoramento: 1 novidade');
});
test('cada pendência avisa uma vez só', () => {
  const h = { novas: [nova('semEnvio', 'a', 'A: 40 dias sem envio')] };
  const r1 = plano({ hist: h });
  assert.equal(r1.motivo, 'novidades');
  const r2 = plano({ hist: h, estado: r1.estado, agora: mais(QUA_10H, 180) });
  assert.equal(r2.aviso, null); assert.equal(r2.motivo, 'nada');
});
test('fora do horário (sábado, ou depois das 18h) não avisa e guarda para a próxima janela; o que ficou sai quando a janela abre', () => {
  const h = { novas: [nova('permissoes', 'p', 'Fulana: pode anexar documentos não reconhecidos')] };
  const sab = plano({ hist: h, agora: SAB_10H });
  assert.equal(sab.aviso, null); assert.equal(sab.motivo, 'fora-do-horario'); assert.equal(sab.estado.chaves.p, undefined);
  assert.equal(plano({ hist: h, agora: QUA_20H }).motivo, 'fora-do-horario');
  const seg = plano({ hist: h, estado: sab.estado, agora: new Date(2026, 11, 7, 9, 0) });
  assert.equal(seg.motivo, 'novidades'); assert.match(seg.aviso.mensagem, /1 pessoa com a permissão de anexar não reconhecidos no Gestta: Fulana/);
  assert.equal(noHorario(SAB_10H, avisosDe(cfg({ soHorarioUtil: false }))), true);
});
test('no máximo um aviso por intervalo: o que chega no meio tempo vai junto no próximo', () => {
  const h1 = { novas: [nova('nomenclatura', 'n1', 'A: x.pdf')] };
  const r1 = plano({ hist: h1 });
  assert.equal(r1.motivo, 'novidades');
  const h2 = { novas: [...h1.novas, nova('nomenclatura', 'n2', 'B: y.pdf'), nova('nomenclatura', 'n3', 'C: z.pdf')] };
  const r2 = plano({ hist: h2, estado: r1.estado, agora: mais(QUA_10H, 20) });
  assert.equal(r2.aviso, null); assert.equal(r2.motivo, 'intervalo');
  const r3 = plano({ hist: h2, estado: r2.estado, agora: mais(QUA_10H, 61) });
  assert.equal(r3.motivo, 'novidades'); assert.match(r3.aviso.mensagem, /2 arquivos fora do padrão de nome: B, C/);
});
test('já visto no painel e tipo desligado entram como sabidos, sem aviso (e sem inundar se o tipo for ligado depois)', () => {
  const h = { novas: [nova('semEnvio', 'v', 'V: 40 dias sem envio', { visto: true }), nova('pastas', 'p', 'P: pasta "x"')] };
  const r = plano({ hist: h });
  assert.equal(r.aviso, null); assert.ok(r.estado.chaves.v && r.estado.chaves.p);        // pastas está desligado de fábrica
  const depois = plano({ hist: h, estado: r.estado, cfg: cfg({ tipos: { pastas: true } }), agora: mais(QUA_10H, 120) });
  assert.equal(depois.aviso, null);
});
test('leitura parada há mais de 12 h: avisa uma vez por dia', () => {
  const leituraEm = QUA_10H.getTime() - 13 * 3600e3;
  const r1 = plano({ leituraEm });
  assert.equal(r1.motivo, 'novidades'); assert.match(r1.aviso.mensagem, /parada há 13 h/);
  const r2 = plano({ leituraEm, estado: r1.estado, agora: mais(QUA_10H, 120) });
  assert.equal(r2.aviso, null);
  const r3 = plano({ leituraEm, estado: r1.estado, agora: mais(QUA_10H, 25 * 60) });
  assert.equal(r3.motivo, 'novidades');
  assert.equal(plano({ leituraEm: QUA_10H.getTime() - 3 * 3600e3 }).aviso, null);          // leitura de 3 h atrás: normal
  assert.equal(plano({ leituraEm: 0 }).aviso, null);                                       // nunca leu: não é "parada"
});
test('resumo do dia: uma vez por dia, só quando não há novidade para avisar', () => {
  const hist = { novas: [], serie: [{ em: 'x', n: { semEnvio: 4, nomenclatura: 30, pastas: 2 } }] };
  const r1 = plano({ hist, cfg: cfg({ resumoDiario: true }) });
  assert.equal(r1.motivo, 'resumo'); assert.equal(r1.aviso.titulo, 'Hub de Monitoramento: resumo do dia');
  assert.match(r1.aviso.mensagem, /4 sem envio · 30 arquivos fora do padrão/); assert.doesNotMatch(r1.aviso.mensagem, /pastas/);   // pastas desligado
  assert.equal(plano({ hist, cfg: cfg({ resumoDiario: true }), estado: r1.estado, agora: mais(QUA_10H, 300) }).aviso, null);
  assert.match(textoDoResumo({ serie: [{ n: {} }] }, avisosDe(cfg())).mensagem, /Nenhuma pendência/);
});
test('texto: até 3 nomes por tipo, "e mais N", plural certo, ordem por importância', () => {
  const itens = ['A', 'B', 'C', 'D', 'E'].map(n => ({ k: 'semEnvio', texto: `${n}: 40 dias sem envio` })).concat({ k: 'permissoes', texto: 'Zé: pode anexar documentos não reconhecidos' });
  const t = textoDoAviso(itens);
  assert.equal(t.titulo, 'Hub de Monitoramento: 6 novidades');
  const [l1, l2] = t.mensagem.split('\n');
  assert.match(l1, /^1 pessoa com a permissão/); assert.match(l2, /^5 empresas treinadas passaram do prazo sem usar o portal: A, B, C e mais 2$/);
});
test('histórico: a permissão indevida do Gestta tem texto e entra como novidade', () => {
  assert.equal(textoDe('permissoes', { nome: 'Fulana' }), 'Fulana: pode anexar documentos não reconhecidos');
  const h0 = atualizarHistorico(null, { permissoes: [] }, new Date('2026-12-01T10:00:00Z'), { prontos: new Set(['permissoes']) });
  const h1 = atualizarHistorico(h0, { permissoes: [{ nome: 'Fulana', id: '1' }] }, new Date('2026-12-02T10:00:00Z'), { prontos: new Set(['permissoes']), fontes: 'x' });
  assert.equal(h1.novas.length, 1); assert.equal(h1.novas[0].k, 'permissoes');
});
test('padrões: de fábrica desligado, sem pastas nem notificações, dia útil das 8 às 18, 1 hora', () => {
  const a = avisosDe({});
  assert.equal(a.ligado, false); assert.equal(a.tipos.pastas, false); assert.equal(a.tipos.notificacoes, false); assert.equal(a.tipos.semEnvio, true);
  assert.equal(a.inicio, 8); assert.equal(a.fim, 18); assert.equal(a.intervaloMin, 60); assert.equal(AVISOS_PADRAO.resumoDiario, false);
});
