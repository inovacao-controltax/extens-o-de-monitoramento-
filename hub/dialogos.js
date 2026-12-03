// Janelas do painel: silenciar, aviso ao cliente, silenciadas, alertas e exportar CSV.
// (saiu do hub/hub.js na divisão em módulos; o comportamento é o mesmo)
import { destinatarios, linkZimbra, montarAviso } from '../src/aviso.js';
import { formatCnpj, loadConfig, saveConfig } from '../src/config.js';
import { copiarTexto } from '../src/copiar.js';
import { CHAVE_HIST, evolucao, marcarVistas, naoVistas, paraCsv } from '../src/historico.js';
import { contatosDoHub } from '../src/hub-treinados.js';
import { statusEnvio } from '../src/rules.js';
import { E } from './estado.js';
import { TABS } from './abas.js';
import { contaveis, data, recompute, source } from './fontes.js';
import { render, silAtivas } from './telas.js';
import { renderNav, toast } from './ui.js';
import { esc, fmt, sino } from './util.js';

// Silenciar uma empresa em "Treinados sem envio": motivo e até quando (ou sem data). Vale só neste navegador; vencida a data, volta a ser acompanhada.
export async function salvarSilenciadas(lista) {
  const c = { ...(await loadConfig()), silenciadas: lista }; const r = await saveConfig(c);
  if (!r.ok) { toast('Não foi possível salvar', 'warn'); return false; }
  E.cfg = c; recompute(); renderNav(); render(false); return true;
}
export function dialogo(html) {
  document.querySelectorAll('dialog.sil-dlg').forEach(d => d.remove());
  const d = document.createElement('dialog'); d.className = 'sil-dlg'; d.innerHTML = html; document.body.appendChild(d);
  d.addEventListener('close', () => d.remove()); d.showModal(); return d;
}
export function abrirSilenciar(cnpj) {
  const emp = ((E.R.semEnvio || []).find(r => r.cnpj === cnpj) || (E.cfg.trained || []).find(t => t.cnpj === cnpj) || {}).empresa || formatCnpj(cnpj);
  const d = dialogo(`<form method="dialog" class="dlg-body" style="display:grid;gap:12px;min-width:min(420px,86vw)"><h2 style="margin:0">Silenciar ${esc(emp)}</h2>
    <p class="note-txt" style="margin:0">A empresa sai de "Treinados sem envio" pelo tempo escolhido e volta sozinha depois.</p>
    <label class="field">Por quanto tempo<select id="sil-dias"><option value="15">15 dias</option><option value="30" selected>30 dias</option><option value="60">60 dias</option><option value="90">90 dias</option><option value="0">Sem data (até eu voltar a acompanhar)</option></select></label>
    <label class="field">Motivo<input id="sil-motivo" maxlength="120" autocomplete="off" placeholder="Ex.: sem movimento, férias coletivas"></label>
    <div class="row" style="display:flex;gap:8px;justify-content:flex-end"><button type="button" class="btn" id="sil-cancela">Cancelar</button><button type="button" class="btn btn-primary" id="sil-ok">Silenciar</button></div></form>`);
  d.querySelector('#sil-cancela').addEventListener('click', () => d.close());
  d.querySelector('#sil-ok').addEventListener('click', async () => {
    const dias = Number(d.querySelector('#sil-dias').value), ate = dias ? new Date(Date.now() + dias * 864e5).toISOString().slice(0, 10) : '';
    const nova = [...((E.cfg.silenciadas) || []).filter(x => x.cnpj !== cnpj), { cnpj, ate, motivo: d.querySelector('#sil-motivo').value.trim().slice(0, 120), em: new Date().toISOString().slice(0, 10) }];
    if (await salvarSilenciadas(nova)) { d.close(); toast(`${emp} silenciada${ate ? ' até ' + fmt(ate) : ''}`); }
  });
}
// Avisar o cliente: mostra o texto para conferir e abre o RASCUNHO no Zimbra (link de verdade). A extensão nunca envia nada.
export function abrirAviso(cnpj) {
  const r = (E.R.semEnvio || []).find(x => x.cnpj === cnpj); if (!r) return;
  const src = source(), st = statusEnvio(src.docs, [r], new Date(), src.solic)[0];
  let data = ''; if (st && st.dias !== null) data = new Date(Date.now() - st.dias * 864e5).toISOString().slice(0, 10);
  const m = montarAviso(E.cfg, { empresa: r.empresa, dias: r.dias, data });
  const d = dialogo(`<div class="dlg-body" style="display:grid;gap:10px;min-width:min(620px,92vw)"><h2 style="margin:0">Avisar ${esc(r.empresa)}</h2>
    <p class="note-txt" style="margin:0">Confira e edite o texto. O botão abre o rascunho no Zimbra; <b>quem envia é você</b>. Os contatos da empresa vêm do Control Hub (Para: quem tem acesso a mais setores; os outros em cópia) e você pode ajustar.</p>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px"><label class="field">Para<input id="av-para" autocomplete="off" spellcheck="false" placeholder="e-mail do contato"></label><label class="field">Cópia<input id="av-cc" autocomplete="off" spellcheck="false" placeholder="outros e-mails, separados por vírgula"></label></div>
    <p class="note-txt" id="av-contatos" style="margin:0">Buscando os contatos no Hub…</p>
    <label class="field">Assunto<input id="av-assunto" value="${esc(m.assunto)}" maxlength="150" autocomplete="off"></label>
    <label class="field">Mensagem<textarea id="av-corpo" rows="10" style="width:100%">${esc(m.corpo)}</textarea></label>
    <div class="row" style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap"><button type="button" class="btn" id="av-copiar">Copiar texto</button><button type="button" class="btn" id="av-fecha">Cancelar</button><a class="btn btn-primary" id="av-zimbra" href="#" target="_blank" rel="noopener">Abrir no Zimbra</a></div></div>`);
  const link = () => linkZimbra(E.cfg.zimbraUrl, { assunto: d.querySelector('#av-assunto').value, corpo: d.querySelector('#av-corpo').value, para: d.querySelector('#av-para').value.trim(), cc: d.querySelector('#av-cc').value.trim() });
  const za = d.querySelector('#av-zimbra'); za.href = link();
  ['#av-assunto', '#av-corpo', '#av-para', '#av-cc'].forEach(q => d.querySelector(q).addEventListener('input', () => { za.href = link(); }));
  contatosDoHub(r.cnpj).then(c => {                 // contatos do grupo no Hub: só em memória, nunca guardados
    if (!d.isConnected) return;
    const nota = d.querySelector('#av-contatos');
    if (!c.ok) { nota.textContent = `Contatos não carregados: ${c.msg || 'tente de novo'} Escolha o destinatário no Zimbra.`; return; }
    const dest = destinatarios(c.contatos);
    if (!dest.total) { nota.textContent = 'O Hub não tem contato com e-mail para esta empresa. Escolha o destinatário no Zimbra.'; return; }
    if (!d.querySelector('#av-para').value) d.querySelector('#av-para').value = dest.para;
    if (!d.querySelector('#av-cc').value) d.querySelector('#av-cc').value = dest.cc.join(', ');
    nota.textContent = `${dest.total} contato${dest.total > 1 ? 's' : ''} no Hub${dest.cortados ? ` (${dest.cortados} ficaram de fora da cópia)` : ''}: ${dest.pessoas.slice(0, 4).map(x => `${x.nome || x.email}${x.setores.length ? ' (' + x.setores.join(', ') + ')' : ''}`).join('; ')}${dest.pessoas.length > 4 ? '…' : ''}`;
    za.href = link();
  });
  d.querySelector('#av-fecha').addEventListener('click', () => d.close());
  d.querySelector('#av-copiar').addEventListener('click', async () => { if (await copiarTexto(`${d.querySelector('#av-assunto').value}\n\n${d.querySelector('#av-corpo').value}`)) toast('Texto copiado'); else toast('Não foi possível copiar', 'warn'); });
  za.addEventListener('click', async () => {       // registra o dia em que o rascunho foi aberto (não quer dizer que foi enviado)
    const c = { ...(await loadConfig()) }; c.avisados = { ...(c.avisados || {}), [cnpj]: new Date().toISOString().slice(0, 10) };
    if ((await saveConfig(c)).ok) { E.cfg = c; setTimeout(() => { render(false); d.close(); }, 300); }
  });
}
export function abrirSilenciadas() {
  const nome = c => ((E.cfg.trained || []).find(t => t.cnpj === c) || {}).empresa || formatCnpj(c);
  const lin = silAtivas().map(x => `<tr><td><span class="emp">${esc(nome(x.cnpj))}</span></td><td>${x.ate ? 'até ' + fmt(x.ate) : 'sem data'}</td><td>${esc(x.motivo || '—')}</td><td class="r"><button type="button" class="btn btn-sm" data-volta="${esc(x.cnpj)}">Voltar a acompanhar</button></td></tr>`).join('');
  const d = dialogo(`<div class="dlg-body" style="display:grid;gap:12px;min-width:min(640px,92vw)"><h2 style="margin:0">Empresas silenciadas</h2>
    ${lin ? `<div class="tbl-wrap"><table><thead><tr><th>Empresa</th><th>Silenciada</th><th>Motivo</th><th></th></tr></thead><tbody>${lin}</tbody></table></div>` : '<p class="note-txt">Nenhuma empresa silenciada agora.</p>'}
    <div class="row" style="display:flex;justify-content:flex-end"><button type="button" class="btn" id="sil-fecha">Fechar</button></div></div>`);
  d.querySelector('#sil-fecha').addEventListener('click', () => d.close());
  d.querySelectorAll('[data-volta]').forEach(b => b.addEventListener('click', async () => { if (await salvarSilenciadas((E.cfg.silenciadas || []).filter(x => x.cnpj !== b.dataset.volta))) { d.close(); toast('Voltou a ser acompanhada'); } }));
}
// Exportar o que está na tela (respeita busca e setor) para o Excel.
export function exportarCsv() {
  const linhas = [['Monitor', 'Empresa ou funcionário', 'CNPJ', 'Detalhe']];
  contaveis().forEach(k => data(k).forEach(r => linhas.push([TABS[k].label, r.empresa || r.nome || '', r.cnpj ? formatCnpj(r.cnpj) : '', TABS[k].step(r)[1]])));
  if (linhas.length === 1) return toast('Nada para exportar neste filtro', 'warn');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([paraCsv(linhas)], { type: 'text/csv;charset=utf-8' }));
  a.download = `pendencias-portal-${new Date().toISOString().slice(0, 10)}.csv`; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  toast(`${linhas.length - 1} linhas exportadas`);
}
// Alertas: o que apareceu de novo desde a última vez e como cada monitor evolui (fase 6).
export function abrirAlertas() {
  const nv = ((E.hist && E.hist.novas) || []).slice().sort((a, b) => Number(a.visto) - Number(b.visto) || String(b.em).localeCompare(String(a.em)));
  const lab = k => (TABS[k] || {}).label || k;
  const quando = iso => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  const lista = nv.length ? `<ul style="list-style:none;margin:0;padding:0;display:grid;gap:6px;max-height:42vh;overflow:auto">${nv.slice(0, 80).map(n => `<li style="display:flex;gap:8px;align-items:baseline;${n.visto ? 'opacity:.7' : ''}">${n.visto ? '' : '<span class="badge s-late">Nova</span>'}<span style="flex:1"><b>${esc(lab(n.k))}</b> · ${esc(n.texto)}</span><small class="muted">${quando(n.em)}</small></li>`).join('')}</ul>${nv.length > 80 ? `<p class="note-txt">e mais ${nv.length - 80}</p>` : ''}`
    : '<p class="note-txt" style="margin:0">Nada novo desde a leitura anterior.</p>';
  const ev = evolucao(E.hist, 7).filter(e => TABS[e.k]);
  const evol = ev.length ? `<div class="tbl-wrap"><table><thead><tr><th>Monitor</th><th class="num r">Agora</th><th class="num r">Há 7 dias</th><th class="num r">Variação</th></tr></thead><tbody>${ev.map(e => `<tr><td>${esc(lab(e.k))}</td><td class="num r">${e.agora}</td><td class="num r">${e.antes ?? '—'}</td><td class="num r">${e.delta === null ? '—' : e.delta > 0 ? `<span class="badge s-late">+${e.delta}</span>` : e.delta < 0 ? `<span class="badge s-ok">${e.delta}</span>` : '0'}</td></tr>`).join('')}</tbody></table></div><p class="note-txt" style="margin:0">Compara com a leitura mais próxima de 7 dias atrás${E.hist.serie && E.hist.serie.length ? ` (histórico desde ${quando(E.hist.serie[0].em)})` : ''}.</p>` : '<p class="note-txt" style="margin:0">O histórico começa na primeira leitura completa; a evolução aparece com o passar dos dias.</p>';
  const d = dialogo(`<div class="dlg-body" style="display:grid;gap:14px;min-width:min(660px,92vw)"><h2 style="margin:0">Alertas</h2>
    <section style="display:grid;gap:8px"><h3 class="sub-h" style="margin:0">Novas desde a leitura anterior</h3>${lista}</section>
    <section style="display:grid;gap:8px"><h3 class="sub-h" style="margin:0">Evolução dos monitores</h3>${evol}</section>
    <div class="row" style="display:flex;gap:8px;justify-content:flex-end"><button type="button" class="btn" id="al-vistas" ${naoVistas(E.hist).length ? '' : 'disabled'}>Marcar como vistas</button><button type="button" class="btn btn-primary" id="al-fecha">Fechar</button></div></div>`);
  d.querySelector('#al-fecha').addEventListener('click', () => d.close());
  d.querySelector('#al-vistas').addEventListener('click', async () => { try { await chrome.storage.local.set({ [CHAVE_HIST]: marcarVistas(E.hist) }); } catch (e) { /* fora da extensão */ } E.hist = marcarVistas(E.hist); sino(); d.close(); toast('Marcadas como vistas'); });
}
