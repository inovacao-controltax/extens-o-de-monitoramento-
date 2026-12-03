import test from 'node:test';
import assert from 'node:assert/strict';
import { explicarErro, textoErro, limparTexto } from '../src/erros.js';
import { entradaDeErro, juntarErros, MAX_ERROS } from '../src/registro-erros.js';
import { montarDiagnostico } from '../src/diagnostico.js';

test('erros técnicos viram frase em português com o que fazer', () => {
  const casos = [
    ['HTTP 401 em storage/v1/projects', 'sem-sessao'], ['HTTP 403', 'sem-permissao'], ['HTTP 404', 'nao-achou'], ['HTTP 412', 'mudou'],
    ['HTTP 422', 'pedido-recusado'], ['HTTP 429', 'muitas-chamadas'], ['HTTP 503', 'sistema-instavel'], ['Failed to fetch', 'sem-rede'],
    ['The operation timed out', 'tempo-esgotado'], ['Extension context invalidated.', 'extensao-atualizada'], ['No tab with id: 12', 'aba-fechada'],
    ['Could not establish connection. Receiving end does not exist.', 'aba-fechada'], ['QUOTA_BYTES quota exceeded', 'armazenamento-cheio'],
    ['leitura não permitida: https://x', 'leitura-nao-permitida'],
  ];
  for (const [txt, codigo] of casos) {
    const x = explicarErro(new Error(txt));
    assert.equal(x.codigo, codigo, txt);
    assert.ok(x.aconteceu && x.fazer, txt);
    assert.ok(!/HTTP|undefined|TypeError/.test(textoErro(txt)), 'a frase mostrada não traz código técnico: ' + txt);
  }
});

test('mensagem da própria extensão em português passa; erro de programação vira "inesperado"', () => {
  assert.equal(explicarErro('Abra o Onvio numa aba e tente de novo.').codigo, 'mensagem');
  assert.equal(textoErro('Pedido inválido.'), 'Pedido inválido.');
  assert.equal(explicarErro(new TypeError("Cannot read properties of undefined (reading 'x')")).codigo, 'inesperado');
  assert.equal(explicarErro(undefined).codigo, 'inesperado');
  assert.equal(explicarErro({ message: 'HTTP 401' }).codigo, 'sem-sessao');
});

test('o texto original fica no detalhe, sem CNPJ, CPF, e-mail, identificador nem parâmetros', () => {
  const t = limparTexto('HTTP 500 em 11.222.333/0001-81 cpf 123.456.789-09 ana@escritorio.com.br id 3f2504e0-4f89-11d3-9a0c-0305e82c3301 https://x/y?token=abc&z=1');
  assert.ok(!/11\.222|123\.456|ana@|3f2504e0|token=abc/.test(t), t);
  assert.match(t, /\[cnpj\]/); assert.match(t, /\[cpf\]/); assert.match(t, /\[email\]/); assert.match(t, /\[id\]/);
  assert.ok(limparTexto('x'.repeat(500)).length <= 200);
});

test('registro: o mesmo erro em seguida só soma, guarda só os últimos', () => {
  const a = entradaDeErro('hub', new Error('HTTP 503'), 1000), b = entradaDeErro('hub', new Error('HTTP 503'), 2000);
  let l = juntarErros([], a); l = juntarErros(l, b);
  assert.equal(l.length, 1); assert.equal(l[0].n, 2); assert.equal(l[0].em, 2000);
  for (let i = 0; i < MAX_ERROS + 10; i++) l = juntarErros(l, entradaDeErro('x' + i, new Error('HTTP 404'), i));
  assert.equal(l.length, MAX_ERROS);
});

test('diagnóstico: versões, contagens e erros; nunca nome, CNPJ, arquivo nem e-mail', () => {
  const t = montarDiagnostico({
    versao: '0.45.23', navegador: 'Chrome/130', agora: Date.parse('2026-12-03T12:00:00Z'),
    config: { trained: [{ nome: 'EMPRESA SECRETA LTDA', cnpj: '11222333000181' }], allowedFolders: ['Pessoal', 'Fiscal'], autoLer: true, diasSemEnvio: 90, filePattern: 'x' },
    snapshot: { fonte: 'onvio', lendo: false, parcial: false, coletadoEm: Date.parse('2026-12-03T09:25:00Z'), totalEmpresas: 1057,
      docs: [{ empresa: 'EMPRESA SECRETA LTDA', cnpj: '11222333000181', arquivo: 'Folha Joao da Silva.pdf', docId: '', pastaId: 'P1' }, { arquivo: '', docId: '' }],
      qualidade: { lidas: 1050, falhas: 7, truncadas: 1, modo: 'reusar', reaproveitados: 900, autores: { metodo: 'equipe' } } },
    coleta: { estado: 'ok', fimEm: Date.parse('2026-12-03T09:25:00Z'), msg: 'Treinadas atualizadas' },
    gestta: { users: [{}, {}], permissao: 'X' }, notif: { itens: [{}], em: 1 }, hub: { ok: true, em: 1, fora: [] },
    erros: [{ em: 5, onde: 'hub', codigo: 'sem-sessao', detalhe: 'HTTP 401 para ana@escritorio.com.br', n: 3 }],
  });
  assert.match(t, /Versão: 0\.45\.23/); assert.match(t, /Empresas lidas: 1050 de 1057/); assert.match(t, /sem identificador/);
  assert.match(t, /sem-sessao.*\(x3\)/);
  assert.ok(!/SECRETA|11222333|Joao|ana@/.test(t), 'vazou dado de cliente:\n' + t);
});

test('diagnóstico sem nada guardado ainda é legível', () => {
  const t = montarDiagnostico({ versao: '1.0' });
  assert.match(t, /Nenhuma coleta real/); assert.match(t, /Nenhum erro registrado/);
});

test('0.45.25: CNPJ alfanumérico também é mascarado, e palavra comum em minúsculas não', () => {
  const t = limparTexto('erro em 12.ABC.345/0001-95 e 12ABC345000195; Falha na leitura da pasta');
  assert.ok(!/12\.ABC|12ABC345/.test(t), t); assert.match(t, /Falha na leitura da pasta/);
});
