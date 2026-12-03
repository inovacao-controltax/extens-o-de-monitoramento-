// "Ver no portal" (0.37.0; Josué, 27/11/2026: "ver no portal seria a extensão sair de cima do portal para o funcionário ver o que foi
// alterado antes de enviar a alteração"). Não abre outra aba: a camada sai da frente, o Onvio que está por baixo vai até o item e uma
// barra diz o que vai mudar, com Voltar e Voltar e corrigir. Aqui só as funções puras (sem chrome.*), usadas pela camada, pelo
// service worker, pelo painel e pelos testes: conferir o pedido, decidir como navegar e achar o nome do item no texto da tela.
export const TIPOS_VER = ['nomenclatura', 'pastas', 'semEnvio', 'envios', 'notificacoes'];
export const CHAVE_VER = 'monitor-ver';           // o pedido em andamento (sobrevive à recarga da página do Onvio), vale 2 min
export const VALIDADE_VER_MS = 2 * 60 * 1000;
// Notificações dos usuários do escritório (0.37.7; Josué, 27/11/2026: "ele tem que abrir o portal por baixo, ir em configurações, clicar na
// parte de notificações do escritório e achar o analista"). A rota settings/notifications do código antigo dá "Página não encontrada" no
// Onvio real; o caminho certo é o do menu. Começa por qualquer página do Portal do Cliente (todas têm o menu de cima, até a de erro).
export const PORTAL_INICIO = 'https://onvio.com.br/br-portal-do-cliente/';
export const ehPortal = pathname => /^\/br-portal-do-cliente(\/|$)/i.test(String(pathname || ''));
const semAcento = s => normalizar(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '');
/** O item "Configurações" do menu de cima do Portal do Cliente (só o texto exato, com ou sem a setinha). */
export const ehMenuConfig = t => /^configuracoes$/.test(semAcento(t).replace(/[^a-z]/g, ''));
/** O item do menu das notificações dos usuários do escritório ("Notificações do Escritório" e parecidos; nunca um texto longo). */
export const ehMenuNotif = t => { const v = semAcento(t); return v.length <= 80 && v.includes('notifica') && v.includes('escritorio'); };
/** A página de erro do Portal ("Página não encontrada", "Código do erro: 404"). */
export const ehPagina404 = t => /pagina nao encontrada|codigo do erro:?\s*404/.test(semAcento(String(t || '').slice(0, 5000)));
// Nome de pessoa na tela (0.37.10; Josué, 27/11/2026: "ele não achou o analista agora"): a lista do Onvio pode mostrar o nome com o do
// meio ("Clinton de Souza Lima"), em outra ordem ("LIMA, Clinton") ou sem acento. Vale quando todas as partes do nome procurado aparecem
// num texto curto (de, da, do… não contam).
const LIGA = new Set(['de', 'da', 'do', 'das', 'dos', 'e']);
export const partesDoNome = s => semAcento(s).split(/[^a-z0-9]+/).filter(t => t.length >= 2 && !LIGA.has(t));
export function casaNome(visivel, nome) {
  const v = semAcento(visivel).replace(/\s+/g, ' ').trim(), p = semAcento(nome).replace(/\s+/g, ' ').trim();
  if (!v || !p) return 0;
  if (v === p) return 2;
  const pp = partesDoNome(p), lv = partesDoNome(v), pv = new Set(lv);
  if (pp.length < 2 || v.length > p.length + 60 || !pp.every(t => pv.has(t))) return 0;
  return lv.length === pp.length && new Set(pp).size === pv.size ? 2 : 1;      // as mesmas partes (em qualquer ordem) = a pessoa; com partes a mais = parecido
}
/** Quantas partes do nome procurado um texto tem (para dizer o "mais parecido" quando não acha). */
export const partesEmComum = (visivel, nome) => { const pv = new Set(partesDoNome(visivel)); return partesDoNome(nome).filter(t => pv.has(t)).length; };
/** "Página 1 de 20" da paginação das grades do Onvio: { atual, total } (ou null). */
export function paginaDe(texto) {
  const m = /^p[aá]gina\s+(\d{1,4})\s+de\s+(\d{1,4})$/i.exec(String(texto || '').replace(/\s+/g, ' ').trim());
  if (!m) return null;
  const atual = +m[1], total = +m[2];
  return atual >= 1 && total >= atual && total <= 500 ? { atual, total } : null;
}
/** O rótulo "Ir a página" e o botão "Ir" da paginação. */
export const ehIrAPagina = t => /^ir a pagina$/.test(semAcento(t).replace(/\s+/g, ' ').trim());
export const ehBotaoIr = t => /^ir$/.test(semAcento(t).trim());
// ---- A tela de notificações do analista já no padrão (0.37.14; Josué, 30/11/2026: "quando eu clicar em ver no portal as configurações
// devem estar já configuradas no padrão") ----
// As 12 opções que a correção grava e onde ficam na tela "Notificações para {nome}" do Onvio (captura de 30/11/2026):
// seção (título "A cada …") + linha ("Via email" / "Via sistema") + o par "Todos os usuários / Somente desse usuário" (AllContacts).
export const OPCOES_PADRAO = ['newTicketEmail', 'newTicketSystem', 'newTopicEmail', 'newTopicEmailAllContacts', 'newTopicSystem', 'newTopicSystemAllContacts',
  'completedTopicEmail', 'completedTopicEmailAllContacts', 'completedTopicSystem', 'completedTopicSystemAllContacts', 'forwardedTopicEmail', 'forwardedTopicEmailAllContacts'];
/** Título de seção da tela: o começo do nome da opção ('newTicket'…), '' para uma seção que a correção não toca, null se não é título. */
export function secaoNotif(t) {
  const v = semAcento(t).replace(/\s+/g, ' ').trim();
  if (!/^(a cada|quando) /.test(v) || v.length > 90) return null;
  if (/^a cada nova solicitacao/.test(v)) return 'newTicket';
  if (/^a cada tramite realizado/.test(v)) return 'newTopic';
  if (/^a cada tramite concluido/.test(v)) return 'completedTopic';
  if (/^a cada vinculo de responsavel/.test(v)) return 'forwardedTopic';
  return '';
}
/** A linha "Via email" / "Via sistema": 'Email' | 'System' | ''. */
export function viaNotif(t) {
  const v = semAcento(t).replace(/\s+/g, ' ').trim();
  return /^via e-?mail$/.test(v) ? 'Email' : /^via sistema$/.test(v) ? 'System' : '';
}
/** O padrão que veio do painel, conferido: só as 12 opções, só sim/não (incompleto = nada). */
export function padraoSeguro(p) {
  if (!p || typeof p !== 'object') return null;
  const o = {}; for (const k of OPCOES_PADRAO) { if (typeof p[k] !== 'boolean') return null; o[k] = p[k]; }
  return o;
}
/** Campo de busca da tela (pela dica, pelo rótulo ou pelo nome do campo). */
export const ehCampoBusca = dica => /pesquis|busc|procur|filtr|nome/.test(semAcento(dica));
const txt = (v, max = 300) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '');

/** Endereço do Onvio do escritório (https, onvio.com.br, nunca a visão do cliente); caminho solto vira endereço do onvio.com.br. */
export function urlDoOnvio(caminho) {
  const c = String(caminho || '').trim(); if (!c || c.length > 600) return '';
  if (/^[a-z][a-z0-9+.-]*:/i.test(c) && !/^https:\/\//i.test(c)) return '';      // outro esquema (javascript:, http:, data:…) nunca
  let u; try { u = new URL(/^https?:/i.test(c) ? c : c.startsWith('/') ? 'https://onvio.com.br' + c : 'https://onvio.com.br/' + c); } catch (e) { return ''; }
  if (u.protocol !== 'https:' || u.hostname.toLowerCase() !== 'onvio.com.br' || u.username || u.password) return '';
  if (/^\/clientcenter(\/|$)/i.test(u.pathname)) return '';
  return u.href;
}

/** O pedido que vem do painel, conferido: só os campos conhecidos, só texto curto, endereço só do Onvio. */
export function alvoSeguro(a) {
  if (!a || typeof a !== 'object' || !TIPOS_VER.includes(a.k)) return null;
  const linhas = (Array.isArray(a.linhas) ? a.linhas : []).slice(0, 5)
    .map(l => (Array.isArray(l) ? [txt(l[0], 40), txt(l[1], 240)] : null)).filter(l => l && l[0] && l[1]);
  return { k: a.k, id: txt(a.id, 200), titulo: txt(a.titulo, 80), url: urlDoOnvio(a.url), linhas, mudanca: txt(a.mudanca, 240),
    destaque: txt(a.destaque, 200), acao: txt(a.acao, 40), semUrl: txt(a.semUrl, 240), copiado: a.copiado === true, roteiro: a.roteiro === 'notif' ? 'notif' : '',
    padrao: a.k === 'notificacoes' ? padraoSeguro(a.padrao) : null, modelo: txt(a.modelo, 80),
    ficar: a.ficar === true, origem: /^[a-zA-Z]{3,20}$/.test(String(a.origem || '')) ? String(a.origem) : '',
    rascunho: a.k === 'nomenclatura' && a.rascunho && txt(a.rascunho.novo, 200) ? { atual: txt(a.rascunho.atual, 200), novo: txt(a.rascunho.novo, 200) } : null };
}

/** Como levar a página do Onvio ao endereço: 'ficar' (já está ou não há endereço), 'hash' (mesma página, sem recarregar) ou 'abrir'. */
export function comoNavegar(atual, destino) {
  if (!destino) return 'ficar';
  let a, d; try { a = new URL(atual); d = new URL(destino); } catch (e) { return 'ficar'; }
  if (a.href === d.href) return 'ficar';
  return a.origin === d.origin && a.pathname === d.pathname && a.search === d.search && d.hash ? 'hash' : 'abrir';
}

/** O pedido guardado ainda vale nesta página? (até 2 min depois e na mesma página do endereço; sem endereço, em qualquer página do Onvio) */
export function pedidoValeAqui(guardado, href, agora = Date.now()) {
  if (!guardado || !guardado.alvo || typeof guardado.em !== 'number' || agora - guardado.em > VALIDADE_VER_MS || agora < guardado.em - 5000) return false;
  const u = guardado.alvo.url; if (!u) return true;
  // mesma aplicação do Onvio (staff, br-portal-do-cliente…): a página pode completar ou trocar o resto do endereço ao abrir
  const app = p => p.split('/').filter(Boolean)[0] || '';
  try { const a = new URL(href), d = new URL(u); return a.origin === d.origin && app(a.pathname) === app(d.pathname); } catch (e) { return false; }
}

export const normalizar = s => String(s || '').normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase();
/** O texto visível casa com o nome procurado? 2 = igual; 1 = contém (num texto curto) ou é o começo cortado com reticências; 0 = não. */
export function casaTexto(visivel, procurado) {
  const v = normalizar(visivel), p = normalizar(procurado);
  if (!p || !v) return 0;
  if (v === p) return 2;
  if (v.includes(p)) return v.length <= p.length + 40 ? 1 : 0;          // nome com data, tamanho ou ícone ao lado; nunca no meio de um parágrafo
  const semExt = p.replace(/\.[a-z0-9]{1,5}$/i, '');                       // o Onvio pode mostrar o nome sem a extensão (".zip", ".pdf")
  if (semExt !== p && semExt.length >= 4 && v.includes(semExt) && v.length <= semExt.length + 40) return 1;
  const corte = v.replace(/\s*(…|\.\.\.)$/, '');
  if (corte !== v && corte.length >= 8 && p.startsWith(corte)) return 1;
  return 0;
}

// 0.45.15: o nome e a pasta do arquivo vão junto, para achar a linha mesmo se o identificador não casar (leitura refeita)
const extraVolta = (arq, pasta) => ({ ...(txt(arq, 200) ? { arq: txt(arq, 200) } : {}), ...(txt(pasta, 200) ? { pasta: txt(pasta, 200) } : {}) });
/** Volta da camada para a extensão: a lista e a linha de onde a pessoa saiu (e se ela quer corrigir). */
export function voltaDaUrl(search) {
  const q = new URLSearchParams(search || ''); const k = q.get('volta');
  return TIPOS_VER.includes(k) ? { k, id: txt(q.get('linha') || '', 200), corrigir: q.get('corrigir') === '1', ...extraVolta(q.get('arq'), q.get('pasta')) } : null;
}
/** O pedaço do endereço do painel que leva à mesma linha (volta, linha, arq, pasta e, se vier do renomear, corrigir=1). Vazio sem linha ou se o pedido já passou de 20 min. */
export function paramsDaVolta(v, agora = Date.now()) {
  if (!v || !v.id || !TIPOS_VER.includes(v.k) || (v.em && agora - v.em > 20 * 60e3)) return '';
  return `&volta=${encodeURIComponent(v.k)}&linha=${encodeURIComponent(v.id)}${v.arq ? '&arq=' + encodeURIComponent(v.arq) : ''}${v.pasta ? '&pasta=' + encodeURIComponent(v.pasta) : ''}${v.rascunho ? '&corrigir=1' : ''}`;
}
/** Da barra do Onvio de volta ao painel: a linha, o nome e a pasta do arquivo (a linha "Pasta" do alvo) e se abre a confirmação. */
export function voltaDoAlvo(a, corrigir = false) {
  const l = ((a && a.linhas) || []).find(x => x[0] === 'Pasta');
  return { k: a.k, id: a.id, corrigir: !!corrigir, arq: (a && a.destaque) || '', pasta: l ? l[1] : '' };
}
export function voltaSegura(m) {
  return m && TIPOS_VER.includes(m.k) ? { k: m.k, id: txt(m.id, 200), corrigir: m.corrigir === true, ...extraVolta(m.arq, m.pasta) } : null;
}

// ---- Rascunho do renomear (0.39.0; Josué, 30/11/2026: "corrigir e ver rascunho… a tela do Onvio com as modificações feitas, sem ter enviado") ----
/** O item do menu de renomear (Gerenciar › Renomear / Editar nome). */
export const ehMenuGerenciar = t => /^gerenciar$/.test(semAcento(t).replace(/[^a-z]/g, ''));
export const ehItemRenomear = t => { const v = semAcento(t).replace(/\s+/g, ' ').trim(); return v.length <= 40 && /^(renomear|editar nome|alterar nome|renomear (arquivo|documento))$/.test(v); };
export const ehCancelar = t => /^cancelar$/.test(semAcento(t).trim());
/** O nome que o campo do Onvio espera: se ele mostra o nome sem a extensão, o nome novo também vai sem. */
export function nomeParaCampo(valorDoCampo, atual, novo) {
  const ext = n => { const m = /\.[a-z0-9]{1,5}$/i.exec(String(n || '')); return m ? m[0] : ''; };
  const v = String(valorDoCampo || '').trim(), e = ext(atual);
  if (e && v && normalizar(v) === normalizar(String(atual).slice(0, -e.length))) return String(novo).replace(new RegExp(e.replace('.', '\\.') + '$', 'i'), '');
  return String(novo);
}
