// A gaveta "Ver aqui": detalhe da linha, arquivo e modificações sem sair da extensão.
// (saiu do hub/hub.js na divisão em módulos; o comportamento é o mesmo)
import { formatCnpj, testFileName } from '../src/config.js';
import { ORIGEM_COMPETENCIA } from '../src/corrigir-nomes.js';
import { arquivosDaPasta, conteudoDaPasta, diferencasNotif, ultimosEnviosCliente } from '../src/ver-aqui.js';
import { E } from './estado.js';
import { textoConteudoPasta } from './abas.js';
import { acaoNome, acaoNotif, acaoPasta, acaoPerm, idLinha, verAlvos, verLinhas, verNoPortal } from './alvos.js';
import { abrirAviso, abrirSilenciar } from './dialogos.js';
import { data, real } from './fontes.js';
import { arquivoNoElemento, modificacoesHtml } from './modais.js';
import { ligarAcoes } from './telas.js';
import { esc, fmt, fmtDia, linhaFato, papelGestta, sector } from './util.js';

// ---- "Ver aqui" (0.45.0; Josué, 02/12/2026: "quero que a movimentação da extensão seja igual ao Control Onvio… que navegam pelo Onvio e Portal do Cliente de forma
// fluida, que nem é percebido, e sem precisar sair da extensão momento nenhum"): o olho da linha abre um painel DENTRO da extensão, sem levar a página do Onvio para
// outra tela. Mostra o que já foi lido (instantâneo), lê o arquivo na hora se a pessoa pedir e traz os mesmos botões de correção. "Abrir no Onvio" continua lá, como saída
// de propósito (a navegação antiga, com a barra do que vai mudar).
export const TIT_VER = { nomenclatura: 'Arquivo fora do padrão', pastas: 'Pasta fora da estrutura', notificacoes: 'Notificações fora do padrão', semEnvio: 'Treinado sem envio', envios: 'Uso do portal', permissoes: 'Permissão no Gestta' };
export function fecharVerAqui() {
  const d = document.getElementById('verAqui'); if (d) d.remove();
  if (E.verAberto && E.verAberto.blob) { try { URL.revokeObjectURL(E.verAberto.blob); } catch (e) { /* nada */ } }
  E.verAberto = null; document.removeEventListener('keydown', escVerAqui); document.body.classList.remove('com-ver');
}
export const escVerAqui = e => { if (e.key === 'Escape' && !document.querySelector('#overlay.open, dialog[open]')) fecharVerAqui(); };
export function conteudoVerAqui(k, r) {
  const docs = (real() && real().docs) || [];
  if (k === 'nomenclatura') {
    const p = E.propostaNomes.get(r.docId), na = arquivosDaPasta(docs, r), raiz = !r.pastaTipo || r.pastaTipo === 'Folders';
    const lista = na.itens.map(d => { const ruim = testFileName(E.cfg.filePattern, d.arquivo) === false; return `<li class="${d.docId === r.docId ? 'atual' : ''}"><span class="num">${esc(d.arquivo)}</span>${d.docId === r.docId ? ' <small>este</small>' : ruim ? ' <small class="ruim">fora do padrão</small>' : ''}<small class="muted">${esc(fmtDia(d.data))}</small></li>`; }).join('');
    return `${linhaFato('Empresa', `${esc(r.empresa)} · ${esc(formatCnpj(r.cnpj))}`)}${linhaFato('Pasta', esc(r.pasta))}${linhaFato('Arquivo', `<span class="num">${esc(r.arquivo)}</span>`)}${linhaFato('Enviado', `${esc(fmtDia(r.data))} · ${r.origem === 'cliente' ? 'pelo cliente' : r.origem === 'escritorio' ? 'pelo escritório' : 'autor não identificado'}`)}
      ${p ? linhaFato('Nome proposto', `<span class="num">${esc(p)}</span> <small class="muted">(${esc(ORIGEM_COMPETENCIA[E.origemNomes.get(r.docId)] || '')})</small>`) : linhaFato('Nome proposto', '<span class="muted">sem competência no nome, na pasta nem na data de envio: você digita</span>')}
      <div class="ver-acoes">${acaoNome(r)}${raiz && r.pastaId && r.docId ? '<button type="button" class="btn btn-sm" data-ver-arquivo>Ver o arquivo aqui</button>' : '<span class="muted">Este arquivo está na raiz do departamento: o conteúdo dele não abre aqui.</span>'}</div>
      <div class="ver-arq" id="verArq"></div>
      <h3 class="sub-h">Na mesma pasta · ${na.total} arquivo${na.total === 1 ? '' : 's'}</h3>
      <ul class="ver-lista">${lista || '<li class="muted">Nenhum arquivo lido nesta pasta.</li>'}</ul>${na.total > na.itens.length ? `<p class="note-txt">E mais ${na.total - na.itens.length}.</p>` : ''}`;
  }
  if (k === 'pastas') {
    const c = conteudoDaPasta(docs, r);
    const lista = c.itens.map(d => `<li><span class="num">${d.rel ? esc(d.rel) + '/' : ''}${esc(d.arquivo)}</span><small class="muted">${esc(fmtDia(d.data))}</small></li>`).join('');
    return `${linhaFato('Empresa', `${esc(r.empresa)} · ${esc(formatCnpj(r.cnpj))}`)}${linhaFato('Pasta', esc(r.pasta))}${linhaFato('Conteúdo', esc(textoConteudoPasta(r)))}
      <div class="ver-acoes">${acaoPasta(r)}</div>
      <h3 class="sub-h">Dentro da pasta · ${c.total} arquivo${c.total === 1 ? '' : 's'}</h3>
      <ul class="ver-lista">${lista || '<li class="muted">Nada lido dentro desta pasta (vazia, ou ainda não lida).</li>'}</ul>${c.total > c.itens.length ? `<p class="note-txt">E mais ${c.total - c.itens.length}.</p>` : ''}`;
  }
  if (k === 'notificacoes') {
    const dif = r.situacao === 'difere' ? diferencasNotif(r, E.nsnap) : [], modelo = E.nsnap && E.nsnap.modelo && E.nsnap.modelo.nome;
    const tab = dif.length ? `<table class="ver-tab"><thead><tr><th>Opção</th><th>Padrão${modelo ? ` (${esc(modelo)})` : ''}</th><th>Agora</th></tr></thead><tbody>${dif.map(d => `<tr><td>${esc(d.rotulo)}</td><td>${esc(d.padrao)}</td><td><b>${esc(d.agora)}</b></td></tr>`).join('')}</tbody></table>`
      : '<p class="note-txt">Sem configuração salva: no Onvio ela aparece com o aviso de nova solicitação desmarcado.</p>';
    return `${linhaFato('Funcionário', esc(r.nome))}${linhaFato('Diferente do padrão', esc(r.motivo || 'Aviso de tarefa nova desligado'))}<div class="ver-acoes">${acaoNotif(r)}</div><h3 class="sub-h">Opção por opção</h3>${tab}`;
  }
  if (k === 'permissoes') {
    return `${linhaFato('Funcionário', esc(r.nome))}${linhaFato('Setor', esc(r.setor || '—'))}${linhaFato('Papel', esc(papelGestta(r.role)))}${linhaFato('Permissão', esc((E.gsnap && E.gsnap.permissao) || ''))}<div class="ver-acoes">${acaoPerm(r)}</div>
      <p class="note-txt">Nenhum analista deve poder anexar documentos não reconhecidos. Administradores não entram nesta lista.</p>`;
  }
  // semEnvio e Últimos envios: a empresa
  const ult = ultimosEnviosCliente(docs, r.cnpj), solic = E.ssnap && E.ssnap.porCnpj && E.ssnap.porCnpj[r.cnpj];
  const lista = ult.itens.map(d => `<li><span class="num">${esc(d.arquivo)}</span><small class="muted">${esc(d.pasta)} · ${esc(fmtDia(d.data))}</small></li>`).join('');
  const dem = r.comDemanda === true ? (r.setoresDemanda || []).map(sector).join('') : '<span class="muted">demanda não conferida</span>';
  const ultimoUso = r.dias === null || r.dias === undefined ? 'nenhum registrado' : `há ${r.dias} dias (${esc(r.fonte || 'arquivo')})`;
  return `${linhaFato('Empresa', `${esc(r.empresa)} · ${esc(formatCnpj(r.cnpj))}`)}${r.treinadoEm ? linhaFato('Treinada em', esc(fmt(r.treinadoEm))) : ''}${linhaFato('Demanda', dem)}${linhaFato('Último envio', ultimoUso)}${solic ? linhaFato('Última solicitação', esc(fmtDia(solic))) : ''}
    ${k === 'semEnvio' ? `<div class="ver-acoes"><button type="button" class="btn btn-sm btn-acao" data-avisar="${esc(r.cnpj)}">Avisar</button><button type="button" class="btn btn-sm" data-sil="${esc(r.cnpj)}">Silenciar</button></div>` : ''}
    <h3 class="sub-h">Últimos arquivos enviados pelo cliente · ${ult.total}</h3><ul class="ver-lista">${lista || '<li class="muted">Nenhum arquivo do cliente lido.</li>'}</ul>`;
}
export function verAqui(ch, { abrirArquivo = false } = {}) {
  const r = verLinhas.get(ch), a = verAlvos.get(ch); if (!r || !a) return;
  const k = ch.split(':')[0];
  fecharVerAqui();
  const d = document.createElement('aside'); d.id = 'verAqui'; d.className = 'ver-aqui'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', TIT_VER[k] || 'Detalhe');
  d.innerHTML = `<header class="ver-cab"><div><small>${esc(TIT_VER[k] || '')}</small><h2>${esc(r.empresa || r.nome || '')}</h2></div><div class="ver-top"><button type="button" class="btn btn-sm" data-ver-onvio title="A tela do Onvio, por baixo da extensão, vai até este item">Ver no Onvio</button><button type="button" class="btn btn-sm ver-x" data-ver-fechar aria-label="Fechar">×</button></div></header><div class="ver-aviso" id="verAviso" hidden></div><div class="ver-corpo" id="verCorpo">${conteudoVerAqui(k, r)}${modificacoesHtml(k, r)}</div>`;
  document.body.appendChild(d); document.body.classList.add('com-ver');
  E.verAberto = { ch, k, blob: '' };
  document.addEventListener('keydown', escVerAqui);
  d.querySelector('[data-ver-fechar]').addEventListener('click', fecharVerAqui);
  d.querySelector('[data-ver-onvio]').addEventListener('click', () => verNoPortal(ch));
  ligarAcoes(d);
  d.querySelectorAll('[data-avisar]').forEach(e => e.addEventListener('click', () => abrirAviso(e.dataset.avisar)));
  d.querySelectorAll('[data-sil]').forEach(e => e.addEventListener('click', () => abrirSilenciar(e.dataset.sil)));
  const bt = d.querySelector('[data-ver-arquivo]'); if (bt) bt.addEventListener('click', () => abrirArquivoAqui(r));
  if (abrirArquivo && bt) abrirArquivoAqui(r);
}
export async function abrirArquivoAqui(r) {
  const alvo = document.getElementById('verArq'); if (!alvo) return;
  const b = await arquivoNoElemento(alvo, r);
  if (!b) return;
  if (!E.verAberto) { try { URL.revokeObjectURL(b); } catch (e) { /* nada */ } return; }      // fechou enquanto lia
  if (E.verAberto.blob) { try { URL.revokeObjectURL(E.verAberto.blob); } catch (e) { /* nada */ } }
  E.verAberto.blob = b;
}
// Depois de uma correção a linha some da lista: o painel diz isso em vez de mostrar botões que já não valem.
export function atualizarVerAqui() {
  if (!E.verAberto) return;
  const k = E.verAberto.k, existe = verLinhas.has(E.verAberto.ch) && (k === 'envios' || data(k).some(x => `${k}:${idLinha(k, x)}` === E.verAberto.ch));
  const av = document.getElementById('verAviso'); if (!av) return;
  av.hidden = existe; if (!existe) { av.textContent = 'Este item já não está na lista: foi corrigido ou mudou na última leitura.'; document.querySelectorAll('#verAqui .ver-acoes button').forEach(b => { b.disabled = true; }); }
}
