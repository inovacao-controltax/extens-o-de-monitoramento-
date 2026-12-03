import test from 'node:test';
import assert from 'node:assert/strict';
import { proporNome, competenciasNoTexto, competenciaDoCaminho, planoDeCorrecao } from '../src/corrigir-nomes.js';
import { DEFAULT_CONFIG, compilePattern } from '../src/config.js';
const { re } = compilePattern(DEFAULT_CONFIG.filePattern);
const p = (a, pasta = '') => proporNome(a, pasta, re);
test('competência no nome vai para a frente, em qualquer formato', () => {
  assert.equal(p('2026-10 Folha.pdf').novo, '10-2026 Folha.pdf');
  assert.equal(p('Folha 10-2026.pdf').novo, '10-2026 Folha.pdf');
  assert.equal(p('Folha de pagamento - 10.2026.pdf').novo, '10-2026 Folha de pagamento.pdf');
  assert.equal(p('1-2026 Extrato.xlsx').novo, '01-2026 Extrato.xlsx');
  assert.equal(p('Recibos outubro 2026.pdf').novo, '10-2026 Recibos.pdf');
  assert.equal(p('Março de 2026 Balancete.pdf').novo, '03-2026 Balancete.pdf');
  assert.equal(p('10_2026_Guia FGTS.pdf').novo, '10-2026 Guia FGTS.pdf');
});
test('data completa não vira competência; sem competência usa a pasta; sem nenhuma, não chuta', () => {
  assert.equal(competenciasNoTexto('Boleto 15-10-2026.pdf').length, 0);
  assert.equal(competenciasNoTexto('Nota 2026-10-15.pdf').length, 0);
  assert.equal(p('Boleto 15-10-2026.pdf').motivo, 'sem-competencia');
  assert.deepEqual(p('Folha.pdf', 'Pessoal/2026/11'), { ok: true, novo: '11-2026 Folha.pdf', de: 'pasta' });
  assert.deepEqual(p('Folha.pdf', 'Pessoal/11-2026'), { ok: true, novo: '11-2026 Folha.pdf', de: 'pasta' });
  assert.equal(p('Folha.pdf', 'Pessoal').motivo, 'sem-competencia');
  assert.equal(p('Folha.pdf', 'Pessoal/2026/11/2025/03').motivo, 'sem-competencia');            // pasta ambígua
});
test('ambígua, sem nome e já no padrão', () => {
  assert.equal(p('Folha 09-2026 e 10-2026.pdf').motivo, 'competencia-ambigua');
  assert.equal(p('10-2026.pdf').motivo, 'sem-nome');
  assert.equal(p('10-2026 Folha.pdf').motivo, 'ja-no-padrao');
  assert.equal(p('Folha 13-2026.pdf').motivo, 'sem-competencia');
});
test('plano: prontas, duplicados e sem identificador ficam à parte', () => {
  const linhas = [
    { cnpj: '1', pasta: 'Fiscal', arquivo: '2026-10 A.pdf', docId: 'a' },
    { cnpj: '1', pasta: 'Fiscal', arquivo: 'A 10-2026.pdf', docId: 'b' },          // dá o mesmo nome novo que a de cima
    { cnpj: '1', pasta: 'Fiscal', arquivo: '2026-09 B.pdf', docId: '' },
    { cnpj: '1', pasta: 'Fiscal', arquivo: '2026-08 C.pdf', docId: 'c' },
    { cnpj: '2', pasta: 'Fiscal', arquivo: 'Sem nada.pdf', docId: 'd' },
  ];
  const existentes = [{ cnpj: '1', pasta: 'Fiscal', arquivo: '08-2026 C.pdf' }];
  const r = planoDeCorrecao(linhas, re, existentes);
  assert.deepEqual(r.prontas.map(x => [x.docId, x.novo]), [['a', '10-2026 A.pdf']]);
  assert.deepEqual(r.pendentes.map(x => [x.docId || '-', x.motivo]), [['b', 'duplicado'], ['-', 'sem-id'], ['c', 'duplicado'], ['d', 'sem-competencia']]);
  assert.equal(competenciaDoCaminho('Fiscal/2026/11').m, 11);
});

test('competência colada MMAAAA entre separadores (recibos da DCTF Web); CNPJ e data completa não confundem', () => {
  assert.equal(p('Recibo_57485131000123_082026_40_00000500005302054.pdf').novo, '08-2026 Recibo_57485131000123_40_00000500005302054.pdf');
  assert.equal(p('NF 57485131000123.pdf').motivo, 'sem-competencia');
  assert.equal(p('Folha_15102026.pdf').motivo, 'sem-competencia');
  assert.equal(p('Guia 132026.pdf').motivo, 'sem-competencia');                     // mês 13 não existe
});
// Josué, 30/11/2026: "essas nomenclaturas na qual não tem competência, quero que ele identifique qual é a competência"
test('só o mês no nome: o ano vem da pasta ou do envio (o último mês com esse número até o envio)', () => {
  const q = (a, pasta, d) => proporNome(a, pasta, re, d);
  assert.deepEqual(q('09.zip', 'Fiscal/Apuração - ICMS-IPI-ISS', '2026-10-20'), { ok: true, novo: '09-2026 Apuração - ICMS-IPI-ISS.zip', de: 'mes' });
  assert.equal(q('10.zip', 'Fiscal/Apuração - ICMS-IPI-ISS', '2026-11-18').novo, '10-2026 Apuração - ICMS-IPI-ISS.zip');
  assert.equal(q('12.zip', 'Fiscal/Apuração', '2027-01-10').novo, '12-2026 Apuração.zip');                 // dezembro enviado em janeiro
  assert.equal(q('ICMS setembro.pdf', 'Fiscal', '2026-10-02').novo, '09-2026 ICMS.pdf');
  assert.equal(q('09.zip', 'Fiscal/2025', '2026-10-20').novo, '09-2025 Fiscal.zip');                       // ano da pasta vale mais que o envio
  assert.equal(q('09.zip', 'Fiscal/Apuração', '').motivo, 'sem-competencia');                              // sem ano em lugar nenhum
});
test('nada no nome nem na pasta: mês anterior ao envio, marcado para conferir', () => {
  const q = (a, pasta, d) => proporNome(a, pasta, re, d);
  assert.deepEqual(q('Recibo .pdf', 'Fiscal/Recibos de Obrigações Acessórias/EFD FISCAL', '2026-09-17'), { ok: true, novo: '08-2026 Recibo.pdf', de: 'envio' });
  assert.equal(q('Extrato.pdf', 'Contábil', '2026-01-08').novo, '12-2025 Extrato.pdf');
  assert.equal(q('Extrato.pdf', 'Contábil/2025', '2026-01-08').novo, '12-2025 Extrato.pdf');               // a pasta confirma o ano
  assert.equal(q('Extrato.pdf', 'Contábil/2025', '2026-10-08').motivo, 'sem-competencia');                 // a pasta contradiz o envio
  assert.equal(q('Recibo 08.2026.pdf', 'Fiscal', '2026-09-16').de, 'nome');                                // o nome continua mandando
  assert.equal(q('Folha.pdf', 'Pessoal/2026/11', '2026-09-16').de, 'pasta');                               // e a pasta, antes do envio
  assert.equal(q('Folha 09-2026 e 10-2026.pdf', 'Pessoal', '2026-11-05').motivo, 'competencia-ambigua');
  const r = planoDeCorrecao([{ cnpj: '1', pasta: 'Fiscal/EFD', arquivo: 'Recibo .pdf', docId: 'x', data: '2026-09-17' }], re, []);
  assert.deepEqual(r.prontas.map(x => [x.novo, x.de]), [['08-2026 Recibo.pdf', 'envio']]);
});
test('0.45.21: número de documento não vira mês e competência ao lado de outro número vale', () => {
  const re = /^(0[1-9]|1[0-2])-20\d{2} .+/;
  assert.equal(proporNome('NF 12.pdf', 'Fiscal/NF', re, '2026-11-05').de, 'envio');       // nunca 12-2025 por achar que 12 é mês
  assert.equal(proporNome('NF-e 05.pdf', 'Fiscal', re, '2026-11-17').de, 'envio');
  assert.deepEqual(proporNome('Recibo 3 10-2026.pdf', 'Fiscal', re, '2026-11-05'), { ok: true, novo: '10-2026 Recibo 3.pdf', de: 'nome' });
  assert.deepEqual(proporNome('Folha 2026-10 2 via.pdf', 'Pessoal', re, '2026-11-05'), { ok: true, novo: '10-2026 Folha 2 via.pdf', de: 'nome' });
  assert.equal(proporNome('09.zip', 'Fiscal/Apuração', re, '2026-10-16').de, 'mes');          // o caso de sempre continua
});
test('0.45.25: "NF 10 2026", "Doc 12 2026" e "NF_102045" não viram competência; "Guia 11 2026" e "Recibo_082026" continuam', () => {
  const re = /^(0[1-9]|1[0-2])-20\d{2} .+/;
  for (const n of ['NF 10 2026.pdf', 'Doc 12 2026.pdf', 'NF_102045.pdf', 'Pedido 05 2026.pdf']) assert.equal(proporNome(n, 'Fiscal', re, '2026-11-05').de, 'envio', n);
  assert.deepEqual(proporNome('Guia 11 2026.pdf', 'Fiscal', re, '2026-12-01'), { ok: true, novo: '11-2026 Guia.pdf', de: 'nome' });
  assert.deepEqual(proporNome('Recibo_082026.pdf', 'Fiscal', re, '2026-09-10'), { ok: true, novo: '08-2026 Recibo.pdf', de: 'nome' });
});
