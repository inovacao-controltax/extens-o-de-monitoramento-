// O ciclo de redesenho: espera quem está mexendo na tela e guarda a rolagem e o que estava aberto.
// (saiu do hub/hub.js na divisão em módulos; o comportamento é o mesmo)
import { E } from './estado.js';
import { state } from './abas.js';
import { real, recompute } from './fontes.js';
import { render } from './telas.js';
import { renderNav } from './ui.js';
import { $ } from './util.js';

// A leitura automática grava a coleta e o andamento no armazenamento: o painel acompanha sozinho, sem clique.
// Fluidez (0.43.7, no jeito do Control Onvio): as contas são refeitas uma vez por redesenho (nunca a cada aviso), o redesenho espera quem
// está mexendo na tela (clicando, rolando, digitando, com uma janela aberta) e guarda o que estava aberto e a rolagem de cada lista.

export const marcarSujo = () => { E.sujo = true; };
export function ocupada() {
  if (Date.now() - E.mexeuEm < 1200) return true;                                          // acabou de clicar, rolar ou digitar
  if (document.querySelector('#overlay.open, dialog[open]')) return true;                         // janela de confirmação aberta
  const a = document.activeElement;
  if (a && a !== $('search') && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && $('view').contains(a)) return true;
  const sel = window.getSelection && window.getSelection();
  return !!(sel && !sel.isCollapsed && String(sel).trim());                              // texto selecionado para copiar
}
export function renderSuave() {
  if (state.view === 'coleta' || state.view === 'config') { if (E.sujo) { E.sujo = false; recompute(); } return renderNav(); }
  const espera = Math.max(1500, E.ultimoDesenhoMs * 4);                                     // tela pesada redesenha menos vezes
  const falta = espera - (Date.now() - E.ultimoRender);
  const adiar = ms => { if (!E.aguardandoRender) { E.aguardandoRender = true; setTimeout(() => { E.aguardandoRender = false; renderSuave(); }, ms); } };
  if (falta > 0) return adiar(falta);
  if (ocupada()) return adiar(700);
  E.ultimoRender = Date.now();
  const t0 = performance.now();
  // 0.45.24: com a leitura ao vivo andando, as contas (cerca de 150 ms com 80 mil arquivos) são refeitas no máximo a cada 4 s; o resto do tempo a tela só redesenha
  if (E.sujo && !(real() && real().lendo && Date.now() - E.ultimoRecompute < 4000)) { E.sujo = false; recompute(); }
  render(false);
  E.ultimoDesenhoMs = performance.now() - t0;
}
/** O que a pessoa deixou aberto e onde estava cada lista que rola: volta igual depois do redesenho. */
export function guardarTela() {
  const v = $('view'); if (!v) return null;
  const chave = d => { const sm = d.querySelector('summary'); return (sm ? sm.textContent : '').replace(/\d+/g, '#').trim(); };
  const abertos = new Set([...v.querySelectorAll('details[open]')].map(chave));
  const rolagens = [...v.querySelectorAll('.tbl-wrap, .modal-corpo, [style*="overflow:auto"]')].map(e => [e.scrollTop, e.scrollLeft]);
  return { abertos, rolagens, chave };
}
export function voltarTela(g) {
  if (!g) return;
  const v = $('view');
  v.querySelectorAll('details').forEach(d => { if (g.abertos.has(g.chave(d))) d.open = true; });
  [...v.querySelectorAll('.tbl-wrap, .modal-corpo, [style*="overflow:auto"]')].forEach((e, i) => { const r = g.rolagens[i]; if (r && (r[0] || r[1])) { e.scrollTop = r[0]; e.scrollLeft = r[1]; } });
}
