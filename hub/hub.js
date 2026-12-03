// Hub de Monitoramento do Portal: ponto de entrada do painel (hub.html). A lógica mora nos módulos ao lado; aqui ficam a ligação dos botões,
// a camada por cima do Onvio, o carregamento inicial e os avisos do armazenamento.
import { loadConfig } from '../src/config.js';
import { CHAVE_HIST } from '../src/historico.js';
import { CHAVE_DEMANDA } from '../src/hub-treinados.js';
import { registrarErro } from '../src/registro-erros.js';
import { loadSnapshot, loadSnapshotCompleto } from '../src/snapshot.js';
import { voltaDaUrl, voltaSegura } from '../src/ver-portal.js';
import { E } from './estado.js';
import { TABS, state } from './abas.js';
import { irParaLinha, lerUrlNotif } from './alvos.js';
import { marcarSujo, renderSuave } from './ciclo.js';
import { abrirAlertas } from './dialogos.js';
import { abrirAbasPorTras, real, recompute } from './fontes.js';
import { go, render } from './telas.js';
import { atualizarPill, renderNav, toast } from './ui.js';
import { $, I, camada, sino } from './util.js';
$('themeBtn').innerHTML = I.moon;
$('bell').innerHTML = I.bell;
$('fechar').innerHTML = I.eye;   // esconde a camada e mostra o Onvio que está por trás
$('cfgBtn').innerHTML = I.gear;

$('search').addEventListener('input', () => { if (state.view !== 'config' && state.view !== 'coleta') render(); });
$('cfgBtn').addEventListener('click', () => go('config'));
document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); $('search').focus(); } });
$('bell').addEventListener('click', () => abrirAlertas());
$('refresh').addEventListener('click', () => go('coleta'));
$('themeBtn').addEventListener('click', () => {
  const el = document.documentElement, cur = el.getAttribute('data-theme');
  const next = (cur === 'dark' || (!cur && matchMedia('(prefers-color-scheme: dark)').matches)) ? 'light' : 'dark';
  el.setAttribute('data-theme', next);
  try { localStorage.setItem('controlhub-theme', next); } catch (e) { /* sem storage */ }
  guardarTemaParaCamada();
  toast(next === 'dark' ? 'Tema escuro ativado' : 'Tema claro ativado');
});
// o aviso de carregando que a camada desenha sobre o Onvio (src/overlay.js) segue o tema do painel: ele não vê o localStorage do painel, então o painel o guarda
function guardarTemaParaCamada() {
  try { const t = document.documentElement.getAttribute('data-theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'); chrome.storage.local.set({ 'monitor-tema': t }); } catch (e) { /* fora da extensão */ }
}
guardarTemaParaCamada();

$('view').innerHTML = '<div class="sk-list"><div class="sk" style="width:60%"></div><div class="sk" style="width:90%"></div><div class="sk" style="width:75%"></div></div>';
renderNav();
if (camada) {
  document.documentElement.dataset.camada = '1';
  $('fechar').hidden = false;
  const fechar = () => parent.postMessage({ tipo: 'controlmon-fechar' }, '*');
  const batida = () => { try { parent.postMessage({ tipo: 'controlmon-vivo' }, '*'); } catch (e) { /* sem pai */ } };   // avisa a camada de que o painel está vivo (ela mostra uma saída se parar)
  batida(); setInterval(batida, 3000);
  // onde termina o título e onde começam os setores: a camada centra o aviso de carregando nesse vão (Josué, 30/11/2026: "deixe ele no meio entre o nome e os setores")
  let cabPend = false, cabUlt = '';
  let cabLiberado = false;      // 0.45.8: só avisa a camada depois do 1º desenho de verdade (antes, a cortina saía com o Hoje vazio)
  window.__cabLiberar = () => { cabLiberado = true; cabUlt = ''; agendarCab(); };
  const postarCab = () => {
    cabPend = false;
    if (!cabLiberado) return;
    try {
      const r = id => { const e = $(id); return e && !e.hidden ? e.getBoundingClientRect() : null; };
      const t = r('title'), sb = r('sub'), sg = r('seg');
      if (!t || !sg || !sg.width) return;
      const fim = Math.round(Math.max(t.right, sb && sb.width ? sb.right : 0)), seg = Math.round(sg.left), msg = `${fim}|${seg}`;
      if (msg === cabUlt) return; cabUlt = msg;
      parent.postMessage({ tipo: 'controlmon-cabecalho', fim, seg }, '*');
    } catch (e) { /* sem pai */ }
  };
  const agendarCab = () => { if (!cabPend) { cabPend = true; requestAnimationFrame(postarCab); } };
  try { new ResizeObserver(agendarCab).observe(document.body); const mo = new MutationObserver(agendarCab); for (const id of ['title', 'sub', 'seg']) mo.observe($(id), { childList: true, characterData: true, subtree: true, attributes: true }); } catch (e) { /* sem observadores */ }
  agendarCab(); setTimeout(agendarCab, 600);
  $('fechar').addEventListener('click', fechar);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('overlay').classList.contains('open') && !E.verAberto && !document.querySelector('dialog[open]')) fechar(); });
  // "Voltar à extensão" da barra do Onvio: só da página do Onvio que contém este quadro
  window.addEventListener('message', e => { if (e.source === parent && e.origin === 'https://onvio.com.br' && e.data && e.data.tipo === 'controlmon-voltar') irParaLinha(voltaSegura(e.data)); });
}
Promise.all([loadConfig(), loadSnapshot(), loadSnapshotCompleto()]).then(([c, sn, comp]) => {
  E.cfg = c; E.snap = sn; E.snapCompleto = comp || (sn && sn.fonte === 'onvio' && !sn.lendo && !sn.parcial ? sn : null); recompute(); setTimeout(() => { if (camada) { const o = new URLSearchParams(location.search).get('origem'); if (o && (o === 'hoje' || o === 'envios' || TABS[o])) state.view = o; } render(true); if (camada) { irParaLinha(voltaDaUrl(location.search)); if (window.__cabLiberar) window.__cabLiberar(); } }, 300);
});
['pointerdown', 'wheel', 'keydown', 'touchstart'].forEach(t => window.addEventListener(t, () => { E.mexeuEm = Date.now(); }, { passive: true, capture: true }));
try {
  chrome.storage.onChanged.addListener(async (ch, area) => {
    if (area !== 'local') return;
    if (ch['monitor-coleta-estado']) E.andamento = ch['monitor-coleta-estado'].newValue || null;
    if (ch['monitor-notificacoes-estado']) { E.nestado = ch['monitor-notificacoes-estado'].newValue || null; marcarSujo(); renderSuave(); }
    if (ch[CHAVE_HIST]) { E.hist = ch[CHAVE_HIST].newValue || null; sino(); }
    if (ch['monitor-config']) loadConfig().then(c => { E.cfg = c; recompute(); renderNav(); renderSuave(); });   // muda pouco e o resto da tela depende dela: na hora      // a lista de treinados puxada sozinha em segundo plano aparece sem recarregar
    if (ch['monitor-pastas-modelo']) { E.pastasModelo = ch['monitor-pastas-modelo'].newValue || null; marcarSujo(); renderSuave(); }
    if (ch['monitor-url-notif2']) { lerUrlNotif(ch['monitor-url-notif2'].newValue); renderSuave(); }
    if (ch[CHAVE_DEMANDA]) { E.demandaHub = ch[CHAVE_DEMANDA].newValue || null; marcarSujo(); renderSuave(); }
    if (ch['monitor-hub-estado']) { E.hubEst = ch['monitor-hub-estado'].newValue || null; renderNav(); renderSuave(); }
    if (ch['monitor-solicitacoes-estado']) { E.solicEst = ch['monitor-solicitacoes-estado'].newValue || null; renderNav(); renderSuave(); }
    if (ch['monitor-solicitacoes']) { E.ssnap = ch['monitor-solicitacoes'].newValue || null; marcarSujo(); renderSuave(); }
    if (ch['monitor-notificacoes']) { E.nsnap = ch['monitor-notificacoes'].newValue || null; renderNav(); }
    if (ch['monitor-gestta']) E.gsnap = ch['monitor-gestta'].newValue || null;
    if (ch['monitor-gestta-estado']) E.gestado = ch['monitor-gestta-estado'].newValue || null;
    // a coleta vem no próprio aviso (sem ler o armazenamento de novo); a parcial de uma leitura em andamento não muda nada na tela quando já há
    // uma completa (a tela mostra a completa até a nova terminar): só o andamento anda
    let mudou = false;
    if (ch['monitor-snapshot']) { E.snap = ch['monitor-snapshot'].newValue || null; if (E.snap && E.snap.fonte === 'onvio' && !E.snap.lendo && !E.snap.parcial) E.snapCompleto = E.snap;
      const parcialSobreCompleta = E.snap && E.snap.fonte === 'onvio' && (E.snap.lendo || E.snap.parcial) && E.snapCompleto && E.snapEst && E.snapEst._atualizando === !!E.snap.lendo; if (!parcialSobreCompleta) mudou = true; }
    if (ch['monitor-snapshot-completo']) { E.snapCompleto = ch['monitor-snapshot-completo'].newValue || E.snapCompleto; mudou = true; }
    if (ch['monitor-notificacoes'] || ch['monitor-gestta'] || ch['monitor-gestta-estado']) mudou = true;
    if (ch['monitor-coleta-estado'] && (!real() || !E.andamento || E.andamento.estado !== 'rodando')) mudou = true;   // o andamento só mexe nas contas antes da 1ª coleta e ao terminar
    if (mudou) marcarSujo();
    if (ch['monitor-coleta-estado']) atualizarPill();
    if (mudou) renderSuave();
  });
  chrome.storage.local.get(['monitor-gestta', 'monitor-gestta-estado']).then(r => { E.gsnap = r['monitor-gestta'] || null; E.gestado = r['monitor-gestta-estado'] || null; recompute(); renderSuave(); });
  chrome.storage.local.get(['monitor-notificacoes', 'monitor-notificacoes-estado', 'monitor-solicitacoes', CHAVE_DEMANDA, 'monitor-pastas-modelo', 'monitor-correcoes', 'monitor-correcoes-pastas', 'monitor-correcoes-notif', 'monitor-correcoes-perm', 'monitor-url-notif2', 'monitor-hub-estado', 'monitor-solicitacoes-estado', CHAVE_HIST]).then(r => { lerUrlNotif(r['monitor-url-notif2']); E.hubEst = r['monitor-hub-estado'] || null; E.solicEst = r['monitor-solicitacoes-estado'] || null; E.extrasProntos = true; E.correcoesNotif = r['monitor-correcoes-notif'] || { rodadas: [] }; E.correcoesPerm = r['monitor-correcoes-perm'] || { rodadas: [] }; E.correcoesPastas = r['monitor-correcoes-pastas'] || { rodadas: [] }; E.correcoes = r['monitor-correcoes'] || { rodadas: [] }; E.demandaHub = r[CHAVE_DEMANDA] || null; E.pastasModelo = r['monitor-pastas-modelo'] || null; E.hist = r[CHAVE_HIST] || null; sino(); E.ssnap = r['monitor-solicitacoes'] || null; E.nsnap = r['monitor-notificacoes'] || null; E.nestado = r['monitor-notificacoes-estado'] || null; recompute(); renderNav(); render(false); });
  chrome.storage.local.get('monitor-coleta-estado').then(r => { E.andamento = r['monitor-coleta-estado'] || null; if (E.andamento) { recompute(); renderSuave(); } });
  setTimeout(abrirAbasPorTras, 2500);      // depois do primeiro desenho: o painel aparece primeiro
  setInterval(abrirAbasPorTras, 2 * 60 * 1000);
} catch (e) { /* fora da extensão */ }

// 0.45.23: erro não tratado vira linha do registro (só código e texto limpo) para o "Copiar diagnóstico"; nada é mostrado por isso
window.addEventListener('error', e => { registrarErro('painel', e && (e.error || e.message)); });
window.addEventListener('unhandledrejection', e => { registrarErro('painel', e && e.reason); });
