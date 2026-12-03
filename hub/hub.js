import { SAMPLE } from '../src/mock.js';
import { loadConfig, saveConfig, formatCnpj, nomeDoGrupo, compilePattern, testFileName } from '../src/config.js';
import { planoDeCorrecao, MOTIVOS_SEM_PROPOSTA, ORIGEM_COMPETENCIA } from '../src/corrigir-nomes.js';
import { puxarTreinados, contatosDoHub, CHAVE_DEMANDA } from '../src/hub-treinados.js';
import { arquivosDaPasta, conteudoDaPasta, ultimosEnviosCliente, diferencasNotif, tipoDoArquivo, tipoMime } from '../src/ver-aqui.js';
import { montarAviso, linkZimbra, destinatarios } from '../src/aviso.js';
import { analyze, checkNotificacoesOnvio, silenciadaAgora, statusEnvio, raizDoCnpj, demandaDe } from '../src/rules.js';
import { renderConfig } from './config-view.js';
import { renderColeta } from './coleta-view.js';
import { loadSnapshot, loadSnapshotCompleto, snapshotEstavel, saveSnapshot, saveSnapshotCompleto } from '../src/snapshot.js';
import { criarFetcher, criarEscritor, lerDocumento } from '../src/onvio-tab.js';
import { corrigirNomes, desfazerNomes, MOTIVOS_FALHA } from '../src/corrigir-escrita.js';
import { gruposExcluiveis, enviarPastasParaLixeira, liberadoComConteudo, MOTIVOS_PASTA } from '../src/excluir-pastas.js';
import { confirmModal } from './config-view.js';
import { copiarTexto } from '../src/copiar.js';
import { urlDoOnvio, voltaDaUrl, voltaSegura, PORTAL_INICIO } from '../src/ver-portal.js';
import { corpoDoPadrao, corrigirNotificacoes, desfazerNotificacoes, MOTIVOS_NOTIF } from '../src/corrigir-notif.js';
import { tirarPermissao, devolverPermissao, MOTIVOS_PERM } from '../src/gestta-permissao.js';
import { criarLeitorGestta, criarEscritorGestta } from '../src/gestta-tab.js';
import { lerPermissoes, mesclarPermissoes } from '../src/gestta-reader.js';
import { garantirAba, avisoAba, acharAba, SISTEMAS } from '../src/abas.js';
import { E } from './estado.js';
import { textoErro, explicarErro } from '../src/erros.js';
import { registrarErro } from '../src/registro-erros.js';
import { CHAVE_HIST, naoVistas, marcarVistas, evolucao, paraCsv, resumoDoDia } from '../src/historico.js';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmt = iso => iso ? new Date(iso + 'T00:00').toLocaleDateString('pt-BR') : '—';
const ic = d => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const I = {
  list: ic('<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>'),
  home: ic('<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/>'),
  file: ic('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>'),
  folder: ic('<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>'),
  clock: ic('<circle cx="12" cy="12" r="9"/><path d="M12 8v4l3 2"/>'),
  bell: ic('<path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10 21a2 2 0 0 0 4 0"/>'),
  bellOff: ic('<path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10 21a2 2 0 0 0 4 0"/><path d="M4 4l16 16"/>'),
  moon: ic('<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>'),
  gear: ic('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
  sync: ic('<path d="M21 12a9 9 0 0 1-15.5 6.2L3 16"/><path d="M3 12a9 9 0 0 1 15.5-6.2L21 8"/><path d="M21 3v5h-5M3 21v-5h5"/>'),
  chev: ic('<path d="M6 9l6 6 6-6"/>'),
  right: ic('<path d="M9 6l6 6-6 6"/>'),
  info: ic('<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>'),
  x: ic('<path d="M6 6l12 12M18 6L6 18"/>'),
  shield: ic('<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>'),
  eye: ic('<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
};
$('themeBtn').innerHTML = I.moon;
const sino = () => { const n = naoVistas(E.hist).length; $('bell').innerHTML = I.bell + (n ? `<span class="cnt" style="position:absolute;top:-4px;right:-4px">${n > 99 ? '99+' : n}</span>` : ''); $('bell').style.position = 'relative'; $('bell').setAttribute('aria-label', n ? `Alertas: ${n} novas` : 'Alertas'); };
$('bell').innerHTML = I.bell;
$('fechar').innerHTML = I.eye;   // esconde a camada e mostra o Onvio que está por trás
$('cfgBtn').innerHTML = I.gear;

const secClass = s => ({ 'Pessoal': 'sec-pessoal', 'Contábil': 'sec-contabil', 'Fiscal': 'sec-fiscal', 'Financeiro': 'sec-financeiro' }[s] || 'sec-outro');
const sector = s => `<span class="sector ${secClass(s)}">${esc(s)}</span>`;
// Demanda conferida no Hub (0.43.10, Josué 02/12/2026: "se a empresa foi treinada e não usou o portal em 30 dias, ele tem que verificar se a empresa
// está como sem demanda; se não estiver, aí sim mostrar na extensão como sem envio"): os setores com demanda segundo o Hub, ou "não conferida" quando o Hub
// ainda não disse (nunca se presume "sem demanda", mas a pessoa vê que a conferência não aconteceu).
const demandaCelula = r => r.comDemanda === true ? r.setoresDemanda.map(sector).join('') : `<span class="muted" title="O Hub ainda não informou a demanda desta empresa. Abra o Portal do Cliente no Hub e puxe as treinadas de novo.">demanda não conferida</span>`;
const badge = (t, c) => `<span class="badge ${c}">${esc(t)}</span>`;
const SETORES = ['Todos', 'Pessoal', 'Fiscal', 'Contábil'];

// ---- "Ver no portal" (0.37.0; Josué, 27/11/2026: "ver no portal seria a extensão sair de cima do portal para o funcionário ver o que foi
// alterado antes de enviar a alteração"). Não abre link nem outra aba: a camada sai da frente e o Onvio que está por baixo vai até o item
// (src/overlay.js), com uma barra do que vai mudar; "Voltar e corrigir" volta a esta linha e abre a correção com a confirmação de sempre.
// O endereço é o que o próprio Onvio dá para cada pasta (staffCenterViewPath, guardado na leitura); o das notificações, o aprendido.
      // tela de notificações do Onvio e o modelo da tela de cada funcionário ({contato}), aprendidos pela camada (monitor-url-notif2)
const lerUrlNotif = v => { E.urlNotifOnvio = v && v.direto === false ? '' : urlOnvio(v && v.url);      // só abre pelo menu: vai pelo Portal
  E.urlNotifPessoa = v && typeof v.pessoa === 'string' && v.pessoa.includes('{contato}') ? v.pessoa : ''; };
const urlOnvio = urlDoOnvio;
const verPasta = id => urlOnvio(real() && real().ver && real().ver[id]);
function verEmpresaUrl(cnpj) {
  const m = (real() && real().verEmpresa) || {}; if (m[cnpj]) return urlOnvio(m[cnpj]);
  const raiz = String(cnpj || '').slice(0, 8), k = Object.keys(m).find(x => x.slice(0, 8) === raiz);      // matriz e filiais: qualquer estabelecimento do grupo
  return k ? urlOnvio(m[k]) : '';
}
const celulaAcoes = (...partes) => `<span class="acoes">${partes.filter(Boolean).join('')}</span>`;
// ---- Botão de corrigir em cada linha (Josué, 27/11/2026) ----
      // docId -> nome proposto e de onde veio a competência (refeitos a cada desenho)
const acaoNome = r => {
  if (!real() || !r.docId) return '<span class="muted" title="Leitura antiga, sem o identificador do arquivo: rode Coletar do Onvio">—</span>';
  if (r.pastaTipo && r.pastaTipo !== 'Folders') return '<span class="muted" title="Arquivo na raiz do departamento: a renomeação só foi mapeada para arquivos dentro de pastas">—</span>';
  const p = E.propostaNomes.get(r.docId);
  return p ? `<button type="button" class="btn btn-sm btn-acao" data-corrigir-um="${esc(r.docId)}" title="Renomear para: ${esc(p)} (${esc(ORIGEM_COMPETENCIA[E.origemNomes.get(r.docId)] || '')})">Corrigir</button>`
    : `<button type="button" class="btn btn-sm btn-acao suave" data-corrigir-manual="${esc(r.docId)}" title="Sem competência no nome, na pasta nem data de envio: você digita a competência">Corrigir…</button>`;
};
const acaoPasta = r => {
  if (!real()) return '';
  if (r.pastaTipo !== 'Projects' || !r.pastaId) return '<span class="muted sem-acao" title="Leitura antiga, sem o identificador da pasta: clique em Coletar do Onvio para a extensão poder enviar à lixeira.">Colete de novo</span>';
  if (r.podeExcluir === false) return '<span class="muted sem-acao" title="O Onvio informa que o seu usuário não tem permissão para apagar esta pasta.">Sem permissão</span>';
  if (r.vazia === true) return `<button type="button" class="btn btn-sm btn-acao" data-lixeira-um="${esc(r.pastaId)}" data-nome="${esc(r.pasta)}">Enviar para a lixeira</button>`;
  // pasta com arquivos: o botão existe para qualquer nome (Josué, 30/11/2026: "a extensão tem que ser capaz de fazer tudo"); a confirmação
  // da própria linha, com o aviso de que tem arquivos, vale como autorização. Em lote, só os nomes liberados (Configurações).
  if (r.vazia === false) return `<button type="button" class="btn btn-sm btn-perigo" data-lixeira-um-conteudo="${esc(r.pastaId)}" data-nome="${esc(r.pasta)}" title="Esta pasta tem arquivos: ela e tudo dentro dela vão para a lixeira do Onvio (dá para restaurar de lá). Pede confirmação.">Lixeira</button>`;
  return '';
};
const acaoPerm = r => r.id && E.gsnap && E.gsnap.permissao ? `<button type="button" class="btn btn-sm btn-acao" data-perm-um="${esc(r.id)}" title="Tira de ${esc(r.nome)} a permissão ${esc(E.gsnap.permissao)} no Gestta (pede confirmação)">Tirar a permissão</button>` : '';
const acaoNotif = r => r.contato && corpoDoPadrao(E.nsnap && E.nsnap.modelo && E.nsnap.modelo.campos) ? `<button type="button" class="btn btn-sm btn-acao" data-notif-um="${esc(r.contato)}">Colocar no padrão</button>` : '';
// O que a barra do Onvio mostra para cada linha (só texto e o endereço; a barra confere de novo em src/ver-portal.js).
const verAlvos = new Map();      // "lista:id" -> pedido, refeito a cada desenho
const idLinha = (k, r) => k === 'permissoes' ? (r.id || r.nome) : k === 'nomenclatura' ? (r.docId || `${r.cnpj}|${r.pasta}|${r.arquivo}`) : k === 'pastas' ? (r.pastaId || `${r.cnpj}|${r.pasta}`) : k === 'notificacoes' ? (r.contato || r.nome) : r.cnpj;
const empresaCnpj = r => `${r.empresa} · ${formatCnpj(r.cnpj)}`;
const SEM_URL_PASTA = 'Ainda não tenho o endereço desta pasta no Onvio: rode Coletar do Onvio de novo, ou procure pela empresa e pela pasta acima.';
const SEM_URL_EMPRESA = 'Ainda não tenho o endereço dos documentos desta empresa no Onvio: rode Coletar do Onvio de novo, ou procure pela empresa acima.';
function alvoDe(k, r) {
  const id = idLinha(k, r);
  if (k === 'nomenclatura') {
    const p = E.propostaNomes.get(r.docId), tem = /data-corrigir-(um|manual)=/.test(acaoNome(r));
    return { k, id, titulo: 'Arquivo com nome fora do padrão', url: verPasta(r.pastaId), linhas: [['Empresa', empresaCnpj(r)], ['Pasta', r.pasta], ['Arquivo', r.arquivo]],
      mudanca: p ? `Ao corrigir, vai ficar: ${p} (${ORIGEM_COMPETENCIA[E.origemNomes.get(r.docId)] || ''})` : tem ? 'Sem competência no nome, na pasta nem data de envio: ao corrigir, você digita a competência.' : '', destaque: r.arquivo, acao: tem ? 'Voltar e corrigir' : '', semUrl: SEM_URL_PASTA,
      rascunho: p && r.docId && (!r.pastaTipo || r.pastaTipo === 'Folders') ? { atual: r.arquivo, novo: p } : null };      // com proposta, o Onvio já abre o renomear com o nome novo (nada é salvo)
  }
  if (k === 'pastas') {
    const tem = /data-lixeira-um(-conteudo)?=/.test(acaoPasta(r));
    return { k, id, titulo: 'Pasta fora do padrão', url: verPasta(r.pastaId), linhas: [['Empresa', empresaCnpj(r)], ['Pasta', r.pasta], ['Conteúdo', textoConteudoPasta(r)]],
      mudanca: tem ? 'Ao corrigir, a pasta vai para a lixeira do Onvio (dá para restaurar de lá).' : 'Esta pasta não tem correção automática: confira e resolva no Onvio.', destaque: r.pasta, acao: tem ? 'Voltar e enviar para a lixeira' : '', semUrl: SEM_URL_PASTA };
  }
  if (k === 'notificacoes') {
    const tem = /data-notif-um=/.test(acaoNotif(r));
    const urlPessoa = E.urlNotifPessoa && r.contato ? urlOnvio(E.urlNotifPessoa.replace('{contato}', encodeURIComponent(r.contato))) : '';
    // sem o endereço da tela ainda: abre o Portal do Cliente e a camada vai pelo menu (Configurações › Notificações do Escritório); roteiro 'notif'
    // padrao: as 12 opções do usuário modelo, para a tela do analista já aparecer no padrão (só na tela; nada é gravado ali)
    return { k, id, titulo: 'Notificações fora do padrão', url: urlPessoa || E.urlNotifOnvio || PORTAL_INICIO, roteiro: 'notif', padrao: tem ? corpoDoPadrao(E.nsnap.modelo.campos) : null, modelo: tem ? E.nsnap.modelo.nome : '', linhas: [['Funcionário', r.nome], ['Diferente do padrão', r.motivo || 'Sem aviso de tarefa nova']],
      mudanca: tem ? `Ao corrigir, as opções de Solicitações de Serviço ficam iguais às de ${E.nsnap.modelo.nome}.` : '', destaque: r.nome, acao: tem ? 'Voltar e colocar no padrão' : '',
      semUrl: 'Ainda não sei o endereço da tela de notificações. No Onvio, abra Configurações › Notificações dos usuários do escritório e clique em um funcionário: a extensão aprende sozinha e, da próxima vez, vai direto.' };
  }
  if (k === 'permissoes') return { k, id, titulo: 'Permissão no Gestta', url: '', linhas: [['Funcionário', r.nome]], mudanca: '', destaque: '', acao: '' };
  const ultimo = k === 'semEnvio' ? (r.dias === null ? (r.desdeTreinoDias != null ? `nenhum desde o treinamento (${fmt(r.treinadoEm)})` : 'nenhum registrado') : `há ${r.dias} dias (${r.fonte || 'arquivo'})`) : (r.data ? `${fmt(r.data)}, há ${r.dias} dias (${r.fonte || 'arquivo'})` : 'nenhum registrado');
  return { k, id, titulo: k === 'semEnvio' ? 'Treinado sem envio' : 'Último uso do portal', url: verEmpresaUrl(r.cnpj),
    linhas: [['Empresa', empresaCnpj(r)], ...(k === 'semEnvio' && r.demanda && r.demanda.length ? [['Demanda', r.demanda.join(', ')]] : []), ['Último envio', ultimo]], mudanca: '', destaque: '', acao: '', semUrl: SEM_URL_EMPRESA };
}
const verLinhas = new Map();      // "lista:id" -> a linha (para o painel "Ver aqui")
const botaoVer = (k, r) => { const ch = `${k}:${idLinha(k, r)}`; verAlvos.set(ch, alvoDe(k, r)); verLinhas.set(ch, r); return `<button type="button" class="btn btn-sm ver-portal icone" data-ver="${esc(ch)}" aria-label="Ver aqui" title="Ver aqui: mostra o arquivo, a pasta ou os dados sem sair da extensão">${I.eye}</button>`; };
async function verNoPortal(ch) {
  const a = verAlvos.get(ch); if (!a) return;
  if (E.corrigindo) return toast('Espere a correção em andamento terminar.', 'warn');
  const alvo = { ...a, origem: state.view };      // a tela em que a pessoa está: a extensão volta nela se o Onvio recarregar
  if (alvo.k === 'notificacoes' && alvo.destaque) alvo.copiado = await copiarTexto(alvo.destaque);      // para colar na busca das notificações do Onvio
  const pai = (location.ancestorOrigins && location.ancestorOrigins[0]) || '';
  if (camada && pai === 'https://onvio.com.br') return parent.postMessage({ tipo: 'controlmon-ver', alvo }, pai);
  let r; try { r = await chrome.runtime.sendMessage({ tipo: 'ver-no-portal', alvo }); } catch (e) { r = { ok: false, msg: textoErro(e) }; }
  if (!r || !r.ok) toast((r && r.msg) || 'Não deu para mostrar no Onvio.', 'warn');
}
// Volta do Onvio para a mesma linha (e, com "Voltar e corrigir", a correção dela abre pedindo a confirmação de sempre).
function irParaLinha(vt, tentativas = 0) {
  if (!vt || (vt.k !== 'envios' && !TABS[vt.k])) return;
  let { k, id } = vt;
  // 0.45.15: o identificador pode não casar depois de uma leitura nova; o nome e a pasta do arquivo (que vieram junto) achar a linha do mesmo jeito
  if (vt.arq && TABS[k] && !data(k).some(r => idLinha(k, r) === id)) { const r = data(k).find(x => (x.arquivo || x.pasta || x.nome) === vt.arq && (!vt.pasta || !x.pasta || x.pasta === vt.pasta)); if (r) { id = idLinha(k, r); vt = { ...vt, id }; } }
  if (TABS[k] && !data(k).length && tentativas < 25) return setTimeout(() => irParaLinha(vt, tentativas + 1), 300);      // os dados ainda estão chegando
  if (k === 'notificacoes' && !E.nsnap && tentativas < 15) return setTimeout(() => irParaLinha(vt, tentativas + 1), 300);
  if (TABS[k]) {
    state.open[k] = true;
    let idx = data(k).findIndex(r => idLinha(k, r) === id);
    if (idx < 0 && (term() || state.setor !== 'Todos')) { $('search').value = ''; state.setor = 'Todos'; idx = data(k).findIndex(r => idLinha(k, r) === id); }
    if (idx >= (state.lim[k] || LIM)) state.lim[k] = idx + 1;
  }
  state.view = k; E.voltaAlvo = { k, id, t0: Date.now(), ate: Date.now() + 12000 }; render(true);
  requestAnimationFrame(() => focarLinha(vt, true));
}
// 0.45.13 (Josué 02/12/2026: "não ta abrindo no arquivo que eu selecionei"): com a leitura ao vivo andando, os redesenhos seguintes devolviam a rolagem
// para o alto e a linha se mexia na lista. Depois de voltar do Onvio, a linha do arquivo é recentrada a cada redesenho por 12 s, até a pessoa rolar ou clicar.

function reaplicarVolta() {
  const a = E.voltaAlvo; if (!a) return;
  if (Date.now() > a.ate || E.mexeuEm > a.t0) { E.voltaAlvo = null; return; }
  const btn = [...$('view').querySelectorAll('[data-ver]')].find(x => x.dataset.ver === `${a.k}:${a.id}`), tr = btn && btn.closest('tr'); if (!tr) return;
  const r = tr.getBoundingClientRect(); if (r.top < 60 || r.bottom > innerHeight - 60) tr.scrollIntoView({ block: 'center' });
}
function focarLinha({ k, id, corrigir }, tentar) {
  const btn = [...$('view').querySelectorAll('[data-ver]')].find(x => x.dataset.ver === `${k}:${id}`), tr = btn && btn.closest('tr');
  if (!tr) {
    if (tentar && k === 'envios') { state.lim.envios = 100000; render(false); return requestAnimationFrame(() => focarLinha({ k, id, corrigir }, false)); }
    if ((tentar === true || tentar > 0) && Date.now() < ((E.voltaAlvo && E.voltaAlvo.ate) || 0)) { const n = tentar === true ? 20 : tentar - 1; return n > 0 ? void setTimeout(() => focarLinha({ k, id, corrigir }, n), 400) : toast('Essa linha não está mais na lista: já foi resolvida ou a leitura mudou.', 'warn'); }      // 0.45.13: a leitura ainda chegando: espera a linha aparecer
    return toast('Essa linha não está mais na lista: já foi resolvida ou a leitura mudou.', 'warn');
  }
  tr.scrollIntoView({ block: 'center' }); tr.classList.remove('linha-foco'); void tr.offsetWidth; tr.classList.add('linha-foco');
  if (!corrigir) return btn.focus({ preventScroll: true });
  if (document.querySelector('#overlay.open .modal')) return;      // a confirmação já está aberta (0.45.17): não abre outra por cima
  const a = tr.querySelector('[data-corrigir-um],[data-corrigir-manual],[data-lixeira-um],[data-lixeira-um-conteudo],[data-notif-um],[data-perm-um]');
  if (a && !a.disabled) a.click(); else toast('Esta linha não tem correção automática.', 'warn');
}

// Modificações já feitas pela extensão no Onvio para esta empresa (ou funcionário): nomes corrigidos, pastas na lixeira e notificações, da mais nova para a mais antiga.
function modificacoesDe(k, r) {
  const quem = String(r.empresa || r.nome || '').trim().toLowerCase(); if (!quem) return [];
  const tipos = k === 'notificacoes' ? ['notif'] : ['nomes', 'pastas'], out = [];
  for (const t of tipos) for (const x of linhasHistorico(t)) if (String(x.empresa || '').trim().toLowerCase() === quem) out.push({ ...x, tipo: t });
  return out.sort((a, b) => String(b.em).localeCompare(String(a.em)));
}
function modificacoesHtml(k, r) {
  const l = modificacoesDe(k, r), lim = 30;
  if (!l.length) return '<h3 class="sub-h">Modificações feitas</h3><p class="note-txt">Nenhuma modificação feita pela extensão aqui até agora.</p>';
  const rot = x => x.tipo === 'nomes' ? 'Nome' : x.tipo === 'pastas' ? 'Pasta' : 'Notificações';
  const linhas = l.slice(0, lim).map(x => `<li><span class="num">${esc(dataHora(x.em))}</span> · <b>${rot(x)}</b>${x.pasta && x.tipo === 'nomes' ? ` <small class="muted">${esc(x.pasta)}</small>` : ''}<br><span class="muted">${esc(x.antes || '—')}</span> → <b>${esc(x.depois)}</b>${x.desfeita ? ' <span class="badge s-warn">desfeita</span>' : ''}</li>`).join('');
  return `<h3 class="sub-h">Modificações feitas · ${l.length}</h3><ul class="ver-lista ver-mods">${linhas}</ul>${l.length > lim ? `<p class="note-txt">E mais ${l.length - lim}.</p>` : ''}`;
}
// Abre o arquivo (PDF ou imagem) dentro de um elemento da própria extensão; devolve o endereço do blob para quem chamou revogar ao fechar.
async function arquivoNoElemento(alvo, r) {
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
function pedirNomeNovo(l, re) {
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
async function corrigirManual(botao, docId) {
  if (E.corrigindo) return toast('Espere a correção em andamento terminar.', 'warn');
  const { re } = compilePattern(E.cfg.filePattern); if (!re) return;
  const l = data('nomenclatura').find(x => x.docId === docId); if (!l) return;
  const novo = await pedirNomeNovo(l, re); if (!novo) return;
  return corrigirNomesAgora(botao, { ...l, novo });
}
// "0 arquivos" nas pastas que a extensão não abre NÃO quer dizer vazia: só vale o que o Onvio informa da pasta (hasChildren).
const textoConteudoPasta = r => r.vazia === true ? 'vazia (segundo o Onvio)' : r.vazia === false ? (r.arquivos ? `${r.arquivos} arquivos` : 'com conteúdo') : r.arquivos ? `${r.arquivos} arquivos` : 'conteúdo não verificado';
const conteudoPasta = r => r.vazia === true ? '<span class="badge s-ok">Vazia</span>' : r.vazia === false ? '<span class="muted">Com conteúdo</span>' : `<span class="muted">${esc(textoConteudoPasta(r))}</span>`;
const TABS = {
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
const KEYS = Object.keys(TABS);
function papelGestta(role) { const r = String(role || '').toUpperCase(); return /MANAGER/.test(r) ? 'Gestor' : /ADMIN/.test(r) ? 'Administrador' : 'Analista'; }

      // registro das correções feitas no Onvio (nome antigo e novo), para desfazer: monitor-correcoes
   // pastas enviadas para a lixeira do Onvio: monitor-correcoes-pastas
     // permissões tiradas no Gestta (quem e o nome exato tirado), para devolver: monitor-correcoes-perm
    // notificações colocadas no padrão (configuração antes e depois): monitor-correcoes-notif
               // { parar } enquanto uma rodada está andando
     // { em, codigo, empresa, nomes }: as pastas da empresa modelo (9999), que são o padrão
      // { em, mapa: { raiz: [setores com demanda] } } puxado do Hub (Hub 436)

const VELHO_H = 6, LIM = 200;   // linhas por tabela de cada vez (a leitura pode trazer milhares)
const real = () => E.snapEst;      // a coleta estável: a terminada ou, enquanto a nova é lida, a última completa (os números não sobem e descem)
const lendoSemDados = () => !real() && !!E.andamento && E.andamento.estado === 'rodando';   // lendo, ainda sem nenhuma empresa: nunca mostrar os números de exemplo
const source = () => (real() ? { docs: real().docs, notif: E.nsnap, solic: E.ssnap && E.ssnap.porCnpj, demanda: E.demandaHub && E.demandaHub.mapa, pastasModelo: E.pastasModelo && E.pastasModelo.nomes, users: (E.gsnap && E.gsnap.users) || [], trained: [] } : E.gsnap ? { docs: [], users: E.gsnap.users, trained: [] } : lendoSemDados() ? { docs: [], users: [], trained: [] } : SAMPLE);   // Gestta (usuários) entra na Fase 5

const recompute = () => { if (!E.cfg) return; E.ultimoRecompute = Date.now(); E.snapEst = snapshotEstavel(E.snap, E.snapCompleto); E.R = analyze(source(), E.cfg); if (E.nsnap) E.R.notificacoes = checkNotificacoesOnvio(E.nsnap, E.cfg); marcarIcone(); };   // notificações lidas do Onvio valem mesmo sem a coleta das empresas
// Número de pendências no ícone da extensão (só com dados reais)
function marcarIcone() {
  try { const n = real() ? Object.values(E.R).reduce((s, l) => s + l.length, 0) : 0; chrome.action.setBadgeText({ text: n ? String(n) : '' }); chrome.action.setBadgeBackgroundColor({ color: '#C2000C' }); } catch (e) { /* fora da extensão */ }
}
const universo = () => (real() ? Math.max(1, real().qualidade.lidas || 0) : lendoSemDados() ? 1 : SAMPLE.totalEmpresas);
const coletadoEm = () => (real() ? Math.max(real().coletadoEm, real().rapidaEm || 0) : SAMPLE.coletadoEm);
const fonteNome = () => (!real() && E.gsnap && !lendoSemDados() ? 'Dados do Gestta' : real() ? (real().lendo ? 'Lendo o Onvio ao vivo' : 'Dados do Onvio') : lendoSemDados() ? 'Lendo o Onvio…' : 'Dados de exemplo');
const hora = () => new Date(coletadoEm()).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
function recadoAndamento() {
  if (!E.andamento) return real() ? [] : [{ id: 'semleitura', titulo: 'A extensão ainda não leu o Onvio neste navegador', texto: 'Abra o Onvio (Portal do Cliente, visão do escritório) e recarregue a página (F5): a leitura começa sozinha. Depois de atualizar a extensão, recarregue também as abas do Onvio já abertas.' }];
  if (E.andamento.estado === 'rodando') return [{ id: 'lendo', titulo: 'Lendo o Onvio agora', texto: `${E.andamento.msg || 'Em andamento'}. Pode usar o Onvio normalmente; os números atualizam sozinhos.` }];
  if (E.andamento.estado === 'sem_sessao') return [{ id: 'semsessao', titulo: 'Leitura automática parada', texto: `${E.andamento.msg}. Entre no Onvio com o usuário do escritório; tenta de novo em até 30 min.` }];
  if (E.andamento.estado === 'erro') return [{ id: 'erroleitura', titulo: 'A leitura automática falhou', texto: `${E.andamento.msg}. Abra Coleta do Onvio e use "Testar leitura" para ver o motivo.` }];
  return [];
}
function recadosAtuais() {
  return [...recadoAndamento(), ...recadosBase()];
}
function recadosBase() {
  if (!real()) return lendoSemDados() ? [] : SAMPLE.recados;
  const q = real().qualidade, out = [];
  const horas = Math.floor((Date.now() - real().coletadoEm) / 36e5);
  if (horas >= VELHO_H) out.push({ id: 'velho', titulo: `Dados de ${horas} h atrás`, texto: 'Clique em "Coletar do Onvio" para atualizar.' });
  if (real().parcial && !real().lendo) out.push({ id: 'parcial', titulo: 'Coleta parcial', texto: `Foram lidas ${q.lidas} de ${real().totalEmpresas} empresas ativas. Os números valem só para elas. Rode "Coletar agora" com 0 para ler todas.` });
  if (q.docs && q.origemIndefinida === q.docs) out.push({ id: 'origem', titulo: 'Autor do arquivo não identificado', texto: 'Não deu para saber quem enviou cada arquivo, então nomenclatura e "treinados sem envio" ficam vazios. Rode "Testar leitura" e envie o relatório.' });
  if (q.semCnpj) out.push({ id: 'cnpj', titulo: `${q.semCnpj} empresa(s) sem CNPJ`, texto: 'Sem CNPJ elas não casam com a lista de treinados do Hub.' });
  if (!E.cfg.trained.length && !hubConferiu()) out.push({ id: 'treinados', titulo: 'Lista de treinados vazia', texto: 'Cadastre os clientes treinados em Configurações para ativar "Treinados sem envio".' });
  if (!E.nsnap) out.push({ id: 'notif', titulo: 'Notificações ainda não lidas', texto: 'A leitura das notificações da equipe é automática com o Onvio aberto.' });
  else if (E.nsnap.itens.some(u => u && u.estado === 'sem-acesso')) { const l = E.nsnap.itens.filter(u => u && u.estado === 'sem-acesso').map(u => u.nome);
    out.push({ id: 'notifrecusa', titulo: `Notificações: o Onvio não deixou ler ${l.length} funcionário(s)`, texto: `Ficaram de fora da comparação: ${l.slice(0, 6).join(', ')}${l.length > 6 ? ` e mais ${l.length - 6}` : ''}. Os outros foram lidos normalmente.` }); }
  else if (E.nsnap.itens.length && E.nsnap.itens.every(u => u.estado === 'padrao')) out.push({ id: 'notifpadrao', titulo: 'Notificações: nenhum funcionário com configuração salva', texto: 'Nenhum funcionário teve a configuração alterada. No Onvio eles aparecem desmarcados: marque a opção em Coleta para listá-los.' });
  return out;
}
const state = { lim: {}, view: (() => { try { const q = new URLSearchParams(location.search); const o = q.get('camada') === '1' && q.get('origem'); return o && (o === 'hoje' || o === 'envios' || TABS[o]) ? o : 'hoje'; } catch (e) { return 'hoje'; } })(), setor: 'Todos', open: Object.fromEntries(KEYS.map(k => [k, true])), dispensados: new Set() };
const term = () => $('search').value.trim().toLowerCase();
const data = k => E.R[k].filter(r => {
  const s = TABS[k].setores(r).filter(Boolean);
  if (k !== 'notificacoes' && k !== 'permissoes') {   // a equipe do escritório não tem setor no Onvio: o filtro de setor não vale aqui
    if (state.setor !== 'Todos' && s.length && !s.includes(state.setor)) return false;
    if (state.setor !== 'Todos' && !s.length) return false;
  }
  return !term() || Object.values(r).join(' ').toLowerCase().includes(term());
});
// ---- Bloco só com número quando as leituras dele terminaram (0.37.9; Josué, 27/11/2026: "os dois blocos é uma falha de demora de leitura";
// "houve essa demora, o que não gera confiabilidade"). Treinados sem envio depende da lista de treinados e da demanda do Hub, das Solicitações
// do Portal e das empresas lidas; Notificações, da leitura das notificações da equipe e do padrão do usuário modelo. Enquanto falta algo,
// o bloco diz "Lendo…" e o quê (ou "Sem dados" e o motivo, se a leitura falhou) e fica fora do total e dos próximos passos; nunca "0 · Em dia".

const falhouLeitura = e => !!e && ['erro', 'sem_sessao', 'cliente'].includes(e.estado);
function falta(k) {
  if (!real()) return null;                       // exemplo ou nada lido: o resto da tela já avisa
  if (k === 'permissoes') return faltaPermissoes();
  if (k !== 'semEnvio' && k !== 'notificacoes') return null;
  if (!E.extrasProntos) return { txt: 'Carregando…' };
  if (k === 'notificacoes') {
    if (!E.nsnap) return falhouLeitura(E.nestado) ? { txt: `Não deu para ler as notificações${E.nestado.msg ? ': ' + motivoAmigavel(E.nestado.msg) : ''}${E.nestado.em ? ` (tentativa às ${new Date(E.nestado.em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })})` : ''}. Tenta de novo sozinho.`, falhou: true } : { txt: 'Lendo as notificações da equipe…' };
    const m = E.nsnap.modelo;
    if (m && m.estado === 'sem-acesso') return { txt: `O Onvio não deixou ler as notificações de ${m.nome}, que é o padrão: troque o usuário modelo em Coleta do Onvio ou confira o acesso dele.`, falhou: true };
    if (!(m && m.estado === 'configurado' && m.campos)) return { txt: `Falta o padrão: abra as notificações de ${(m && m.nome) || E.cfg.notifModelo || 'usuário modelo'} no Onvio e clique em Salvar sem mudar nada.`, falhou: true };
    return null;
  }
  const hubFalhou = E.hubEst && E.hubEst.ok === false && E.hubEst.motivo !== 'sem-codigo';
  if (!E.cfg.trained.length && !hubConferiu()) {
    if (!String(E.cfg.hubCodigo || '').trim()) return { txt: 'Sem a lista de treinados: cole o código do Hub em Configurações.', falhou: true };
    return hubFalhou ? { txt: `Não deu para puxar os treinados do Hub: ${E.hubEst.msg || 'tenta de novo em 10 min'}`, falhou: true } : { txt: 'Lendo os treinados do Hub…' };
  }
  if (String(E.cfg.hubCodigo || '').trim() && !E.demandaHub && !(E.hubEst && E.hubEst.ok)) return hubFalhou ? null : { txt: 'Lendo a demanda do Hub…' };
  if (!E.ssnap || E.ssnap.escopo !== 'todas-v2') return falhouLeitura(E.solicEst) ? { txt: `Não deu para ler as Solicitações do Portal${E.solicEst.msg ? ': ' + E.solicEst.msg : ''}. Tenta de novo sozinho.`, falhou: true } : { txt: 'Lendo as Solicitações do Portal…' };
  if (real().lendo && !E.snapCompleto) return { txt: 'Lendo as empresas do Onvio…' };
  return null;
}
// Abas por trás (0.43.0, Josué 30/11/2026: "transitar entre o Onvio e o Gestta livremente, sem sair da tela da extensão"): ao abrir o
// painel, o sistema que não estiver aberto é aberto numa aba por trás, para as leituras automáticas dele rodarem. Uma vez a cada 30 min
// por sistema (se a pessoa fechar a aba, ela não volta logo em seguida; uma correção que precise dela abre de novo na hora).
// 0.43.2 (Josué, 30/11/2026: "anexar não abriu o Gestta por trás"): antes era uma tentativa só, ao abrir o painel, e 30 min sem tentar de novo;
// agora confere a cada 2 min enquanto o painel está aberto (reabre no máximo a cada 5 min o que a pessoa fechou) e guarda o que aconteceu
// de verdade (abrindo, aberta, pede login, erro), que é o que o bloco mostra.
const estadoAba = { onvio: null, gestta: null };
async function abrirAbasPorTras() {
  try {
    const c = await loadConfig(); if (c.abasPorTras === false) { estadoAba.gestta = estadoAba.onvio = { desligado: true }; return; }
    const ss = chrome.storage.session;
    for (const sis of ['onvio', 'gestta']) {
      const k = `aba-auto-${sis}`, ult = ss ? (await ss.get(k))[k] : 0;
      const existe = await acharAba(sis);
      if (existe) { estadoAba[sis] = { aberta: true, login: existe.status === 'complete' && !SISTEMAS[sis].logado(existe.url || '') }; continue; }
      if (ult && Date.now() - ult < 5 * 60 * 1000) continue;
      if (ss) await ss.set({ [k]: Date.now() });
      estadoAba[sis] = { abrindo: true }; renderSuave();
      const r = await garantirAba(sis), msg = avisoAba(sis, r);
      estadoAba[sis] = { aberta: !!r.tab, login: !!r.login, erro: r.erro || '' };
      if (msg) toast(msg, r.login || r.erro ? 'warn' : 'ok');
    }
    if (estadoAba.gestta && estadoAba.gestta.aberta && !estadoAba.gestta.login && (!E.gsnap || !('permissoesVistas' in E.gsnap))) lerPermAgora(true);   // sem dados do Gestta: a leitura leve já traz as permissões
  } catch (e) { /* fora da extensão ou sem permissão de abas */ }
  finally { recompute(); renderNav(); renderSuave(); }
}
// Lê as permissões no Gestta agora (aba aberta e o botão "Ler agora"): sem contar tarefas, só o cadastro de cada um. Ao abrir a aba, só se a
// última leitura tem mais de 30 s; nunca enquanto uma correção está andando.

async function lerPermAgora(silencioso = false) {
  if (E.lendoPerm || E.corrigindo) return;
  if (silencioso && E.gsnap && Date.now() - Math.max(E.gsnap.permEm || 0, E.gsnap.coletadoEm || 0) < 30 * 1000) return;
  E.lendoPerm = true; if (state.view === 'permissoes') render(false);
  try {
    const leitor = await criarLeitorGestta(), cfgAgora = await loadConfig();
    const r = await lerPermissoes(leitor, { permissao: cfgAgora.gesttaPermNaoRec || '' });
    const atual = (await chrome.storage.local.get('monitor-gestta'))['monitor-gestta'];
    E.gsnap = mesclarPermissoes(atual, r); E.erroPerm = ''; await chrome.storage.local.set({ 'monitor-gestta': E.gsnap });
    if (!silencioso) toast(`Permissões lidas no Gestta agora: ${r.funcionarios.filter(f => !f.admin && f.anexaNaoReconhecido).length} com a permissão.`);
  } catch (e) { registrarErro('permissoes', e); E.erroPerm = textoErro(e); if (!silencioso) toast(E.erroPerm, 'warn'); }
  finally { E.lendoPerm = false; recompute(); renderNav(); render(false); }
}
// Qual permissão está sendo comparada, para dar para conferir (o nome interno do Gestta ainda não foi confirmado: 0.41.0 acha pelo nome).
function permInfoHtml() {
  if (!E.gsnap || !E.gsnap.permissao) return '';
  const quando = Math.max(E.gsnap.permEm || 0, E.gsnap.coletadoEm || 0);
  const lida = `<span style="display:flex;gap:8px;align-items:center;margin:10px 16px 0"><span class="muted">${E.lendoPerm ? '<span class="gira" aria-hidden="true"></span> Lendo as permissões no Gestta…' : `Lido no Gestta às ${esc(new Date(quando).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }))} · atualiza sozinho a cada 3 min com o Gestta aberto`}</span>${E.lendoPerm ? '' : '<button type="button" class="btn btn-sm" data-ler-perm>Ler agora</button>'}</span>`;
  return lida;   // sem o texto "Permissão comparada…" (Josué, 30/11/2026: "é pra tirar esses dois textos também"); o nome segue na confirmação
}
// A permissão vem da leitura do Gestta (aba do Gestta aberta, com administrador ou gestor logado). Sem ela, o bloco diz o que falta, nunca "0".
function faltaPermissoes() {
  const e = E.gestado, rodando = e && e.estado === 'rodando';
  if (!E.gsnap || !('permissoesVistas' in E.gsnap)) {
    if (rodando) return { txt: e.msg || 'Lendo os funcionários do Gestta…' };
    if (e && e.estado === 'sem_acesso') return { txt: 'O seu usuário do Gestta não vê o cadastro dos funcionários: entre no Gestta com um administrador.', falhou: true };
    if (e && (e.estado === 'erro' || e.estado === 'sem_sessao')) return { txt: `Não deu para ler o Gestta${e.msg ? ': ' + e.msg : ''}. Tenta de novo sozinho.`, falhou: true };
    const a = estadoAba.gestta;
    if (E.lendoPerm) return { txt: 'Lendo as permissões no Gestta…' };
    if (a && a.login) return { txt: 'O Gestta pede login: entre no Gestta uma vez (a aba dele está aberta por trás) e a leitura começa sozinha.', falhou: true };
    if (a && a.abrindo) return { txt: 'Abrindo o Gestta por trás…' };
    if (a && a.desligado) return { txt: 'Abra o Gestta logado (abrir por trás está desligado em Coleta do Onvio).', falhou: true };
    if (E.erroPerm) return { txt: `Não deu para ler o Gestta: ${E.erroPerm}`, falhou: true };
    if (a && a.aberta) return { txt: 'Gestta aberto por trás: lendo as permissões…' };
    return E.gsnap ? { txt: 'Lendo as permissões no Gestta…' } : { txt: 'Abrindo o Gestta por trás para ler as permissões…' };
  }
  if (!E.gsnap.permissao) return { txt: 'Não identifiquei a permissão no Gestta: escolha em Coleta do Onvio › Gestta.', falhou: true };
  return null;
}
const contaveis = () => KEYS.filter(k => !falta(k));
const total = () => contaveis().reduce((n, k) => n + data(k).length, 0);

// Andamento das correções num cartão fixo no canto (0.43.7, no jeito do Control Onvio): quem está sendo feito, a barra, Parar e o resultado,
// que fica até a pessoa fechar. A tela continua livre para usar enquanto a rodada anda.

function cartaoAndamento(titulo, itens = [], nomeDe = () => '') {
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
function toast(m, kind = 'ok') { if (E.andamAtual && E.andamAtual.esperandoFim) return E.andamAtual.fim(m, kind); const t = $('toast'); t.textContent = m; t.dataset.kind = kind; t.classList.add('show'); clearTimeout(toast.id); toast.id = setTimeout(() => t.classList.remove('show'), Math.min(25000, Math.max(4000, String(m).length * 80))); }   // mensagem longa (onde achar o arquivo corrigido) fica mais tempo na tela

function atualizarPill() {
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
function renderNav() {
  const items = [['hoje', 'Hoje', I.home, 0], ...KEYS.map(k => [k, TABS[k].label, TABS[k].icon, falta(k) ? 0 : data(k).length]), ['envios', 'Últimos envios', I.list, 0], ['coleta', 'Coleta do Onvio', I.sync, 0]];
  const navHtml = items.map(([k, l, i, n]) => `<button type="button" data-k="${k}" title="${esc(l)}" aria-label="${esc(l)}" ${k === state.view ? 'aria-current="page"' : ''}>${i}${n ? `<span class="cnt${k === 'semEnvio' ? ' late' : ''}">${n > 999 ? '999+' : n}</span>` : ''}</button>`).join('');
  if (navHtml !== E.navAnt) { E.navAnt = navHtml; $('nav').innerHTML = navHtml; $('nav').querySelectorAll('button').forEach(b => b.addEventListener('click', () => go(b.dataset.k))); }
  if (state.view === 'config') $('cfgBtn').setAttribute('aria-current', 'page'); else $('cfgBtn').removeAttribute('aria-current');
  $('seg').hidden = state.view === 'config' || state.view === 'coleta' || state.view === 'envios';
  const segHtml = SETORES.map(s => `<button type="button" aria-pressed="${s === state.setor}" data-s="${s}">${s}</button>`).join('');
  if (segHtml !== E.segAnt) { E.segAnt = segHtml; $('seg').innerHTML = segHtml; $('seg').querySelectorAll('button').forEach(b => b.addEventListener('click', () => { state.setor = b.dataset.s; render(); })); }
}

function tableHtml(k) {
  const t = TABS[k], rows = data(k);
  if (lendoSemDados()) return '<div class="empty"><b>Lendo o Onvio…</b><p>Os resultados aparecem aqui assim que as primeiras empresas forem lidas.</p></div>';
  if (!rows.length && (real() || E.nsnap) && k === 'notificacoes') {
    if (!E.nsnap) {
      const motivo = E.nestado && E.nestado.estado === 'lendo' ? 'Lendo agora…' : E.nestado && E.nestado.msg ? `Última tentativa não deu certo: ${esc(E.nestado.msg)}` : 'A leitura é automática com o Onvio aberto (visão do escritório).';
      return `<div class="empty"><b>Notificações ainda não lidas.</b><p>${motivo} Ou use "Testar leitura das notificações" em Coleta.</p></div>`;
    }
    const padrao = E.nsnap.itens.filter(u => u.estado === 'padrao').length, conf = E.nsnap.itens.filter(u => u.estado === 'configurado').length;
    return `<div class="empty"><b>Ninguém está sem aviso de nova solicitação.</b><p>${conf} funcionário(s) têm configuração salva e todos recebem o aviso (e-mail ou sistema). Outros ${padrao} nunca tiveram a configuração alterada (no Onvio aparecem desmarcados) e não estão sendo contados: marque a opção em Coleta para listá-los.</p></div>`;
  }
  if (!rows.length && real() && k === 'semEnvio' && E.cfg.trained.length && !term() && state.setor === 'Todos') return emDiaHtml();
  if (k === 'permissoes' && falta(k)) { const f = falta(k); return `<div class="empty"><b>${f.falhou ? 'Permissões ainda não lidas.' : 'Lendo o Gestta…'}</b><p>${esc(f.txt)}</p></div>`; }
  if (k === 'permissoes' && !rows.length && E.gsnap) { const n = (E.gsnap.users || []).filter(u => !u.admin && u.anexaNaoReconhecido === false).length;
    return `<div class="empty"><b>Nenhum analista pode anexar documentos não reconhecidos.</b><p>${n} funcionário(s) conferidos no Gestta em ${esc(new Date(E.gsnap.coletadoEm).toLocaleString('pt-BR'))} (permissão <span class="num">${esc(E.gsnap.permissao)}</span>). Administradores não entram: têm tudo pelo papel.</p></div>`; }
  if (!rows.length && real() && k === 'semEnvio' && !E.cfg.trained.length && hubConferiu()) return `<div class="empty"><b>${doPortal100() ? 'Nenhuma empresa está 100% no Portal do Cliente.' : 'Nenhuma empresa está 100% treinada e com contatos cadastrados.'}</b><p>${esc(textoFora())}</p></div>`;
  if (!rows.length && real() && k === 'semEnvio' && !E.cfg.trained.length) return `<div class="empty"><b>Lista de treinados vazia.</b><p>Sem a lista, o monitor não sabe quais empresas acompanhar. ${E.cfg.hubCodigo ? 'Puxe do Control Hub (precisa do Hub aberto numa aba do claude.ai) ou cadastre em Configurações.' : 'Cole o código de pareamento do Hub em Configurações para puxar sozinho, ou cadastre a lista à mão.'}</p><div class="row" style="display:flex;gap:8px;justify-content:center;margin-top:10px">${E.cfg.hubCodigo ? '<button type="button" class="btn btn-primary" data-puxar>Puxar do Hub agora</button>' : ''}<button type="button" class="btn" data-go="config">Abrir Configurações</button></div></div>`;
  if (!rows.length) return `<div class="empty"><b>${term() || state.setor !== 'Todos' ? 'Nada neste filtro.' : 'Nenhuma pendência neste monitor.'}</b><p>${term() || state.setor !== 'Todos' ? 'Ajuste a busca ou o setor.' : 'Tudo em dia na última coleta.'}</p>${term() || state.setor !== 'Todos' ? '<button class="btn btn-sm" data-clear type="button">Limpar filtros</button>' : ''}</div>`;
  return `<div class="tbl-wrap"><table><thead><tr>${t.cols.map(([n, c = '']) => `<th class="${c}">${n}</th>`).join('')}</tr></thead><tbody>${
    rows.slice(0, state.lim[k] || LIM).map(r => `<tr>${t.row(r).map((c, i) => `<td class="${t.cols[i][1] || ''}">${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>${rows.length > (state.lim[k] || LIM) ? `<div class="tbl-foot"><span><button class="btn btn-sm" data-mais="${k}" type="button">Mostrar mais ${LIM}</button></span></div>` : ''}`;   // sem "N de N itens" nem "Fonte" (Josué, 30/11/2026: "esses textos que tem na extensão, quero que tire")
}
const silAtivas = () => ((E.cfg && E.cfg.silenciadas) || []).filter(x => silenciadaAgora(x));
function silBarHtml() { const n = silAtivas().length; return `<div class="tbl-foot"><span>${n ? `${n} empresa${n > 1 ? 's' : ''} silenciada${n > 1 ? 's' : ''}` : ''}</span><span style="display:flex;gap:8px">${n ? '<button type="button" class="btn btn-sm" data-sil-ver>Ver silenciadas</button>' : ''}<button type="button" class="btn btn-sm" data-go="envios">Ver últimos envios de todas as empresas</button></span></div>`; }
// Últimos envios de TODAS as empresas lidas (e das treinadas, mesmo sem nada lido): o registro para quem monitora conferir que está tudo certo.
// Uso do portal = o mais recente entre arquivo enviado pelo cliente e atividade do cliente nas Solicitações (de todas as empresas). A empresa treinada
// vale pela raiz do CNPJ (o Hub e o Onvio podem cadastrar estabelecimentos diferentes do mesmo grupo).
function ultimosEnvios() {
  const src = source(), ult = new Map(), nomes = new Map(), raizes = new Set((E.cfg.trained || []).map(t => raizDoCnpj(t.cnpj)));
  for (const e of (real() && real().empresas) || []) { nomes.set(e.cnpj, e.empresa); if (!ult.has(e.cnpj)) ult.set(e.cnpj, { empresa: e.empresa, cnpj: e.cnpj, data: '', fonte: '', detalhe: '' }); }
  for (const d of src.docs || []) {
    if (d.origem !== 'cliente' || !d.data) continue;
    const x = ult.get(d.cnpj);
    if (!x || !x.data || d.data > x.data) ult.set(d.cnpj, { empresa: d.empresa || (x && x.empresa) || formatCnpj(d.cnpj), cnpj: d.cnpj, data: d.data, fonte: 'arquivo', detalhe: d.arquivo });
  }
  for (const [cnpj, iso] of Object.entries(src.solic || {})) {
    const x = ult.get(cnpj);
    if (!x || !x.data || iso > x.data) ult.set(cnpj, { empresa: (x && x.empresa) || nomes.get(cnpj) || formatCnpj(cnpj), cnpj, data: iso, fonte: 'solicitação', detalhe: '' });
  }
  const tem = new Set([...ult.keys()].map(raizDoCnpj));
  for (const t of E.cfg.trained || []) if (!tem.has(raizDoCnpj(t.cnpj))) ult.set(t.cnpj, { empresa: t.empresa, cnpj: t.cnpj, data: '', fonte: '', detalhe: '' });
  // Uma linha por empresa: matriz e filiais (mesma raiz) e os grupos configurados (Atacapet + RB + YB) viram uma linha só, com o uso mais recente de qualquer membro
  const porChave = new Map(), lista = [];
  for (const x of ult.values()) {
    const k = raizDoCnpj(x.cnpj), a = porChave.get(k);
    if (!a) { const y = { ...x, empresa: nomeDoGrupo(k) || x.empresa }; porChave.set(k, y); lista.push(y); continue; }
    if (x.data && (!a.data || x.data > a.data)) { a.data = x.data; a.fonte = x.fonte; a.detalhe = x.detalhe; }
  }
  const hoje = Date.now(), treinoDe = new Map((E.cfg.trained || []).filter(t => t.treinadoEm).map(t => [raizDoCnpj(t.cnpj), t.treinadoEm]));
  return lista.map(x => { const te = treinoDe.get(raizDoCnpj(x.cnpj)) || '', antes = !!(te && x.data && x.data < te); return { ...x, treinadoEm: te, antesTreino: antes, semUsoTreino: !!te && (!x.data || antes), desdeTreinoDias: te ? Math.max(0, Math.floor((hoje - Date.parse(te + 'T00:00:00Z')) / 864e5)) : null,
    treinada: raizes.has(raizDoCnpj(x.cnpj)), ...demandaDe(E.demandaHub && E.demandaHub.mapa, x.cnpj), dias: x.data ? Math.max(0, Math.floor((hoje - Date.parse(x.data + 'T00:00:00Z')) / 864e5)) : null }; });
}
function enviosHtml() {
  if (lendoSemDados() || !real()) return '<div class="empty"><b>Nada lido ainda.</b><p>Os últimos envios aparecem assim que as primeiras empresas forem lidas.</p></div>';
  const limite = E.cfg.diasSemEnvio;
  // Parada há mais do limite (ou sem registro) E o Hub diz que a empresa não tem demanda em nenhum setor: não é falta de uso, é falta de o que enviar.
  // uso de antes do treinamento não conta: a treinada que ainda não usou o portal depois do treino está "em carência" até passar o limite de dias
  const carencia = E.cfg.carenciaTreinoDias ?? 30;
  const classe = r => r.semUsoTreino ? (r.comDemanda === false ? 'semdem' : r.desdeTreinoDias < carencia ? 'novo' : 'semreg')
    : (r.dias === null || r.dias > limite) && r.comDemanda === false ? 'semdem' : r.dias === null ? 'semreg' : r.dias > limite ? 'sem' : 'uso';
  let base = ultimosEnvios();
  const q = term(); if (q) base = base.filter(r => `${r.empresa} ${r.cnpj} ${r.detalhe}`.toLowerCase().includes(q));
  if (state.soTreinadas) base = base.filter(r => r.treinada);
  const cont = { uso: 0, sem: 0, semreg: 0, semdem: 0, novo: 0 }; base.forEach(r => cont[classe(r)]++);
  const sel = state.envClasse || 'todas';
  let rows = sel === 'todas' ? base : base.filter(r => classe(r) === sel);
  rows.sort((a, b) => (b.dias ?? 1e6) - (a.dias ?? 1e6));         // quem está há mais tempo sem usar (ou sem registro) primeiro
  const lim = state.lim.envios || LIM, total = rows.length;
  const sit = r => ({ uso: badge('Em uso', 's-ok'), sem: badge('Sem uso', 's-warn'), semreg: badge(r.semUsoTreino ? 'Não usou desde o treino' : 'Sem registro', 's-late'), novo: badge(`Em carência · treinada há ${r.desdeTreinoDias} dias`, 's-pend'), semdem: badge('Sem demanda', 's-ok') })[classe(r)];
  const chip = (k, rot, n) => `<button type="button" data-env-classe="${k}" aria-pressed="${sel === k}">${rot} <small>${n}</small></button>`;
  const todasSolic = E.ssnap && E.ssnap.escopo === 'todas-v2' && E.ssnap.completo !== false;
  const nota = `Uso do portal = arquivo enviado pelo cliente ou atividade do cliente em Solicitações de Serviço${todasSolic ? ' (de todas as empresas)' : ' (por enquanto só das treinadas: a leitura das demais ainda não terminou)'}. Matriz e filiais contam como uma empresa só nas treinadas. Sem uso = mais de ${limite} dias. Sem registro = nenhum arquivo nem solicitação do cliente encontrados.${E.demandaHub ? ' Sem demanda = parada e sem tarefa em nenhum setor no Gestta (segundo o Hub): não entra nos alertas.' : ' Puxe do Hub para saber quais paradas não têm demanda.'}`;
  return `<div class="toolbar"><span class="grow">${base.length} empresa${base.length === 1 ? '' : 's'}</span>
      <div class="seg" role="group" aria-label="Situação">${chip('todas', 'Todas', base.length)}${chip('uso', 'Em uso', cont.uso)}${chip('sem', 'Sem uso', cont.sem)}${chip('semreg', 'Sem registro', cont.semreg)}${cont.novo ? chip('novo', 'Em carência', cont.novo) : ''}${E.demandaHub ? chip('semdem', 'Sem demanda', cont.semdem) : ''}</div>
      <div class="seg" role="group" aria-label="Quais empresas"><button type="button" data-env-trein="0" aria-pressed="${!state.soTreinadas}">Todas as lidas</button><button type="button" data-env-trein="1" aria-pressed="${!!state.soTreinadas}">Só treinadas</button></div></div>
    <section class="blk"><div class="blk-b">${rows.length ? `<div class="tbl-wrap"><table><thead><tr><th>Empresa</th><th>CNPJ</th><th>Treinada</th><th>Último uso</th><th>Há</th><th>Origem</th><th>Demanda</th><th>Situação</th><th></th></tr></thead><tbody>${rows.slice(0, lim).map(r => `<tr><td><span class="emp">${esc(r.empresa)}</span></td><td class="num">${esc(formatCnpj(r.cnpj))}</td><td>${r.treinada ? badge('Sim', 's-ok') : '<span class="muted">—</span>'}</td><td class="num">${r.data ? fmt(r.data) + (r.antesTreino ? ' <span class="muted" title="Uso de antes do treinamento: não conta">· antes do treino</span>' : '') : '<span class="muted">—</span>'}</td><td class="num">${r.dias === null ? '—' : r.dias + ' dias'}</td><td>${esc(r.fonte || '—')}${r.detalhe ? ` <span class="muted" title="${esc(r.detalhe)}">· ${esc(r.detalhe.length > 34 ? r.detalhe.slice(0, 33) + '…' : r.detalhe)}</span>` : ''}</td><td>${r.comDemanda === null ? '<span class="muted" title="O Hub não conhece a empresa ou a demanda ainda não foi puxada">—</span>' : r.comDemanda ? esc(r.setoresDemanda.join(', ')) : '<span class="muted">nenhuma</span>'}</td><td>${sit(r)}</td><td class="r">${botaoVer('envios', r)}</td></tr>`).join('')}</tbody></table></div><div class="tbl-foot"><span>${Math.min(rows.length, lim)} de ${total}${total > lim ? ` · <button class="btn btn-sm" data-mais="envios" type="button">Mostrar mais ${LIM}</button>` : ''}</span><span style="max-width:62ch;text-align:right">${esc(nota)}</span></div>` : '<div class="empty"><b>Nada neste filtro.</b></div>'}</div></section>`;
}
// Nenhuma treinada sem envio: mostra POR QUE (cada empresa com a última atividade e de onde veio), para dar para conferir a leitura.
// A lista do Hub já passou pela conferência dos contatos (0.43.3): vazia aí é resposta, não falta de leitura.
const hubConferiu = () => !!(E.hubEst && E.hubEst.ok && E.hubEst.regra >= 2);
const doPortal100 = () => !!(E.hubEst && E.hubEst.ok && E.hubEst.fonte === 'portal');
function textoFora() {
  const f = (E.hubEst && E.hubEst.fora) || [];
  if (doPortal100()) return 'A lista vem do filtro "Só as 100%" do Portal do Cliente (Control Hub). Quando uma empresa chegar a 100%, ela entra aqui e tem 30 dias depois do treinamento dos clientes para usar o portal.';
  if (!f.length) return 'O Control Hub não tem nenhuma empresa com todos os contatos treinados.';
  return `Do Control Hub, ${f.length === 1 ? 'ficou de fora' : `ficaram de fora ${f.length}`}: ${f.slice(0, 8).map(x => `${x.empresa} (${x.motivo})`).join('; ')}${f.length > 8 ? ` e mais ${f.length - 8}` : ''}.`;
}
// Em carência (0.43.9, Josué 01/12/2026: "essa informação não tá condizente" com o quadro em "0 · tudo no padrão · Em dia" e as 4 empresas
// 100% treinadas no mesmo dia): treinada há menos de `carenciaTreinoDias` e sem uso desde o treinamento ainda não foi conferida, não está "em dia".
const CARENCIA = () => (E.cfg && E.cfg.carenciaTreinoDias != null ? E.cfg.carenciaTreinoDias : 30);
function emCarencia() {
  if (!real() || !E.cfg || !E.cfg.trained.length) return [];
  const src = source(), sil = new Set(silAtivas().map(x => x.cnpj));
  return statusEnvio(src.docs, E.cfg.trained, new Date(), src.solic, src.demanda).filter(r => r.comDemanda !== false && !sil.has(r.cnpj) && r.semUsoDesdeTreino && r.desdeTreinoDias < CARENCIA());
}
const fimCarencia = r => { const d = new Date(String(r.treinadoEm).slice(0, 10) + 'T12:00:00'); d.setDate(d.getDate() + CARENCIA()); return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }); };
const diaBr = iso => { const t = String(iso || '').slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(t) ? `${t.slice(8, 10)}/${t.slice(5, 7)}/${t.slice(0, 4)}` : ''; };
function emDiaHtml() {
  const src = source(), lista = statusEnvio(src.docs, E.cfg.trained, new Date(), src.solic, src.demanda).sort((a, b) => (b.dias ?? -1) - (a.dias ?? -1));
  const silenciadas = new Set(silAtivas().map(x => x.cnpj));
  const avisos = [];
  if (!E.ssnap) avisos.push('As Solicitações de Serviço ainda não foram lidas: por enquanto só os arquivos contam como envio.');
  else if (E.ssnap.semCodigo) avisos.push(`${E.ssnap.semCodigo} empresa(s) treinada(s) sem código no Onvio: para elas as Solicitações não foram consideradas.`);
  if (real().lendo || real()._atualizando) avisos.push('Uma leitura nova das empresas está em andamento; estes números são os da última leitura completa e atualizam quando ela terminar.');
  const semDem = lista.filter(r => r.comDemanda === false && (r.dias === null || r.dias > E.cfg.diasSemEnvio)).length;
  const emDia = lista.filter(r => r.dias !== null && r.dias <= E.cfg.diasSemEnvio).length + semDem;
  const nCar = lista.filter(r => r.semUsoDesdeTreino && r.desdeTreinoDias < CARENCIA() && !silenciadas.has(r.cnpj)).length;
  const titulo = nCar && nCar + emDia >= lista.length ? (nCar === lista.length ? (lista.length === 1 ? `A empresa está em carência: foi treinada há menos de ${CARENCIA()} dias.` : `As ${lista.length} empresas estão em carência: foram treinadas há menos de ${CARENCIA()} dias.`) : `${nCar} em carência (treinada${nCar === 1 ? '' : 's'} há menos de ${CARENCIA()} dias) e ${emDia} usando o portal.`) + ' Quem não usar o portal até o fim da carência entra na lista.' : emDia === lista.length ? (lista.length === 1 ? `A empresa treinada usou o portal nos últimos ${E.cfg.diasSemEnvio} dias.` : `Todas as ${lista.length} empresas treinadas usaram o portal nos últimos ${E.cfg.diasSemEnvio} dias.`) : `Nenhuma empresa para acompanhar agora: ${emDia - semDem} de ${lista.length} usaram o portal nos últimos ${E.cfg.diasSemEnvio} dias${semDem ? `, ${semDem} estão paradas mas sem demanda (segundo o Hub)` : ''} e as outras estão silenciadas ou em carência desde o treinamento.`;
  // de onde vem a lista (Josué, 30/11/2026: "informações não condizentes" com uma empresa só): o Hub manda só as 100% treinadas e com contato
  const quando = x => new Date(x).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  const origemLista = doPortal100() ? `Lista "Só as 100%" do Portal do Cliente (Control Hub): ${E.cfg.trained.length} empresa${E.cfg.trained.length === 1 ? '' : 's'}${E.hubEst.listaEm ? `, atualizada pelo Portal em ${quando(E.hubEst.listaEm)}` : ''}. Cada uma tem 30 dias depois do treinamento dos clientes para usar o portal; sem uso, entra na lista.` : E.hubEst && E.hubEst.ok ? `Lista do Control Hub: ${E.cfg.trained.length} empresa${E.cfg.trained.length === 1 ? '' : 's'} 100% treinada${E.cfg.trained.length === 1 ? '' : 's'} e com contatos em todos os setores com demanda, puxada às ${new Date(E.hubEst.em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}.${E.hubEst.fora && E.hubEst.fora.length ? ' ' + textoFora() : ''}` : `Lista de treinadas: ${E.cfg.trained.length} empresa${E.cfg.trained.length === 1 ? '' : 's'}.`;
  return `<div class="empty"><b>${titulo}</b><p>${esc(origemLista)} Confira abaixo a última atividade de cada uma e de onde veio (arquivo enviado ou Solicitação de Serviço).</p></div>
    <div class="tbl-wrap"><table><thead><tr><th>Empresa</th><th>CNPJ</th><th>Treinamento concluído</th><th>Última atividade</th><th>Situação</th></tr></thead><tbody>${lista.map(r => `<tr><td><span class="emp">${esc(r.empresa)}</span></td><td class="num">${esc(formatCnpj(r.cnpj))}</td><td class="num">${r.treinadoEm ? `${esc(diaBr(r.treinadoEm))}${r.desdeTreinoDias != null ? ` <span class="muted">· há ${r.desdeTreinoDias} dia${r.desdeTreinoDias === 1 ? '' : 's'}</span>` : ''}` : '<span class="muted">sem data</span>'}</td><td>${r.dias === null ? `<span class="muted">${r.usoAnteriorDias != null ? `nenhuma desde o treinamento (antes dele: há ${r.usoAnteriorDias} dias)` : r.desdeTreinoDias != null ? 'nenhuma desde o treinamento' : 'nenhuma registrada'}</span>` : `há ${r.dias} dias <span class="muted">· ${esc(r.fonte)}</span>`}</td><td>${silenciadas.has(r.cnpj) ? badge('Silenciada', 's-warn') : r.dias === null && r.desdeTreinoDias != null && r.desdeTreinoDias < CARENCIA() ? badge(`Carência até ${fimCarencia(r)}`, 's-pend') : r.dias === null ? badge('Sem uso', 's-late') : r.comDemanda === false && r.dias > E.cfg.diasSemEnvio ? badge('Sem demanda', 's-ok') : badge('Em dia', 's-ok')}</td></tr>`).join('')}</tbody></table></div>
    ${avisos.length ? `<p class="note-txt">${avisos.map(esc).join(' ')}</p>` : ''}`;
}
// Sem a demanda do Hub não dá para saber quais treinadas estão "sem demanda" (essas não aparecem em "sem envio"): a pessoa precisa saber.
// "HTTP 401" cru não diz o que fazer (0.43.11, Josué mandou a captura de Notificações com "Tentativas: … HTTP 401"): o Onvio recusou nos dois jeitos de ler,
// quase sempre porque a sessão da aba do Onvio expirou.
function motivoAmigavel(msg) {
  const t = String(msg || '');
  if (/HTTP 40[13]/.test(t) && !/HTTP (5\d\d)|falha de rede/.test(t)) return 'o Onvio recusou a leitura (401). A extensão repete sozinha a cada 90 s; se continuar, a sessão do Onvio pode ter expirado: entre de novo nele';
  const x = explicarErro(t);
  return x.codigo === 'mensagem' ? t : `${x.aconteceu.replace(/\.$/, '')}. ${x.fazer}`.trim();      // 0.45.23: em português, com o que fazer
}
function avisoDemandaHtml() {
  const mapa = E.demandaHub && E.demandaHub.mapa;
  if (!E.cfg || !E.cfg.trained.length || (mapa && Object.keys(mapa).length)) return '';
  return '<p class="aviso-lendo falhou" role="status">A demanda das empresas ainda não veio do Hub, então não deu para conferir quais estão sem demanda (essas não entram em "sem envio"). Abra o Portal do Cliente no Hub e clique em Puxar treinadas.</p>';
}
function blockHtml(k) {
  const t = TABS[k], open = state.open[k];
  const f = falta(k), aviso = f ? `<p class="aviso-lendo${f.falhou ? ' falhou' : ''}" role="status">${f.falhou ? 'Sem dados: ' : 'Ainda lendo: '}${esc(f.txt)}${f.falhou ? '' : ' A lista abaixo pode mudar quando terminar.'}</p>` : '';
  return `${aviso}<section class="blk"><button type="button" class="blk-h" data-blk="${k}" aria-expanded="${open}"><span class="chev">${I.chev}</span><h2>${esc(t.title)}</h2><span class="count">${data(k).length}</span><span class="hint">${esc(t.hint)}</span>${I.info}</button><div class="blk-b" ${open ? '' : 'hidden'}>${k === 'nomenclatura' ? correcaoNomesHtml() + historicoCorrecoesHtml('nomes') : ''}${k === 'pastas' ? excluirPastasHtml() + historicoCorrecoesHtml('pastas') : ''}${k === 'notificacoes' ? corrigirNotifHtml() + historicoCorrecoesHtml('notif') : ''}${k === 'permissoes' ? permInfoHtml() + tirarPermHtml() + historicoPermHtml() : ''}${k === 'semEnvio' ? avisoDemandaHtml() : ''}${tableHtml(k)}${k === 'semEnvio' ? silBarHtml() : ''}</div></section>`;
}

// Resumo do dia: o que apareceu nas últimas 24 h e quanto cada monitor mudou desde ontem (do histórico; nada novo é lido nem notificado).
// De onde vem o padrão de pastas: as da empresa modelo (9999), quando já foram lidas; senão, a lista das configurações.
// Correção de nomes (parte 1: só PROPÕE; escrever no Onvio vem depois de mapear a chamada de renomear). Só entra a proposta com competência CERTA.
const MAX_RODADA = 200;
// renomear: 10 por rodada (Josué, 01/12/2026: "com um número grande desse a chance de erros são maiores, coloque como 10 arquivos");
// a confirmação mostra todos os da rodada e o próximo clique segue de onde parou
const MAX_NOMES = 10;
const primeiraCorrecao = () => !E.correcoes.rodadas.some(r => r.feitos.length);
const ultimaRodada = () => { const l = E.correcoes.rodadas.filter(r => r.feitos.length && !r.desfeita); return l.length ? l[l.length - 1] : null; };
async function guardarCorrecoes() { try { E.correcoes.rodadas = E.correcoes.rodadas.slice(-20); await chrome.storage.local.set({ 'monitor-correcoes': E.correcoes }); } catch (e) { /* o registro é só para desfazer */ } }
// troca o nome na última leitura guardada (sem reler o Onvio): é só o que o monitor mostra até a próxima coleta
async function aplicarNomesNaLeitura(trocas) {
  const mapa = new Map(trocas.map(t => [t.docId, t.novo]));
  for (const [ler, salvar] of [[loadSnapshot, saveSnapshot], [loadSnapshotCompleto, saveSnapshotCompleto]]) {
    const s = await ler(); if (!s || !Array.isArray(s.docs)) continue;
    let mudou = false; s.docs.forEach(d => { if (d.docId && mapa.has(d.docId)) { d.arquivo = mapa.get(d.docId); mudou = true; } });
    if (mudou) await salvar(s);
  }
}
async function corrigirNomesAgora(botao, soUm = null) {      // soUm: { docId } (linha com proposta) ou a linha inteira com .novo (nome digitado)
  if (E.corrigindo) { if (soUm) return toast('Espere a correção em andamento terminar.', 'warn'); E.corrigindo.parar = true; botao.textContent = 'Parando…'; return; }
  const { re } = compilePattern(E.cfg.filePattern); if (!re || !real()) return;
  let { prontas } = planoDeCorrecao(data('nomenclatura'), re, source().docs || []);
  if (soUm) prontas = soUm.novo ? [soUm] : prontas.filter(p => p.docId === soUm.docId);
  if (!prontas.length) return toast('Nenhum arquivo com proposta segura agora.', 'warn');
  const primeira = !soUm && primeiraCorrecao(), itens = (primeira ? prontas.slice(0, 1) : prontas.slice(0, MAX_NOMES));
  // cada arquivo com a empresa, o CNPJ e a pasta, para dar para achar no Onvio e conferir
  const amostra = itens.map(i => `${i.empresa} (${formatCnpj(i.cnpj)})\nPasta: ${i.pasta}\n${i.arquivo}  →  ${i.novo}${i.de === 'mes' || i.de === 'envio' ? `  (${ORIGEM_COMPETENCIA[i.de]})` : ''}`).join('\n\n');
  // um arquivo só: "Ver o arquivo aqui" (0.45.0): abre o painel da extensão com o arquivo, a pasta e o nome novo, SEM levar a página do Onvio a outra tela
  // (antes, "Corrigir e ver rascunho", de 30/11/2026, navegava o Onvio até o renomear aberto)
  const okc = await confirmModal({ title: `Renomear ${itens.length} arquivo${itens.length === 1 ? '' : 's'} no Onvio?`, ok: 'Renomear', extra: itens.length === 1 ? 'Ver o arquivo aqui' : '', extra2: itens.length === 1 ? 'Ver no Onvio' : '', text: `${amostra}${prontas.length > itens.length ? `\n\nDepois desta rodada ainda ficam ${prontas.length - itens.length} para as próximas (de ${MAX_NOMES} em ${MAX_NOMES}).` : ''}\n\n${primeira ? 'Primeira vez: só este arquivo, para você conferir no Onvio antes de continuar.' : 'Um por vez, conferindo cada um antes. Nada é excluído nem movido.'} Dá para desfazer.` });
  if (okc === 'extra') {          // painel "Ver aqui" com o arquivo já aberto; nada é gravado
    const l = itens[0], ch = `nomenclatura:${idLinha('nomenclatura', l)}`;
    verAlvos.set(ch, { ...alvoDe('nomenclatura', l), rascunho: { atual: l.arquivo, novo: l.novo }, acao: 'Voltar e corrigir' }); verLinhas.set(ch, l);
    return verAqui(ch, { abrirArquivo: true });
  }
  if (okc === 'extra2') {         // Ver no Onvio: a tela do Onvio por baixo vai até o arquivo, com o renomear já preenchido (nada é gravado)
    const l = itens[0], ch = `nomenclatura:${idLinha('nomenclatura', l)}`;
    verAlvos.set(ch, { ...alvoDe('nomenclatura', l), rascunho: { atual: l.arquivo, novo: l.novo }, acao: 'Voltar e corrigir' }); verLinhas.set(ch, l);
    // 0.45.17 (Josué 03/12/2026: "durante a espera, a extensão ficar nessa tela do meio"): enquanto o Onvio prepara, a extensão fica na lista, na linha do arquivo,
    // com a confirmação do renomear aberta; ao voltar é só apertar Renomear
    await verNoPortal(ch);
    return corrigirNomesAgora(botao, soUm);
  }
  if (!okc) return;
  E.corrigindo = { parar: false };      // 0.45.25: já vale antes das esperas de aba e de rede (antes duas rodadas podiam começar juntas)
  let escrever, ler; try { [escrever, ler] = [await criarEscritor(), await criarFetcher()]; } catch (e) { E.corrigindo = null; registrarErro('correcao', e); return toast(textoErro(e), 'warn'); }
  render(false);
  const cart = cartaoAndamento('Renomeando no Onvio', itens, i => `${i.empresa} · ${i.arquivo}`);
  let r; try { r = await corrigirNomes(itens, { ler, escrever, padrao: re, parar: () => E.corrigindo && E.corrigindo.parar, onProgresso: cart.passo }); } catch (e) { E.corrigindo = null; cart.terminou(); render(false); return toast('A rodada parou por um erro: ' + String((e && e.message) || e).slice(0, 120) + '. Confira o Onvio/Gestta antes de repetir.', 'warn'); }      // 0.45.19: nunca deixa `corrigindo` preso
  E.corrigindo = null; cart.terminou();
  if (r.feitos.length) { E.correcoes.rodadas.push({ em: new Date().toISOString(), feitos: r.feitos, falhas: r.falhas.length, parou: r.parou }); await guardarCorrecoes(); try { await aplicarNomesNaLeitura(r.feitos.map(f => ({ docId: f.docId, novo: f.para }))); } catch (e) { registrarErro('leitura', e); } }
  const motivo = r.falhas.length ? ` ${r.falhas.length} não alterado${r.falhas.length === 1 ? '' : 's'}: ${MOTIVOS_FALHA[r.falhas[0].motivo] || r.falhas[0].motivo}.` : '';
  toast(`${r.feitos.length} arquivo${r.feitos.length === 1 ? '' : 's'} renomeado${r.feitos.length === 1 ? '' : 's'}.${r.parou === 'sem-permissao' ? ' O Onvio recusou por falta de permissão: parei.' : r.parou === 'erros' ? ' Parei depois de 3 erros seguidos.' : ''}${motivo}${primeira && r.feitos.length ? ` Confira no Onvio: ${itens[0].empresa}, pasta ${itens[0].pasta}, arquivo "${r.feitos[0].para}". Se estiver certo, clique de novo para corrigir os demais.` : ''}`, r.feitos.length ? 'ok' : 'warn');
  recompute(); render(false);
}
async function desfazerNomesAgora() {
  const rod = ultimaRodada(); if (!rod) return;
  const lista = rod.feitos.slice(0, 6).map(f => `${f.empresa} (${formatCnpj(f.cnpj)})\n${f.para}  →  ${f.de}`).join('\n\n');
  const okc = await confirmModal({ title: `Desfazer ${rod.feitos.length} renomeação${rod.feitos.length === 1 ? '' : 'ões'}?`, ok: 'Desfazer', text: `${lista}${rod.feitos.length > 6 ? `\n\n… e mais ${rod.feitos.length - 6}` : ''}\n\nCada arquivo volta ao nome antigo, só se ainda tiver o nome novo no Onvio.` });
  if (!okc) return;
  E.corrigindo = { parar: false };      // 0.45.25: já vale antes das esperas de aba e de rede (antes duas rodadas podiam começar juntas)
  let escrever, ler; try { [escrever, ler] = [await criarEscritor(), await criarFetcher()]; } catch (e) { E.corrigindo = null; registrarErro('correcao', e); return toast(textoErro(e), 'warn'); }
  render(false);
  const cart = cartaoAndamento('Voltando os nomes antigos', rod.feitos.slice().reverse(), f => `${f.empresa} · ${f.para}`);
  let r; try { r = await desfazerNomes(rod.feitos, { ler, escrever, parar: () => E.corrigindo && E.corrigindo.parar, onProgresso: cart.passo }); } catch (e) { E.corrigindo = null; cart.terminou(); render(false); return toast('A rodada parou por um erro: ' + String((e && e.message) || e).slice(0, 120) + '. Confira o Onvio/Gestta antes de repetir.', 'warn'); }      // 0.45.19: nunca deixa `corrigindo` preso
  E.corrigindo = null; cart.terminou(); rod.desfeita = !r.parou; if (r.parou) rod.feitos = rod.feitos.filter(f => !r.feitos.some(x => (x.docId || x.id || x.contato) === (f.docId || f.id || f.contato))); await guardarCorrecoes();      // 0.45.25: parou no meio = a rodada continua desfazível só com o que falta
  if (r.feitos.length) try { await aplicarNomesNaLeitura(r.feitos.map(f => ({ docId: f.docId, novo: f.para }))); } catch (e) { registrarErro('leitura', e); }
  toast(`${r.feitos.length} arquivo${r.feitos.length === 1 ? '' : 's'} de volta ao nome antigo.${r.falhas.length ? ` ${r.falhas.length} já não tinham o nome novo.` : ''}`, r.feitos.length ? 'ok' : 'warn');
  recompute(); render(false);
}
// ---- Pastas fora do padrão: enviar as VAZIAS para a lixeira do Onvio (restaura pelo próprio Onvio). Nunca pasta com conteúdo. ----
const primeiraLixeira = () => !E.correcoesPastas.rodadas.some(r => r.feitos.length);
function excluirPastasHtml() {
  const grupos = gruposExcluiveis(data('pastas')).filter(g => g.itens.length || g.comConteudo);
  if (!grupos.length || !real()) return '';
  const vazias = grupos.reduce((n, g) => n + g.itens.length, 0), comConteudo = grupos.reduce((n, g) => n + g.comConteudo, 0);
  const libera = g => liberadoComConteudo(g.nome, E.cfg.pastasLixeiraComConteudo) && g.itensComConteudo.length;
  const comVazias = grupos.filter(g => g.itens.length || libera(g));
  if (!comVazias.length) return `<div class="pl-bar"><span class="pl-t">Pastas vazias para a lixeira</span><span class="muted">Nenhuma pasta fora do padrão está vazia: as ${comConteudo} encontradas têm conteúdo e não são enviadas.</span></div>`;
  const linha = g => `<tr><td class="pl-nome" title="${esc(g.nome)}">${esc(g.nome)}</td><td class="num r">${g.itens.length}</td><td class="num r ${g.comConteudo ? 'pl-aviso' : 'muted'}">${g.comConteudo || '—'}</td><td class="r">${g.itens.length ? `<button type="button" class="btn btn-sm" data-lixeira="${esc(g.nome)}">${E.corrigindo ? 'Parar' : 'Enviar vazias'}</button>` : ''}${libera(g) ? ` <button type="button" class="btn btn-sm btn-perigo" data-lixeira-conteudo="${esc(g.nome)}" title="Esta pasta foi liberada por você para ir à lixeira mesmo com arquivos dentro">${E.corrigindo ? 'Parar' : `Enviar com conteúdo (${g.itensComConteudo.length})`}</button>` : ''}</td></tr>`;
  const topo = comVazias.slice(0, 6), resto = comVazias.slice(6);
  const tabela = l => `<div class="tbl-wrap"><table class="pl-tab"><thead><tr><th>Pasta</th><th class="r">Vazias</th><th class="r">Com conteúdo</th><th></th></tr></thead><tbody>${l.map(linha).join('')}</tbody></table></div>`;
  return `<div class="pl-bar"><div><span class="pl-t">Pastas vazias para a lixeira</span><span class="muted"> · ${vazias} vazia${vazias === 1 ? '' : 's'} em ${comVazias.length} nome${comVazias.length === 1 ? '' : 's'}${comConteudo ? ` · ${comConteudo} com conteúdo (só vão as liberadas por você)` : ''}</span></div>
    ${vazias ? `<button type="button" class="btn btn-primary btn-sm" data-lixeira-todas>${E.corrigindo ? 'Parar' : primeiraLixeira() ? 'Enviar 1 vazia (teste)' : `Enviar todas as vazias (${Math.min(vazias, MAX_RODADA)})`}</button>` : ''}</div>
    <p class="note-txt" style="margin:0 16px 8px">Vão para a lixeira do Onvio, uma por vez, só as que o Onvio confirma vazias na hora. Dá para restaurar pela lixeira do Onvio. ${primeiraLixeira() ? 'A primeira vez envia <b>só 1</b>, para você conferir.' : ''}</p>
    <div class="pl-corpo">${tabela(topo)}${resto.length ? `<details class="pl-mais"><summary>Ver os outros ${resto.length} nomes</summary>${tabela(resto)}</details>` : ''}</div>`;
}
async function aplicarPastasNaLeitura(ids) {
  const set = new Set(ids);
  for (const [ler, salvar] of [[loadSnapshot, saveSnapshot], [loadSnapshotCompleto, saveSnapshotCompleto]]) {
    const s = await ler(); if (!s || !Array.isArray(s.docs)) continue;
    const antes = s.docs.length; s.docs = s.docs.filter(d => !(d.pastaTipo === 'Projects' && set.has(d.pastaId)));
    if (s.docs.length !== antes) await salvar(s);
  }
}
// 0.45.11 (Josué 02/12/2026: "a função ver onvio em todas as abas com os mesmos funcionamentos"): Ver aqui / Ver no Onvio também nas confirmações de pasta e de permissão
function verDaConfirmacao(k, linha, modo) { if (!linha) return; const ch = `${k}:${idLinha(k, linha)}`; verAlvos.set(ch, alvoDe(k, linha)); verLinhas.set(ch, linha); return modo === 'extra' ? verAqui(ch) : verNoPortal(ch); }
async function enviarParaLixeiraAgora(botao, nome, conteudo = false, soPasta = null) {      // nome nulo = todas as vazias; conteudo = as COM conteúdo de um nome liberado; soPasta = só a pasta da linha
  if (E.corrigindo) { if (soPasta) return toast('Espere a correção em andamento terminar.', 'warn'); E.corrigindo.parar = true; botao.textContent = 'Parando…'; return; }
  const liberada = liberadoComConteudo(nome, E.cfg.pastasLixeiraComConteudo);
  if (conteudo && !liberada && !soPasta) return;      // em lote só nome liberado; uma pasta da linha vale pela confirmação dela
  const gs = gruposExcluiveis(data('pastas')).filter(x => (nome === null || x.nome === nome) && (conteudo ? x.itensComConteudo.length : x.itens.length)); if (!gs.length) return;
  const todos = gs.flatMap(x => conteudo ? x.itensComConteudo : x.itens).filter(i => !soPasta || i.pastaId === soPasta);
  if (!todos.length) return;
  const primeira = soPasta ? false : conteudo ? !E.correcoesPastas.rodadas.some(r => r.comConteudo && r.feitos.length) : primeiraLixeira(), itens = primeira ? todos.slice(0, 1) : todos.slice(0, MAX_RODADA);
  const resumo = nome === null && !primeira ? gs.map(x => `${x.nome}: ${x.itens.length}`).join('\n') + '\n\n' : '';
  const amostra = resumo + itens.slice(0, 8).map(i => `${i.empresa} (${formatCnpj(i.cnpj)})\nPasta: ${i.pasta}`).join('\n\n');
  const aviso = conteudo ? `ATENÇÃO: ${soPasta ? 'esta pasta TEM ARQUIVOS DENTRO' : 'estas pastas TÊM ARQUIVOS DENTRO'}. ${soPasta ? 'Ela e tudo que está nela vão' : 'Elas e tudo que está nelas vão'} para a lixeira do Onvio (dá para restaurar de lá). ${liberada ? `Você liberou a pasta "${nome}".` : `A pasta "${nome}" não está na sua lista de liberadas: confira os arquivos no Onvio (Ver no portal) antes de confirmar.`}\n\n` : '';
  const okc = await confirmModal({ title: `Enviar ${itens.length} pasta${itens.length === 1 ? '' : 's'} ${conteudo ? '"' + nome + '" COM CONTEÚDO' : nome === null ? 'vazia' + (itens.length === 1 ? '' : 's') : '"' + nome + '"'} para a lixeira do Onvio?`, ok: 'Enviar para a lixeira', danger: true, extra: itens.length === 1 ? 'Ver aqui' : '', extra2: itens.length === 1 ? 'Ver no Onvio' : '', text: `${aviso}${amostra}${itens.length > 8 ? `\n\n… e mais ${itens.length - 8}` : ''}\n\n${primeira ? 'Primeira vez: só esta pasta, para você conferir no Onvio antes de continuar. ' : ''}${conteudo ? 'Uma por vez, conferindo cada uma antes.' : 'Só pastas vazias, uma por vez, conferindo cada uma antes.'} Vão para a lixeira do Onvio e dá para restaurar de lá.` });
  if (okc === 'extra' || okc === 'extra2') { await verDaConfirmacao('pastas', data('pastas').find(r => r.pastaId === itens[0].pastaId) || itens[0], okc); return okc === 'extra2' ? enviarParaLixeiraAgora(botao, nome, conteudo, soPasta) : undefined; }      // 0.45.18: durante a espera a confirmação continua aberta na linha da pasta
  if (!okc) return;
  E.corrigindo = { parar: false };      // 0.45.25: já vale antes das esperas de aba e de rede (antes duas rodadas podiam começar juntas)
  let escrever, ler; try { [escrever, ler] = [await criarEscritor(), await criarFetcher()]; } catch (e) { E.corrigindo = null; registrarErro('correcao', e); return toast(textoErro(e), 'warn'); }
  render(false);
  const cart = cartaoAndamento('Enviando para a lixeira do Onvio', itens, i => `${i.empresa} · ${i.pasta}`);
  let r; try { r = await enviarPastasParaLixeira(itens, { incluirConteudo: conteudo, ler, escrever, parar: () => E.corrigindo && E.corrigindo.parar, onProgresso: cart.passo }); } catch (e) { E.corrigindo = null; cart.terminou(); render(false); return toast('A rodada parou por um erro: ' + String((e && e.message) || e).slice(0, 120) + '. Confira o Onvio/Gestta antes de repetir.', 'warn'); }      // 0.45.19: nunca deixa `corrigindo` preso
  E.corrigindo = null; cart.terminou();
  if (r.feitos.length) { E.correcoesPastas.rodadas = [...E.correcoesPastas.rodadas, { em: new Date().toISOString(), nome: nome === null ? '(todas as vazias)' : nome, comConteudo: !!conteudo, feitos: r.feitos, falhas: r.falhas.length, parou: r.parou }].slice(-20); try { await chrome.storage.local.set({ 'monitor-correcoes-pastas': E.correcoesPastas }); } catch (e) { /* o registro é só para consulta */ } await aplicarPastasNaLeitura(r.feitos.map(f => f.pastaId)); }
  const motivo = r.falhas.length ? ` ${r.falhas.length} não enviada${r.falhas.length === 1 ? '' : 's'}: ${MOTIVOS_PASTA[r.falhas[0].motivo] || r.falhas[0].motivo}.` : '';
  toast(`${r.feitos.length} pasta${r.feitos.length === 1 ? '' : 's'} enviada${r.feitos.length === 1 ? '' : 's'} para a lixeira.${r.parou === 'sem-permissao' ? ' O Onvio recusou por falta de permissão: parei.' : r.parou === 'erros' ? ' Parei depois de 3 erros seguidos.' : ''}${motivo}${primeira && r.feitos.length ? ` Confira no Onvio: ${itens[0].empresa}, a pasta "${itens[0].pasta}" deve estar na lixeira. Se estiver certo, clique de novo para as demais.` : ''}`, r.feitos.length ? 'ok' : 'warn');
  recompute(); render(false);
}
// ---- Histórico do que a extensão corrigiu no Onvio (nomes de arquivo e pastas enviadas para a lixeira), do mais novo para o mais antigo ----
function linhasHistorico(tipo) {
  const rodadas = (tipo === 'nomes' ? E.correcoes : tipo === 'notif' ? E.correcoesNotif : E.correcoesPastas).rodadas || [], out = [];
  for (const r of rodadas.slice().reverse()) for (const f of (r.feitos || []).slice().reverse()) {
    out.push(tipo === 'notif'
      ? { em: r.em, empresa: f.nome, cnpj: '', pasta: '', antes: f.diferencas || '', depois: f.parcial ? 'padrão (só nas Solicitações)' : 'padrão', desfeita: !!r.desfeita }
      : tipo === 'nomes'
      ? { em: r.em, empresa: f.empresa, cnpj: f.cnpj, pasta: f.pasta || '', antes: f.de, depois: f.para, desfeita: !!r.desfeita }
      : { em: r.em, empresa: f.empresa, cnpj: f.cnpj, pasta: f.nome, antes: f.nome, depois: r.comConteudo ? 'lixeira (com conteúdo)' : 'lixeira (vazia)', desfeita: false });
  }
  return out;
}
const dataHora = iso => { const d = new Date(iso); return isNaN(d) ? '' : `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
function historicoCorrecoesHtml(tipo) {
  const l = linhasHistorico(tipo); if (!l.length) return '';
  if (tipo === 'notif') return historicoNotifHtml(l);
  const nomes = tipo === 'nomes', lim = 100;
  const linhas = l.slice(0, lim).map(x => `<tr${x.desfeita ? ' style="opacity:.7"' : ''}><td class="num" style="white-space:nowrap">${esc(dataHora(x.em))}</td><td>${esc(x.empresa)}</td>${nomes ? `<td class="col-sec">${esc(x.pasta || '—')}</td><td>${esc(x.antes)}</td><td><b>${esc(x.depois)}</b>${x.desfeita ? ' <span class="badge s-warn">desfeita</span>' : ''}</td>` : `<td>${esc(x.pasta)}</td><td>${esc(x.depois)}</td>`}</tr>`).join('');
  const cab = nomes ? '<th>Quando</th><th>Empresa</th><th class="col-sec">Pasta</th><th>Nome antes</th><th>Nome depois</th>' : '<th>Quando</th><th>Empresa</th><th>Pasta</th><th>Destino</th>';
  return `<div class="pl-bar"><div><span class="pl-t">${nomes ? 'Nomes corrigidos' : 'Pastas enviadas para a lixeira'}</span><span class="muted"> · ${l.length} no histórico</span></div><button type="button" class="btn btn-sm" data-hist-csv="${tipo}">Baixar CSV</button></div>
    <div class="pl-corpo"><details><summary class="pl-mais" style="cursor:pointer;color:var(--ink-2);padding:6px 0">Ver o histórico${l.length > lim ? ` (as ${lim} mais recentes; o CSV tem todas)` : ''}</summary><div class="tbl-wrap"><table class="pl-tab"><thead><tr>${cab}</tr></thead><tbody>${linhas}</tbody></table></div></details></div>`;
}
function baixarCsvLinhas(linhas, nome) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([paraCsv(linhas)], { type: 'text/csv;charset=utf-8' }));
  a.download = `${nome}-${new Date().toISOString().slice(0, 10)}.csv`; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  toast(`${linhas.length - 1} linhas exportadas`);
}
function historicoNotifHtml(l) {
  const linhas = l.slice(0, 100).map(x => `<tr${x.desfeita ? ' style="opacity:.7"' : ''}><td class="num" style="white-space:nowrap">${esc(dataHora(x.em))}</td><td>${esc(x.empresa)}</td><td>${esc(x.antes)}</td><td><b>${esc(x.depois)}</b>${x.desfeita ? ' <span class="badge s-warn">desfeita</span>' : ''}</td></tr>`).join('');
  return `<div class="pl-bar"><div><span class="pl-t">Notificações colocadas no padrão</span><span class="muted"> · ${l.length} no histórico</span></div><button type="button" class="btn btn-sm" data-hist-csv="notif">Baixar CSV</button></div>
    <div class="pl-corpo"><details><summary style="cursor:pointer;color:var(--ink-2);padding:6px 0">Ver o histórico</summary><div class="tbl-wrap"><table class="pl-tab"><thead><tr><th>Quando</th><th>Funcionário</th><th>O que estava diferente</th><th>Ficou</th></tr></thead><tbody>${linhas}</tbody></table></div></details></div>`;
}
// ---- Anexar não reconhecidos: tirar a permissão no Gestta (Josué, 30/11/2026: "quero que coloque uma função na qual tire a permissão desses
// analistas"). Rota mapeada pelo modo aprender (PUT admin/v2/company/user/{id}/permission); travas em src/gestta-permissao.js. ----
const primeiraPerm = () => !E.correcoesPerm.rodadas.some(r => r.feitos.length);
const ultimaPerm = () => { const l = E.correcoesPerm.rodadas.filter(r => r.feitos.length && !r.desfeita); return l.length ? l[l.length - 1] : null; };
function tirarPermHtml() {
  const linhas = falta('permissoes') ? [] : data('permissoes');
  if (!linhas.length && !ultimaPerm()) return '';
  const botao = linhas.length && E.gsnap && E.gsnap.permissao ? `<button type="button" class="btn btn-primary btn-sm" data-tirar-perm>${E.corrigindo ? 'Parar' : primeiraPerm() ? 'Tirar de 1 (teste)' : `Tirar de ${Math.min(linhas.length, MAX_RODADA)}`}</button>` : '';
  const desfazer = ultimaPerm() && !E.corrigindo ? `<button type="button" class="btn btn-sm" data-devolver-perm>Devolver a última rodada (${ultimaPerm().feitos.length})</button>` : '';
  return `<div class="pl-bar"><div><span class="pl-t">Tirar a permissão no Gestta</span><span class="muted"> · ${linhas.length} com a permissão</span></div><span style="display:inline-flex;gap:8px">${desfazer}${botao}</span></div>
    <p class="note-txt" style="margin:0 16px 8px">Tira só a permissão <span class="num">${esc((E.gsnap && E.gsnap.permissao) || '—')}</span> de cada um, um por vez, conferindo o cadastro antes; as outras permissões ficam como estão e administradores nunca são mexidos. ${primeiraPerm() ? 'A primeira vez tira de <b>só 1</b>, para você conferir no Gestta.' : ''} Dá para devolver.</p>`;
}
function historicoPermHtml() {
  const l = []; for (const r of E.correcoesPerm.rodadas.slice().reverse()) for (const f of (r.feitos || []).slice().reverse()) l.push({ em: r.em, nome: f.nome, tirou: (f.tirou || []).join(', '), desfeita: !!r.desfeita });
  if (!l.length) return '';
  const linhas = l.slice(0, 100).map(x => `<tr${x.desfeita ? ' style="opacity:.7"' : ''}><td class="num" style="white-space:nowrap">${esc(dataHora(x.em))}</td><td>${esc(x.nome)}</td><td><span class="num">${esc(x.tirou)}</span>${x.desfeita ? ' <span class="badge s-warn">devolvida</span>' : ''}</td></tr>`).join('');
  return `<div class="pl-bar"><div><span class="pl-t">Permissões tiradas</span><span class="muted"> · ${l.length} no histórico</span></div></div>
    <div class="pl-corpo"><details><summary style="cursor:pointer;color:var(--ink-2);padding:6px 0">Ver o histórico</summary><div class="tbl-wrap"><table class="pl-tab"><thead><tr><th>Quando</th><th>Funcionário</th><th>Permissão tirada</th></tr></thead><tbody>${linhas}</tbody></table></div></details></div>`;
}
// troca o sim/não na última leitura do Gestta guardada (sem reler): é o que o monitor mostra até a próxima leitura
async function aplicarPermNaLeitura(ids, valor) {
  try {
    const x = (await chrome.storage.local.get('monitor-gestta'))['monitor-gestta']; if (!x || !Array.isArray(x.users)) return;
    const s = new Set(ids); x.users.forEach(u => { if (u && s.has(u.id)) u.anexaNaoReconhecido = valor; });
    await chrome.storage.local.set({ 'monitor-gestta': x }); E.gsnap = x;
  } catch (e) { /* a próxima leitura acerta */ }
}
async function guardarPerm() { try { E.correcoesPerm.rodadas = E.correcoesPerm.rodadas.slice(-20); await chrome.storage.local.set({ 'monitor-correcoes-perm': E.correcoesPerm }); } catch (e) { /* só o registro */ } }
async function tirarPermAgora(botao, soId = null) {
  if (E.lendoPerm && !E.corrigindo) return toast('Espere a leitura das permissões terminar (alguns segundos).', 'warn');      // 0.45.25: a leitura em curso regravava a permissão que acabou de sair
  if (E.corrigindo) { if (soId) return toast('Espere a correção em andamento terminar.', 'warn'); E.corrigindo.parar = true; botao.textContent = 'Parando…'; return; }
  const codigo = E.gsnap && E.gsnap.permissao; if (!codigo) return toast('A permissão ainda não foi identificada no Gestta.', 'warn');
  const todas = data('permissoes').filter(r => r.id && (!soId || r.id === soId)); if (!todas.length) return;
  const primeira = !soId && primeiraPerm(), itens = primeira ? todas.slice(0, 1) : todas.slice(0, MAX_RODADA);
  const nomes = itens.slice(0, 10).map(i => `${i.nome} (${papelGestta(i.role)}${i.setor ? ' · ' + i.setor : ''})`).join('\n');
  const okc = await confirmModal({ title: `Tirar a permissão de ${itens.length} funcionário${itens.length === 1 ? '' : 's'} no Gestta?`, ok: 'Tirar a permissão', extra: itens.length === 1 ? 'Ver aqui' : '',
    text: `Permissão que sai: ${codigo}${E.gsnap.permissaoConfigurada ? '' : ' (achada pelo nome: confira se é a de anexar documentos não reconhecidos)'}\n\n${nomes}${itens.length > 10 ? `\n… e mais ${itens.length - 10}` : ''}\n\n${primeira ? 'Primeira vez: só este, para você conferir no Gestta antes de continuar. ' : ''}Um por vez, conferindo o cadastro antes; as outras permissões não mudam. Dá para devolver.` });
  if (okc === 'extra') return verDaConfirmacao('permissoes', data('permissoes').find(r => r.id === itens[0].id) || itens[0], okc);
  if (!okc) return;
  E.corrigindo = { parar: false };      // 0.45.25: já vale antes das esperas de aba e de rede (antes duas rodadas podiam começar juntas)
  let escrever, ler; try { [escrever, ler] = [await criarEscritorGestta(), await criarLeitorGestta()]; } catch (e) { E.corrigindo = null; registrarErro('correcao', e); return toast(textoErro(e), 'warn'); }
  render(false);
  const cart = cartaoAndamento('Tirando a permissão no Gestta', itens, i => i.nome);
  let r; try { r = await tirarPermissao(itens.map(i => ({ id: i.id, nome: i.nome })), codigo, { ler: url => ler('GET', url), escrever, parar: () => E.corrigindo && E.corrigindo.parar, onProgresso: cart.passo }); } catch (e) { E.corrigindo = null; cart.terminou(); render(false); return toast('A rodada parou por um erro: ' + String((e && e.message) || e).slice(0, 120) + '. Confira o Onvio/Gestta antes de repetir.', 'warn'); }      // 0.45.19: nunca deixa `corrigindo` preso
  E.corrigindo = null; cart.terminou();
  if (r.feitos.length) {
    E.correcoesPerm.rodadas = [...E.correcoesPerm.rodadas, { em: new Date().toISOString(), permissao: codigo, feitos: r.feitos, falhas: r.falhas.length, parou: r.parou }];
    await guardarPerm(); await aplicarPermNaLeitura(r.feitos.map(f => f.id), false);
  }
  const jaSem = r.falhas.filter(f => f.motivo === 'ja-sem'); if (jaSem.length) await aplicarPermNaLeitura(jaSem.map(f => f.id), false);   // tirada direto no Gestta: sai da lista
  const motivo = r.falhas.length ? ` ${r.falhas.length} não alterado${r.falhas.length === 1 ? '' : 's'}: ${MOTIVOS_PERM[r.falhas[0].motivo] || r.falhas[0].motivo}.` : '';
  toast(`Permissão tirada de ${r.feitos.length} funcionário${r.feitos.length === 1 ? '' : 's'}.${r.parou === 'sem-permissao' ? ' O Gestta recusou por falta de permissão: parei.' : r.parou === 'erros' ? ' Parei depois de 3 erros seguidos.' : r.parou === 'conferencia' ? ' A resposta do Gestta não bateu: devolvi a lista de antes e parei.' : ''}${motivo}${primeira && r.feitos.length ? ` Confira no Gestta as permissões de ${itens[0].nome}. Se estiver certo, clique de novo para os demais.` : ''}`, r.feitos.length ? 'ok' : 'warn');
  recompute(); renderNav(); render(false);
}
async function devolverPermAgora() {
  const rod = ultimaPerm(); if (!rod) return;
  const okc = await confirmModal({ title: `Devolver a permissão a ${rod.feitos.length} funcionário${rod.feitos.length === 1 ? '' : 's'}?`, ok: 'Devolver', text: `${rod.feitos.slice(0, 10).map(f => f.nome).join('\n')}${rod.feitos.length > 10 ? `\n… e mais ${rod.feitos.length - 10}` : ''}\n\nCada um volta a ter ${rod.permissao || 'a permissão'}, só se ainda estiver sem ela; as outras permissões não mudam.` });
  if (!okc) return;
  E.corrigindo = { parar: false };      // 0.45.25: já vale antes das esperas de aba e de rede (antes duas rodadas podiam começar juntas)
  let escrever, ler; try { [escrever, ler] = [await criarEscritorGestta(), await criarLeitorGestta()]; } catch (e) { E.corrigindo = null; registrarErro('correcao', e); return toast(textoErro(e), 'warn'); }
  render(false);
  const cart = cartaoAndamento('Devolvendo a permissão no Gestta', rod.feitos.slice().reverse(), f => f.nome);
  let r; try { r = await devolverPermissao(rod.feitos, { ler: url => ler('GET', url), escrever, parar: () => E.corrigindo && E.corrigindo.parar, onProgresso: cart.passo }); } catch (e) { E.corrigindo = null; cart.terminou(); render(false); return toast('A rodada parou por um erro: ' + String((e && e.message) || e).slice(0, 120) + '. Confira o Onvio/Gestta antes de repetir.', 'warn'); }      // 0.45.19: nunca deixa `corrigindo` preso
  E.corrigindo = null; cart.terminou(); rod.desfeita = !r.parou; if (r.parou) rod.feitos = rod.feitos.filter(f => !r.feitos.some(x => (x.docId || x.id || x.contato) === (f.docId || f.id || f.contato))); await guardarPerm();
  if (r.feitos.length) await aplicarPermNaLeitura(r.feitos.map(f => f.id), true);
  toast(`Permissão devolvida a ${r.feitos.length} funcionário${r.feitos.length === 1 ? '' : 's'}.${r.falhas.length ? ` ${r.falhas.length} não foram mexidos: ${MOTIVOS_PERM[r.falhas[0].motivo] || r.falhas[0].motivo}.` : ''}`, r.feitos.length ? 'ok' : 'warn');
  recompute(); renderNav(); render(false);
}
// ---- Notificações: colocar quem está fora do padrão igual ao usuário modelo (só a seção Solicitações de Serviço) ----
const primeiraNotif = () => !E.correcoesNotif.rodadas.some(r => r.feitos.length);
const ultimaNotif = () => { const l = E.correcoesNotif.rodadas.filter(r => r.feitos.length && !r.desfeita); return l.length ? l[l.length - 1] : null; };
function corrigirNotifHtml() {
  const linhas = data('notificacoes').filter(r => r.situacao === 'difere'), alvo = corpoDoPadrao(E.nsnap && E.nsnap.modelo && E.nsnap.modelo.campos);
  if (!linhas.length && !ultimaNotif()) return '';
  const botao = linhas.length && alvo ? `<button type="button" class="btn btn-primary btn-sm" data-corrigir-notif>${E.corrigindo ? 'Parar' : primeiraNotif() ? 'Colocar 1 no padrão (teste)' : `Colocar ${Math.min(linhas.length, MAX_RODADA)} no padrão`}</button>` : '';
  const desfazer = ultimaNotif() && !E.corrigindo ? `<button type="button" class="btn btn-sm" data-desfazer-notif>Desfazer a última rodada (${ultimaNotif().feitos.length})</button>` : '';
  return `<div class="pl-bar"><div><span class="pl-t">Colocar no padrão</span><span class="muted"> · ${linhas.length} fora do padrão${!alvo && linhas.length ? ' · o padrão do modelo está incompleto: leia as notificações de novo' : ''}</span></div><span style="display:inline-flex;gap:8px">${desfazer}${botao}</span></div>
    <p class="note-txt" style="margin:0 16px 8px">Deixa as opções de Solicitações de Serviço de cada um iguais às do modelo, um por vez, conferindo antes. CND, BOX-e, documentos e OnBalance não são mexidos. ${primeiraNotif() ? 'A primeira vez corrige <b>só 1</b>, para você conferir no Onvio.' : ''} Dá para desfazer.</p>`;
}
async function aplicarNotifNaLeitura(contatos, alvo, voltar) {
  try {
    const x = (await chrome.storage.local.get('monitor-notificacoes'))['monitor-notificacoes']; if (!x || !Array.isArray(x.itens)) return;
    const mapa = new Map(contatos.map(c => [c.contato, c.cfg]));
    x.itens.forEach(i => { if (i && mapa.has(i.contato)) i.cfg = { ...(i.cfg || {}), ...(voltar ? mapa.get(i.contato) : alvo) }; });
    await chrome.storage.local.set({ 'monitor-notificacoes': x });
  } catch (e) { /* a próxima leitura acerta */ }
}
async function corrigirNotifAgora(botao, soContato = null) {
  if (E.corrigindo) { if (soContato) return toast('Espere a correção em andamento terminar.', 'warn'); E.corrigindo.parar = true; botao.textContent = 'Parando…'; return; }
  const alvo = corpoDoPadrao(E.nsnap && E.nsnap.modelo && E.nsnap.modelo.campos); if (!alvo) return toast('O padrão do usuário modelo ainda não foi lido por completo.', 'warn');
  const todas = data('notificacoes').filter(r => r.situacao === 'difere' && (!soContato || r.contato === soContato)); if (!todas.length) return;
  const primeira = !soContato && primeiraNotif(), itens = primeira ? todas.slice(0, 1) : todas.slice(0, MAX_RODADA);
  const amostra = itens.slice(0, 8).map(i => `${i.nome}\nDiferente: ${i.motivo}`).join('\n\n');
  // um funcionário só: "Ver no portal" na própria confirmação (Josué, 30/11/2026: "antes de enviar ter a opção de ver no portal, no qual já
  // abria a tela do analista mostrando as configurações de notificações"); a volta pelo quadro do Onvio reabre esta confirmação
  const okc = await confirmModal({ title: `Colocar ${itens.length} funcionário${itens.length === 1 ? '' : 's'} no padrão de notificações?`, ok: 'Colocar no padrão', extra: itens.length === 1 ? 'Ver aqui' : '', extra2: itens.length === 1 ? 'Ver no Onvio' : '', text: `${amostra}${itens.length > 8 ? `\n\n… e mais ${itens.length - 8}` : ''}\n\nAs opções de Solicitações de Serviço ficam iguais às de ${E.nsnap.modelo.nome}. ${primeira ? 'Primeira vez: só este, para você conferir no Onvio antes de continuar. ' : ''}Um por vez, conferindo antes. Dá para desfazer.${itens.length === 1 ? `\n\nVer no portal: abre no Onvio a tela de notificações de ${itens[0].nome} como está hoje, antes de você confirmar.` : ''}` });
  if (okc === 'extra' || okc === 'extra2') { const ch = `notificacoes:${idLinha('notificacoes', itens[0])}`; verAlvos.set(ch, alvoDe('notificacoes', itens[0])); verLinhas.set(ch, itens[0]); if (okc === 'extra') return verAqui(ch); await verNoPortal(ch); return corrigirNotifAgora(botao, soContato); }      // 0.45.18: durante a espera a confirmação continua aberta na linha do funcionário
  if (!okc) return;
  E.corrigindo = { parar: false };      // 0.45.25: já vale antes das esperas de aba e de rede (antes duas rodadas podiam começar juntas)
  let escrever, ler; try { [escrever, ler] = [await criarEscritor(), await criarFetcher()]; } catch (e) { E.corrigindo = null; registrarErro('correcao', e); return toast(textoErro(e), 'warn'); }
  render(false);
  const cart = cartaoAndamento('Colocando no padrão de notificações', itens, i => i.nome);
  let r; try { r = await corrigirNotificacoes(itens.map(i => ({ nome: i.nome, contato: i.contato, diferencas: i.motivo })), alvo, { ler, escrever, parar: () => E.corrigindo && E.corrigindo.parar, onProgresso: cart.passo }); } catch (e) { E.corrigindo = null; cart.terminou(); render(false); return toast('A rodada parou por um erro: ' + String((e && e.message) || e).slice(0, 120) + '. Confira o Onvio/Gestta antes de repetir.', 'warn'); }      // 0.45.19: nunca deixa `corrigindo` preso
  E.corrigindo = null; cart.terminou();
  if (r.feitos.length) {
    const dif = new Map(itens.map(i => [i.contato, i.motivo]));
    E.correcoesNotif.rodadas = [...E.correcoesNotif.rodadas, { em: new Date().toISOString(), feitos: r.feitos.map(f => ({ ...f, diferencas: dif.get(f.contato) || '' })), falhas: r.falhas.length, parou: r.parou }].slice(-20);
    try { await chrome.storage.local.set({ 'monitor-correcoes-notif': E.correcoesNotif }); } catch (e) { /* só o registro */ }
    await aplicarNotifNaLeitura(r.feitos.map(f => ({ contato: f.contato })), alvo, false);
  }
  // quem a conferência achou já no padrão (ex.: a pessoa salvou direto no Onvio depois do Ver no portal) sai da lista: a leitura guardada era de antes
  const jaNoPadrao = r.falhas.filter(f => f.motivo === 'ja-no-padrao');
  if (jaNoPadrao.length) await aplicarNotifNaLeitura(jaNoPadrao.map(f => ({ contato: f.contato })), alvo, false);
  if (!r.feitos.length && jaNoPadrao.length && jaNoPadrao.length === r.falhas.length) {
    toast(`${jaNoPadrao.length === 1 ? itens[0].nome + ' já estava' : jaNoPadrao.length + ' funcionários já estavam'} no padrão no Onvio (conferi agora). Tirei da lista.`);
    recompute(); renderNav(); render(false); return;
  }
  const motivo = r.falhas.length ? ` ${r.falhas.length} não alterado${r.falhas.length === 1 ? '' : 's'}: ${MOTIVOS_NOTIF[r.falhas[0].motivo] || r.falhas[0].motivo}.` : '';
  toast(`${r.feitos.length} funcionário${r.feitos.length === 1 ? '' : 's'} no padrão.${r.parou === 'sem-permissao' ? ' O Onvio recusou por falta de permissão: parei.' : r.parou === 'erros' ? ' Parei depois de 3 erros seguidos.' : ''}${motivo}${primeira && r.feitos.length ? ` Confira no Onvio as notificações de ${itens[0].nome}. Se estiver certo, clique de novo para os demais.` : ''}`, r.feitos.length ? 'ok' : 'warn');
  recompute(); renderNav(); render(false);
}
async function desfazerNotifAgora() {
  const rod = ultimaNotif(); if (!rod) return;
  const okc = await confirmModal({ title: `Desfazer ${rod.feitos.length} correção${rod.feitos.length === 1 ? '' : 'ões'} de notificações?`, ok: 'Desfazer', text: `${rod.feitos.slice(0, 8).map(f => f.nome).join('\n')}${rod.feitos.length > 8 ? `\n… e mais ${rod.feitos.length - 8}` : ''}\n\nCada um volta à configuração de antes, só se ainda estiver como a extensão deixou.` });
  if (!okc) return;
  E.corrigindo = { parar: false };      // 0.45.25: já vale antes das esperas de aba e de rede (antes duas rodadas podiam começar juntas)
  let escrever, ler; try { [escrever, ler] = [await criarEscritor(), await criarFetcher()]; } catch (e) { E.corrigindo = null; registrarErro('correcao', e); return toast(textoErro(e), 'warn'); }
  render(false);
  const cart = cartaoAndamento('Voltando as notificações', rod.feitos.slice().reverse(), f => f.nome);
  let r; try { r = await desfazerNotificacoes(rod.feitos, { ler, escrever, parar: () => E.corrigindo && E.corrigindo.parar, onProgresso: cart.passo }); } catch (e) { E.corrigindo = null; cart.terminou(); render(false); return toast('A rodada parou por um erro: ' + String((e && e.message) || e).slice(0, 120) + '. Confira o Onvio/Gestta antes de repetir.', 'warn'); }      // 0.45.19: nunca deixa `corrigindo` preso
  E.corrigindo = null; cart.terminou(); rod.desfeita = !r.parou; if (r.parou) rod.feitos = rod.feitos.filter(f => !r.feitos.some(x => (x.docId || x.id || x.contato) === (f.docId || f.id || f.contato)));
  try { await chrome.storage.local.set({ 'monitor-correcoes-notif': E.correcoesNotif }); } catch (e) { /* só o registro */ }
  if (r.feitos.length) { const antes = new Map(rod.feitos.map(f => [f.contato, f.antes])); await aplicarNotifNaLeitura(r.feitos.map(f => ({ contato: f.contato, cfg: antes.get(f.contato) })), null, true); }
  toast(`${r.feitos.length} funcionário${r.feitos.length === 1 ? '' : 's'} de volta à configuração de antes.${r.falhas.length ? ` ${r.falhas.length} já tinham mudado e não foram mexidos.` : ''}`, r.feitos.length ? 'ok' : 'warn');
  recompute(); render(false);
}
function baixarHistoricoCsv(tipo) {
  const l = linhasHistorico(tipo), nomes = tipo === 'nomes'; if (!l.length) return toast('Nada no histórico ainda', 'warn');
  if (tipo === 'notif') { const ls = [['Quando', 'Funcionário', 'O que estava diferente', 'Ficou', 'Desfeita']]; l.forEach(x => ls.push([dataHora(x.em), x.empresa, x.antes, x.depois, x.desfeita ? 'sim' : ''])); return baixarCsvLinhas(ls, 'notificacoes-no-padrao'); }
  const linhas = [nomes ? ['Quando', 'Empresa', 'CNPJ', 'Pasta', 'Nome antes', 'Nome depois', 'Desfeita'] : ['Quando', 'Empresa', 'CNPJ', 'Pasta', 'Destino']];
  l.forEach(x => linhas.push(nomes ? [dataHora(x.em), x.empresa, formatCnpj(x.cnpj), x.pasta, x.antes, x.depois, x.desfeita ? 'sim' : ''] : [dataHora(x.em), x.empresa, formatCnpj(x.cnpj), x.pasta, x.depois]));
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([paraCsv(linhas)], { type: 'text/csv;charset=utf-8' }));
  a.download = `${nomes ? 'nomes-corrigidos' : 'pastas-na-lixeira'}-${new Date().toISOString().slice(0, 10)}.csv`; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  toast(`${l.length} linhas exportadas`);
}
// 0.45.24 (desempenho): o plano de correção dos nomes (propostas de 10 a 14 mil linhas) era refeito a cada desenho e a cada contagem do menu, e com a leitura
// ao vivo isso passava de 300 ms várias vezes por minuto. Agora é feito uma vez por leitura, padrão e filtro (a conta é a mesma; só deixa de repetir).

function planoNomes() {
  const { re } = compilePattern(E.cfg.filePattern); if (!re) return { prontas: [], pendentes: [] };
  const docs = source().docs || [], filtro = `${state.setor}|${term()}`, c = E.planoCache;
  const mapas = v => { E.propostaNomes = new Map(v.prontas.map(p => [p.docId, p.novo])); E.origemNomes = new Map(v.prontas.map(p => [p.docId, p.de])); return v; };      // 0.45.25: sempre em dia, em qualquer aba (o Hoje e a gaveta liam mapas velhos)
  if (c.valor && c.lista === E.R.nomenclatura && c.filtro === filtro && c.padrao === E.cfg.filePattern && c.docs === docs) return c.valor === c.mapado ? c.valor : mapas(c.valor);
  const valor = mapas(planoDeCorrecao(data('nomenclatura'), re, docs));
  E.planoCache = { lista: E.R.nomenclatura, filtro, padrao: E.cfg.filePattern, docs, valor, mapado: valor };
  return valor;
}
function correcaoNomesHtml() {
  const linhas = data('nomenclatura'); if (!linhas.length || !real()) return '';
  const { re } = compilePattern(E.cfg.filePattern); if (!re) return '';
  const { prontas, pendentes } = planoNomes();
  const peloEnvio = prontas.filter(p => p.de === 'envio').length;
  const prev = prontas.slice(0, 40).map(r => `<tr><td><span class="emp">${esc(r.empresa)}</span></td><td class="col-sec">${esc(r.pasta)}</td><td>${esc(r.arquivo)}</td><td><b>${esc(r.novo)}</b> <span class="muted">· ${esc(ORIGEM_COMPETENCIA[r.de] || '')}</span></td></tr>`).join('');
  const por = {}; pendentes.forEach(x => { por[x.motivo] = (por[x.motivo] || 0) + 1; });
  const semId = por['sem-id'] || 0;      // leitura de antes da 0.23: sem o identificador do arquivo não dá para corrigir
  const pend = Object.entries(por).sort((a, b) => b[1] - a[1]).map(([m, n]) => `<span class="chip">${esc(MOTIVOS_SEM_PROPOSTA[m] || m)} <small>${n}</small></span>`).join('');
  return `<div style="padding:12px 16px;border-bottom:1px solid var(--border,#e5e7eb)"><h3 class="sub-h">Correção dos nomes <span class="count">${prontas.length}</span></h3>
    <p class="note-txt" style="margin:4px 0 8px"><b>${prontas.length}</b> ${prontas.length === 1 ? 'arquivo tem' : 'arquivos têm'} proposta de competência: do nome, da pasta ou, quando o nome não diz, pela data de envio${peloEnvio ? ` (<b>${peloEnvio}</b> pelo mês anterior ao envio: confira antes)` : ''}. <b>${pendentes.length}</b> precisam da sua decisão: ${pend || 'nenhum'}.</p>
    ${prontas.length ? `<details><summary class="btn btn-sm">Ver as propostas (${Math.min(40, prontas.length)} de ${prontas.length})</summary><div class="tbl-wrap"><table><thead><tr><th>Empresa</th><th class="col-sec">Pasta</th><th>Nome atual</th><th>Nome proposto</th></tr></thead><tbody>${prev}</tbody></table></div></details>` : ''}
    ${semId ? `<p class="note-txt" style="margin:8px 0 0"><b>${semId}</b> arquivo${semId === 1 ? '' : 's'} com proposta ${semId === 1 ? 'está' : 'estão'} sem o identificador do Onvio (leitura antiga). Rode <b>Coletar do Onvio</b> de novo para liberar o botão Corrigir.</p>` : ''}
    <div class="row" style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">${prontas.length ? `<button type="button" class="btn btn-primary" data-corrigir-nomes>${E.corrigindo ? 'Parar a correção' : (primeiraCorrecao() ? 'Corrigir 1 arquivo (teste)' : `Corrigir ${Math.min(prontas.length, MAX_NOMES)} arquivo${Math.min(prontas.length, MAX_NOMES) === 1 ? '' : 's'}${prontas.length > MAX_NOMES ? ` (de ${prontas.length})` : ''}`)}</button>` : ''}${ultimaRodada() && !E.corrigindo ? `<button type="button" class="btn" data-desfazer-nomes>Desfazer a última rodada (${ultimaRodada().feitos.length})</button>` : ''}</div>
    <p class="note-txt" style="margin:8px 0 0">Cada arquivo é conferido no Onvio antes e renomeado <b>um por vez</b>; nada é excluído nem movido. ${primeiraCorrecao() ? 'A primeira vez corrige <b>só 1 arquivo</b>, para você conferir no Onvio antes de continuar.' : ''}${E.correcoes.rodadas.length ? ` Já corrigidos: ${E.correcoes.rodadas.reduce((s, r) => s + r.feitos.length, 0)}.` : ''}</p></div>`;
}
function resumoDiaHtml() {
  const r = resumoDoDia(E.hist, new Date());
  if (!E.hist || !(E.hist.serie || []).length) return '';
  const nome = k => (TABS[k] ? TABS[k].label : k);
  const novas = r.novas.filter(x => TABS[x.k]);
  const linhas = novas.map(x => `<button type="button" class="step ${TABS[x.k].sev}" data-go="${x.k}"><i class="dot"></i><div><b>${x.n} ${x.n === 1 ? 'novo' : 'novos'} em ${esc(nome(x.k))}</b><small>${esc(x.textos.join(' · '))}${x.n > x.textos.length ? ` · e mais ${x.n - x.textos.length}` : ''}</small></div></button>`).join('');
  const mud = r.variacao.filter(e => TABS[e.k]).map(e => `<span class="chip" title="${esc(nome(e.k))}: ${e.agora} agora">${esc(nome(e.k))} <small>${e.delta > 0 ? '+' : '−'}${Math.abs(e.delta)}</small></span>`).join('');
  return `<section class="card"><h2>Resumo do dia${novas.length ? ` <span class="count">${novas.reduce((s, x) => s + x.n, 0)}</span>` : ''}</h2>${linhas || '<p class="muted" style="margin:6px 0 0">Nada novo nas últimas 24 horas.</p>'}${mud ? `<div class="inner" style="margin-top:8px"><span>Desde ontem:</span>${mud}</div>` : ''}</section>`;
}
function hojeHtml() {
  const n = total();
  const empresasComPend = new Set(contaveis().filter(k => k !== 'notificacoes').flatMap(k => data(k).map(r => r.cnpj))).size;
  const semLeitura = lendoSemDados() || (!!real() && !(real().qualidade.lidas > 0) && !real().lendo);
  if (semLeitura) return `<div class="card"><div class="empty"><b>${lendoSemDados() ? 'Lendo o Onvio…' : 'Nada foi lido ainda'}</b><p>${lendoSemDados() ? 'Os resultados aparecem aqui assim que as primeiras empresas forem lidas.' : 'A leitura do Onvio não trouxe nenhuma empresa. Veja o andamento em Coleta do Onvio.'}</p></div></div>`;
  // Uma linha de resumo, um número por monitor (clicar abre o monitor) e, embaixo, o que fazer e o que mudou. As tabelas ficam em cada monitor.
  const origem = real() ? (real().lendo ? 'lendo ao vivo' : 'coleta do Onvio') : 'dados de exemplo';
  const SUB = { nomenclatura: 'arquivos de cliente com nome fora do padrão', pastas: 'pastas fora da estrutura', semEnvio: 'clientes treinados sem usar o portal', notificacoes: 'funcionários fora do padrão', permissoes: 'funcionários com a permissão no Gestta' };
  const corrigiveis = k => {
    try {
      if (k === 'nomenclatura') return planoNomes().prontas.length;
      if (k === 'pastas') return gruposExcluiveis(data(k)).reduce((s, g) => s + g.itens.length, 0);
      if (k === 'permissoes') return E.gsnap && E.gsnap.permissao ? data(k).filter(r => r.id).length : 0;
      if (k === 'notificacoes') return corpoDoPadrao(E.nsnap && E.nsnap.modelo && E.nsnap.modelo.campos) ? data(k).filter(r => r.situacao === 'difere').length : 0;
    } catch (e) { /* só o número */ }
    return 0;
  };
  // Opção A com a barra da B (Josué, 27/11/2026): traço e fundo leve na cor da situação, ícone, etiqueta de situação e,
  // nos monitores que têm correção automática, a barra de quanto já está pronto para corrigir (azul).
  const SITUACAO = { 's-warn': 'Atenção', 's-soon': 'Atenção', 's-late': 'Atrasado' };
  const COM_CORRECAO = new Set(['nomenclatura', 'pastas', 'notificacoes', 'permissoes']);
  const kpis = `<div class="kpis">${KEYS.map(k => {
    const f = falta(k);
    if (f) return `<button type="button" class="kpi ${f.falhou ? 's-warn' : 's-lendo'}" data-go="${k}" aria-busy="${!f.falhou}"><span class="kpi-l"><span class="kpi-ic">${TABS[k].icon}</span>${esc(TABS[k].label)}</span><b class="kpi-n kpi-n-lendo">${f.falhou ? '—' : '<span class="gira" aria-hidden="true"></span>'}</b><span class="kpi-s">${esc(f.txt)}</span><span class="kpi-st"><i></i>${f.falhou ? 'Sem dados' : 'Lendo'}</span></button>`;
    const q = data(k).length, c = q ? corrigiveis(k) : 0, car = k === 'semEnvio' && !q ? emCarencia().length : 0, sev = q ? TABS[k].sev : car ? 's-pend' : 's-ok', fmtN = x => x.toLocaleString('pt-BR');
    const barra = q && COM_CORRECAO.has(k) ? `<span class="kpi-barra" title="Azul: já tem correção pronta"><b style="width:${c ? Math.max(2, Math.round(c / q * 100)) : 0}%"></b></span><span class="kpi-a${c ? '' : ' zero'}">${c ? `${fmtN(c)} de ${fmtN(q)} com correção pronta` : 'nenhum com correção pronta'}</span>` : '';
    return `<button type="button" class="kpi ${sev}" data-go="${k}"><span class="kpi-l"><span class="kpi-ic">${TABS[k].icon}</span>${esc(TABS[k].label)}</span><b class="kpi-n">${fmtN(q)}</b><span class="kpi-s">${q ? esc(SUB[k]) : k === 'semEnvio' && !E.cfg.trained.length && hubConferiu() ? (doPortal100() ? 'nenhuma empresa 100% no Portal' : 'nenhuma empresa 100% treinada e com contatos') : k === 'semEnvio' && car ? `${car} em carência: treinada${car === 1 ? '' : 's'} há menos de ${CARENCIA()} dias` : 'tudo no padrão'}</span><span class="kpi-st"><i></i>${q ? SITUACAO[TABS[k].sev] || 'Atenção' : k === 'semEnvio' && car ? 'Em carência' : 'Em dia'}</span>${barra}</button>`;
  }).join('')}</div>`;
  const all = contaveis().flatMap(k => data(k).map(r => ({ k, r }))).sort((a, b) => (TABS[a.k].sev === 's-late' ? 0 : 1) - (TABS[b.k].sev === 's-late' ? 0 : 1));
  const steps = all.slice(0, 5).map(({ k, r }) => { const [a, b] = TABS[k].step(r); return `<div class="step-w"><button type="button" class="step ${TABS[k].sev}" data-go="${k}"><i class="dot"></i><div><b>${esc(a)}</b><small>${esc(b)}</small></div>${I.right}</button>${botaoVer(k, r)}</div>`; }).join('') || '<div class="empty"><b>Nada a acompanhar.</b></div>';
  const recados = recadosAtuais().filter(r => !state.dispensados.has(r.id));
  const notes = recados.length ? `<div class="card notes"><h2>${I.info} Recados</h2>${recados.map(r => `<div class="note"><div><b>${esc(r.titulo)}</b><p>${esc(r.texto)}</p></div><button type="button" data-dismiss="${r.id}" aria-label="Dispensar recado">${I.x}</button></div>`).join('')}</div>` : '';
  return `<div class="toolbar"><span class="grow muted">${n.toLocaleString('pt-BR')} pendências · ${Math.max(0, universo() - empresasComPend).toLocaleString('pt-BR')} de ${universo().toLocaleString('pt-BR')} empresas sem pendência · ${origem} ${hora()}</span><button class="btn" id="exp" type="button" title="Baixa as pendências que estão na tela (respeita busca e setor)">Exportar CSV</button></div>
    ${kpis}
    <div class="grid2"><div class="card"><h2>Próximos passos</h2>${steps}</div><div class="coluna">${resumoDiaHtml()}${notes}</div></div>`;
}

function render(animar = false) {
  if (E.sujo && (animar || !(real() && real().lendo && Date.now() - E.ultimoRecompute < 4000))) { E.sujo = false; recompute(); }      // dados chegaram enquanto a tela esperava: as contas são refeitas só agora (na leitura ao vivo, no máximo a cada 4 s)
  if (!animar && (state.view === 'config' || state.view === 'coleta') && ($('cfgRoot') || $('coletaRoot'))) return renderNav();      // 0.45.19: uma rodada em segundo plano não apaga o rascunho das Configurações nem solta a Coleta em andamento
  if (state.view === 'config') {
    $('title').textContent = 'Configurações';
    $('sub').textContent = 'Padrões e listas usados nas verificações';
    atualizarPill(); E.htmlAnt = ''; E.vistaAnt = 'config';
    $('view').innerHTML = '<div class="reveal" id="cfgRoot"></div>';
    renderConfig($('cfgRoot'), { toast, onSaved: c => { E.cfg = structuredClone(c); recompute(); renderNav(); } });
    return renderNav();
  }
  if (state.view === 'coleta') {
    $('title').textContent = 'Coleta do Onvio';
    $('sub').textContent = 'Leitura do portal pela sua sessão, só leitura';
    atualizarPill(); E.htmlAnt = ''; E.vistaAnt = 'coleta';
    $('view').innerHTML = '<div class="reveal" id="coletaRoot"></div>';
    renderColeta($('coletaRoot'), { toast, onChanged: async () => { E.snap = await loadSnapshot(); E.snapCompleto = (await loadSnapshotCompleto()) || E.snapCompleto; recompute(); renderNav(); atualizarPill(); } });
    return renderNav();
  }
  try { if (E.cfg && real()) planoNomes(); } catch (e) { /* só os mapas de propostas */ }
  const hoje = state.view === 'hoje';
  const envios = state.view === 'envios';
  $('title').textContent = hoje ? 'Hoje' : envios ? 'Últimos envios' : TABS[state.view].label;
  $('sub').textContent = hoje ? 'Portal do Cliente · ControlTax' : envios ? 'Quando cada empresa usou o portal pela última vez' : TABS[state.view].hint;
  atualizarPill();
  const html = hoje ? hojeHtml() : envios ? enviosHtml() : `<div class="toolbar"><span class="grow">${data(state.view).length} itens</span></div>${blockHtml(state.view)}`;
  // Atualização automática (leitura ao vivo): sem animação, sem perder a rolagem e sem refazer o que não mudou.
  if (!animar && html === E.htmlAnt && E.vistaAnt === state.view) return renderNav();
  const y = window.scrollY, guardado = animar ? null : guardarTela();
  E.htmlAnt = html; E.vistaAnt = state.view;
  $('view').innerHTML = `<div class="${animar ? 'reveal' : ''}">${html}</div>`;
  if (!animar) { window.scrollTo(0, y); voltarTela(guardado); }
  reaplicarVolta();
  const v = $('view');
  v.querySelectorAll('[data-mais]').forEach(e => e.addEventListener('click', () => { state.lim[e.dataset.mais] = (state.lim[e.dataset.mais] || LIM) + LIM; render(false); }));
  v.querySelectorAll('[data-go]').forEach(e => e.addEventListener('click', () => go(e.dataset.go)));
  v.querySelectorAll('[data-blk]').forEach(e => e.addEventListener('click', () => { state.open[e.dataset.blk] = !state.open[e.dataset.blk]; render(); }));
  v.querySelectorAll('[data-dismiss]').forEach(e => e.addEventListener('click', () => { state.dispensados.add(e.dataset.dismiss); render(); }));
  v.querySelectorAll('[data-puxar]').forEach(e => e.addEventListener('click', async () => {
    e.disabled = true; e.textContent = 'Perguntando ao Hub…';
    const r = await puxarTreinados();
    if (r.ok) { E.cfg = await loadConfig(); recompute(); renderNav(); render(false); toast(`${r.n} empresas treinadas puxadas do Hub`); } else { toast(r.msg || 'Não deu certo', 'warn'); e.disabled = false; e.textContent = 'Puxar do Hub agora'; }
  }));
  v.querySelectorAll('[data-env-classe]').forEach(e => e.addEventListener('click', () => { state.envClasse = e.dataset.envClasse; render(false); }));
  v.querySelectorAll('[data-env-trein]').forEach(e => e.addEventListener('click', () => { state.soTreinadas = e.dataset.envTrein === '1'; render(false); }));
  v.querySelectorAll('#exp').forEach(e => e.addEventListener('click', exportarCsv));
  v.querySelectorAll('[data-ver]').forEach(e => e.addEventListener('click', () => verAqui(e.dataset.ver)));
  ligarAcoes(v);
  v.querySelectorAll('[data-hist-csv]').forEach(e => e.addEventListener('click', () => baixarHistoricoCsv(e.dataset.histCsv)));
  v.querySelectorAll('[data-lixeira-conteudo]').forEach(e => e.addEventListener('click', () => enviarParaLixeiraAgora(e, e.dataset.lixeiraConteudo, true)));
  v.querySelectorAll('[data-lixeira-todas]').forEach(e => e.addEventListener('click', () => enviarParaLixeiraAgora(e, null)));
  v.querySelectorAll('[data-corrigir-nomes]').forEach(e => e.addEventListener('click', () => corrigirNomesAgora(e)));
  v.querySelectorAll('[data-desfazer-nomes]').forEach(e => e.addEventListener('click', desfazerNomesAgora));
  v.querySelectorAll('[data-avisar]').forEach(e => e.addEventListener('click', () => abrirAviso(e.dataset.avisar)));
  v.querySelectorAll('[data-sil]').forEach(e => e.addEventListener('click', () => abrirSilenciar(e.dataset.sil)));
  v.querySelectorAll('[data-sil-ver]').forEach(e => e.addEventListener('click', abrirSilenciadas));
  v.querySelectorAll('[data-clear]').forEach(e => e.addEventListener('click', () => { $('search').value = ''; state.setor = 'Todos'; render(); }));
  renderNav(); atualizarVerAqui();
}
// ---- Botões de ação de uma linha, ligados numa raiz (a lista ou o painel "Ver aqui"): os mesmos botões, os mesmos fluxos de confirmação ----
function ligarAcoes(raiz) {
  raiz.querySelectorAll('[data-lixeira]').forEach(e => e.addEventListener('click', () => enviarParaLixeiraAgora(e, e.dataset.lixeira)));
  raiz.querySelectorAll('[data-corrigir-um]').forEach(e => e.addEventListener('click', () => corrigirNomesAgora(e, { docId: e.dataset.corrigirUm })));
  raiz.querySelectorAll('[data-corrigir-manual]').forEach(e => e.addEventListener('click', () => corrigirManual(e, e.dataset.corrigirManual)));
  raiz.querySelectorAll('[data-lixeira-um]').forEach(e => e.addEventListener('click', () => enviarParaLixeiraAgora(e, e.dataset.nome, false, e.dataset.lixeiraUm)));
  raiz.querySelectorAll('[data-lixeira-um-conteudo]').forEach(e => e.addEventListener('click', () => enviarParaLixeiraAgora(e, e.dataset.nome, true, e.dataset.lixeiraUmConteudo)));
  raiz.querySelectorAll('[data-ler-perm]').forEach(e => e.addEventListener('click', () => lerPermAgora(false)));
  raiz.querySelectorAll('[data-perm-um]').forEach(e => e.addEventListener('click', () => tirarPermAgora(e, e.dataset.permUm)));
  raiz.querySelectorAll('[data-tirar-perm]').forEach(e => e.addEventListener('click', () => tirarPermAgora(e)));
  raiz.querySelectorAll('[data-devolver-perm]').forEach(e => e.addEventListener('click', devolverPermAgora));
  raiz.querySelectorAll('[data-notif-um]').forEach(e => e.addEventListener('click', () => corrigirNotifAgora(e, e.dataset.notifUm)));
  raiz.querySelectorAll('[data-corrigir-notif]').forEach(e => e.addEventListener('click', () => corrigirNotifAgora(e)));
  raiz.querySelectorAll('[data-desfazer-notif]').forEach(e => e.addEventListener('click', desfazerNotifAgora));
}

// ---- "Ver aqui" (0.45.0; Josué, 02/12/2026: "quero que a movimentação da extensão seja igual ao Control Onvio… que navegam pelo Onvio e Portal do Cliente de forma
// fluida, que nem é percebido, e sem precisar sair da extensão momento nenhum"): o olho da linha abre um painel DENTRO da extensão, sem levar a página do Onvio para
// outra tela. Mostra o que já foi lido (instantâneo), lê o arquivo na hora se a pessoa pedir e traz os mesmos botões de correção. "Abrir no Onvio" continua lá, como saída
// de propósito (a navegação antiga, com a barra do que vai mudar).
const TIT_VER = { nomenclatura: 'Arquivo fora do padrão', pastas: 'Pasta fora da estrutura', notificacoes: 'Notificações fora do padrão', semEnvio: 'Treinado sem envio', envios: 'Uso do portal', permissoes: 'Permissão no Gestta' };
      // { ch, k, blob }
const fmtDia = iso => iso ? fmt(String(iso).slice(0, 10)) : '—';
const linhaFato = (r1, r2) => `<div class="ver-fato"><span>${esc(r1)}</span><b>${r2}</b></div>`;
function fecharVerAqui() {
  const d = document.getElementById('verAqui'); if (d) d.remove();
  if (E.verAberto && E.verAberto.blob) { try { URL.revokeObjectURL(E.verAberto.blob); } catch (e) { /* nada */ } }
  E.verAberto = null; document.removeEventListener('keydown', escVerAqui); document.body.classList.remove('com-ver');
}
const escVerAqui = e => { if (e.key === 'Escape' && !document.querySelector('#overlay.open, dialog[open]')) fecharVerAqui(); };
function conteudoVerAqui(k, r) {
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
function verAqui(ch, { abrirArquivo = false } = {}) {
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
async function abrirArquivoAqui(r) {
  const alvo = document.getElementById('verArq'); if (!alvo) return;
  const b = await arquivoNoElemento(alvo, r);
  if (!b) return;
  if (!E.verAberto) { try { URL.revokeObjectURL(b); } catch (e) { /* nada */ } return; }      // fechou enquanto lia
  if (E.verAberto.blob) { try { URL.revokeObjectURL(E.verAberto.blob); } catch (e) { /* nada */ } }
  E.verAberto.blob = b;
}
// Depois de uma correção a linha some da lista: o painel diz isso em vez de mostrar botões que já não valem.
function atualizarVerAqui() {
  if (!E.verAberto) return;
  const k = E.verAberto.k, existe = verLinhas.has(E.verAberto.ch) && (k === 'envios' || data(k).some(x => `${k}:${idLinha(k, x)}` === E.verAberto.ch));
  const av = document.getElementById('verAviso'); if (!av) return;
  av.hidden = existe; if (!existe) { av.textContent = 'Este item já não está na lista: foi corrigido ou mudou na última leitura.'; document.querySelectorAll('#verAqui .ver-acoes button').forEach(b => { b.disabled = true; }); }
}
// Silenciar uma empresa em "Treinados sem envio": motivo e até quando (ou sem data). Vale só neste navegador; vencida a data, volta a ser acompanhada.
async function salvarSilenciadas(lista) {
  const c = { ...(await loadConfig()), silenciadas: lista }; const r = await saveConfig(c);
  if (!r.ok) { toast('Não foi possível salvar', 'warn'); return false; }
  E.cfg = c; recompute(); renderNav(); render(false); return true;
}
function dialogo(html) {
  document.querySelectorAll('dialog.sil-dlg').forEach(d => d.remove());
  const d = document.createElement('dialog'); d.className = 'sil-dlg'; d.innerHTML = html; document.body.appendChild(d);
  d.addEventListener('close', () => d.remove()); d.showModal(); return d;
}
function abrirSilenciar(cnpj) {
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
function abrirAviso(cnpj) {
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
function abrirSilenciadas() {
  const nome = c => ((E.cfg.trained || []).find(t => t.cnpj === c) || {}).empresa || formatCnpj(c);
  const lin = silAtivas().map(x => `<tr><td><span class="emp">${esc(nome(x.cnpj))}</span></td><td>${x.ate ? 'até ' + fmt(x.ate) : 'sem data'}</td><td>${esc(x.motivo || '—')}</td><td class="r"><button type="button" class="btn btn-sm" data-volta="${esc(x.cnpj)}">Voltar a acompanhar</button></td></tr>`).join('');
  const d = dialogo(`<div class="dlg-body" style="display:grid;gap:12px;min-width:min(640px,92vw)"><h2 style="margin:0">Empresas silenciadas</h2>
    ${lin ? `<div class="tbl-wrap"><table><thead><tr><th>Empresa</th><th>Silenciada</th><th>Motivo</th><th></th></tr></thead><tbody>${lin}</tbody></table></div>` : '<p class="note-txt">Nenhuma empresa silenciada agora.</p>'}
    <div class="row" style="display:flex;justify-content:flex-end"><button type="button" class="btn" id="sil-fecha">Fechar</button></div></div>`);
  d.querySelector('#sil-fecha').addEventListener('click', () => d.close());
  d.querySelectorAll('[data-volta]').forEach(b => b.addEventListener('click', async () => { if (await salvarSilenciadas((E.cfg.silenciadas || []).filter(x => x.cnpj !== b.dataset.volta))) { d.close(); toast('Voltou a ser acompanhada'); } }));
}
// Exportar o que está na tela (respeita busca e setor) para o Excel.
function exportarCsv() {
  const linhas = [['Monitor', 'Empresa ou funcionário', 'CNPJ', 'Detalhe']];
  contaveis().forEach(k => data(k).forEach(r => linhas.push([TABS[k].label, r.empresa || r.nome || '', r.cnpj ? formatCnpj(r.cnpj) : '', TABS[k].step(r)[1]])));
  if (linhas.length === 1) return toast('Nada para exportar neste filtro', 'warn');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([paraCsv(linhas)], { type: 'text/csv;charset=utf-8' }));
  a.download = `pendencias-portal-${new Date().toISOString().slice(0, 10)}.csv`; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  toast(`${linhas.length - 1} linhas exportadas`);
}
// Alertas: o que apareceu de novo desde a última vez e como cada monitor evolui (fase 6).
function abrirAlertas() {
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
function go(k) { fecharVerAqui(); state.view = k; render(true); window.scrollTo(0, 0); if (k === 'permissoes') lerPermAgora(true); }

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
// Por cima do Onvio (?camada=1): botão fechar, Esc e, se a pessoa ligou, coleta sozinha quando os dados estão velhos.
const camada = new URLSearchParams(location.search).get('camada') === '1';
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

// A leitura automática grava a coleta e o andamento no armazenamento: o painel acompanha sozinho, sem clique.
// Fluidez (0.43.7, no jeito do Control Onvio): as contas são refeitas uma vez por redesenho (nunca a cada aviso), o redesenho espera quem
// está mexendo na tela (clicando, rolando, digitando, com uma janela aberta) e guarda o que estava aberto e a rolagem de cada lista.

const marcarSujo = () => { E.sujo = true; };
['pointerdown', 'wheel', 'keydown', 'touchstart'].forEach(t => window.addEventListener(t, () => { E.mexeuEm = Date.now(); }, { passive: true, capture: true }));
function ocupada() {
  if (Date.now() - E.mexeuEm < 1200) return true;                                          // acabou de clicar, rolar ou digitar
  if (document.querySelector('#overlay.open, dialog[open]')) return true;                         // janela de confirmação aberta
  const a = document.activeElement;
  if (a && a !== $('search') && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && $('view').contains(a)) return true;
  const sel = window.getSelection && window.getSelection();
  return !!(sel && !sel.isCollapsed && String(sel).trim());                              // texto selecionado para copiar
}
function renderSuave() {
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
function guardarTela() {
  const v = $('view'); if (!v) return null;
  const chave = d => { const sm = d.querySelector('summary'); return (sm ? sm.textContent : '').replace(/\d+/g, '#').trim(); };
  const abertos = new Set([...v.querySelectorAll('details[open]')].map(chave));
  const rolagens = [...v.querySelectorAll('.tbl-wrap, .modal-corpo, [style*="overflow:auto"]')].map(e => [e.scrollTop, e.scrollLeft]);
  return { abertos, rolagens, chave };
}
function voltarTela(g) {
  if (!g) return;
  const v = $('view');
  v.querySelectorAll('details').forEach(d => { if (g.abertos.has(g.chave(d))) d.open = true; });
  [...v.querySelectorAll('.tbl-wrap, .modal-corpo, [style*="overflow:auto"]')].forEach((e, i) => { const r = g.rolagens[i]; if (r && (r[0] || r[1])) { e.scrollTop = r[0]; e.scrollLeft = r[1]; } });
}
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
