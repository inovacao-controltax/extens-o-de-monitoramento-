// Leitor do Gestta chamado pelo hub: executa a leitura dentro da aba do Gestta (token só lá) e devolve só o corpo da resposta.
import { criarLeitor } from './gestta-reader.js';
import { buscarGestta } from './gestta-pagina.js';
import { AuthError } from './onvio-reader.js';
import { permissaoPermitida } from './gestta-permissao.js';
import { garantirAba, avisoAba } from './abas.js';

export async function abaGestta() {
  const abas = await chrome.tabs.query({ url: 'https://app.gestta.com.br/*' });
  const pronta = t => !t.discarded && t.status === 'complete' && !/\/login/i.test(t.url || '');
  return abas.find(t => t.active && pronta(t)) || abas.find(pronta) || null;
}
// Sem aba do Gestta logada, abre por trás (0.43.0, "Abas por trás"); caiu no login, avisa.
async function abaOuAbrir() {
  const tab = await abaGestta(); if (tab) return tab;
  const r = await garantirAba('gestta');
  if (!r.tab || r.login || r.erro) throw new AuthError(avisoAba('gestta', r));
  return r.tab;
}
export async function criarLeitorGestta({ onChamada } = {}) {
  const tab = await abaOuAbrir();
  const por = mundo => async (m, u, c) => {
    const [res] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, world: mundo, func: buscarGestta, args: [m, u, c ?? null] });
    return (res && res.result) || { status: 0, ct: '', body: 'sem resposta da aba' };
  };
  const principal = por('MAIN'), reserva = por('ISOLATED');
  return criarLeitor(async (m, u, c) => { const v = await principal(m, u, c); return v.status === 0 ? reserva(m, u, c) : v; }, { onChamada });
}

/**
 * Gravação no Gestta, dentro da aba (o token só existe lá). SÓ o pedido aceito por `permissaoPermitida` (tirar/devolver a permissão do
 * documento não reconhecido); qualquer outro é recusado aqui, antes de chegar à página. Devolve { status, body }.
 */
export async function criarEscritorGestta() {
  const tab = await abaOuAbrir();
  return async p => {
    if (!permissaoPermitida(p)) return { status: 0, body: 'pedido fora da lista permitida' };
    const [res] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, world: 'MAIN', func: buscarGestta, args: [p.metodo, p.url, p.corpo] });
    const v = (res && res.result) || { status: 0, body: 'sem resposta da aba' };
    return v.semSessao ? { status: 401, body: '' } : v;
  };
}
