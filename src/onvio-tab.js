// Fetcher do Onvio pela aba que o usuário já abriu e logou (mesma sessão da página). SÓ GET, só rotas da lista fechada.
// Nada de token ou cookie passa pela extensão: o fetch roda dentro da aba e devolve só o corpo da resposta.
// Dois jeitos, o que funcionar fica: mundo da página (como a própria página) e mundo isolado da extensão (mesma origem).
import { guardar, AuthError, fetcherComFallback, documentoPermitido } from './onvio-reader.js';
import { escritaPermitida } from './corrigir-escrita.js';
import { lixeiraPermitida } from './excluir-pastas.js';
import { notifPermitida } from './corrigir-notif.js';
import { garantirAba, avisoAba } from './abas.js';

const dorme = ms => new Promise(r => setTimeout(r, ms));
export async function abaOnvio() {
  const doCliente = t => { try { return /^\/clientcenter(\/|$)/i.test(new URL(t.url).pathname); } catch (e) { return false; } };      // 0.45.25: a visão do cliente nunca é escolhida
  const abas = (await chrome.tabs.query({ url: 'https://onvio.com.br/*' })).filter(t => !doCliente(t));
  const pronta = t => !t.discarded && t.status === 'complete';
  return abas.find(t => t.active && pronta(t)) || abas.find(pronta) || abas[0] || null;
}
// Sem aba do Onvio, abre por trás (0.43.0, "Abas por trás"); caiu no login, avisa.
async function abaOuAbrir() {
  const tab = await abaOnvio(); if (tab) return tab;
  const r = await garantirAba('onvio');
  if (!r.tab || r.login || r.erro) throw new AuthError(avisoAba('onvio', r));
  return r.tab;
}
export const visaoCliente = tab => { try { return /^\/clientcenter(\/|$)/i.test(new URL(tab.url).pathname); } catch (e) { return false; } };

const buscar = async u => {
  try {
    if (!u.startsWith('https://onvio.com.br/api/')) return { status: 0, ct: '', body: 'endereço fora do Onvio' };
    const r = await fetch(u, { credentials: 'include' });
    return { status: r.status, ct: r.headers.get('content-type'), body: await r.text() };
  } catch (e) { return { status: 0, ct: '', body: String(e) }; }
};

// Escrita (só a correção de nomes, ver corrigir-escrita.js): o PUT roda DENTRO da aba, com a sessão dela. Se o Onvio recusar só com a sessão (401/403), tenta
// como a própria tela faz, com a credencial curta da sessão (POST security/v1/jwt/sessions); essa credencial fica só dentro desta função, nunca sai da página.
async function escreverNaPagina(pedido) {
  const tentar = async auth => {
    const h = { 'Content-Type': 'application/json' }; if (auth) h.Authorization = 'Bearer ' + auth;
    const r = await fetch(pedido.url, { method: pedido.metodo, credentials: 'include', headers: h, body: JSON.stringify(pedido.corpo) });
    return r.status;
  };
  try {
    let s = await tentar('');
    if (s === 401 || s === 403) {
      const j = await fetch('https://onvio.com.br/api/security/v1/jwt/sessions', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      if (j.status === 200 || j.status === 201) { const t = (await j.json()).token; if (t) s = await tentar(t); }
    }
    return { status: s };
  } catch (e) { return { status: 0 }; }
}
/** Executor de escrita pela aba do Onvio. Recusa tudo que não for a escrita da lista fechada. */
export async function criarEscritor() {
  const tab = await abaOuAbrir();
  if (visaoCliente(tab)) throw new AuthError('A aba do Onvio está na visão do cliente. Use o acesso do escritório.');
  return async pedido => {
    if (!escritaPermitida(pedido) && !lixeiraPermitida(pedido) && !notifPermitida(pedido)) return { status: 0 };
    const [res] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, world: 'MAIN', args: [pedido], func: escreverNaPagina });
    return (res && res.result) || { status: 0 };
  };
}
export async function criarFetcher({ onChamada } = {}) {
  const tab = await abaOuAbrir();
  if (visaoCliente(tab)) throw new AuthError('A aba do Onvio está na visão do cliente. Use o acesso do escritório.');
  const por = mundo => async url => {
    const [res] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, world: mundo, args: [url], func: buscar });
    return (res && res.result) || { status: 0, ct: '', body: 'sem resposta da aba' };
  };
  const base = fetcherComFallback([{ via: 'mundo da página', f: por('MAIN') }, { via: 'mundo isolado da extensão', f: por('ISOLATED') }]);
  const g = guardar(base, onChamada);
  Object.defineProperty(g, 'via', { get: () => base.via || '' });
  return g;
}
export const pausa = dorme;

/**
 * O conteúdo de um arquivo, para abrir DENTRO da extensão (0.45.0, "Ver aqui"). Só GET de um documento (documentoPermitido), de dentro da aba do Onvio, até 15 MB;
 * volta o arquivo em base64 e o tipo. Se o Onvio devolver { downloadUrl } em vez do arquivo (como na folha do Control Onvio), segue só para um endereço do Onvio.
 * Nada é guardado: quem chama mostra e solta.
 */
export const DOC_MAX = 15 * 1024 * 1024;
export async function lerDocumento(pastaId, docId) {
  const url = `https://onvio.com.br/api/storage/v1/Folders/${encodeURIComponent(pastaId)}/documents/${encodeURIComponent(docId)}`;
  if (!documentoPermitido(url)) throw new Error('arquivo não permitido');
  const tab = await abaOuAbrir();
  if (visaoCliente(tab)) throw new AuthError('A aba do Onvio está na visão do cliente. Use o acesso do escritório.');
  let v = null;
  for (const mundo of ['MAIN', 'ISOLATED']) {
    const [res] = await chrome.scripting.executeScript({
      target: { tabId: tab.id }, world: mundo, args: [url, DOC_MAX],
      func: async (u, max) => {
        try {
          let r = await fetch(u, { credentials: 'include' }), ct = r.headers.get('content-type') || '';
          if (r.ok && /json/i.test(ct)) {
            const j = await r.clone().json().catch(() => null), d = j && (j.downloadUrl || j.url);
            if (d) {      // 0.45.20: só é envelope se tiver o endereço; um JSON qualquer segue como arquivo
              if (!/^https:\/\/([a-z0-9-]+\.)*onvio\.com\.br\//i.test(d)) return { status: 415, ct };
              r = await fetch(d, { credentials: 'include' }); ct = r.headers.get('content-type') || '';
            }
          }
          if (!r.ok) return { status: r.status, ct };
          const b = new Uint8Array(await r.arrayBuffer());
          if (b.length > max) return { status: 413, ct };
          let t = ''; for (let i = 0; i < b.length; i += 0x8000) t += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
          return { status: r.status, ct, b64: btoa(t) };
        } catch (e) { return { status: 0, ct: '', erro: String(e).slice(0, 80) }; }
      }
    }).catch(e => [{ result: { status: 0, ct: '', erro: String(e && e.message || e).slice(0, 80) } }]);
    v = (res && res.result) || { status: 0, ct: '' };
    if (v.b64 || [401, 403, 404, 413].includes(v.status)) break;
  }
  if (v.b64 && /html/i.test(v.ct || '')) throw new AuthError('o Onvio devolveu uma página em vez do arquivo');
  if (v.b64) return { b64: v.b64, ct: v.ct || '' };
  if (v.status === 401 || v.status === 403) throw new AuthError('HTTP ' + v.status);
  throw new Error(v.status === 413 ? 'arquivo maior que 15 MB' : v.status ? 'HTTP ' + v.status : 'falha de rede (' + (v.erro || 'sem resposta') + ')');
}
