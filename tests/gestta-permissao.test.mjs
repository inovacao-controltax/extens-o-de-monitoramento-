import test from 'node:test';
import assert from 'node:assert/strict';
import { permissaoPermitida, pedidoPermissao, tirarPermissao, devolverPermissao, urlUsuario } from '../src/gestta-permissao.js';
import { leituraPermitida } from '../src/gestta-reader.js';

const id = n => String(n).padStart(24, 'a');
const P = 'ATTACH_UNRECOGNIZED_DOCUMENT';
// Gestta simulado: cadastros em memória; o PUT grava a lista enviada e devolve o cadastro
function fake(usuarios, { status = 200, estraga = false, semCorpo = false } = {}) {
  const db = new Map(usuarios.map(u => [u._id, structuredClone(u)])), puts = [];
  const ler = async url => { const m = /user\/([0-9a-f]{24})$/.exec(url); const u = m && db.get(m[1]); if (!u) throw new Error('HTTP 404'); return structuredClone(u); };
  const escrever = async p => {
    puts.push(structuredClone(p));
    if (status !== 200) return { status, body: '' };
    const uid = /user\/([0-9a-f]{24})\/permission$/.exec(p.url)[1], u = db.get(uid);
    u.permissions = estraga && puts.length === 1 ? p.corpo.permission.slice(1) : [...p.corpo.permission];
    return { status: 200, body: semCorpo ? '' : JSON.stringify(u) };
  };
  return { db, puts, ler, escrever };
}
const users = () => [
  { _id: id(1), name: 'Ana', role: 'ROLE_USER', root: false, permissions: ['DOCUMENT_WRITE', P, 'TASK_VIEW'] },
  { _id: id(2), name: 'Bia', role: 'ROLE_USER', root: false, permissions: ['DOCUMENT_WRITE'] },
  { _id: id(3), name: 'Chefe', role: 'ROLE_ADMIN', root: false, permissions: [P] },
  { _id: id(4), name: 'Gil', role: 'ROLE_MANAGER', root: false, permissions: [P.toLowerCase(), 'X'] },
];

test('lista fechada: só o PUT mapeado com { permission: [textos] }', () => {
  assert.equal(permissaoPermitida(pedidoPermissao(id(1), ['A', 'B_C'])), true);
  assert.equal(permissaoPermitida({ ...pedidoPermissao(id(1), ['A']), metodo: 'POST' }), false);
  assert.equal(permissaoPermitida({ ...pedidoPermissao(id(1), ['A']), url: 'https://api.gestta.com.br/admin/company/user/' + id(1) }), false);
  assert.equal(permissaoPermitida({ ...pedidoPermissao(id(1), ['A']), url: 'https://evil.com/admin/v2/company/user/' + id(1) + '/permission' }), false);
  assert.equal(permissaoPermitida({ ...pedidoPermissao(id(1), ['A']), corpo: { permission: ['A'], role: 'ROLE_ADMIN' } }), false);
  assert.equal(permissaoPermitida({ ...pedidoPermissao(id(1), ['A']), corpo: { permission: [{ name: 'A' }] } }), false);
  assert.equal(permissaoPermitida({ ...pedidoPermissao(id(1), ['A']), url: pedidoPermissao(id(1), []).url + '?x=1' }), false);
  // a leitura continua sem PUT nenhum
  assert.equal(leituraPermitida('PUT', pedidoPermissao(id(1), []).url, { permission: [] }), false);
});
test('tira só essa permissão; as outras ficam; administrador e quem já não tem não são mexidos', async () => {
  const g = fake(users());
  const r = await tirarPermissao([1, 2, 3, 4].map(n => ({ id: id(n), nome: 'U' + n })), P, { ler: g.ler, escrever: g.escrever, pausaMs: 0 });
  assert.deepEqual(r.feitos.map(f => [f.nome, f.tirou]), [['U1', [P]], ['U4', [P.toLowerCase()]]]);
  assert.deepEqual(r.falhas.map(f => [f.nome, f.motivo]), [['U2', 'ja-sem'], ['U3', 'administrador']]);
  assert.deepEqual(g.db.get(id(1)).permissions, ['DOCUMENT_WRITE', 'TASK_VIEW']);
  assert.deepEqual(g.db.get(id(4)).permissions, ['X']);
  assert.deepEqual(g.db.get(id(3)).permissions, [P]);
  assert.equal(g.puts.length, 2); assert.ok(g.puts.every(permissaoPermitida));
  // devolver: volta só a permissão tirada
  const d = await devolverPermissao(r.feitos, { ler: g.ler, escrever: g.escrever, pausaMs: 0 });
  assert.equal(d.feitos.length, 2);
  assert.deepEqual(g.db.get(id(1)).permissions, ['DOCUMENT_WRITE', 'TASK_VIEW', P]);
  const d2 = await devolverPermissao(r.feitos, { ler: g.ler, escrever: g.escrever, pausaMs: 0 });
  assert.deepEqual(d2.falhas.map(f => f.motivo), ['ja-tem', 'ja-tem']);
});
test('resposta que não bate (outra permissão sumiu): devolve a lista de antes e para', async () => {
  const g = fake(users(), { estraga: true });
  const r = await tirarPermissao([{ id: id(1), nome: 'U1' }, { id: id(4), nome: 'U4' }], P, { ler: g.ler, escrever: g.escrever, pausaMs: 0 });
  assert.equal(r.parou, 'conferencia'); assert.equal(r.feitos.length, 0);
  assert.deepEqual(g.db.get(id(1)).permissions, ['DOCUMENT_WRITE', P, 'TASK_VIEW']);       // a lista de antes voltou
  assert.deepEqual(g.db.get(id(4)).permissions, [P.toLowerCase(), 'X']);                   // não seguiu para o próximo
});
test('recusa 403 para na hora', async () => {
  const g = fake(users(), { status: 403 });
  const r = await tirarPermissao([{ id: id(1), nome: 'U1' }, { id: id(4), nome: 'U4' }], P, { ler: g.ler, escrever: g.escrever, pausaMs: 0 });
  assert.equal(r.parou, 'sem-permissao'); assert.equal(g.puts.length, 1);
});
test('cadastro em formato desconhecido ou id estranho: não grava', async () => {
  const g = fake([{ _id: id(5), name: 'Z', role: 'ROLE_USER', permissions: [{ name: P }] }]);
  const r = await tirarPermissao([{ id: id(5), nome: 'Z' }, { id: '../x', nome: 'Y' }], P, { ler: g.ler, escrever: g.escrever, pausaMs: 0 });
  assert.deepEqual(r.falhas.map(f => f.motivo), ['formato', 'formato']); assert.equal(g.puts.length, 0);
  assert.equal(urlUsuario(id(1)), 'https://api.gestta.com.br/admin/company/user/' + id(1));
});
test('0.45.22: resposta sem a lista: confere relendo o cadastro (aceita se saiu só a permissão; nunca aceita sem conferir)', async () => {
  const g = fake(users(), { semCorpo: true });
  const r = await tirarPermissao([{ id: id(1), nome: 'U1' }], P, { ler: g.ler, escrever: g.escrever, pausaMs: 0 });
  assert.equal(r.feitos.length, 1); assert.equal(r.parou, '');
  const h = fake(users(), { semCorpo: true, estraga: true });       // a releitura mostra outra permissão faltando
  const r2 = await tirarPermissao([{ id: id(1), nome: 'U1' }], P, { ler: h.ler, escrever: h.escrever, pausaMs: 0 });
  assert.equal(r2.parou, 'conferencia'); assert.equal(r2.feitos.length, 0);
});
