// As abas do painel (TABS) e o estado de navegação (state).
// (saiu do hub/hub.js na divisão em módulos; o comportamento é o mesmo)
import { formatCnpj } from '../src/config.js';
import { ORIGEM_COMPETENCIA } from '../src/corrigir-nomes.js';
import { E } from './estado.js';
import { acaoNome, acaoNotif, acaoPasta, acaoPerm, botaoVer, celulaAcoes } from './alvos.js';
import { I, badge, demandaCelula, esc, fmt, papelGestta, sector } from './util.js';

// "0 arquivos" nas pastas que a extensão não abre NÃO quer dizer vazia: só vale o que o Onvio informa da pasta (hasChildren).
export const textoConteudoPasta = r => r.vazia === true ? 'vazia (segundo o Onvio)' : r.vazia === false ? (r.arquivos ? `${r.arquivos} arquivos` : 'com conteúdo') : r.arquivos ? `${r.arquivos} arquivos` : 'conteúdo não verificado';
export const conteudoPasta = r => r.vazia === true ? '<span class="badge s-ok">Vazia</span>' : r.vazia === false ? '<span class="muted">Com conteúdo</span>' : `<span class="muted">${esc(textoConteudoPasta(r))}</span>`;
export const TABS = {
  nomenclatura: { label: 'Nomenclatura', icon: I.file, sev: 's-warn', title: 'Arquivos com nome fora do padrão',
    hint: 'Enviados pelo cliente, fora do padrão de nome', setores: r => [r.setor],
    cols: [['Empresa'], ['CNPJ', 'num'], ['Setor', 'col-sec'], ['Pasta', 'col-sec'], ['Arquivo'], ['Enviado em', 'num r'], ['', 'r']],
    row: r => [`<span class="emp">${esc(r.empresa)}</span>`, esc(formatCnpj(r.cnpj)), sector(r.setor), esc(r.pasta), `${esc(r.arquivo)}${E.propostaNomes.get(r.docId) ? `<br><small class="prop">→ ${esc(E.propostaNomes.get(r.docId))}</small>${E.origemNomes.get(r.docId) === 'mes' || E.origemNomes.get(r.docId) === 'envio' ? `<br><small class="muted">${esc(ORIGEM_COMPETENCIA[E.origemNomes.get(r.docId)])}</small>` : ''}` : ''}`, fmt(r.data), celulaAcoes(acaoNome(r), botaoVer('nomenclatura', r))],
    step: r => [`Arquivo fora do padrão · ${r.empresa}`, `${r.pasta} · ${r.arquivo}`] },
  pastas: { label: 'Pastas fora do padrão', icon: I.folder, sev: 's-warn', title: 'Empresas com pasta fora do padrão',
    hint: 'Pasta de primeiro nível que não está na estrutura oficial', setores: () => [],
    cols: [['Empresa'], ['CNPJ', 'num'], ['Pasta encontrada'], ['Conteúdo', 'r'], ['', 'r']],
    row: r => [`<span class="emp">${esc(r.empresa)}</span>`, esc(formatCnpj(r.cnpj)), esc(r.pasta), conteudoPasta(r), celulaAcoes(acaoPasta(r), botaoVer('pastas', r))],
    step: r => [`Pasta fora do padrão · ${r.empresa}`, `"${r.pasta}" · ${textoConteudoPasta(r)}`] },
  semEnvio: { label: 'Treinados sem envio', icon: I.clock, sev: 's-late', title: 'Clientes treinados que não estão enviando',
    hint: 'Treinados, com demanda, sem envio recente no portal', setores: r => r.demanda,
    cols: [['Empresa'], ['CNPJ', 'num'], ['Treinado em', 'num col-sec'], ['Demanda'], ['Último envio', 'col-sec'], ['Situação'], ['', 'r']],
    row: r => [`<span class="emp">${esc(r.empresa)}</span>`, esc(formatCnpj(r.cnpj)), fmt(r.treinadoEm), demandaCelula(r),
      r.dias === null ? `<span class="muted">nenhum desde o treinamento${r.usoAnteriorDias != null ? ` · antes dele, há ${r.usoAnteriorDias} dias` : ''}</span>` : `há ${r.dias} dias <span class="muted">· ${esc(r.fonte || 'arquivo')}</span>`,
      r.dias === null ? badge(r.desdeTreinoDias != null ? `${r.desdeTreinoDias} dias sem usar desde o treinamento` : 'Nenhum envio registrado', 's-late') : badge(`${r.dias} dias sem envio`, 's-warn'),
      `<span style="display:inline-flex;gap:6px;align-items:center">${(E.cfg.avisados || {})[r.cnpj] ? `<small class="muted" title="Dia em que o rascunho do aviso foi aberto">aviso em ${fmt(E.cfg.avisados[r.cnpj])}</small>` : ''}<button type="button" class="btn btn-sm btn-acao" data-avisar="${esc(r.cnpj)}" title="Prepara o e-mail para o cliente no Zimbra (você confere e envia)">Avisar</button><button type="button" class="btn btn-sm" data-sil="${esc(r.cnpj)}" title="Não acompanhar esta empresa por um tempo (sem movimento, férias coletivas…)">Silenciar</button>${botaoVer('semEnvio', r)}</span>`],
    step: r => [`Sem envio no portal · ${r.empresa}`, r.dias === null ? (r.desdeTreinoDias != null ? `Treinada em ${fmt(r.treinadoEm)} (há ${r.desdeTreinoDias} dias) e não usou o portal desde então` : 'Treinado e sem nenhum uso do portal registrado') : `Última atividade do cliente há ${r.dias} dias (${r.fonte || 'arquivo'})`] },
  notificacoes: { label: 'Notificações', icon: I.bellOff, sev: 's-soon', title: 'Funcionários com notificações fora do padrão',
    hint: 'Configuração de notificações diferente da do usuário modelo', setores: r => String(r.setor || '').split(', ').filter(Boolean),
    cols: [['Funcionário'], ['O que está diferente do padrão'], ['Situação'], ['', 'r']],
    row: r => r.situacao === 'difere' ? [`<span class="emp">${esc(r.nome)}</span>`, esc(r.motivo), badge('Fora do padrão', 's-warn'), celulaAcoes(acaoNotif(r), botaoVer('notificacoes', r))]
      : [`<span class="emp">${esc(r.nome)}</span>`, 'Aviso de tarefa nova', badge('Desligado', 's-late'), celulaAcoes(botaoVer('notificacoes', r))],
    step: r => [`Notificações fora do padrão · ${r.nome}`, r.motivo || 'Sem aviso de tarefa nova'] },
  // Josué, 30/11/2026: "nenhum analista ter permissão de anexar documentos não reconhecidos, a extensão tem que monitorar isso também" (é no Gestta)
  permissoes: { label: 'Anexar não reconhecidos', icon: I.shield, sev: 's-late', title: 'Funcionários que podem anexar documentos não reconhecidos',
    hint: 'Permissão do Gestta que nenhum analista deve ter', setores: r => String(r.setor || '').split(', ').filter(Boolean),
    cols: [['Funcionário'], ['Setor', 'col-sec'], ['Papel no Gestta'], ['Situação'], ['', 'r']],
    row: r => [`<span class="emp">${esc(r.nome)}</span>`, esc(r.setor || '—'), esc(papelGestta(r.role)), badge('Pode anexar não reconhecidos', 's-late'), celulaAcoes(acaoPerm(r), botaoVer('permissoes', r))],
    step: r => [`Pode anexar documentos não reconhecidos · ${r.nome}`, 'No Gestta, tire a permissão do cadastro deste funcionário'] },
};
export const KEYS = Object.keys(TABS);
export const state = { lim: {}, view: (() => { try { const q = new URLSearchParams(location.search); const o = q.get('camada') === '1' && q.get('origem'); return o && (o === 'hoje' || o === 'envios' || TABS[o]) ? o : 'hoje'; } catch (e) { return 'hoje'; } })(), setor: 'Todos', open: Object.fromEntries(KEYS.map(k => [k, true])), dispensados: new Set() };
