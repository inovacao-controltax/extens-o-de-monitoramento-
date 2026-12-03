import { test } from 'node:test';
import assert from 'node:assert/strict';
import { paramsDaVolta, voltaDoAlvo, alvoSeguro, comoNavegar, casaTexto, pedidoValeAqui, urlDoOnvio, voltaDaUrl, voltaSegura, VALIDADE_VER_MS, PORTAL_INICIO, ehPortal, ehMenuConfig, ehMenuNotif, ehPagina404, ehCampoBusca, casaNome, partesEmComum, partesDoNome, paginaDe, ehIrAPagina, ehBotaoIr, secaoNotif, viaNotif, padraoSeguro, OPCOES_PADRAO, ehMenuGerenciar, ehItemRenomear, ehCancelar, nomeParaCampo } from '../src/ver-portal.js';

test('"ver no portal": só endereço do Onvio do escritório', () => {
  assert.equal(urlDoOnvio('/staff/#/documents/folders/F3'), 'https://onvio.com.br/staff/#/documents/folders/F3');
  assert.equal(urlDoOnvio('https://onvio.com.br/staff/#/x'), 'https://onvio.com.br/staff/#/x');
  assert.equal(urlDoOnvio('https://evil.com/staff'), '');
  assert.equal(urlDoOnvio('http://onvio.com.br/staff'), '');
  assert.equal(urlDoOnvio('https://u:p@onvio.com.br/staff'), '');
  assert.equal(urlDoOnvio('https://onvio.com.br.evil.com/'), '');
  assert.equal(urlDoOnvio('https://onvio.com.br/clientcenter/#/x'), '', 'nunca a visão do cliente');
  assert.equal(urlDoOnvio('javascript:alert(1)'), '');
  assert.equal(urlDoOnvio(PORTAL_INICIO), PORTAL_INICIO, 'o Portal do Cliente é o começo do caminho das notificações');
});

test('"ver no portal": o pedido do painel é conferido (lista conhecida, texto curto, endereço do Onvio)', () => {
  assert.equal(alvoSeguro({ k: 'outra' }), null);
  assert.equal(alvoSeguro(null), null);
  const a = alvoSeguro({ k: 'nomenclatura', id: 'D3', titulo: 'T', url: 'https://evil.com/', linhas: [['Empresa', 'Gama\n Ltda'], ['', 'x'], 'lixo', ['Pasta', 'P'.repeat(500)]], destaque: 'a.pdf', acao: 'Voltar e corrigir', copiado: 'sim', extra: 1 });
  assert.equal(a.url, '');
  assert.deepEqual(a.linhas.map(l => l[0]), ['Empresa', 'Pasta']);
  assert.equal(a.linhas[0][1], 'Gama Ltda');
  assert.equal(a.linhas[1][1].length, 240);
  assert.equal(a.copiado, false);
  assert.equal('extra' in a, false);
});

test('"ver no portal": navegar sem recarregar quando é a mesma página do Onvio', () => {
  assert.equal(comoNavegar('https://onvio.com.br/staff/#/home', 'https://onvio.com.br/staff/#/documents/folders/F3'), 'hash');
  assert.equal(comoNavegar('https://onvio.com.br/br-portal-do-cliente/', 'https://onvio.com.br/staff/#/documents/folders/F3'), 'abrir');
  assert.equal(comoNavegar('https://onvio.com.br/staff/#/x', 'https://onvio.com.br/staff/#/x'), 'ficar');
  assert.equal(comoNavegar('https://onvio.com.br/staff/#/x', ''), 'ficar');
});

test('"ver no portal": a barra só volta depois da recarga, na página certa e por 2 min', () => {
  const g = { alvo: { url: 'https://onvio.com.br/staff/#/documents/folders/F3' }, em: 1000 };
  assert.equal(pedidoValeAqui(g, 'https://onvio.com.br/staff/#/documents/folders/F3', 2000), true);
  assert.equal(pedidoValeAqui(g, 'https://onvio.com.br/staff/#/home', 2000), true, 'o Onvio pode trocar o # ao abrir');
  assert.equal(pedidoValeAqui(g, 'https://onvio.com.br/br-portal-do-cliente/', 2000), false, 'outra aplicação do Onvio');
  const n = { alvo: { url: PORTAL_INICIO }, em: 1000 };
  assert.equal(pedidoValeAqui(n, 'https://onvio.com.br/br-portal-do-cliente/settings/notifications', 2000), true);
  assert.equal(pedidoValeAqui(n, 'https://onvio.com.br/br-portal-do-cliente/settings/notifications?x=1', 2000), true, 'a página pode completar o endereço');
  assert.equal(pedidoValeAqui(n, 'https://onvio.com.br/staff/#/documents', 2000), false);
  assert.equal(pedidoValeAqui(g, 'https://onvio.com.br/staff/', 1000 + VALIDADE_VER_MS + 1), false);
  assert.equal(pedidoValeAqui(null, 'https://onvio.com.br/staff/', 2000), false);
});

test('"ver no portal": o nome do item na tela (igual, dentro de um texto curto ou cortado com reticências)', () => {
  assert.equal(casaTexto('Sem competencia.pdf', 'Sem competencia.pdf'), 2);
  assert.equal(casaTexto('  sem   COMPETENCIA.pdf ', 'Sem competencia.pdf'), 2);
  assert.equal(casaTexto('Documentos › Gama › zlkx-c', 'zlkx-c'), 1);
  assert.equal(casaTexto('Relatorio de folha mensal…', 'Relatorio de folha mensal de outubro.pdf'), 1);
  assert.equal(casaTexto('Rel…', 'Relatorio.pdf'), 0, 'corte curto demais');
  assert.equal(casaTexto('x '.repeat(80) + 'zlkx-c', 'zlkx-c'), 0, 'nunca no meio de um parágrafo');
  assert.equal(casaTexto('outra coisa', 'zlkx-c'), 0);
  assert.equal(casaTexto('Apuração COMPETE', 'Apuração COMPETE.zip'), 1, 'o Onvio pode mostrar o nome sem a extensão');
  assert.equal(casaTexto('Apu', 'Apu.zip'), 0, 'nome curto demais sem a extensão');
});

test('"ver no portal": a volta para a extensão só aceita lista conhecida', () => {
  assert.deepEqual(voltaDaUrl('?camada=1&volta=pastas&linha=PJ9'), { k: 'pastas', id: 'PJ9', corrigir: false });
  assert.deepEqual(voltaDaUrl('?camada=1&volta=nomenclatura&linha=D3&corrigir=1'), { k: 'nomenclatura', id: 'D3', corrigir: true });
  assert.equal(voltaDaUrl('?camada=1&volta=config'), null);
  assert.equal(voltaDaUrl(''), null);
  assert.deepEqual(voltaSegura({ k: 'envios', id: '11444777000161', corrigir: 'sim' }), { k: 'envios', id: '11444777000161', corrigir: false });
  assert.equal(voltaSegura({ k: 'coleta' }), null);
  assert.deepEqual(voltaSegura({ k: 'nomenclatura', id: 'D1', corrigir: true, arq: ' 09.zip ', pasta: 'Fiscal/Apuração' }), { k: 'nomenclatura', id: 'D1', corrigir: true, arq: '09.zip', pasta: 'Fiscal/Apuração' });
  assert.deepEqual(voltaDaUrl('?camada=1&volta=nomenclatura&linha=D1&arq=09.zip'), { k: 'nomenclatura', id: 'D1', corrigir: false, arq: '09.zip' });
});

test('"ver no portal" das notificações: o caminho pelo menu do Portal do Cliente', () => {
  assert.equal(ehPortal('/br-portal-do-cliente/home'), true);
  assert.equal(ehPortal('/br-portal-do-cliente/'), true);
  assert.equal(ehPortal('/staff/'), false);
  assert.equal(ehMenuConfig('Configurações'), true);
  assert.equal(ehMenuConfig(' configuracoes ▾'), true);
  assert.equal(ehMenuConfig('Configuração'), false, 'o "Configuração" do Onvio Gestão é outro menu');
  assert.equal(ehMenuConfig('Configurações de Cadastro de Empregados na Folha'), false);
  assert.equal(ehMenuNotif('Notificações do Escritório'), true);
  assert.equal(ehMenuNotif('Configuração de Notificações dos Usuários do Escritório'), true);
  assert.equal(ehMenuNotif('Notificações'), false, 'o sino de avisos não é a tela do escritório');
  assert.equal(ehMenuNotif('Usuários de Clientes'), false);
  assert.equal(ehPagina404('Página não encontrada Código do erro: 404 A página que você tentou acessar não está disponível'), true);
  assert.equal(ehPagina404('Configuração de Notificações dos Usuários do Escritório'), false);
  assert.equal(ehCampoBusca('Pesquisar'), true);
  assert.equal(ehCampoBusca('Buscar funcionário'), true);
  assert.equal(ehCampoBusca('E-mail'), false);
  assert.equal(alvoSeguro({ k: 'notificacoes', roteiro: 'notif' }).roteiro, 'notif');
  assert.equal(alvoSeguro({ k: 'notificacoes', roteiro: 'outro' }).roteiro, '');
});

test('"ver no portal" das notificações: o nome do analista como a lista do Onvio pode mostrar', () => {
  assert.equal(casaNome('Clinton Lima', 'Clinton Lima'), 2);
  assert.equal(casaNome('CLINTON LIMA', 'Clinton Lima'), 2);
  assert.equal(casaNome('Clinton de Souza Lima', 'Clinton Lima'), 1, 'com o nome do meio');
  assert.equal(casaNome('LIMA, Clinton', 'Clinton Lima'), 2, 'em outra ordem é a mesma pessoa');
  assert.equal(casaNome('Clinton Lima Neto', 'Clinton Lima'), 1, 'com partes a mais é só parecido');
  assert.equal(casaNome('clinton.lima@controltax.com.br', 'Clinton Lima'), 1, 'o e-mail nunca vale como a pessoa');
  assert.equal(casaNome('José Antônio', 'Jose Antonio'), 2, 'sem acento');
  assert.equal(casaNome('Clinton Souza', 'Clinton Lima'), 0);
  assert.equal(casaNome('Clinton', 'Clinton Lima'), 0, 'só o primeiro nome não basta');
  assert.equal(casaNome('Lima', 'Lima'), 2);
  assert.equal(casaNome('Clinton ' + 'x '.repeat(60) + 'Lima', 'Clinton Lima'), 0, 'nunca no meio de um texto longo');
  assert.deepEqual(partesDoNome('Maria da Silva e Souza'), ['maria', 'silva', 'souza']);
  assert.equal(partesEmComum('Clinton Souza', 'Clinton Lima'), 1);
});

test('"ver no portal" das notificações: a paginação da lista do Onvio', () => {
  assert.deepEqual(paginaDe('Página 1 de 20'), { atual: 1, total: 20 });
  assert.deepEqual(paginaDe(' Pagina  13  de 20 '), { atual: 13, total: 20 });
  assert.equal(paginaDe('Página 21 de 20'), null);
  assert.equal(paginaDe('Página 1 de 20 · 199 usuários'), null, 'só o texto da paginação');
  assert.equal(ehIrAPagina('Ir a página'), true);
  assert.equal(ehIrAPagina('Ir a pagina'), true);
  assert.equal(ehBotaoIr('Ir'), true);
  assert.equal(ehBotaoIr('Ir para página inicial'), false);
  assert.equal(casaNome('Consultoria, Controltax', 'Controltax Consultoria'), 2, 'o Onvio mostra alguns como "Sobrenome, Nome"');
});

test('"ver no portal" das notificações: a tela do analista e as 12 opções do padrão', () => {
  assert.equal(secaoNotif('A cada nova Solicitação de Serviço'), 'newTicket');
  assert.equal(secaoNotif('A cada trâmite realizado em uma Solicitação de Serviço'), 'newTopic');
  assert.equal(secaoNotif('A cada trâmite concluído em uma Solicitação de Serviço'), 'completedTopic');
  assert.equal(secaoNotif('A cada vínculo de responsável em uma Solicitação de Serviço'), 'forwardedTopic');
  assert.equal(secaoNotif('Quando visualizado o documento publicado'), '', 'seção que a correção não toca');
  assert.equal(secaoNotif('Via email'), null);
  assert.equal(viaNotif('Via email'), 'Email');
  assert.equal(viaNotif('Via e-mail'), 'Email');
  assert.equal(viaNotif('Via sistema'), 'System');
  assert.equal(viaNotif('Somente desse usuário'), '');
  const p = Object.fromEntries(OPCOES_PADRAO.map(k => [k, k.endsWith('AllContacts') ? false : true]));
  assert.deepEqual(Object.keys(padraoSeguro(p)), OPCOES_PADRAO);
  assert.equal(padraoSeguro({ ...p, newTicketEmail: 'sim' }), null, 'só sim/não');
  assert.equal(padraoSeguro({ newTicketEmail: true }), null, 'incompleto não serve');
  assert.equal('outro' in padraoSeguro({ ...p, outro: true }), false);
  assert.equal(alvoSeguro({ k: 'notificacoes', padrao: p }).padrao.newTicketSystem, true);
  assert.equal(alvoSeguro({ k: 'pastas', padrao: p }).padrao, null, 'padrão só nas notificações');
});

test('"corrigir e ver rascunho": o renomear da tela do Onvio', () => {
  assert.equal(ehMenuGerenciar('Gerenciar ▾'), true);
  assert.equal(ehMenuGerenciar('Gerenciar'), true);
  assert.equal(ehMenuGerenciar('Gerenciar usuários'), false);
  assert.equal(ehItemRenomear('Renomear'), true);
  assert.equal(ehItemRenomear('Editar nome'), true);
  assert.equal(ehItemRenomear('Renomear em lote nos arquivos do cliente selecionados'), false);
  assert.equal(ehCancelar('Cancelar'), true);
  assert.equal(nomeParaCampo('2026-10 Folha', '2026-10 Folha.pdf', '10-2026 Folha.pdf'), '10-2026 Folha', 'o campo mostra o nome sem a extensão');
  assert.equal(nomeParaCampo('2026-10 Folha.pdf', '2026-10 Folha.pdf', '10-2026 Folha.pdf'), '10-2026 Folha.pdf', 'o campo mostra o nome inteiro');
  assert.equal(nomeParaCampo('', 'x.zip', '09-2026 x.zip'), '09-2026 x.zip');
  assert.equal(alvoSeguro({ k: 'nomenclatura', rascunho: { atual: 'a.pdf', novo: '10-2026 a.pdf' } }).rascunho.novo, '10-2026 a.pdf');
  assert.equal(alvoSeguro({ k: 'pastas', rascunho: { novo: 'x' } }).rascunho, null);
});

test('volta ao painel: o endereço leva tela, linha, nome e pasta, e corrigir só quando veio do renomear', () => {
  const v = { k: 'nomenclatura', id: 'D1', arq: '09.zip', pasta: 'Fiscal/Apuração - ICMS-IPI-ISS', rascunho: true, em: 1000 };
  const q = paramsDaVolta(v, 2000);
  assert.deepEqual(voltaDaUrl('?camada=1' + q), { k: 'nomenclatura', id: 'D1', corrigir: true, arq: '09.zip', pasta: 'Fiscal/Apuração - ICMS-IPI-ISS' });
  assert.ok(!/corrigir/.test(paramsDaVolta({ ...v, rascunho: false }, 2000)));
  assert.equal(paramsDaVolta({ ...v, em: 1000 }, 1000 + 21 * 60e3), '');         // passou de 20 min
  assert.equal(paramsDaVolta({ k: 'config', id: 'x' }), ''); assert.equal(paramsDaVolta(null), ''); assert.equal(paramsDaVolta({ k: 'pastas', id: '' }), '');
  // nome com & e # não quebra o endereço
  assert.equal(voltaDaUrl('?camada=1' + paramsDaVolta({ k: 'pastas', id: 'P9', arq: 'A&B #1', pasta: 'x' })).arq, 'A&B #1');
});

test('voltaDoAlvo: pega o destaque e a linha "Pasta" do alvo', () => {
  const a = alvoSeguro({ k: 'nomenclatura', id: 'D1', titulo: 't', url: '', linhas: [['Empresa', 'Gama'], ['Pasta', 'Pessoal/2026'], ['Arquivo', 'x.pdf']], destaque: 'x.pdf' });
  assert.deepEqual(voltaDoAlvo(a, true), { k: 'nomenclatura', id: 'D1', corrigir: true, arq: 'x.pdf', pasta: 'Pessoal/2026' });
  assert.deepEqual(voltaDoAlvo({ k: 'envios', id: '1', linhas: [] }), { k: 'envios', id: '1', corrigir: false, arq: '', pasta: '' });
});
