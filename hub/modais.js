// Janelas de apoio da correção de nomes: modificações já feitas, arquivo na janela e digitar a competência.
// (saiu do hub/hub.js na divisão em módulos; o comportamento é o mesmo)
import { compilePattern, formatCnpj } from '../src/config.js';
import { textoErro } from '../src/erros.js';
import { lerDocumento } from '../src/onvio-tab.js';
import { tipoDoArquivo, tipoMime } from '../src/ver-aqui.js';
import { E } from './estado.js';
import { alvoDe, idLinha, verAlvos, verLinhas, verNoPortal } from './alvos.js';
import { corrigirNomesAgora, linhasHistorico } from './correcoes.js';
import { data, source } from './fontes.js';
import { toast } from './ui.js';
import { dataHora, esc } from './util.js';

// Modificações já feitas pela extensão no Onvio para esta empresa (ou funcionário): nomes corrigidos, pastas na lixeira e notificações, da mais nova para a mais antiga.
export function modificacoesDe(k, r) {
  const quem = String(r.empresa || r.nome || '').trim().toLowerCase(); if (!quem) return [];
  const tipos = k === 'notificacoes' ? ['notif'] : ['nomes', 'pastas'], out = [];
  for (const t of tipos) for (const x of linhasHistorico(t)) if (String(x.empresa || '').trim().toLowerCase() === quem) out.push({ ...x, tipo: t });
  return out.sort((a, b) => String(b.em).localeCompare(String(a.em)));
}
export function modificacoesHtml(k, r) {
  const l = modificacoesDe(k, r), lim = 30;
  if (!l.length) return '<h3 class="sub-h">Modificações feitas</h3><p class="note-txt">Nenhuma modificação feita pela extensão aqui até agora.</p>';
  const rot = x => x.tipo === 'nomes' ? 'Nome' : x.tipo === 'pastas' ? 'Pasta' : 'Notificações';
  const linhas = l.slice(0, lim).map(x => `<li><span class="num">${esc(dataHora(x.em))}</span> · <b>${rot(x)}</b>${x.pasta && x.tipo === 'nomes' ? ` <small class="muted">${esc(x.pasta)}</small>` : ''}<br><span class="muted">${esc(x.antes || '—')}</span> → <b>${esc(x.depois)}</b>${x.desfeita ? ' <span class="badge s-warn">desfeita</span>' : ''}</li>`).join('');
  return `<h3 class="sub-h">Modificações feitas · ${l.length}</h3><ul class="ver-lista ver-mods">${linhas}</ul>${l.length > lim ? `<p class="note-txt">E mais ${l.length - lim}.</p>` : ''}`;
}
// Abre o arquivo (PDF ou imagem) dentro de um elemento da própria extensão; devolve o endereço do blob para quem chamou revogar ao fechar.
export async function arquivoNoElemento(alvo, r) {
  alvo.innerHTML = '<p class="note-txt">Lendo o arquivo no Onvio…</p>';
  try {
    const { b64, ct } = await lerDocumento(r.pastaId, r.docId);
    if (!alvo.isConnected) return '';
    const bin = atob(b64), bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const tipo = tipoDoArquivo(ct, r.arquivo), blob = URL.createObjectURL(new Blob([bytes], { type: tipoMime(ct, r.arquivo, tipo) }));
    alvo.innerHTML = tipo === 'pdf' ? `<iframe class="ver-pdf" title="${esc(r.arquivo)}" src="${blob}#toolbar=1&navpanes=0"></iframe>`
      : tipo === 'imagem' ? `<img class="ver-img" alt="${esc(r.arquivo)}" src="${blob}">`
      : `<p class="note-txt">Este tipo de arquivo não abre aqui. <a href="${blob}" download="${esc(r.arquivo)}">Baixar o arquivo</a></p>`;
    return blob;
  } catch (e) { if (alvo.isConnected) alvo.innerHTML = `<p class="note-txt falhou">Não deu para abrir o arquivo aqui. ${esc(textoErro(e))}</p>`; return ''; }
}
// Janela para o arquivo sem competência: a pessoa digita a competência e confere o nome novo (pode ajustar). Nada é chutado.
export function pedirNomeNovo(l, re) {
  return new Promise(resolve => {
    const ov = document.getElementById('overlay');
    const dot = l.arquivo.lastIndexOf('.'), ext = dot > 0 && l.arquivo.length - dot <= 6 ? l.arquivo.slice(dot) : '', base = (ext ? l.arquivo.slice(0, dot) : l.arquivo).trim();
    const usados = new Set((source().docs || []).filter(d => d.cnpj === l.cnpj && d.pasta === l.pasta).map(d => String(d.arquivo).toLowerCase()));
    ov.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-labelledby="mt"><h2 id="mt">Corrigir o nome do arquivo</h2>
      <p style="white-space:pre-line">${esc(l.empresa)} (${esc(formatCnpj(l.cnpj))})\nPasta: ${esc(l.pasta)}\nNome atual: ${esc(l.arquivo)}</p>
      <div class="field"><label for="pn-comp">Competência (MM-AAAA)</label><input id="pn-comp" class="num" maxlength="7" placeholder="09-2026" autocomplete="off"></div>
      <div class="field"><label for="pn-nome">Nome novo</label><input id="pn-nome" autocomplete="off" spellcheck="false"><span class="hint" id="pn-msg">Digite a competência: o nome novo é montado sozinho e dá para ajustar.</span></div>
      <div class="pn-ver"><button type="button" class="btn btn-sm" data-pn-ver ${l.pastaId && l.docId && (!l.pastaTipo || l.pastaTipo === 'Folders') ? '' : 'disabled title="Arquivo na raiz do departamento: não abre aqui"'}>Ver o arquivo aqui</button> <button type="button" class="btn btn-sm" data-pn-onvio>Ver no Onvio</button><div id="pn-arq" class="ver-arq"></div><div id="pn-mods" hidden>${modificacoesHtml('nomenclatura', l)}</div></div>
      <div class="actions"><button class="btn" data-r="0" type="button">Cancelar</button><button class="btn btn-primary" data-r="1" type="button" disabled>Renomear</button></div></div>`;
    ov.classList.add('open');
    let blobPn = '';
    ov.querySelector('[data-pn-onvio]').addEventListener('click', () => {      // a tela do Onvio por baixo vai até o arquivo; o que já foi digitado vai como rascunho
      const novo = ov.querySelector('#pn-nome').value.trim(), ch = `nomenclatura:${idLinha('nomenclatura', l)}`;
      verAlvos.set(ch, { ...alvoDe('nomenclatura', l), rascunho: { atual: l.arquivo, novo: novo || l.arquivo }, acao: 'Voltar e corrigir' }); verLinhas.set(ch, l);      // sem nome digitado, abre o renomear como está (nada é salvo)
      verNoPortal(ch);
    });
    ov.querySelector('[data-pn-ver]').addEventListener('click', async e => {      // tudo aqui dentro: a página do Onvio não sai do lugar
      e.currentTarget.disabled = true; ov.querySelector('#pn-mods').hidden = false;
      const b = await arquivoNoElemento(ov.querySelector('#pn-arq'), l); if (b) { if (!ov.classList.contains('open')) { try { URL.revokeObjectURL(b); } catch (x) { /* nada */ } } else blobPn = b; }      // 0.45.22: janela fechada antes do arquivo chegar: não deixa o blob vazar
    });
    const comp = ov.querySelector('#pn-comp'), nome = ov.querySelector('#pn-nome'), msg = ov.querySelector('#pn-msg'), ok = ov.querySelector('[data-r="1"]');
    let mexeu = false;
    const validar = () => {
      const v = nome.value.trim(), m = /^(0?[1-9]|1[0-2])[-\/. ]?(20\d{2})$/.exec(comp.value.trim());
      let erro = '';
      if (!v) erro = 'Digite a competência.';
      else if (/[\\/]/.test(v)) erro = 'O nome não pode ter barra.';
      else if (!re.test(v)) erro = 'Fora do padrão: a competência MM-AAAA tem de vir antes do nome.';
      else if (v === l.arquivo) erro = 'O nome novo é igual ao atual.';
      else if (usados.has(v.toLowerCase())) erro = 'Já existe um arquivo com esse nome nesta pasta.';
      if (!m && !mexeu) erro = erro || 'Digite a competência.';
      msg.textContent = erro || 'Pronto para renomear.'; ok.disabled = !!erro;
    };
    comp.addEventListener('input', () => { const m = /^(0?[1-9]|1[0-2])[-\/. ]?(20\d{2})$/.exec(comp.value.trim()); if (m && !mexeu) nome.value = `${m[1].padStart(2, '0')}-${m[2]} ${base}${ext}`.replace(/\s+/g, ' '); validar(); });
    nome.addEventListener('input', () => { mexeu = true; validar(); });
    const done = v => { ov.classList.remove('open'); document.removeEventListener('keydown', key); if (blobPn) { try { URL.revokeObjectURL(blobPn); } catch (e) { /* nada */ } } resolve(v); };
    const key = e => { if (e.key === 'Escape') done(null); if (e.key === 'Enter' && !ok.disabled && e.target === nome) done(nome.value.trim()); };      // 0.45.19: Enter num botão não confirma por cima do clique dele
    document.addEventListener('keydown', key);
    ov.onclick = e => { if (e.target === ov) done(null); };
    ov.querySelector('[data-r="0"]').addEventListener('click', () => done(null));
    ok.addEventListener('click', () => done(nome.value.trim()));
    comp.focus();
  });
}
export async function corrigirManual(botao, docId) {
  if (E.corrigindo) return toast('Espere a correção em andamento terminar.', 'warn');
  const { re } = compilePattern(E.cfg.filePattern); if (!re) return;
  const l = data('nomenclatura').find(x => x.docId === docId); if (!l) return;
  const novo = await pedirNomeNovo(l, re); if (!novo) return;
  return corrigirNomesAgora(botao, { ...l, novo });
}
