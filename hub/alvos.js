// Alvos do "Ver no portal": para cada linha, o endereço no Onvio, os botões de ação e a volta à linha de onde a pessoa saiu.
// (saiu do hub/hub.js na divisão em módulos; o comportamento é o mesmo)
import { formatCnpj } from '../src/config.js';
import { copiarTexto } from '../src/copiar.js';
import { ORIGEM_COMPETENCIA } from '../src/corrigir-nomes.js';
import { corpoDoPadrao } from '../src/corrigir-notif.js';
import { textoErro } from '../src/erros.js';
import { PORTAL_INICIO, urlDoOnvio } from '../src/ver-portal.js';
import { E } from './estado.js';
import { TABS, state, textoConteudoPasta } from './abas.js';
import { LIM, data, real, term } from './fontes.js';
import { render } from './telas.js';
import { toast } from './ui.js';
import { $, I, camada, esc, fmt } from './util.js';

// ---- "Ver no portal" (0.37.0; Josué, 27/11/2026: "ver no portal seria a extensão sair de cima do portal para o funcionário ver o que foi
// alterado antes de enviar a alteração"). Não abre link nem outra aba: a camada sai da frente e o Onvio que está por baixo vai até o item
// (src/overlay.js), com uma barra do que vai mudar; "Voltar e corrigir" volta a esta linha e abre a correção com a confirmação de sempre.
// O endereço é o que o próprio Onvio dá para cada pasta (staffCenterViewPath, guardado na leitura); o das notificações, o aprendido.
      // tela de notificações do Onvio e o modelo da tela de cada funcionário ({contato}), aprendidos pela camada (monitor-url-notif2)
export const lerUrlNotif = v => { E.urlNotifOnvio = v && v.direto === false ? '' : urlOnvio(v && v.url);      // só abre pelo menu: vai pelo Portal
  E.urlNotifPessoa = v && typeof v.pessoa === 'string' && v.pessoa.includes('{contato}') ? v.pessoa : ''; };
export const urlOnvio = urlDoOnvio;
export const verPasta = id => urlOnvio(real() && real().ver && real().ver[id]);
export function verEmpresaUrl(cnpj) {
  const m = (real() && real().verEmpresa) || {}; if (m[cnpj]) return urlOnvio(m[cnpj]);
  const raiz = String(cnpj || '').slice(0, 8), k = Object.keys(m).find(x => x.slice(0, 8) === raiz);      // matriz e filiais: qualquer estabelecimento do grupo
  return k ? urlOnvio(m[k]) : '';
}
export const celulaAcoes = (...partes) => `<span class="acoes">${partes.filter(Boolean).join('')}</span>`;
// ---- Botão de corrigir em cada linha (Josué, 27/11/2026) ----
      // docId -> nome proposto e de onde veio a competência (refeitos a cada desenho)
export const acaoNome = r => {
  if (!real() || !r.docId) return '<span class="muted" title="Leitura antiga, sem o identificador do arquivo: rode Coletar do Onvio">—</span>';
  if (r.pastaTipo && r.pastaTipo !== 'Folders') return '<span class="muted" title="Arquivo na raiz do departamento: a renomeação só foi mapeada para arquivos dentro de pastas">—</span>';
  const p = E.propostaNomes.get(r.docId);
  return p ? `<button type="button" class="btn btn-sm btn-acao" data-corrigir-um="${esc(r.docId)}" title="Renomear para: ${esc(p)} (${esc(ORIGEM_COMPETENCIA[E.origemNomes.get(r.docId)] || '')})">Corrigir</button>`
    : `<button type="button" class="btn btn-sm btn-acao suave" data-corrigir-manual="${esc(r.docId)}" title="Sem competência no nome, na pasta nem data de envio: você digita a competência">Corrigir…</button>`;
};
export const acaoPasta = r => {
  if (!real()) return '';
  if (r.pastaTipo !== 'Projects' || !r.pastaId) return '<span class="muted sem-acao" title="Leitura antiga, sem o identificador da pasta: clique em Coletar do Onvio para a extensão poder enviar à lixeira.">Colete de novo</span>';
  if (r.podeExcluir === false) return '<span class="muted sem-acao" title="O Onvio informa que o seu usuário não tem permissão para apagar esta pasta.">Sem permissão</span>';
  if (r.vazia === true) return `<button type="button" class="btn btn-sm btn-acao" data-lixeira-um="${esc(r.pastaId)}" data-nome="${esc(r.pasta)}">Enviar para a lixeira</button>`;
  // pasta com arquivos: o botão existe para qualquer nome (Josué, 30/11/2026: "a extensão tem que ser capaz de fazer tudo"); a confirmação
  // da própria linha, com o aviso de que tem arquivos, vale como autorização. Em lote, só os nomes liberados (Configurações).
  if (r.vazia === false) return `<button type="button" class="btn btn-sm btn-perigo" data-lixeira-um-conteudo="${esc(r.pastaId)}" data-nome="${esc(r.pasta)}" title="Esta pasta tem arquivos: ela e tudo dentro dela vão para a lixeira do Onvio (dá para restaurar de lá). Pede confirmação.">Lixeira</button>`;
  return '';
};
export const acaoPerm = r => r.id && E.gsnap && E.gsnap.permissao ? `<button type="button" class="btn btn-sm btn-acao" data-perm-um="${esc(r.id)}" title="Tira de ${esc(r.nome)} a permissão ${esc(E.gsnap.permissao)} no Gestta (pede confirmação)">Tirar a permissão</button>` : '';
export const acaoNotif = r => r.contato && corpoDoPadrao(E.nsnap && E.nsnap.modelo && E.nsnap.modelo.campos) ? `<button type="button" class="btn btn-sm btn-acao" data-notif-um="${esc(r.contato)}">Colocar no padrão</button>` : '';
// O que a barra do Onvio mostra para cada linha (só texto e o endereço; a barra confere de novo em src/ver-portal.js).
export const verAlvos = new Map();      // "lista:id" -> pedido, refeito a cada desenho
export const idLinha = (k, r) => k === 'permissoes' ? (r.id || r.nome) : k === 'nomenclatura' ? (r.docId || `${r.cnpj}|${r.pasta}|${r.arquivo}`) : k === 'pastas' ? (r.pastaId || `${r.cnpj}|${r.pasta}`) : k === 'notificacoes' ? (r.contato || r.nome) : r.cnpj;
export const empresaCnpj = r => `${r.empresa} · ${formatCnpj(r.cnpj)}`;
export const SEM_URL_PASTA = 'Ainda não tenho o endereço desta pasta no Onvio: rode Coletar do Onvio de novo, ou procure pela empresa e pela pasta acima.';
export const SEM_URL_EMPRESA = 'Ainda não tenho o endereço dos documentos desta empresa no Onvio: rode Coletar do Onvio de novo, ou procure pela empresa acima.';
export function alvoDe(k, r) {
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
export const verLinhas = new Map();      // "lista:id" -> a linha (para o painel "Ver aqui")
export const botaoVer = (k, r) => { const ch = `${k}:${idLinha(k, r)}`; verAlvos.set(ch, alvoDe(k, r)); verLinhas.set(ch, r); return `<button type="button" class="btn btn-sm ver-portal icone" data-ver="${esc(ch)}" aria-label="Ver aqui" title="Ver aqui: mostra o arquivo, a pasta ou os dados sem sair da extensão">${I.eye}</button>`; };
export async function verNoPortal(ch) {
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
export function irParaLinha(vt, tentativas = 0) {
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

export function reaplicarVolta() {
  const a = E.voltaAlvo; if (!a) return;
  if (Date.now() > a.ate || E.mexeuEm > a.t0) { E.voltaAlvo = null; return; }
  const btn = [...$('view').querySelectorAll('[data-ver]')].find(x => x.dataset.ver === `${a.k}:${a.id}`), tr = btn && btn.closest('tr'); if (!tr) return;
  const r = tr.getBoundingClientRect(); if (r.top < 60 || r.bottom > innerHeight - 60) tr.scrollIntoView({ block: 'center' });
}
export function focarLinha({ k, id, corrigir }, tentar) {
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
