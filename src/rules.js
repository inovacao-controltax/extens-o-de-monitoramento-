// Regras de verificação (Fase 3). Funções puras: recebem dados brutos + configuração e devolvem listas de pendências.
// Formato dos dados brutos (o mesmo que as coletas reais das Fases 4 e 5 vão produzir):
//   docs:  [{ empresa, cnpj, pasta: 'Fiscal/2026/11', arquivo, data: 'AAAA-MM-DD', origem: 'cliente'|'escritorio' }]
//   users: [{ nome, setor, email, notificaTarefa: boolean, tarefasAtivas: number }]
import { OPCOES_NOTIF } from './corrigir-notif.js';
import { SETORES, compilePattern, normalizeCnpj, chaveDoGrupo, raizesDoGrupo } from './config.js';

const DAY = 864e5;
const norm = s => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
const topFolder = pasta => String(pasta ?? '').split('/').map(s => s.trim()).filter(Boolean)[0] || '';
const utcDay = iso => { const t = Date.parse(`${String(iso).slice(0, 10)}T00:00:00Z`); return Number.isNaN(t) ? null : t; };
// 0.45.21: "hoje" é o dia de Brasília (depois das 21h o UTC já é o dia seguinte)
const diaBR = d => { try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d); } catch (e) { return d.toISOString().slice(0, 10); } };
const today = now => utcDay(diaBR(now));
const daysSince = (iso, now) => { const t = utcDay(iso); return t === null ? null : Math.floor((today(now) - t) / DAY); };

/** Setor da empresa a partir da pasta de primeiro nível ("Outro" se não for um dos 4 setores). */
export function setorDaPasta(pasta) {
  const top = norm(topFolder(pasta));
  return SETORES.find(s => norm(s) === top) || 'Outro';
}

/** Arquivos enviados pelo cliente cujo nome não bate com o padrão. Arquivos do escritório são ignorados. */
export function checkNomenclatura(docs, cfg) {
  const { re } = compilePattern(cfg.filePattern);
  if (!re) return [];
  return docs.filter(d => d.origem === 'cliente' && !re.test(String(d.arquivo ?? '').trim()))
    .map(d => ({ empresa: d.empresa, cnpj: d.cnpj, setor: setorDaPasta(d.pasta), pasta: d.pasta, arquivo: d.arquivo, data: d.data, docId: d.docId || '', pastaId: d.pastaId || '', pastaTipo: d.pastaTipo || '' }));
}

/** Empresas com pasta de primeiro nível fora da lista permitida (uma linha por empresa e pasta). */
export function checkPastas(docs, cfg, modelo = null) {
  // o padrão são as pastas da empresa modelo (9999) quando já foram lidas; senão, a lista das configurações
  const ok = new Set((Array.isArray(modelo) && modelo.length ? modelo : cfg.allowedFolders).map(norm));
  const grupos = new Map();
  for (const d of docs) {
    const top = topFolder(d.pasta);
    if (!top || ok.has(norm(top))) continue;
    const k = `${d.cnpj}|${norm(top)}`;
    const g = grupos.get(k) || { empresa: d.empresa, cnpj: d.cnpj, pasta: top, arquivos: 0, ...(d.pastaTipo === 'Projects' ? { pastaId: d.pastaId || '', pastaTipo: 'Projects', vazia: d.vazia ?? null, podeExcluir: d.podeExcluir ?? null } : {}) };
    if (d.arquivo) { g.arquivos++; if ('vazia' in g) g.vazia = false; }
    grupos.set(k, g);
  }
  return [...grupos.values()].sort((a, b) => a.empresa.localeCompare(b.empresa, 'pt-BR'));
}

/**
 * Clientes treinados sem envio. Referência = último envio do cliente; se nunca enviou, a data do treinamento
 * (carência: quem acabou de ser treinado ainda não está atrasado). Sem nenhuma das duas datas, entra como "nunca enviou".
 * dias === null significa "nunca enviou nada".
 */
/** Raiz do CNPJ (8 primeiros dígitos): matriz e filiais são uma empresa só (regra do Hub). O Hub e o Onvio podem cadastrar estabelecimentos diferentes do mesmo grupo. */
const raizReal = c => { const n = normalizeCnpj(c); return n.length >= 8 ? n.slice(0, 8) : n; };
/** Chave da empresa: a raiz do CNPJ, ou a raiz-chave do grupo quando a empresa faz parte de um grupo (Atacapet + RB + YB). */
export const raizDoCnpj = c => chaveDoGrupo(raizReal(c));

/**
 * Demanda da empresa segundo o Hub (que sabe, pelo Gestta, em quais setores ela tem tarefa): `mapa` = { raiz: ['Pessoal', ...] }.
 * comDemanda: true / false / null (o Hub não conhece a empresa ou ainda não se puxou a demanda: nunca se presume "sem demanda").
 */
export function demandaDe(mapa, cnpj) {
  const m = mapa && typeof mapa === 'object' ? mapa : null;
  const ls = m ? raizesDoGrupo(raizReal(cnpj)).map(r => m[r]).filter(Array.isArray) : [];      // o grupo todo: demanda em qualquer empresa dele vale
  if (!ls.length) return { comDemanda: null, setoresDemanda: [] };
  const l = [...new Set(ls.flat())];
  return { comDemanda: l.length > 0, setoresDemanda: l };
}

/**
 * Situação de TODAS as treinadas: dias desde a última atividade do cliente (arquivo ou Solicitação) **depois do treinamento**, de onde veio,
 * ou null se não há registro. Uso de antes do treinamento não conta (0.38.0; Josué, 30/11/2026: "a empresa foi treinada recentemente… a extensão
 * é para ver quando a empresa foi treinada, registrar, e se nunca usaram desde o treinamento mostrar"): sem uso depois do treino, `dias` é null,
 * `semUsoDesdeTreino` é true e `desdeTreinoDias` conta a partir da data do treinamento (`usoAnteriorDias` = o último uso de antes, só informação).
 * Sem data de treinamento, todo uso vale.
 */
export function statusEnvio(docs, trained, now = new Date(), solic = {}, demanda = null) {
  const usos = new Map();      // raiz -> [{ t, f }]
  const marca = (cnpj, t, f) => { const k = raizDoCnpj(cnpj); if (!usos.has(k)) usos.set(k, []); usos.get(k).push({ t, f }); };
  for (const d of docs) {
    if (d.origem !== 'cliente') continue;
    const t = utcDay(d.data); if (t === null) continue;
    marca(d.cnpj, t, 'arquivo');
  }
  // Solicitações de Serviço: qualquer ação do cliente (abrir, responder, lançar rubrica) mostra que ele usa o portal. { cnpj: 'AAAA-MM-DD' }
  for (const [cnpj, iso] of Object.entries(solic || {})) { const t = utcDay(iso); if (t !== null) marca(cnpj, t, 'solicitação'); }
  const maisRecente = lista => lista.reduce((m, u) => (!m || u.t > m.t || (u.t === m.t && u.f === 'arquivo') ? u : m), null);
  const feitos = new Set();      // treinadas do mesmo grupo (Atacapet, RB, YB) são uma empresa só: a primeira vale
  return trained.filter(t => { const k = raizDoCnpj(t.cnpj); if (feitos.has(k)) return false; feitos.add(k); return true; }).map(t => {
    const k = raizDoCnpj(t.cnpj), todos = usos.get(k) || [], treino = t.treinadoEm ? utcDay(t.treinadoEm) : null;
    const depois = treino === null ? todos : todos.filter(u => u.t >= treino), antes = treino === null ? [] : todos.filter(u => u.t < treino);
    const last = maisRecente(depois), ant = maisRecente(antes);
    const dias = last ? Math.floor((today(now) - last.t) / DAY) : null;
    return { empresa: t.empresa, cnpj: t.cnpj, treinadoEm: t.treinadoEm, demanda: t.demanda || [], dias, fonte: last ? last.f : '',
      semUsoDesdeTreino: !last && treino !== null, desdeTreinoDias: treino !== null ? Math.max(0, Math.floor((today(now) - treino) / DAY)) : null,
      usoAnteriorDias: ant ? Math.floor((today(now) - ant.t) / DAY) : null, ...demandaDe(demanda, t.cnpj) };
  });
}

export function checkSemEnvio(docs, trained, cfg, now = new Date(), solic = {}, demanda = null) {
  const out = [];
  for (const r of statusEnvio(docs, trained, now, solic, demanda)) {
    if (r.comDemanda === false) continue;      // sem demanda em nenhum setor (segundo o Hub): não há o que enviar, não é alerta
    // nunca usou o portal desde o treinamento (Josué, 30/11/2026: "se a empresa nunca entrou no portal desde quando foi treinada, é para
    // aparecer que não está usando o portal… se faz menos de 30 dias que foi treinada, deixar como carência"): aparece depois da carência
    // de 30 dias do treinamento; quem já usou depois do treino só aparece passado o limite de dias (`diasSemEnvio`)
    if (r.semUsoDesdeTreino) { if (r.desdeTreinoDias >= (cfg.carenciaTreinoDias ?? 30)) out.push(r); continue; }      // menos de 30 dias de treinada: carência
    const ref = r.dias !== null ? r.dias : (r.treinadoEm ? daysSince(r.treinadoEm, now) : null);
    if (ref === null || ref > cfg.diasSemEnvio) out.push(r);
  }
  // quem nunca usou desde o treino primeiro (o treinado há mais tempo antes); depois os parados há mais tempo
  return out.sort((a, b) => (b.semUsoDesdeTreino - a.semUsoDesdeTreino) || ((b.semUsoDesdeTreino ? b.desdeTreinoDias : b.dias ?? Infinity) - (a.semUsoDesdeTreino ? a.desdeTreinoDias : a.dias ?? Infinity)));
}

/** Empresas silenciadas agora: { cnpj, ate: 'AAAA-MM-DD' | '' (sem data), motivo }. Vencida a data, a empresa volta a ser acompanhada. */
export const silenciadaAgora = (s, now = new Date()) => !!s && (!s.ate || utcDay(s.ate) === null || utcDay(s.ate) >= today(now));

/** Funcionários com o aviso de tarefa nova desligado e que têm tarefas ativas. */
export function checkNotificacoes(users) {
  return users.filter(u => u.notificaTarefa === false && u.tarefasAtivas !== 0)
    .map(u => ({ nome: u.nome, setor: u.setor, email: u.email, tarefasAtivas: u.tarefasAtivas }))
    .sort((a, b) => (b.tarefasAtivas ?? 0) - (a.tarefasAtivas ?? 0));
}

/**
 * Funcionários do Gestta que podem anexar documentos não reconhecidos (Josué, 30/11/2026: "nenhum analista ter permissão de anexar
 * documentos não reconhecidos"). Administradores ficam de fora (têm tudo pelo papel). Só entra quem o Gestta disse que tem (true).
 */
export function checkPermNaoReconhecido(users) {
  return (users || []).filter(u => u && u.anexaNaoReconhecido === true && !u.admin)
    .map(u => ({ nome: u.nome, setor: u.setor || '', email: u.email || '', role: u.role || '', id: u.id || '' }))
    .sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt-BR'));
}

/** Nome legível de um campo da configuração de notificações do Onvio. */
const ROTULOS_NOTIF = { newTicket: 'Nova Solicitação', newTopic: 'Trâmite realizado', completedTopic: 'Trâmite concluído', concludedTopic: 'Trâmite concluído', forwardedTopic: 'Trâmite encaminhado', responsible: 'Vínculo de responsável', assign: 'Vínculo de responsável', document: 'Documento visualizado', cnd: 'Nova CND' };
export function rotuloCampoNotif(c) {
  const k = String(c).split('.').pop();
  const base = Object.keys(ROTULOS_NOTIF).find(p => k.toLowerCase().startsWith(p.toLowerCase()));
  const resto = (base ? k.slice(base.length) : k).replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().replace(/^email$/, 'e-mail').replace(/^system$/, 'sistema').replace(/^email all contacts$/, 'e-mail (todos os usuários)').replace(/^system all contacts$/, 'sistema (todos os usuários)').replace(/^email scope$|^email type$/, 'e-mail (quem)').replace(/^system scope$|^system type$/, 'sistema (quem)');
  return base ? `${ROTULOS_NOTIF[base]} · ${resto || 'opção'}` : k;
}
/**
 * Funcionários do escritório com a configuração de notificações DIFERENTE do padrão (Josué, 27/11/2026: o padrão é a tela do usuário modelo,
 * de fábrica a Patricia Barcelos: nova Solicitação desmarcada; trâmite realizado e vínculo de responsável por e-mail, "somente desse usuário").
 * Quem nunca salvou configuração (404) aparece no Onvio com o padrão, então está no padrão e não entra. Sem o modelo salvo, não há com o que comparar.
 */
export function checkNotificacoesOnvio(notif, cfg = {}) {
  const mod = notif && notif.modelo, padrao = mod && mod.estado === 'configurado' && mod.campos ? mod.campos : null;
  if (!padrao) return [];
  const out = [];
  for (const u of (notif && notif.itens) || []) {
    if (!u || u.estado !== 'configurado' || !u.cfg || u.nome === mod.nome) continue;
    // 0.45.21: só as opções que a correção sabe gravar (as 12 de Solicitações); diferença em outro campo (CND, documentos) nunca sairia da lista
    const difere = OPCOES_NOTIF.filter(k => k in padrao && k in u.cfg && u.cfg[k] !== padrao[k]);
    if (difere.length) out.push({ nome: u.nome, contato: u.contato || '', campos: difere, motivo: difere.map(rotuloCampoNotif).slice(0, 4).join(', ') + (difere.length > 4 ? ` e mais ${difere.length - 4}` : ''), situacao: 'difere' });
  }
  return out.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

/** Se a configuração não tem clientes treinados, usa os do snapshot (dados de exemplo). */
export function analyze(snapshot, cfg, now = new Date()) {
  const docs = snapshot.docs || [];
  const trained = cfg.trained?.length ? cfg.trained : (snapshot.trained || []);
  return {
    nomenclatura: checkNomenclatura(docs, cfg),
    pastas: checkPastas(docs, cfg, snapshot.pastasModelo),
    semEnvio: checkSemEnvio(docs, trained, cfg, now, snapshot.solic, snapshot.demanda).filter(r => !(cfg.silenciadas || []).some(x => x.cnpj === r.cnpj && silenciadaAgora(x, now))),
    notificacoes: snapshot.notif ? checkNotificacoesOnvio(snapshot.notif, cfg) : checkNotificacoes(snapshot.users || []),
    permissoes: checkPermNaoReconhecido(snapshot.users || []),
  };
}
