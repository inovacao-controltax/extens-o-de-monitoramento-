// Abre o hub POR CIMA do Onvio (camada) quando a guia de agora é do Onvio; fora dele, numa guia própria.
import { textoErro } from './erros.js';
import { registrarErro } from './registro-erros.js';
import { leituraPermitida } from './onvio-reader.js';
import { alvoSeguro, CHAVE_VER } from './ver-portal.js';
import { ligarAvisos } from './avisos-sw.js';
const HUB = 'hub/hub.html';
const ehOnvio = url => { try { const u = new URL(url); return u.origin === 'https://onvio.com.br' && !/^\/clientcenter(\/|$)/i.test(u.pathname); } catch (e) { return false; } };

async function abrirGuiaDoHub() {
  const url = chrome.runtime.getURL(HUB);
  const [existente] = await chrome.tabs.query({ url });
  if (existente) { await chrome.tabs.update(existente.id, { active: true }); await chrome.windows.update(existente.windowId, { focused: true }); }
  else await chrome.tabs.create({ url });
}
async function alternarNaGuia(tab) {
  if (!tab || !ehOnvio(tab.url)) return abrirGuiaDoHub();
  try { await chrome.tabs.sendMessage(tab.id, { tipo: 'controlmon-alternar' }); }
  catch (e) {
    // Guia aberta antes de instalar/atualizar: injeta a camada e tenta de novo.
    try {
      await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['src/overlay.js'] });
      await chrome.tabs.sendMessage(tab.id, { tipo: 'controlmon-alternar' });
    } catch (e2) { console.error('camada', e2); await abrirGuiaDoHub(); }
  }
}
async function guiaDeAgora() { const [t] = await chrome.tabs.query({ active: true, lastFocusedWindow: true }); return t; }

// Avisos do Chrome com o painel fechado (0.44.0): ouvintes ligados aqui, no topo, para existirem quando o service worker acorda.
ligarAvisos({ abrir: abrirGuiaDoHub });

chrome.action.onClicked.addListener(async tab => { try { await alternarNaGuia(tab); } catch (e) { console.error('abrir hub', e); } });
chrome.commands.onCommand.addListener(async cmd => { if (cmd === 'alternar-camada') { try { await alternarNaGuia(await guiaDeAgora()); } catch (e) { console.error('atalho', e); } } });

// "Ver no portal" pedido pelo painel aberto FORA do Onvio (guia própria ou camada do Gestta): leva a aba do Onvio até o item e mostra lá a
// barra do que vai mudar (src/overlay.js). Só de uma página do painel da extensão; o pedido é conferido de novo (src/ver-portal.js).
chrome.runtime.onMessage.addListener((msg, sender, responder) => {
  if (!msg || msg.tipo !== 'ver-no-portal') return;
  (async () => {
    try {
      if (sender.id !== chrome.runtime.id || !String(sender.url || '').startsWith(chrome.runtime.getURL('hub/'))) return responder({ ok: false, msg: 'Pedido recusado.' });
      const alvo = alvoSeguro(msg.alvo); if (!alvo) return responder({ ok: false, msg: 'Pedido inválido.' });
      const abas = (await chrome.tabs.query({ url: 'https://onvio.com.br/*' })).filter(t => ehOnvio(t.url)).sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0));
      const aba = abas[0];
      const mostrar = async t => { await chrome.tabs.update(t.id, { active: true }); await chrome.windows.update(t.windowId, { focused: true }); };
      if (aba) { try { await chrome.tabs.sendMessage(aba.id, { tipo: 'controlmon-ver', alvo }); await mostrar(aba); return responder({ ok: true }); } catch (e) { /* aba sem a camada: segue abaixo */ } }
      if (!alvo.url) return responder({ ok: false, msg: 'Abra o Onvio numa aba e tente de novo.' });
      await chrome.storage.local.set({ [CHAVE_VER]: { alvo, em: Date.now() } });
      if (aba) { await chrome.tabs.update(aba.id, { url: alvo.url }); await mostrar(aba); } else await chrome.tabs.create({ url: alvo.url });
      responder({ ok: true });
    } catch (e) { registrarErro('ver-no-portal', e), responder({ ok: false, msg: textoErro(e) }); }
  })();
  return true;
});

// Leitura no mundo da página, a pedido do script que já roda NA aba do Onvio (reserva, quando a leitura de dentro da página falha).
// Só GET, só rotas da lista fechada, só para a aba que pediu e só se ela for o Onvio do escritório.
chrome.runtime.onMessage.addListener((msg, sender, responder) => {
  if (!msg || msg.tipo !== 'ler-onvio') return;
  (async () => {
    try {
      if (!sender.tab || !ehOnvio(sender.tab.url) || !leituraPermitida(msg.url)) return responder({ status: 0, ct: '', body: 'pedido recusado' });
      const [res] = await chrome.scripting.executeScript({
        target: { tabId: sender.tab.id }, world: 'MAIN', args: [msg.url],
        func: async u => { try { if (!u.startsWith('https://onvio.com.br/api/')) return { status: 0, ct: '', body: 'fora do Onvio' }; const r = await fetch(u, { credentials: 'include' }); return { status: r.status, ct: r.headers.get('content-type'), body: await r.text() }; } catch (e) { return { status: 0, ct: '', body: String(e) }; } },
      });
      responder((res && res.result) || { status: 0, ct: '', body: 'sem resposta da aba' });
    } catch (e) { responder({ status: 0, ct: '', body: String(e && e.message || e) }); }
  })();
  return true;
});

// Empresas treinadas direto do Control Hub: só a pedido de uma página da própria extensão. Procura as abas do claude.ai e pergunta à ponte
// (src/ponte-treinados.js), que só entrega o que o Hub verdadeiro (prova do código de pareamento) responder. Nada é lido da página.
chrome.runtime.onMessage.addListener((msg, sender, responder) => {
  if (!msg || msg.tipo !== 'puxar-treinados') return;
  (async () => {
    try {
      if (sender.id !== chrome.runtime.id) return responder({ ok: false, motivo: 'recusado' });      // só a própria extensão (páginas ou scripts dela)
      const abas = await chrome.tabs.query({ url: 'https://claude.ai/*' });
      if (!abas.length) return responder({ ok: false, motivo: 'sem-hub' });
      let ultimo = { ok: false, motivo: 'sem-ponte' };
      for (const a of abas) {
        try { const r = await chrome.tabs.sendMessage(a.id, { tipo: 'hub-treinados' }); if (r && r.ok) return responder(r); if (r) ultimo = r; } catch (e) { /* aba sem a ponte: recarregar (F5) */ }
      }
      responder(ultimo);
    } catch (e) { registrarErro('servico', e), responder({ ok: false, motivo: 'erro', mensagem: textoErro(e).slice(0, 240) }); }
  })();
  return true;
});

// Contatos de uma empresa (para o "Para" e a cópia do aviso): só a pedido de uma página da própria extensão; o Hub só responde com o código de pareamento.
chrome.runtime.onMessage.addListener((msg, sender, responder) => {
  if (!msg || msg.tipo !== 'puxar-contatos') return;
  (async () => {
    try {
      if (sender.id !== chrome.runtime.id) return responder({ ok: false, motivo: 'recusado' });
      const raiz = String(msg.raiz || '').toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 8);
      if (raiz.length !== 8) return responder({ ok: false, motivo: 'erro', mensagem: 'CNPJ inválido' });
      const abas = await chrome.tabs.query({ url: 'https://claude.ai/*' });
      if (!abas.length) return responder({ ok: false, motivo: 'sem-hub' });
      let ultimo = { ok: false, motivo: 'sem-ponte' };
      for (const a of abas) {
        try { const r = await chrome.tabs.sendMessage(a.id, { tipo: 'hub-contatos', raiz }); if (r && r.ok) return responder(r); if (r) ultimo = r; } catch (e) { /* aba sem a ponte: recarregar (F5) */ }
      }
      responder(ultimo);
    } catch (e) { registrarErro('servico', e), responder({ ok: false, motivo: 'erro', mensagem: textoErro(e).slice(0, 240) }); }
  })();
  return true;
});

// Demanda por setor das empresas (Hub 436): só a pedido de uma página da própria extensão; o Hub só responde com o código de pareamento.
chrome.runtime.onMessage.addListener((msg, sender, responder) => {
  if (!msg || msg.tipo !== 'puxar-demanda') return;
  (async () => {
    try {
      if (sender.id !== chrome.runtime.id) return responder({ ok: false, motivo: 'recusado' });
      const abas = await chrome.tabs.query({ url: 'https://claude.ai/*' });
      if (!abas.length) return responder({ ok: false, motivo: 'sem-hub' });
      let ultimo = { ok: false, motivo: 'sem-ponte' };
      for (const a of abas) {
        try { const r = await chrome.tabs.sendMessage(a.id, { tipo: 'hub-demanda' }); if (r && r.ok) return responder(r); if (r) ultimo = r; } catch (e) { /* aba sem a ponte: recarregar (F5) */ }
      }
      responder(ultimo);
    } catch (e) { registrarErro('servico', e), responder({ ok: false, motivo: 'erro', mensagem: textoErro(e).slice(0, 240) }); }
  })();
  return true;
});
