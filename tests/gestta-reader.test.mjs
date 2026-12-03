import test from 'node:test';
import assert from 'node:assert/strict';
import { GESTTA_API as G, leituraPermitida, rotuloGestta, criarLeitor, listarFuncionarios, candidatosNotificacao, escolherCampo, valorNoCaminho, contarTarefasAtivas, janelaAtiva, lerFuncionarios, diagnosticarGestta, textoRelatorioGestta, codigosPermissao, escolherPermissao, ehAdministrador, lerPermissoes, mesclarPermissoes } from '../src/gestta-reader.js';
import { checkPermNaoReconhecido } from '../src/rules.js';
import { AuthError } from '../src/onvio-reader.js';

const id = n => String(n).padStart(24, 'a');
const user = (n, o = {}) => ({ _id: id(n), name: 'Func ' + n, email: `f${n}@x.com`, role: n % 10 === 0 ? 'ROLE_MANAGER' : 'ROLE_USER', active: true, root: false, company_departments: [{ name: 'Pessoal' }],
  permissions: { admin: true }, attempt: 3, last_login: '2026-11-01', notifications: { task_received: n % 3 !== 0, daily_summary: true }, notify_whatsapp: false, ...o });
function fakeGestta({ n = 150, semNotificacao = false, semTotal = false, lista403 = false, tarefas = i => i % 4 } = {}) {
  const usuarios = Array.from({ length: n }, (_, i) => user(i + 1, semNotificacao ? { notifications: undefined, notify_whatsapp: undefined } : {}));
  usuarios[4].active = false;
  const chamadas = [];
  const bruto = async (metodo, url, corpo) => {
    chamadas.push(`${metodo} ${url}`);
    const u = new URL(url), p = u.pathname, j = o => ({ status: 200, ct: 'application/json', body: JSON.stringify(o) });
    if (p === '/core/company/user/me') return j({ _id: id(999), role: 'ROLE_ADMIN', company_departments: [{}, {}], permissions: { x: 1 } });
    if (p === '/admin/company/user') { if (lista403) return { status: 403, ct: 'application/json', body: '{}' }; const pg = +u.searchParams.get('page'), a = usuarios.filter(x => x.active !== false || true); return j({ items: a.slice((pg - 1) * 100, pg * 100), total: a.length }); }
    const m = /^\/admin\/company\/user\/([0-9a-f]{24})$/.exec(p);
    if (m) { const x = usuarios.find(y => y._id === m[1]); return x ? j(x) : { status: 404, ct: 'text/plain', body: '' }; }
    if (p === '/core/customer/task/search') { const i = parseInt(corpo.company_user[0].slice(-3), 16) || 0; return j(semTotal ? { items: [] } : { total: tarefas(i), items: [] }); }
    return { status: 404, ct: 'text/plain', body: '' };
  };
  bruto.chamadas = chamadas; bruto.usuarios = usuarios;
  return bruto;
}

test('lista fechada do Gestta: só estas leituras', () => {
  assert.equal(leituraPermitida('GET', `${G}/core/company/user/me`), true);
  assert.equal(leituraPermitida('GET', `${G}/admin/company/user?active=true&page=1`), true);
  assert.equal(leituraPermitida('GET', `${G}/admin/company/user/${id(1)}`), true);
  assert.equal(leituraPermitida('POST', `${G}/core/customer/task/search`, { page: 1, limit: 1, company_user: ['x'] }), true);
  assert.equal(leituraPermitida('POST', `${G}/core/customer/task/search`, { limit: 500 }), false);
  assert.equal(leituraPermitida('POST', `${G}/core/customer/task/search`, { limit: 1, qualquer: 1 }), false);
  assert.equal(leituraPermitida('PUT', `${G}/admin/company/user/${id(1)}`, {}), false);
  assert.equal(leituraPermitida('DELETE', `${G}/admin/company/user/${id(1)}`), false);
  assert.equal(leituraPermitida('GET', `${G}/admin/company/user/${id(1)}/permissions`), false);
  assert.equal(leituraPermitida('GET', `${G}/core/company/user/timesheet`), false);
  assert.equal(leituraPermitida('GET', 'https://evil.com/admin/company/user'), false);
  assert.equal(leituraPermitida('GET', 'https://api.gestta.com.br.evil.com/admin/company/user'), false);
});
test('leitor: recusa antes de chamar, sem sessão vira AuthError, 503/429 tentam de novo, e o registro não tem ids', async () => {
  let chamou = false;
  await assert.rejects(() => criarLeitor(async () => { chamou = true; return {}; })('DELETE', `${G}/admin/company/user/${id(1)}`), /não permitida/);
  assert.equal(chamou, false);
  await assert.rejects(() => criarLeitor(async () => ({ status: 401, ct: '', body: '', semSessao: true }))('GET', `${G}/core/company/user/me`), AuthError);
  let n = 0; const esperas = [], log = [];
  const l = criarLeitor(async () => (++n === 1 ? { status: 429, ct: '', body: '' } : { status: 200, ct: 'application/json', body: '{"ok":1}' }), { espera: async ms => esperas.push(ms), onChamada: c => log.push(c) });
  assert.deepEqual(await l('GET', `${G}/admin/company/user/${id(7)}?x=1`), { ok: 1 });
  assert.deepEqual(esperas, [3000]);
  assert.equal(log[0].rota, 'GET /admin/company/user/{id}?x'); assert.ok(!JSON.stringify(log).includes(id(7)));
  assert.equal(rotuloGestta(`${G}/admin/company/user/${id(3)}`), '/admin/company/user/{id}');
});
test('funcionários: pagina (150), sem repetir, só campos seguros', async () => {
  const l = criarLeitor(fakeGestta());
  const f = await listarFuncionarios(l);
  assert.equal(f.length, 150); assert.equal(new Set(f.map(x => x.id)).size, 150);
  assert.deepEqual(Object.keys(f[0]).sort(), ['ativo', 'email', 'id', 'nome', 'raiz', 'role', 'setores']);
  assert.ok(!JSON.stringify(f).includes('last_login') && !JSON.stringify(f).includes('permissions'));
});
test('notificação: acha os campos booleanos, ignora o sensível e só escolhe sozinho se houver um candidato forte', () => {
  const d = user(1);
  const c = candidatosNotificacao(d);
  assert.deepEqual(c.map(x => x.caminho).sort(), ['notifications.daily_summary', 'notifications.task_received', 'notify_whatsapp']);
  assert.equal(c.find(x => x.caminho === 'notifications.task_received').forte, true);
  assert.equal(escolherCampo(c), 'notifications.task_received');
  assert.equal(escolherCampo(c, 'notify_whatsapp'), 'notify_whatsapp');              // o configurado vale
  assert.equal(escolherCampo(c, 'campo.que.nao.existe'), 'notifications.task_received');
  const ambiguo = [{ caminho: 'a.notif_task', valor: true, forte: true }, { caminho: 'b.notify_tasks', valor: true, forte: true }];
  assert.equal(escolherCampo(ambiguo), '');
  assert.deepEqual(candidatosNotificacao({ permissions: { notif_x: true }, last_login: true }), [], 'permissões e login nunca entram');
  assert.equal(valorNoCaminho(d, 'notifications.task_received'), true); assert.equal(valorNoCaminho(d, 'nada'), null);
});
test('contagem: devolve o total ou null se a busca não trouxer', async () => {
  assert.equal(await contarTarefasAtivas(criarLeitor(fakeGestta({ tarefas: () => 7 })), id(1), janelaAtiva()), 7);
  assert.equal(await contarTarefasAtivas(criarLeitor(fakeGestta({ semTotal: true })), id(1), janelaAtiva()), null);
  const j = janelaAtiva(new Date('2026-11-25T12:00:00Z'));
  assert.equal(j.start_date.slice(0, 10), '2026-10-01'); assert.equal(j.end_date.slice(0, 10), '2027-01-01');   // fim de dezembro no horário de Brasília (UTC-3), como o Control Onvio
});
test('ler funcionários: marca quem está com a notificação desligada e quantas tarefas tem', async () => {
  const api = fakeGestta(); const prog = [];
  const r = await lerFuncionarios(criarLeitor(api), { onProgresso: p => prog.push(p.feito) });
  assert.equal(r.users.length, 149);                                                     // 1 inativo fora
  assert.equal(r.campo, 'notifications.task_received');
  const desligados = r.users.filter(u => u.notificaTarefa === false);
  assert.ok(desligados.length > 40 && desligados.every(u => /^Func (\d+)$/.test(u.nome) && Number(u.nome.slice(5)) % 3 === 0));
  assert.ok(r.users.every(u => u.tarefasAtivas !== null));
  assert.equal(r.qualidade.falhas, 0); assert.equal(prog.at(-1), 149);
  assert.ok(!JSON.stringify(r).includes('last_login') && !JSON.stringify(r).includes('2026-11-01'));
  assert.ok(Math.max(...prog) === 149);
});
test('ler funcionários: campo configurado vence; sem campo, notificaTarefa fica null (nunca chuta)', async () => {
  const r1 = await lerFuncionarios(criarLeitor(fakeGestta({ n: 12 })), { campo: 'notify_whatsapp' });
  assert.equal(r1.campo, 'notify_whatsapp'); assert.ok(r1.users.every(u => u.notificaTarefa === false));
  const r2 = await lerFuncionarios(criarLeitor(fakeGestta({ n: 12, semNotificacao: true })));
  assert.equal(r2.campo, ''); assert.ok(r2.users.every(u => u.notificaTarefa === null)); assert.equal(r2.qualidade.semCampo, 11);
});
test('ler funcionários: sem acesso ao cadastro (403) dá mensagem clara', async () => {
  await assert.rejects(() => lerFuncionarios(criarLeitor(fakeGestta({ lista403: true }))), /gestor ou administrador/);
});
test('diagnóstico: campos e candidatos, sem valores pessoais; avisa quando não há campo', async () => {
  const log = [];
  const rep = await diagnosticarGestta(criarLeitor(fakeGestta(), { onChamada: c => log.push(c) }), { chamadas: log });
  assert.equal(rep.eu.role, 'ROLE_ADMIN'); assert.equal(rep.funcionarios.total, 150); assert.equal(rep.funcionarios.papeis.ROLE_MANAGER, 15);
  assert.ok(rep.notificacao.candidatos.some(c => c.startsWith('notifications.task_received=') && c.includes('provável')));
  assert.equal(rep.notificacao.escolhido, 'notifications.task_received');
  const t = textoRelatorioGestta(rep);
  for (const proibido of ['Func 1', 'f1@x.com', 'last_login:', 'permissions:', '2026-11-01', 'attempt:']) assert.ok(!t.includes(proibido), proibido);
  assert.match(t, /Chamadas ao Gestta/);
  const rep2 = await diagnosticarGestta(criarLeitor(fakeGestta({ semNotificacao: true })));
  assert.ok(rep2.avisos.some(a => /Aprender chamadas/.test(a)));
  const rep3 = await diagnosticarGestta(criarLeitor(fakeGestta({ semTotal: true })));
  assert.ok(rep3.avisos.some(a => /total/.test(a)));
  const rep4 = await diagnosticarGestta(criarLeitor(fakeGestta({ lista403: true })));
  assert.equal(rep4.passos.at(-1).ok, false); assert.match(rep4.passos.at(-1).detalhe, /gestor ou administrador/);
});

test('Gestta escondendo as tarefas (usuário sem departamento): todas as contagens 0 viram aviso, na leitura e no diagnóstico', async () => {
  const api = fakeGestta({ n: 12, tarefas: () => 0 });
  const r = await lerFuncionarios(criarLeitor(api));
  assert.equal(r.qualidade.todosZero, true);
  const rep = await diagnosticarGestta(criarLeitor(fakeGestta({ n: 12, tarefas: () => 0 })));
  assert.deepEqual(rep.contagem, { amostra: 8, comTarefas: 0, zero: 8, semTotal: 0 });
  assert.ok(rep.avisos.some(a => /departamento vinculado/.test(a)));
  const bom = await lerFuncionarios(criarLeitor(fakeGestta({ n: 12, tarefas: i => 1 + (i % 3) })));
  assert.equal(bom.qualidade.todosZero, false);
});

// Josué, 30/11/2026: "nenhum analista ter permissão de anexar documentos não reconhecidos; a extensão tem que monitorar isso também" (Gestta)
test('permissões: lê qualquer formato e acha a do documento não reconhecido pelo nome', () => {
  assert.deepEqual(codigosPermissao({ permissions: ['document_write', 'UNRECOGNIZED_DOCUMENT_ATTACH'] }), ['DOCUMENT_WRITE', 'UNRECOGNIZED_DOCUMENT_ATTACH']);
  assert.deepEqual(codigosPermissao({ permissions: [{ name: 'A', enabled: true }, { name: 'B', enabled: false }, { key: 'C' }] }), ['A', 'C']);
  assert.deepEqual(codigosPermissao({ permissions: { X: true, Y: false } }), ['X']);
  assert.deepEqual(codigosPermissao({}), []);
  assert.equal(escolherPermissao(['DOCUMENT_WRITE', 'UNRECOGNIZED_DOCUMENT_ATTACH']), 'UNRECOGNIZED_DOCUMENT_ATTACH');
  assert.equal(escolherPermissao(['DOCUMENTO_NAO_RECONHECIDO', 'X']), 'DOCUMENTO_NAO_RECONHECIDO');
  assert.equal(escolherPermissao(['A', 'B']), '');                                                      // nenhuma parece: não chuta
  assert.equal(escolherPermissao(['UNRECOGNIZED_A', 'NOT_RECOGNIZED_B']), '');                          // duas parecem: não chuta
  assert.equal(escolherPermissao([], 'express_unknown'), 'EXPRESS_UNKNOWN');                           // a configurada vale mesmo sem ninguém com ela
  assert.ok(ehAdministrador({ role: 'ROLE_ADMIN' }) && ehAdministrador({ raiz: true }) && !ehAdministrador({ role: 'ROLE_MANAGER' }));
});
test('ler funcionários: só o sim/não da permissão por pessoa; administrador fora do monitor', async () => {
  const api = fakeGestta({ n: 12 });
  api.usuarios.forEach((u, i) => { u.permissions = i % 4 === 0 ? ['DOCUMENT_WRITE', 'ATTACH_UNRECOGNIZED_DOCUMENT'] : ['DOCUMENT_WRITE']; });
  api.usuarios[8].role = 'ROLE_ADMIN';                                                                    // tem a permissão, mas é administrador
  const r = await lerFuncionarios(criarLeitor(api));
  assert.equal(r.permissao, 'ATTACH_UNRECOGNIZED_DOCUMENT');
  assert.deepEqual(r.permissoesVistas, ['ATTACH_UNRECOGNIZED_DOCUMENT', 'DOCUMENT_WRITE']);
  assert.ok(r.users.every(u => typeof u.anexaNaoReconhecido === 'boolean' && !('permissions' in u)));
  const lista = checkPermNaoReconhecido(r.users);
  assert.deepEqual(lista.map(x => x.nome), ['Func 1']);          // Func 5 está inativo e Func 9 é administrador
  // ninguém com a permissão e nenhuma configurada: não identifica (o bloco avisa, não diz "0")
  api.usuarios.forEach(u => { u.permissions = ['DOCUMENT_WRITE']; });
  const r2 = await lerFuncionarios(criarLeitor(api));
  assert.equal(r2.permissao, ''); assert.ok(r2.users.every(u => u.anexaNaoReconhecido === null));
  const r3 = await lerFuncionarios(criarLeitor(api), { permissao: 'ATTACH_UNRECOGNIZED_DOCUMENT' });
  assert.ok(r3.users.every(u => u.anexaNaoReconhecido === false)); assert.equal(checkPermNaoReconhecido(r3.users).length, 0);
});
test('diagnóstico: nomes das permissões, sem dizer de quem', async () => {
  const api = fakeGestta({ n: 12 });
  api.usuarios.forEach((u, i) => { u.permissions = i === 2 ? ['UNRECOGNIZED_DOCUMENT'] : ['DOCUMENT_WRITE']; });
  const rep = await diagnosticarGestta(criarLeitor(api));
  assert.equal(rep.permissoes.escolhida, 'UNRECOGNIZED_DOCUMENT');
  const txt = textoRelatorioGestta(rep);
  assert.match(txt, /Permissão do documento não reconhecido: UNRECOGNIZED_DOCUMENT/);
  assert.ok(!/Func 3/.test(txt));
});

// Josué, 30/11/2026: "ele não está lendo o Gestta ao vivo" (devolveu a permissão pelo Gestta e o nome não voltou)
test('leitura leve: só os cadastros (sem contar tarefas) e a junção com a leitura guardada', async () => {
  const api = fakeGestta({ n: 6 });
  api.usuarios.forEach((u, i) => { u.permissions = i === 1 ? ['UNRECOGNIZED_DOCUMENT'] : ['DOCUMENT_WRITE']; });
  const completa = await lerFuncionarios(criarLeitor(api));
  const guardada = { coletadoEm: 1, users: completa.users, permissao: completa.permissao, permissoesVistas: completa.permissoesVistas };
  assert.deepEqual(completa.users.filter(u => u.anexaNaoReconhecido).map(u => u.nome), ['Func 2']);
  // a permissão foi devolvida a Func 3 direto no Gestta
  api.usuarios[2].permissions = ['UNRECOGNIZED_DOCUMENT']; api.chamadas.length = 0;
  const r = await lerPermissoes(criarLeitor(api));
  assert.ok(!api.chamadas.some(c => /task\/search/.test(c)));                                     // nada de contar tarefas
  const nova = mesclarPermissoes(guardada, r, 99);
  assert.deepEqual(nova.users.filter(u => u.anexaNaoReconhecido).map(u => u.nome), ['Func 2', 'Func 3']);
  assert.equal(nova.permEm, 99); assert.equal(nova.coletadoEm, 1);
  assert.ok(nova.users.every(u => 'tarefasAtivas' in u));                                          // o resto da leitura completa fica
  assert.equal(nova.users.length, guardada.users.length);
});
test('0.45.26: 403 no cadastro de UMA pessoa deixa só ela de fora; recusa de todas é falta de acesso', async () => {
  const api = fakeGestta({ n: 12 });
  const um = async (m, url, c) => (new RegExp('/admin/company/user/' + id(3) + '$').test(url) ? { status: 403, ct: 'application/json', body: '{}' } : api(m, url, c));
  const r = await lerFuncionarios(criarLeitor(um), {});
  assert.equal(r.users.length, 11); assert.ok(r.qualidade.falhas >= 1);
  const todos = async (m, url, c) => (/\/admin\/company\/user\/[0-9a-f]{24}$/.test(url) ? { status: 403, ct: 'application/json', body: '{}' } : api(m, url, c));
  await assert.rejects(lerFuncionarios(criarLeitor(todos), {}), AuthError);
});
