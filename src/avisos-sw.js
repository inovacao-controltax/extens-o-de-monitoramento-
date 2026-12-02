// Executa os avisos do Chrome no service worker (0.44.0). As regras (quando e o que avisar) ficam em src/avisos.js; aqui só se liga aos eventos:
// o histórico mudou (leitura nova), um alarme de 15 min (para a janela de horário abrir e para a leitura parada) e o clique na notificação.
// O aviso só existe com a permissão "notifications" (opcional, pedida por clique em Configurações › Avisos) e com os avisos ligados.
import { loadConfig } from './config.js';
import { CHAVE_HIST } from './historico.js';
import { CHAVE_AVISOS, avisosDe, planejarAviso } from './avisos.js';

const ALARME = 'hubmon-avisos', PREFIXO = 'hubmon-aviso-';
let fila = Promise.resolve();

/** Confere se há o que avisar e avisa. Em fila (uma conferência por vez): dois eventos juntos nunca avisam duas vezes. */
export function verificarAvisos() {
  fila = fila.then(conferir).catch(() => { /* um aviso nunca derruba nada */ });
  return fila;
}
async function conferir() {
  const cfg = await loadConfig();
  if (!avisosDe(cfg).ligado) return;
  let tem = false;
  try { tem = await chrome.permissions.contains({ permissions: ['notifications'] }); } catch (e) { /* sem a API */ }
  if (!tem) return;
  const g = await chrome.storage.local.get([CHAVE_HIST, CHAVE_AVISOS, 'monitor-snapshot-completo']);
  const completo = g['monitor-snapshot-completo'];
  const leituraEm = completo && completo.fonte === 'onvio' ? completo.coletadoEm || 0 : 0;
  const r = planejarAviso({ estado: g[CHAVE_AVISOS], hist: g[CHAVE_HIST], cfg, agora: new Date(), leituraEm });
  await chrome.storage.local.set({ [CHAVE_AVISOS]: r.estado });      // o estado vai antes: se a notificação falhar, não se repete em cadeia
  if (r.aviso) await mostrar(r.aviso);
}
export async function mostrar({ titulo, mensagem }) {
  return chrome.notifications.create(PREFIXO + Date.now(), { type: 'basic', iconUrl: chrome.runtime.getURL('icons/128.png'), title: titulo, message: mensagem, priority: 0 });
}

/** Liga os eventos (chamar uma vez, no topo do service worker: os ouvintes precisam existir quando ele acorda). abrir: abre o painel. */
export function ligarAvisos({ abrir }) {
  chrome.storage.onChanged.addListener((ch, area) => { if (area === 'local' && (ch[CHAVE_HIST] || ch['monitor-snapshot-completo'])) verificarAvisos(); });
  chrome.alarms.onAlarm.addListener(a => { if (a.name === ALARME) verificarAvisos(); });
  // chrome.notifications só existe depois que a permissão opcional é concedida: o clique é ligado já, se ela existe, e na hora em que for concedida
  let cliqueLigado = false;
  const ligarClique = () => {
    if (cliqueLigado || !chrome.notifications) return;
    cliqueLigado = true;
    chrome.notifications.onClicked.addListener(async id => { if (!String(id).startsWith(PREFIXO)) return; try { await chrome.notifications.clear(id); await abrir(); } catch (e) { /* nada */ } });
  };
  ligarClique();
  try { chrome.permissions.onAdded.addListener(() => { ligarClique(); verificarAvisos(); }); } catch (e) { /* sem a API */ }
  const alarme = () => { try { chrome.alarms.create(ALARME, { periodInMinutes: 15 }); } catch (e) { /* sem alarmes */ } };
  alarme();
  chrome.runtime.onInstalled.addListener(alarme);
  chrome.runtime.onStartup.addListener(() => { alarme(); verificarAvisos(); });
}
