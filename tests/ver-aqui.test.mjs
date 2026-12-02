import test from 'node:test';
import assert from 'node:assert/strict';
import { arquivosDaPasta, conteudoDaPasta, ultimosEnviosCliente, diferencasNotif, tipoDoArquivo, tipoMime } from '../src/ver-aqui.js';
import { documentoPermitido } from '../src/onvio-reader.js';

const docs = [
  { cnpj: '11222333000181', pasta: 'Pessoal/2026', pastaId: 'F1', arquivo: 'b.pdf', docId: 'd2', data: '2026-11-02', origem: 'cliente' },
  { cnpj: '11222333000181', pasta: 'Pessoal/2026', pastaId: 'F1', arquivo: 'a.pdf', docId: 'd1', data: '2026-11-03', origem: 'cliente' },
  { cnpj: '11222333000181', pasta: 'Pessoal/2025', pastaId: 'F0', arquivo: 'velho.pdf', docId: 'd0', data: '2025-12-01', origem: 'escritorio' },
  { cnpj: '11222333000262', pasta: 'Fiscal', pastaId: 'F9', arquivo: 'filial.pdf', docId: 'd9', data: '2026-11-20', origem: 'cliente' },
  { cnpj: '99888777000166', pasta: 'Pessoal/2026', pastaId: 'F1', arquivo: 'outra-empresa.pdf', docId: 'x', data: '2026-11-21', origem: 'cliente' },
  { cnpj: '11222333000181', pasta: 'Pessoal', pastaId: 'P1', arquivo: '', docId: '', data: '', origem: 'sistema' },
];
test('arquivos da mesma pasta: só da empresa e do mesmo id de pasta, em ordem de nome', () => {
  const r = arquivosDaPasta(docs, { cnpj: '11222333000181', pastaId: 'F1', pasta: 'Pessoal/2026' });
  assert.deepEqual(r.itens.map(d => d.arquivo), ['a.pdf', 'b.pdf']); assert.equal(r.total, 2);
  assert.equal(arquivosDaPasta(docs, { cnpj: '11222333000181', pasta: 'Pessoal/2025' }).itens.length, 1);       // sem id, pelo caminho
});
test('conteúdo da pasta: arquivos dela e das subpastas, com o caminho relativo', () => {
  const r = conteudoDaPasta(docs, { cnpj: '11222333000181', pasta: 'Pessoal' });
  assert.deepEqual(r.itens.map(d => `${d.rel}|${d.arquivo}`), ['2025|velho.pdf', '2026|a.pdf', '2026|b.pdf']);
  assert.equal(conteudoDaPasta(docs, { cnpj: '11222333000181', pasta: 'Fiscal' }).total, 0);
});
test('últimos envios do cliente: a empresa toda (matriz e filial), só do cliente, do mais novo ao mais antigo', () => {
  const r = ultimosEnviosCliente(docs, '11222333000181', 2);
  assert.deepEqual(r.itens.map(d => d.arquivo), ['filial.pdf', 'a.pdf']); assert.equal(r.total, 3);
});
test('diferenças de notificação: opção, padrão e o que o funcionário tem agora', () => {
  const notif = { modelo: { nome: 'Modelo', campos: { 'a.newTicketEmail': false, 'a.newTopicEmail': true } }, itens: [{ nome: 'Fulana', contato: 'c1', cfg: { 'a.newTicketEmail': true, 'a.newTopicEmail': true } }] };
  const d = diferencasNotif({ nome: 'Fulana', contato: 'c1', campos: ['a.newTicketEmail'] }, notif);
  assert.equal(d.length, 1); assert.equal(d[0].padrao, 'Desligado'); assert.equal(d[0].agora, 'Ligado'); assert.match(d[0].rotulo, /Nova Solicitação/);
});
test('tipo do arquivo e leitura permitida (só GET de um documento do Onvio, sem parâmetros)', () => {
  assert.equal(tipoDoArquivo('application/pdf', 'x'), 'pdf'); assert.equal(tipoDoArquivo('', 'x.PDF'), 'pdf');
  assert.equal(tipoDoArquivo('image/jpeg', 'x'), 'imagem'); assert.equal(tipoDoArquivo('application/zip', 'x.zip'), 'outro');
  assert.equal(tipoMime('image/jpeg; x', 'f', 'imagem'), 'image/jpeg'); assert.equal(tipoMime('', 'f', 'pdf'), 'application/pdf');
  const ok = 'https://onvio.com.br/api/storage/v1/Folders/abc-123456/documents/def-654321';
  assert.equal(documentoPermitido(ok), true);
  for (const ruim of [ok + '?x=1', ok + '/metadata', ok.replace('onvio.com.br', 'evil.com'), ok.replace('https', 'http'), ok.replace('/documents/', '/projects/'), ok.replace('abc-123456', '../x')]) assert.equal(documentoPermitido(ruim), false, ruim);
});
