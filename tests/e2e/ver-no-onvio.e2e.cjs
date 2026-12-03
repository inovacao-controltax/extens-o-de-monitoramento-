// Teste de ponta a ponta da camada sobre o Onvio (Onvio SIMULADO: nenhuma chamada vai ao Onvio de verdade).
// Fluxo: Corrigir > "Ver no Onvio" > a extensão fica na frente com o Renomear aberto > o Onvio recarrega e abre o renomear > Voltar cai na mesma linha.
// Uso: NODE_PATH=$(npm root -g) node tests/e2e/ver-no-onvio.e2e.cjs   (precisa do Playwright e do Chromium; não roda no `npm test`)
const { chromium } = require('playwright');
const nodePath = require('path'), os = require('os'), assert = require('assert');
const path = process.env.EXT || nodePath.resolve(__dirname, '..', '..');
const out = (process.env.SAIDA || os.tmpdir()) + '/';
const g = n => n.toString(16).padStart(32, '0'), EQUIPE = g(900), CLI = g(901);
const PAGINA = require('fs').readFileSync(nodePath.join(__dirname, 'pagina-onvio.html'), 'utf8');
let modalAntes = -1, modalDepois = -1;
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/e2e-prof-' + Date.now(), { headless: false, viewport: { width: 1906, height: 820 }, args: ['--headless=new', '--no-sandbox', `--disable-extensions-except=${path}`, `--load-extension=${path}`] });
  const dia = n => new Date(Date.now() - n * 864e5).toISOString();
  const doc = (id, name, by = CLI) => ({ id, name, createdDate: dia(3), createdBy: { userGuid: by }, type: 'document', mimeType: 'application/pdf', originalItemSize: 10, containerId: 'F3' });
  const ARQ = {}; for (let i = 0; i < 900; i++) ARQ['X' + i] = doc('X' + i, `2026-10 Folha ${i}.pdf`); Object.assign(ARQ, { D1: doc('D1', '2026-10 Folha.pdf'), D2: doc('D2', 'Guia 11-2026.pdf'), D3: doc('D3', 'Sem competencia.pdf'), D4: doc('D4', '10-2026 Certo.pdf') });
  const escritas = [];
  await ctx.route('https://onvio.com.br/**', async r => {
    const req = r.request(), u = new URL(req.url()), p = u.pathname, j = (o, s = 200) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(o) });
    if (!p.startsWith('/api/')) return r.fulfill({ status: 200, contentType: 'text/html', body: PAGINA });
    const q = p.slice(5), m = req.method();
    if (m !== 'GET') { escritas.push([m, q]); return j({}, 500); }
    if (q === 'security/v1/session-and-bindings') return j({ A: { Platform: { OnvioStaffAccess: 'Allow' } } });
    if (q === 'br-payroll-sr/v1/clients') return j({ items: [{ id: '3', code: '30', name: 'Gama Ltda' }], totalItems: 1, totalPages: 1 });
    if (q === 'cnd/v1/clients') return j({ items: [{ id: '3', code: '30', clientName: 'Gama Ltda', nationalIdentity: '11444777000161' }], totalItems: 1, totalPages: 1 });
    if (q === 'br-payroll-sr/v1/employees') return j({ items: [{ id: EQUIPE, name: 'Func' }], totalItems: 1, totalPages: 1 });
    if (q === 'storage/v1/projects') return j({ items: [{ id: 'PJ3', name: 'Pessoal', staffCenterViewPath: '/staff/#/documents/projects/PJ3', hasChildren: true }, { id: 'PJ9', name: 'zlkx-c', hasChildren: false, permissions: { delete: true }, staffCenterViewPath: '/staff/#/documents/projects/PJ9' }] });
    if (q === 'storage/v2/Projects/PJ3/children') return j({ items: [{ id: 'F3', name: '2026', type: 'folder', containerType: 'Folder', staffCenterViewPath: '/staff/#/documents/folders/F3' }], hasMore: false });
    if (q === 'storage/v2/Folders/F3/children') return j({ items: Object.values(ARQ), hasMore: false });
    return j({ items: [], totalItems: 0, totalPages: 1 });
  });
  let sw = ctx.serviceWorkers()[0]; if (!sw) sw = await ctx.waitForEvent('serviceworker');
  await sw.evaluate(async () => { await chrome.storage.local.set({ 'monitor-config': { autoLer: true, allowedFolders: ['Pessoal'], trained: [] } }); });
  await sw.evaluate(async () => { await chrome.storage.local.set({ 'monitor-tema': 'light' }); }); const p = await ctx.newPage(); p.on('console', m => { if (m.type() === 'error') console.log('CONSOLE', m.text().slice(0, 200)); }); const erros = []; p.on('pageerror', e => erros.push(e.message));
  await p.goto('https://onvio.com.br/staff/#/home'); await p.waitForTimeout(14000);
  const raiz = async (fn, arg) => p.evaluate(([f, a]) => { const h = document.getElementById('controlmon-camada').shadowRoot; return new Function('h', 'a', 'return (' + f + ')(h, a)')(h, a); }, [fn.toString(), arg]);
  const abrirCamada = async () => { const r = await raiz(h => { const q = h.getElementById('b').getBoundingClientRect(); return { x: q.x + 24, y: q.y + 24 }; }); await p.mouse.click(r.x, r.y); await p.waitForTimeout(1800); return p.frames().find(f => f.url().includes('hub/hub.html')); };
  const estado = () => raiz(h => ({ camada: !h.getElementById('v').hidden, barra: !h.getElementById('vp').hidden, contorno: !h.getElementById('hl').hidden, txt: h.getElementById('vp').innerText.replace(/\s+/g, ' ').slice(0, 400), bolinha: !h.getElementById('b').hidden }));
  await p.goto('https://onvio.com.br/staff/#/home'); await p.waitForTimeout(1500);
  let fr = await abrirCamada();
  await fr.locator('button[data-k="nomenclatura"]').click(); await p.waitForTimeout(600);
  for (let g = 0; g < 6 && !(await fr.locator('[data-corrigir-um="D1"]').count()); g++) { await fr.locator('[data-mais="nomenclatura"]').click(); await p.waitForTimeout(300); }
  await fr.locator('[data-corrigir-um="D1"]').scrollIntoViewIfNeeded(); await fr.locator('[data-corrigir-um="D1"]').click(); await p.waitForTimeout(400);
  console.log('A) confirmação:', (await fr.locator('#overlay .modal').innerText()).replace(/\s+/g, ' ').slice(0, 200), '| extra:', await fr.locator('#overlay [data-r="x2"]').innerText());
  const t0 = Date.now(); await fr.locator('#overlay [data-r="x2"]').click();
  // amostras: o que cobre a tela em cada momento (cortina, painel visível, ou nada = Onvio/branco à mostra)
  const amostras = []; let pronto = false, tPronto = 0;
  for (let t = 0; t < 120 && !pronto; t++) {
    let s = 'recarregando';
    try {
      s = await p.evaluate(() => {
        const c = document.getElementById('controlmon-cortina');
        const h = document.getElementById('controlmon-camada'), r = h && h.shadowRoot;
        const v = r && r.getElementById('v'), f = v && v.querySelector('iframe');
        const painel = v && !v.hidden && f && getComputedStyle(f).opacity !== '0';
        let mod = 0; try { const ff = f && f.contentDocument; mod = ff && ff.querySelector('#overlay.open .modal') ? 1 : 0; } catch (e) {}
        const st = r && r.querySelector('#vp .st'); const pronto = !!(st && /Rascunho pronto/.test(st.textContent));
        return (c ? (c.style.opacity === '0' ? 'cortina-saindo' : 'cortina') : painel ? 'painel' + (mod ? '+MODAL' : '-sem-modal') : 'onvio') + (pronto ? '+pronto' : '');
      });
    } catch (e) { /* recarregando */ }
    if (!global.__shot && Date.now() - t0 > 3200) { global.__shot = 1; await p.screenshot({ path: out + 'espera.png' }); }
    amostras.push(`${((Date.now() - t0) / 1000).toFixed(1)}s ${s}`);
    if (/pronto/.test(s)) { pronto = true; tPronto = Date.now() - t0; }
    await p.waitForTimeout(150);
  }
  // resume as amostras em trechos
  const trechos = []; for (const a of amostras) { const [tm, st] = a.split(' '); if (!trechos.length || trechos[trechos.length - 1].st !== st) trechos.push({ st, de: tm }); }
  console.log('LINHA DO TEMPO:', trechos.map(x => `${x.de} ${x.st}`).join(' → '));
  await p.screenshot({ path: out + 'rasc-pronto.png' }); console.log('azul visível:', await raiz(h => !h.getElementById('hl').hidden), '| laranja:', await raiz(h => h.querySelectorAll('.mk2:not([hidden])').length)); console.log('PRONTO EM', (tPronto / 1000).toFixed(1), 's');
  console.log('campo do renomear:', await p.evaluate(() => (document.getElementById('nn') || {}).value), '| OK =', await p.evaluate(() => window.__ok || 0));
  // Voltar: o painel deve reabrir na aba e com a confirmação "Renomear" aberta
  { const f0 = p.frames().find(f => /hub\/hub\.html/.test(f.url())); modalAntes = await f0.locator('#overlay.open .modal').count(); console.log('ANTES DO VOLTAR: modal aberto =', modalAntes, '| url', f0.url().slice(-120), '| linha-foco:', await f0.evaluate(() => { const t = document.querySelector('tr.linha-foco'); return t ? Math.round(t.getBoundingClientRect().top) : 'nenhuma'; })); }
  await p.locator('#controlmon-camada [data-a="voltar"]').click();
  await p.waitForTimeout(2500);
  const fr2 = p.frames().find(f => /hub\/hub\.html/.test(f.url()));
  modalDepois = await fr2.locator('#overlay.open .modal').count(); console.log('VOLTAR: foco/linha visível =', await fr2.evaluate(() => { const t = document.querySelector('tr.linha-foco'); if (!t) return 'sem linha-foco'; const r = t.getBoundingClientRect(); return t.innerText.slice(0, 40).replace(/\s+/g,' ') + ' | topo ' + Math.round(r.top) + ' de ' + innerHeight; }), '| modal aberto =', await fr2.locator('#overlay.open .modal').count(), '|', (await fr2.locator('#overlay .modal').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 90));
  console.log('ERROS', JSON.stringify(erros));
  assert.deepEqual(erros, [], 'erro de página durante o fluxo');
  assert.equal(modalAntes, 1, 'o painel recriado deveria já ter a confirmação aberta');
  assert.equal(modalDepois, 1, 'depois do Voltar deveria haver exatamente uma confirmação aberta');
  console.log('OK: o fluxo Ver no Onvio > Voltar funcionou');
  await ctx.close();
})();
