// Leitor do Gestta (Fase 5). SÓ LEITURA, lista fechada, e o token do Gestta NUNCA passa por aqui: o "bruto" injetado faz o fetch dentro
// da página (com o token que só existe lá) e devolve só { status, ct, body }. Segue as regras do Control Onvio para o Gestta:
// GET em api.gestta.com.br e um POST que só lê (busca de tarefas, usada só para contar). Do cadastro dos funcionários NADA sensível é
// guardado: tentativas e último login são descartados antes de qualquer uso. Das permissões, só UMA vira sim/não por pessoa: "anexar
// documentos não reconhecidos" (Josué, 30/11/2026: "nenhum analista ter permissão de anexar documentos não reconhecidos, a extensão tem
// que monitorar isso também"); a lista de permissões de cada um nunca é guardada (só os nomes das permissões que existem, sem dono).
import { AuthError, lerResposta, camposDe } from './onvio-reader.js';

export const GESTTA_API = 'https://api.gestta.com.br';
const ID24 = /^[0-9a-f]{24}$/i;
const SENSIVEL = /^(permissions?|attempts?|attempt|last_?login|password|senha|token|jwt|secret|revocation_?password)$/i;
const pausaPadrao = ms => new Promise(r => setTimeout(r, ms));

/** Só estas leituras: perfil, setores, lista de funcionários, detalhe de um funcionário e a busca de tarefas (contagem). */
export function leituraPermitida(metodo, url, corpo) {
  let u; try { u = new URL(url); } catch (e) { return false; }
  if (u.origin !== GESTTA_API || u.username || u.password) return false;
  const p = u.pathname.replace(/\/+$/, '');
  const m = String(metodo || 'GET').toUpperCase();
  if (m === 'GET') return p === '/core/company/user/me' || p === '/core/company/department' || p === '/admin/company/user' || /^\/admin\/company\/user\/[0-9a-f]{24}$/i.test(p);
  if (m === 'POST' && p === '/core/customer/task/search') {
    if (!corpo || typeof corpo !== 'object') return false;
    const OK = new Set(['page', 'limit', 'type', 'status', 'date_type', 'start_date', 'end_date', 'company_user', 'company_department']);
    return Object.keys(corpo).every(k => OK.has(k)) && Number(corpo.limit) <= 100;
  }
  return false;
}
/** Rota sem ids nem valores de consulta (para relatório). */
export const rotuloGestta = url => { try { const u = new URL(url); return u.pathname.replace(/[0-9a-f]{24}/gi, '{id}') + (u.search ? '?' + [...u.searchParams.keys()].join('&') : ''); } catch (e) { return String(url).slice(0, 60); } };

/**
 * Leitor com guarda: leitor(metodo, url, corpo) -> dados. bruto(metodo, url, corpo) -> {status, ct, body}.
 * Espera e tenta de novo em 503/429. Registra cada chamada (rota sem ids, ok/erro) em onChamada.
 */
export function criarLeitor(bruto, { onChamada, espera = pausaPadrao } = {}) {
  return async (metodo, url, corpo) => {
    if (!leituraPermitida(metodo, url, corpo)) throw new Error('leitura não permitida: ' + String(url).slice(0, 80));
    const t0 = Date.now(), rotulo = `${String(metodo).toUpperCase()} ${rotuloGestta(url)}`;
    try {
      let v = await bruto(metodo, url, corpo);
      if (v.status === 503) { await espera(800); v = await bruto(metodo, url, corpo); }
      if (v.status === 429) { await espera(3000); v = await bruto(metodo, url, corpo); }
      if (v.status === 0) throw new Error('falha de rede (' + String(v.body).slice(0, 80) + ')');
      if (v.semSessao) throw new AuthError('sem sessão do Gestta nesta aba (faça login)');
      const d = lerResposta(v);
      if (onChamada) onChamada({ rota: rotulo, ok: true, ms: Date.now() - t0 });
      return d;
    } catch (e) { if (onChamada) onChamada({ rota: rotulo, ok: false, erro: String(e && e.message || e).slice(0, 90), ms: Date.now() - t0 }); throw e; }
  };
}

const listaDe = d => Array.isArray(d) ? d : (d && (d.items || d.docs || d.data || d.content || d.results)) || [];

/** Funcionários ativos do escritório: só campos seguros. */
export async function listarFuncionarios(leitor, { pausa } = {}) {
  const por = new Map();
  for (let pagina = 1; pagina <= 20; pagina++) {
    const d = await leitor('GET', `${GESTTA_API}/admin/company/user?active=true&limit=100&page=${pagina}`);
    const lote = listaDe(d); let novos = 0;
    for (const x of lote) {
      const id = x && (x._id || x.id); if (!id || por.has(String(id))) continue;
      por.set(String(id), { id: String(id), nome: String(x.name || ''), email: String(x.email || ''), role: String(x.role || ''), ativo: x.active !== false,
        setores: (Array.isArray(x.company_departments) ? x.company_departments : []).map(s => String(s && (s.name || s) || '')).filter(Boolean), raiz: !!x.root });
      novos++;
    }
    const total = Number(d && (d.total || d.totalItems)) || 0;
    if (lote.length < 100 || !novos || (total && por.size >= total)) break;
    if (pausa) await pausa(150);
  }
  return [...por.values()];
}

// ---------- Permissão "anexar documentos não reconhecidos" ----------
/** Nomes das permissões ligadas no cadastro (array de textos, array de objetos ou objeto sim/não), em MAIÚSCULAS. */
export function codigosPermissao(det) {
  const p = det && (det.permissions ?? det.permission);
  const nome = x => String(x ?? '').trim().toUpperCase();
  let out = [];
  if (Array.isArray(p)) {
    for (const x of p) {
      if (typeof x === 'string') out.push(nome(x));
      else if (x && typeof x === 'object') {
        const n = x.name ?? x.key ?? x.code ?? x.permission ?? x.type ?? x.value;
        const liga = ['enabled', 'active', 'allowed', 'granted', 'checked'].find(k => typeof x[k] === 'boolean');
        if (typeof n === 'string' && (liga === undefined || x[liga])) out.push(nome(n));
      }
    }
  } else if (p && typeof p === 'object') for (const [k, v] of Object.entries(p)) { if (v === true) out.push(nome(k)); }
  return [...new Set(out.filter(Boolean))];
}
/** Pelo nome, as permissões que parecem "documento não reconhecido" (inglês ou português). */
export const PARECE_NAO_RECONHECIDO = /(UN|NOT_?|NON_?|NAO_?|N[AÃ]O_?)(RECOGNI[SZ]|RECONHEC|IDENTIF)|UNKNOWN_?(FILE|DOC)/i;
/**
 * Qual permissão é a do documento não reconhecido: a configurada em Coleta (vale mesmo se ninguém a tiver agora, que é o certo) ou a única
 * que parece pelo nome entre as que existem; senão ''.
 */
export function escolherPermissao(vistas, configurada = '') {
  const c = String(configurada || '').trim().toUpperCase();
  if (c) return c;
  const parecidas = vistas.filter(v => PARECE_NAO_RECONHECIDO.test(v));
  return parecidas.length === 1 ? parecidas[0] : '';
}
/** Administrador (ROLE_ADMIN ou dono) tem tudo pelo papel e não entra no monitor: ele vale para os analistas e gestores. */
export const ehAdministrador = u => !!u && (u.raiz === true || /ADMIN/i.test(String(u.role || '')));

// ---------- Configuração de notificação do funcionário ----------
const CAMINHO_NOTIF = /(notif|aviso|alert|e-?mail|mail|whats|push|sms|receb|receive)/i;
const FORTE = /(notif|aviso|alert|receb|receive)/i, TAREFA = /(task|tarefa)/i;
/** Todos os campos verdadeiro/falso (até 4 níveis) cujo nome lembra notificação. Só caminhos e o valor booleano; o resto do cadastro é ignorado. */
export function candidatosNotificacao(detalhe) {
  const out = [];
  const ver = (o, cam, prof) => {
    if (!o || typeof o !== 'object' || Array.isArray(o) || prof > 4) return;
    for (const [k, v] of Object.entries(o)) {
      if (SENSIVEL.test(k)) continue;
      const c = cam ? `${cam}.${k}` : k;
      if (typeof v === 'boolean') { if (CAMINHO_NOTIF.test(c)) out.push({ caminho: c, valor: v, forte: FORTE.test(c) && TAREFA.test(c) }); }
      else if (v && typeof v === 'object') ver(v, c, prof + 1);
    }
  };
  ver(detalhe, '', 0);
  return out;
}
/** Qual campo diz "recebe notificação de tarefa nova". Configurado vale; senão, só se houver UM candidato forte. */
export function escolherCampo(candidatos, configurado = '') {
  if (configurado && candidatos.some(c => c.caminho === configurado)) return configurado;
  const fortes = candidatos.filter(c => c.forte);
  return fortes.length === 1 ? fortes[0].caminho : '';
}
export function valorNoCaminho(detalhe, caminho) {
  let o = detalhe; for (const k of String(caminho).split('.')) { if (o == null || typeof o !== 'object') return null; o = o[k]; }
  return typeof o === 'boolean' ? o : null;
}

/** Tarefas abertas do funcionário: só o total da busca (1 item por chamada). */
export async function contarTarefasAtivas(leitor, idUsuario, janela) {
  const d = await leitor('POST', `${GESTTA_API}/core/customer/task/search`, { page: 1, limit: 1, type: ['RECURRENT', 'SERVICE_ORDER', 'ACCOUNTING'], status: ['OPEN', 'IMPEDIMENT'], date_type: 'DUE_DATE', ...janela, company_user: [idUsuario] });
  const n = d && (d.total ?? d.totalItems ?? d.count ?? (d.meta && d.meta.total));
  return Number.isFinite(Number(n)) && n !== null && n !== undefined ? Number(n) : null;
}
/** Janela larga em volta de hoje: do início do mês anterior ao fim do próximo. */
export function janelaAtiva(hoje = new Date()) {
  const a = hoje.getUTCFullYear(), m = hoje.getUTCMonth();
  const ini = new Date(Date.UTC(a, m - 1, 1, 3, 0, 0)), fim = new Date(Date.UTC(a, m + 2, 1, 2, 59, 59));
  return { start_date: ini.toISOString(), end_date: fim.toISOString() };
}

async function emParalelo(tarefas, n) {
  const out = new Array(tarefas.length); let i = 0, abortado = false;      // 0.45.26: uma tarefa que falha para as outras (antes seguiam lendo e batendo 401)
  await Promise.all(Array.from({ length: Math.min(n, tarefas.length) }, async () => { while (i < tarefas.length && !abortado) { const k = i++; try { out[k] = await tarefas[k](); } catch (e) { abortado = true; throw e; } } }));
  return out;
}

/**
 * Lê os funcionários e monta o que o monitor usa: { id, nome, email, setor, tarefasAtivas, notificaTarefa: true|false|null }.
 * notificaTarefa é null quando o campo da notificação ainda não foi identificado (a tela avisa, nunca chuta).
 * Perfil sem acesso ao cadastro (403) vira AuthError com mensagem clara.
 */
export async function lerFuncionarios(leitor, { campo = '', permissao = '', pausa, paralelo = 4, janela = janelaAtiva(), onProgresso } = {}) {
  let funcionarios;
  try { funcionarios = await listarFuncionarios(leitor, { pausa }); }
  catch (e) { if (e instanceof AuthError && /403/.test(e.message)) throw new AuthError('Seu acesso ao Gestta não inclui o cadastro de funcionários (precisa ser gestor ou administrador).'); throw e; }
  const ativos = funcionarios.filter(f => f.ativo);
  let feito = 0, campoUsado = campo, achados = [];
  const vistas = new Set(), temPerm = new Map();      // id -> só o sim/não da permissão escolhida (decidido no fim, quando todas as permissões já foram vistas)
  const q = { funcionarios: ativos.length, detalhesLidos: 0, falhas: 0, recusados: 0, semCampo: 0, semContagem: 0, todosZero: false };
  const users = await emParalelo(ativos.map(f => async () => {
    const u = { id: f.id, nome: f.nome, email: f.email, setor: f.setores.join(', '), role: f.role, admin: ehAdministrador(f), tarefasAtivas: null, notificaTarefa: null, anexaNaoReconhecido: null };
    try {
      const det = await leitor('GET', `${GESTTA_API}/admin/company/user/${f.id}`);
      q.detalhesLidos++;
      if (det && (det.permissions || det.permission)) { const cod = codigosPermissao(det); cod.forEach(c => vistas.add(c)); temPerm.set(f.id, new Set(cod)); }
      const cands = candidatosNotificacao(det);
      if (!campoUsado) { const esc = escolherCampo(cands); if (esc) campoUsado = esc; }
      if (cands.length && !achados.length) achados = cands.map(c => c.caminho);
      if (campoUsado) u.notificaTarefa = valorNoCaminho(det, campoUsado);
      if (u.notificaTarefa === null) q.semCampo++;
    } catch (e) { if (e instanceof AuthError && !/403/.test(e.message)) throw e; q.falhas++; if (e instanceof AuthError) q.recusados++; }      // 0.45.26: 403 no cadastro de UMA pessoa deixa só ela de fora (antes derrubava a leitura inteira)
    try { u.tarefasAtivas = await contarTarefasAtivas(leitor, f.id, janela); if (u.tarefasAtivas === null) q.semContagem++; }
    catch (e) { if (e instanceof AuthError && !/403/.test(e.message)) throw e; q.falhas++; if (e instanceof AuthError) q.recusados++; }
    if (onProgresso) onProgresso({ feito: ++feito, total: ativos.length });
    if (pausa) await pausa(60);
    return u;
  }), paralelo);
  if (ativos.length && q.detalhesLidos === 0 && q.recusados >= ativos.length) throw new AuthError('O Gestta recusou o cadastro de todos os funcionários (HTTP 403): o seu acesso não inclui esta leitura.');      // recusa geral é falta de acesso, não de uma pessoa
  // Todos com 0 tarefas e vários funcionários: quase certo que o Gestta está escondendo as tarefas (usuário sem departamento).
  q.todosZero = users.length >= 5 && users.every(u => u.tarefasAtivas === 0);
  // a permissão só é escolhida depois de ver as de todos (quem não tem nenhuma ligada também é lido); a lista de cada um não sai daqui
  const permissoesVistas = [...vistas].sort(), perm = escolherPermissao(permissoesVistas, permissao);
  if (perm) for (const u of users) if (temPerm.has(u.id)) u.anexaNaoReconhecido = temPerm.get(u.id).has(perm);
  q.semPermissoes = users.length - temPerm.size;
  return { users, campo: campoUsado, candidatos: achados, qualidade: q, permissao: perm, permissoesVistas };
}

// ---------- Leitura leve, só das permissões (0.42.1) ----------
/*
 * Josué, 30/11/2026: "ele não está lendo o Gestta ao vivo, pois eu tirei a permissão de uma analista pela extensão e depois devolvi a
 * permissão pelo Gestta e o nome da analista não voltou para a lista". A leitura completa (com a contagem de tarefas) é de hora em hora;
 * esta só abre o cadastro de cada funcionário ativo (sem contar tarefas), roda a cada poucos minutos e na hora em que a aba é aberta.
 */
export async function lerPermissoes(leitor, { permissao = '', paralelo = 2, pausa } = {}) {
  let funcs;
  try { funcs = (await listarFuncionarios(leitor, { pausa })).filter(f => f.ativo); }
  catch (e) { if (e instanceof AuthError && /403/.test(e.message)) throw new AuthError('Seu acesso ao Gestta não inclui o cadastro de funcionários (precisa ser gestor ou administrador).'); throw e; }
  const vistas = new Set(), tem = new Map(); let falhas = 0;
  await emParalelo(funcs.map(f => async () => {
    try { const det = await leitor('GET', `${GESTTA_API}/admin/company/user/${f.id}`); if (det && (det.permissions || det.permission)) { const c = codigosPermissao(det); c.forEach(x => vistas.add(x)); tem.set(f.id, new Set(c)); } }
    catch (e) { if (e instanceof AuthError) throw e; falhas++; }
    if (pausa) await pausa(40);
  }), paralelo);
  const lista = [...vistas].sort(), perm = escolherPermissao(lista, permissao);
  return { permissao: perm, permissoesVistas: lista, falhas,
    funcionarios: funcs.map(f => ({ id: f.id, nome: f.nome, email: f.email, setor: f.setores.join(', '), role: f.role, admin: ehAdministrador(f), anexaNaoReconhecido: perm && tem.has(f.id) ? tem.get(f.id).has(perm) : null })) };
}
/**
 * Junta a leitura leve na leitura guardada: atualiza o sim/não de cada um, inclui quem entrou e tira quem saiu (inativo), mantendo o resto
 * (tarefas e notificação) da leitura completa. Quem a leitura leve não conseguiu abrir mantém o valor de antes.
 */
export function mesclarPermissoes(snap, r, agora = Date.now()) {
  const antes = new Map(((snap && snap.users) || []).map(u => [u.id, u]));
  const users = r.funcionarios.map(f => {
    const u = antes.get(f.id);
    const valor = f.anexaNaoReconhecido === null && u && r.permissao && u.anexaNaoReconhecido !== undefined && (!snap || snap.permissao === r.permissao) ? u.anexaNaoReconhecido : f.anexaNaoReconhecido;
    return u ? { ...u, nome: f.nome, setor: f.setor, role: f.role, admin: f.admin, anexaNaoReconhecido: valor } : { ...f, tarefasAtivas: null, notificaTarefa: null, anexaNaoReconhecido: valor };
  });
  return { ...(snap || {}), users, permissao: r.permissao, permissoesVistas: r.permissoesVistas, permEm: agora };
}

// ---------- Diagnóstico (só nomes de campos e contagens) ----------
const contar = arr => arr.reduce((m, x) => (m[x] = (m[x] || 0) + 1, m), {});
export async function diagnosticarGestta(leitor, { chamadas = [], campo = '', permissao = '' } = {}) {
  const rep = { passos: [], avisos: [] };
  const passo = (nome, ok, detalhe = '') => rep.passos.push({ nome, ok, detalhe });
  try {
    const me = await leitor('GET', `${GESTTA_API}/core/company/user/me`);
    rep.eu = { role: String(me.role || ''), setores: (Array.isArray(me.company_departments) ? me.company_departments : []).length, campos: camposDe(Object.fromEntries(Object.entries(me).filter(([k]) => !SENSIVEL.test(k)))) };
    passo('Usuário logado no Gestta', true, `papel: ${rep.eu.role || '?'}, ${rep.eu.setores} setor(es)`);
  } catch (e) { passo('Usuário logado no Gestta', false, e.message); return fim(rep, chamadas); }
  let funcs;
  try { funcs = await listarFuncionarios(leitor); } catch (e) { passo('Lista de funcionários', false, e.message + (/403/.test(e.message) ? ' (o cadastro de funcionários exige gestor ou administrador)' : '')); return fim(rep, chamadas); }
  rep.funcionarios = { total: funcs.length, ativos: funcs.filter(f => f.ativo).length, papeis: contar(funcs.map(f => f.role || '(vazio)')), semSetor: funcs.filter(f => !f.setores.length).length };
  passo('Lista de funcionários', funcs.length > 0, `${funcs.length} funcionários`);
  const amostra = funcs.find(f => f.ativo && !f.raiz) || funcs[0];
  if (!amostra) return fim(rep, chamadas);
  try {
    const det = await leitor('GET', `${GESTTA_API}/admin/company/user/${amostra.id}`);
    const limpo = Object.fromEntries(Object.entries(det || {}).filter(([k]) => !SENSIVEL.test(k)));
    rep.detalhe = { campos: camposDe(limpo, 80) };
    const cands = candidatosNotificacao(det);
    rep.notificacao = { candidatos: cands.map(c => `${c.caminho}=${c.valor}${c.forte ? ' (provável)' : ''}`), escolhido: escolherCampo(cands, campo) };
    passo('Cadastro do funcionário', true, `${rep.detalhe.campos.length} campos (login e tentativas nunca são lidos; das permissões, só os nomes)`);
    if (!cands.length) rep.avisos.push('O cadastro do funcionário não tem nenhum campo verdadeiro/falso de notificação. A configuração pode estar em outra rota: use "Aprender chamadas do Gestta" e abra, no Gestta, a tela de notificações de um funcionário.');
    else if (!rep.notificacao.escolhido) rep.avisos.push('Há campos que parecem de notificação, mas nenhum é claramente "receber aviso de tarefa nova". Escolha o campo em Coleta › Gestta (campo da notificação).');
  } catch (e) { passo('Cadastro do funcionário', false, e.message); }
  try {
    // administradores primeiro: costumam ter tudo ligado, então mostram os nomes de todas as permissões
    const ativos = funcs.filter(f => f.ativo), vistas = new Set(), alvo = [...ativos.filter(ehAdministrador).slice(0, 3), ...ativos.filter(f => !ehAdministrador(f)).slice(0, 12)];
    for (const f of alvo) codigosPermissao(await leitor('GET', `${GESTTA_API}/admin/company/user/${f.id}`)).forEach(c => vistas.add(c));
    const lista = [...vistas].sort(), escolhida = escolherPermissao(lista, permissao);
    rep.permissoes = { lidos: alvo.length, nomes: lista, escolhida };
    passo('Permissão "anexar documentos não reconhecidos"', !!escolhida, escolhida ? `achada: ${escolhida}` : `não identificada entre ${lista.length} permissões`);
    if (!escolhida) rep.avisos.push(lista.length ? 'Não deu para saber qual das permissões é "anexar documentos não reconhecidos". Escolha em Coleta › Gestta (Permissão do documento não reconhecido) ou mande este relatório.' : 'Nenhum funcionário da amostra tem permissão ligada no cadastro, ou o Gestta não manda as permissões para o seu usuário (precisa ser administrador).');
  } catch (e) { passo('Permissão "anexar documentos não reconhecidos"', false, e.message); }
  try {
    const alvo = funcs.filter(f => f.ativo).slice(0, 8), cont = [];
    for (const f of alvo) cont.push(await contarTarefasAtivas(leitor, f.id, janelaAtiva()));
    const sem = cont.filter(n => n === null).length, comTarefa = cont.filter(n => n > 0).length;
    rep.contagem = { amostra: cont.length, comTarefas: comTarefa, zero: cont.filter(n => n === 0).length, semTotal: sem };
    passo('Contagem de tarefas por funcionário', sem === 0, sem ? 'a busca não trouxe o total' : `${comTarefa} de ${cont.length} funcionários da amostra com tarefas ativas`);
    if (sem) rep.avisos.push('A busca de tarefas não devolveu o total; o monitor não consegue saber quem tem tarefas ativas.');
    else if (cont.length >= 5 && !comTarefa) rep.avisos.push('Nenhum funcionário da amostra aparece com tarefas ativas. Se o seu usuário não tem departamento vinculado, o Gestta pode estar escondendo as tarefas na busca: entre com um gestor/administrador ou vincule um departamento ao seu usuário.');
  } catch (e) { passo('Contagem de tarefas por funcionário', false, e.message); }
  return fim(rep, chamadas);
}
function fim(rep, chamadas) {
  const por = new Map(); for (const c of chamadas) { const g = por.get(c.rota) || { rota: c.rota, n: 0, falhas: 0, erro: '' }; g.n++; if (!c.ok) { g.falhas++; g.erro = c.erro; } por.set(c.rota, g); }
  rep.chamadas = [...por.values()]; return rep;
}
export function textoRelatorioGestta(rep) {
  const L = ['RELATÓRIO DE LEITURA DO GESTTA (sem nomes de pessoas ou empresas, sem token)', ''];
  for (const p of rep.passos) L.push(`${p.ok ? '[ok]' : '[FALHOU]'} ${p.nome}: ${p.detalhe}`);
  if (rep.funcionarios) L.push('', `Funcionários: ${JSON.stringify(rep.funcionarios)}`);
  if (rep.contagem) L.push(`Contagem de tarefas (amostra): ${JSON.stringify(rep.contagem)}`);
  if (rep.eu) L.push(`Campos do usuário logado: ${rep.eu.campos.join(', ')}`);
  if (rep.detalhe) L.push(`Campos do cadastro do funcionário: ${rep.detalhe.campos.join(', ')}`);
  if (rep.permissoes) L.push(`Permissões que existem no Gestta (${rep.permissoes.lidos} funcionários lidos, sem dizer de quem): ${rep.permissoes.nomes.join(', ') || '(nenhuma)'}`, `Permissão do documento não reconhecido: ${rep.permissoes.escolhida || '(não identificada)'}`);
  if (rep.notificacao) L.push(`Campos de notificação encontrados: ${rep.notificacao.candidatos.join(' | ') || '(nenhum)'}`, `Campo escolhido: ${rep.notificacao.escolhido || '(nenhum)'}`);
  if (rep.avisos.length) L.push('', ...rep.avisos.map(a => `AVISO: ${a}`));
  if (rep.chamadas && rep.chamadas.length) L.push('', 'Chamadas ao Gestta (rota, quantas, falhas):', ...rep.chamadas.map(c => `  ${c.falhas ? '[FALHOU]' : '[ok]    '} ${c.rota}  x${c.n}${c.falhas ? `  falhas: ${c.falhas}  ${c.erro}` : ''}`));
  return L.join('\n');
}
