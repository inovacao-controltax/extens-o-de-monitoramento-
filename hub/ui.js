// Avisos e andamento: cartão de andamento, aviso rápido, o selo da barra e o menu lateral.
// (saiu do hub/hub.js na divisão em módulos; o comportamento é o mesmo)
import { E } from './estado.js';
import { KEYS, TABS, state } from './abas.js';
import { data, falta, fonteNome, hora, real } from './fontes.js';
import { go, render } from './telas.js';
import { $, I, SETORES, esc } from './util.js';

// Andamento das correções num cartão fixo no canto (0.43.7, no jeito do Control Onvio): quem está sendo feito, a barra, Parar e o resultado,
// que fica até a pessoa fechar. A tela continua livre para usar enquanto a rodada anda.

export function cartaoAndamento(titulo, itens = [], nomeDe = () => '') {
  document.querySelectorAll('.andam').forEach(e => e.remove());
  const el = document.createElement('div'); el.className = 'andam'; el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite');
  el.innerHTML = `<div class="andam-cab"><b class="andam-tit"></b><span class="andam-n num"></span></div><div class="andam-barra"><i></i></div><p class="andam-agora"></p><div class="andam-acoes"><button type="button" class="btn btn-sm" data-andam-parar>Parar</button></div>`;
  el.querySelector('.andam-tit').textContent = titulo;
  document.body.appendChild(el); document.body.classList.add('com-andam');
  const total = itens.length, altura = () => document.body.style.setProperty('--andam-h', el.offsetHeight + 'px');
  const c = {
    esperandoFim: false,
    passo(p) {
      const f = Math.min(p.feito || 0, p.total || total), t = p.total || total;
      el.querySelector('.andam-n').textContent = t ? `${f} de ${t}` : '';
      el.querySelector('.andam-barra i').style.width = t ? `${Math.round((f / t) * 100)}%` : '0%';
      const x = itens[f]; el.querySelector('.andam-agora').textContent = x ? `Agora: ${nomeDe(x)}` : 'Conferindo o resultado…';
      altura();
    },
    terminou() { c.esperandoFim = true; setTimeout(() => { if (c.esperandoFim) c.fim('Rodada encerrada.'); }, 15000); el.querySelector('.andam-barra i').style.width = '100%'; el.querySelector('.andam-agora').textContent = 'Conferindo o resultado…'; },
    fim(msg, kind = 'ok') {
      c.esperandoFim = false; if (E.andamAtual === c) E.andamAtual = null;
      el.dataset.kind = kind; el.querySelector('.andam-tit').textContent = kind === 'ok' ? 'Pronto' : 'Terminou com aviso';
      el.querySelector('.andam-n').textContent = ''; el.querySelector('.andam-agora').textContent = msg;
      el.querySelector('.andam-acoes').innerHTML = '<button type="button" class="btn btn-sm" data-andam-fechar>Fechar</button>';
      el.querySelector('[data-andam-fechar]').addEventListener('click', () => { el.remove(); document.body.classList.remove('com-andam'); });
      altura();
    },
  };
  el.querySelector('[data-andam-parar]').addEventListener('click', e => { if (E.corrigindo) E.corrigindo.parar = true; e.currentTarget.textContent = 'Parando…'; e.currentTarget.disabled = true; });
  c.passo({ feito: 0, total });
  E.andamAtual = c;
  return c;
}
export function toast(m, kind = 'ok') { if (E.andamAtual && E.andamAtual.esperandoFim) return E.andamAtual.fim(m, kind); const t = $('toast'); t.textContent = m; t.dataset.kind = kind; t.classList.add('show'); clearTimeout(toast.id); toast.id = setTimeout(() => t.classList.remove('show'), Math.min(25000, Math.max(4000, String(m).length * 80))); }   // mensagem longa (onde achar o arquivo corrigido) fica mais tempo na tela

export function atualizarPill() {
  const pill = document.querySelector('.pill-status');
  const rod = !!E.andamento && E.andamento.estado === 'rodando';
  const lendoSnap = !!real() && !!real().lendo && !rod;
  let pct = 0, linha = `coletado ${hora()}`, indet = false;
  if (rod) {
    const f = E.andamento.feito || 0, t = E.andamento.total || 0;
    if (t > 0) { pct = Math.round((f / t) * 100); linha = E.andamento.rapida ? `treinadas ${f}/${t}` : `${f} de ${t} · ${pct}%`; }
    else { indet = true; linha = 'lendo a lista…'; }
  } else if (lendoSnap) { const q = real().qualidade; pct = q.empresas ? Math.round((q.lidas / q.empresas) * 100) : 0; linha = `${q.lidas} de ${q.empresas} · ${pct}%`; }
  else if (real()) pct = 100;
  pill.classList.toggle('lendo', rod || lendoSnap); pill.classList.toggle('indet', indet);
  $('fonteNome').textContent = fonteNome(); $('stamp').textContent = linha;
  pill.title = rod ? (E.andamento.msg || '') : '';
}
export function renderNav() {
  const items = [['hoje', 'Hoje', I.home, 0], ...KEYS.map(k => [k, TABS[k].label, TABS[k].icon, falta(k) ? 0 : data(k).length]), ['envios', 'Últimos envios', I.list, 0], ['coleta', 'Coleta do Onvio', I.sync, 0]];
  const navHtml = items.map(([k, l, i, n]) => `<button type="button" data-k="${k}" title="${esc(l)}" aria-label="${esc(l)}" ${k === state.view ? 'aria-current="page"' : ''}>${i}${n ? `<span class="cnt${k === 'semEnvio' ? ' late' : ''}">${n > 999 ? '999+' : n}</span>` : ''}</button>`).join('');
  if (navHtml !== E.navAnt) { E.navAnt = navHtml; $('nav').innerHTML = navHtml; $('nav').querySelectorAll('button').forEach(b => b.addEventListener('click', () => go(b.dataset.k))); }
  if (state.view === 'config') $('cfgBtn').setAttribute('aria-current', 'page'); else $('cfgBtn').removeAttribute('aria-current');
  $('seg').hidden = state.view === 'config' || state.view === 'coleta' || state.view === 'envios';
  const segHtml = SETORES.map(s => `<button type="button" aria-pressed="${s === state.setor}" data-s="${s}">${s}</button>`).join('');
  if (segHtml !== E.segAnt) { E.segAnt = segHtml; $('seg').innerHTML = segHtml; $('seg').querySelectorAll('button').forEach(b => b.addEventListener('click', () => { state.setor = b.dataset.s; render(); })); }
}
