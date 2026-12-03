// Teste de fumaça do painel inteiro (Onvio e Gestta SIMULADOS: nada vai aos sistemas de verdade).
// Semeia uma leitura realista no armazenamento da extensão e percorre as telas e janelas do painel, falhando se qualquer erro de página aparecer
// ou se uma tela esperada não desenhar o que deveria. Serve de rede de proteção para reorganizar o hub/hub.js.
// Uso: NODE_PATH=$(npm root -g) node tests/e2e/painel.e2e.cjs   (precisa do Playwright e do Chromium; não roda no `npm test`)
const { chromium } = require('playwright');
const nodePath = require('path'), os = require('os'), assert = require('assert');
const path = process.env.EXT || nodePath.resolve(__dirname, '..', '..');
const saida = (process.env.SAIDA || os.tmpdir()) + '/';
const g24 = n => String(n).padStart(24, 'a');

(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/e2e-prof-painel-' + Date.now(), { headless: false, viewport: { width: 1500, height: 900 }, args: ['--headless=new', '--no-sandbox', `--disable-extensions-except=${path}`, `--load-extension=${path}`] });
  await ctx.route('https://**/*', r => r.fulfill({ status: 200, contentType: 'text/html', body: '<html><body>simulado</body></html>' }));
  let sw = ctx.serviceWorkers()[0]; if (!sw) sw = await ctx.waitForEvent('serviceworker');
  const id = sw.url().split('/')[2];
  const agora = Date.now(), dia = n => new Date(agora - n * 864e5).toISOString().slice(0, 10);
  const docs = [];
  for (let i = 0; i < 40; i++) docs.push({ empresa: 'Empresa ' + (i % 8) + ' Ltda', cnpj: String(10000000 + (i % 8)) + '000100', pasta: 'Pessoal/2026', arquivo: i % 4 === 0 ? 'Recibo ' + i + '.pdf' : `10-2026 Folha ${i}.pdf`, data: dia(3 + (i % 20)), origem: 'cliente', docId: 'D' + i, pastaId: 'P' + (i % 8), pastaTipo: 'Folders' });
  for (let i = 0; i < 6; i++) docs.push({ empresa: 'Empresa ' + i + ' Ltda', cnpj: String(10000000 + i) + '000100', pasta: 'Pasta Estranha ' + i, arquivo: '', data: '', origem: 'sistema', pastaId: 'PE' + i, pastaTipo: 'Projects', vazia: i % 2 === 0, podeExcluir: true });
  const campos = { newTicketEmail: false, newTicketSystem: false, newTopicEmail: true, newTopicEmailAllContacts: false, newTopicSystem: true, newTopicSystemAllContacts: false, completedTopicEmail: true, completedTopicEmailAllContacts: false, completedTopicSystem: true, completedTopicSystemAllContacts: false, forwardedTopicEmail: true, forwardedTopicEmailAllContacts: false };
  const snap = { fonte: 'onvio', coletadoEm: agora, docs, totalEmpresas: 8, qualidade: { lidas: 8, falhas: 0, docs: docs.length, autores: { metodo: 'equipe' } }, parcial: false, lendo: false, ver: {}, marcas: {} };
  await sw.evaluate(async ([snap, campos, agora]) => {
    const g24 = n => String(n).padStart(24, 'a');
    await chrome.storage.local.set({
      'monitor-config': { autoLer: false, allowedFolders: ['Pessoal', 'Fiscal', 'Contábil'], trained: [{ empresa: 'Empresa 1 Ltda', cnpj: '10000001000100', treinadoEm: '2026-08-01', demanda: ['Pessoal'] }, { empresa: 'Empresa 2 Ltda', cnpj: '10000002000100', treinadoEm: '2026-08-01', demanda: ['Fiscal'] }] },
      'monitor-snapshot': snap, 'monitor-snapshot-completo': snap, 'monitor-tema': 'light',
      'monitor-notificacoes': { fonte: 'onvio', em: agora, total: 3, recusados: 0, campos: [], modelo: { nome: 'Modelo', estado: 'configurado', campos }, itens: [
        { nome: 'Ana', contato: 'c1', estado: 'configurado', cfg: { ...campos, newTicketEmail: true } }, { nome: 'Bia', contato: 'c2', estado: 'configurado', cfg: { ...campos } }] },
      'monitor-gestta': { fonte: 'gestta', coletadoEm: agora, permissao: 'ATTACH_UNRECOGNIZED_DOCUMENT', permissaoConfigurada: true, permissoesVistas: ['ATTACH_UNRECOGNIZED_DOCUMENT', 'TASK_VIEW'], users: [
        { id: g24(1), nome: 'Carlos', role: 'ROLE_USER', setor: 'Pessoal', admin: false, anexaNaoReconhecido: true, tarefasAtivas: 3, notificaTarefa: true }, { id: g24(2), nome: 'Dora', role: 'ROLE_USER', setor: 'Fiscal', admin: false, anexaNaoReconhecido: false, tarefasAtivas: 1, notificaTarefa: true }] },
      'monitor-gestta-estado': { estado: 'ok', fimEm: agora },
      'monitor-coleta-estado': { estado: 'ok', fimEm: agora, feito: 8, total: 8 },
    });
  }, [snap, campos, agora]);

  const p = await ctx.newPage(); const erros = [], consoles = [];
  p.on('pageerror', e => erros.push(e.message)); p.on('console', m => { if (m.type() === 'error') consoles.push(m.text().slice(0, 160)); });
  await p.goto(`chrome-extension://${id}/hub/hub.html`); await p.waitForTimeout(2500);

  const resultado = {};
  const abas = ['nomenclatura', 'pastas', 'semEnvio', 'notificacoes', 'permissoes'];
  for (const k of abas) {
    const b = p.locator(`button[data-k="${k}"]`); assert.ok(await b.count(), 'sem a aba ' + k);
    await b.click(); await p.waitForTimeout(700);
    resultado[k] = await p.locator('tbody tr').count();
  }
  console.log('linhas por aba:', JSON.stringify(resultado));
  assert.ok(resultado.nomenclatura > 0, 'Nomenclatura sem linhas'); assert.ok(resultado.pastas > 0, 'Pastas sem linhas');
  assert.ok(resultado.notificacoes > 0, 'Notificações sem linhas'); assert.ok(resultado.permissoes > 0, 'Permissões sem linhas');

  // Ver aqui (gaveta) em cada aba com o olho
  for (const k of ['nomenclatura', 'pastas', 'notificacoes', 'permissoes']) {
    await p.locator(`button[data-k="${k}"]`).click(); await p.waitForTimeout(500);
    const olho = p.locator('[data-ver]').first(); if (!(await olho.count())) continue;
    await olho.click(); await p.waitForSelector('#verAqui', { timeout: 5000 }); await p.waitForTimeout(300);
    await p.locator('[data-ver-fechar]').click(); await p.waitForTimeout(200);
  }

  // confirmações: abre e cancela (Esc e botão), sem escrever nada
  const confirmar = async (seletor, titulo) => {
    const b = p.locator(seletor).first(); if (!(await b.count())) { console.log('  (sem botão', seletor + ')'); return; }
    await b.click(); await p.waitForSelector('#overlay.open .modal', { timeout: 5000 });
    const t = (await p.locator('#overlay .modal h2').innerText()); assert.match(t, titulo);
    await p.keyboard.press('Escape'); await p.waitForTimeout(250);
    assert.equal(await p.locator('#overlay.open .modal').count(), 0, 'o Esc deveria fechar a confirmação');
  };
  await p.locator('button[data-k="nomenclatura"]').click(); await p.waitForTimeout(500);
  await confirmar('[data-corrigir-um]', /Renomear/);
  await p.locator('button[data-k="pastas"]').click(); await p.waitForTimeout(500);
  await confirmar('[data-lixeira-um]', /lixeira/i);
  await p.locator('button[data-k="notificacoes"]').click(); await p.waitForTimeout(500);
  await confirmar('[data-notif-um]', /padrão de notificações/);
  await p.locator('button[data-k="permissoes"]').click(); await p.waitForTimeout(500);
  await confirmar('[data-perm-um]', /permissão/i);

  // uma rodada de verdade contra o Onvio SIMULADO: o pedido é recusado (a página simulada não é a API), a rodada termina e nada fica preso em "Parar"
  await p.locator('button[data-k="nomenclatura"]').click(); await p.waitForTimeout(500);
  await p.locator('[data-corrigir-um]').first().click(); await p.waitForSelector('#overlay.open .modal');
  await p.locator('#overlay [data-r="1"]').click();
  await p.waitForFunction(() => { const t = document.getElementById('toast'); return t && t.classList.contains('show') && /renomead|recusou|erro|parou|n[ãa]o/i.test(t.textContent); }, null, { timeout: 60000 }).catch(() => {});
  await p.waitForTimeout(800);
  const preso = await p.evaluate(() => /Parando|Parar/.test((document.querySelector('[data-corrigir-todos], #corrigir-nomes') || {}).textContent || ''));
  const toastRodada = await p.evaluate(() => (document.getElementById('toast') || {}).textContent || '');
  console.log('toast da rodada:', toastRodada.slice(0, 120), '| botão preso em Parar:', preso);
  assert.ok(!preso, 'a rodada terminou, o botão não pode ficar em Parar');
  assert.equal(await p.locator('#overlay.open .modal').count(), 0);

  // Hoje, Envios, Coleta, Configurações, busca
  await p.locator('button[data-k="hoje"]').click().catch(() => {}); await p.waitForTimeout(500);
  await p.locator('button[data-k="envios"]').click().catch(() => {}); await p.waitForTimeout(500);
  await p.keyboard.press('Control+k').catch(() => {});
  await p.fill('#search', 'Empresa 3').catch(() => {}); await p.waitForTimeout(500);
  const filtradas = await p.locator('tbody tr').count(); await p.fill('#search', '').catch(() => {}); await p.waitForTimeout(300);
  for (const rota of ['coleta', 'config']) { await p.evaluate(r => { const b = document.querySelector(`[data-go="${r}"], [data-view="${r}"], #${r}, button[data-k="${r}"]`); if (b) b.click(); }, rota); await p.waitForTimeout(600); }
  await p.screenshot({ path: saida + 'painel-fumaca.png' });

  console.log('ERROS DE PÁGINA:', JSON.stringify(erros), '| CONSOLE:', JSON.stringify(consoles.filter(c => !/favicon|Failed to load resource/.test(c))));
  assert.deepEqual(erros, [], 'erro de página durante a navegação');
  console.log('OK: o painel percorreu todas as abas, gavetas e confirmações sem erro');
  await ctx.close();
})().catch(e => { console.error('FALHOU', e.message); process.exit(1); });
