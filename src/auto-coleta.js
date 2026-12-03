// Leitura do Onvio AO VIVO, em segundo plano, a partir da própria página do Onvio (carregado por src/overlay.js).
// Sem clique: assim que uma página do Onvio (visão do escritório) abre, a extensão lê as empresas 4 de cada vez, as TREINADAS PRIMEIRO,
// e entrega dados parciais ao painel a cada poucos segundos (o painel cresce enquanto lê). Terminada a leitura completa, relê só as
// empresas prioritárias a cada 10 min e a leitura completa a cada `horasAuto`. SÓ LEITURA (mesma lista fechada de rotas).
// Para sozinha com acesso de cliente, se a sessão cair ou se o Onvio pedir calma. Uma trava impede duas abas lendo ao mesmo tempo.
import { textoErro } from './erros.js';
import { registrarErro } from './registro-erros.js';
import { comRetentativa, guardar, limitado, idsDaEquipe, pastasDoModelo, coletar, listarClientes, perfilDaSessao, fetcherComFallback, precisaColetar, precisaRapida, mesclarEmpresas, planoLeitura, baseIncremental, lerNotificacoesEscritorio, AuthError, API } from './onvio-reader.js';
import { loadConfig, DEPARTAMENTOS_LIDOS, raizesParaLer } from './config.js';
export const CHAVE_PASTAS_MODELO = 'monitor-pastas-modelo';
import { loadSnapshot, saveSnapshot, saveSnapshotCompleto, loadSnapshotCompleto, duracaoDe as duracao } from './snapshot.js';
import { REGRA_TREINADAS, puxarTreinados, CHAVE_HUB_ESTADO } from './hub-treinados.js';
import { lerEnviosPorSolicitacao, assinaturaTreinadas } from './solicitacoes.js';
import { rodarHistorico } from './historico-auto.js';

export const CHAVE_ESTADO = 'monitor-coleta-estado', CHAVE_TRAVA = 'monitor-coleta-trava', CHAVE_CLIENTES = 'monitor-clientes';
export const CHAVE_NOTIF = 'monitor-notificacoes';
const PARALELO = 64;           // empresas lidas ao mesmo tempo (as chamadas de todas passam pelo limite geral abaixo)
// chamadas ao Onvio ao mesmo tempo (motor 0.43.11): começa ALTO (16), sobe a cada 20 respostas boas até 24 e só cai por sinal claro do Onvio
// (429/502/503/504 e falha de rede pela metade; lentidão extrema em 25%), nunca abaixo de 8. O controle anterior (começava em 6 e comparava com o melhor
// tempo já visto) chegou a 2 numa leitura de 27 min; uma leitura que variava de 3 a 27 min era isso.
const LIMITE_INICIAL = 24, LIMITE_MAXIMO = 40, LIMITE_MINIMO = 8;     // 0.43.13: a leitura de 3 min 16 s ficou o tempo todo no teto de 24, sem nenhuma recusa do Onvio
const pausa = ms => new Promise(r => setTimeout(r, ms));
const st = () => chrome.storage.local;
const idAba = Math.random().toString(36).slice(2);

async function gravarEstado(e) { try { await st().set({ [CHAVE_ESTADO]: { ...e, em: Date.now() } }); } catch (x) { /* sem storage */ } }
async function pegarTrava() {
  const t = (await st().get(CHAVE_TRAVA))[CHAVE_TRAVA];
  if (t && t.id !== idAba && Date.now() - t.em < 3 * 60 * 1000) return false;
  await st().set({ [CHAVE_TRAVA]: { id: idAba, em: Date.now() } });
  await pausa(400);
  return ((await st().get(CHAVE_TRAVA))[CHAVE_TRAVA] || {}).id === idAba;       // se duas abas escreveram juntas, só uma fica
}
const batida = () => st().set({ [CHAVE_TRAVA]: { id: idAba, em: Date.now() } }).catch(() => {});
/** Fluidez (0.43.7): o andamento vai ao armazenamento no máximo uma vez a cada `ms` (cada gravação acorda todas as telas da extensão); o último sempre vai. */
export function espacado(fn, ms = 700, agora = () => Date.now()) {
  let ultimo = -Infinity, guardado = null, timer = null;
  const f = (...a) => {
    const t = agora();
    if (t - ultimo >= ms) { ultimo = t; guardado = null; if (timer) { clearTimeout(timer); timer = null; } return fn(...a); }
    guardado = a;
    if (!timer) timer = setTimeout(() => { timer = null; if (guardado) { ultimo = agora(); const g = guardado; guardado = null; fn(...g); } }, ms - (t - ultimo));
  };
  f.parar = () => { guardado = null; if (timer) { clearTimeout(timer); timer = null; } };      // antes do aviso final (um atrasado não pode passar por cima dele)
  return f;
}
/**
 * O Onvio recusa (401) as primeiras chamadas logo depois de a página abrir, antes de a sessão da aba "assentar" (0.43.12, Josué 02/12/2026: "o erro continua"
 * nas Notificações: a leitura rodava 2 s depois de a página abrir, falhava com 401 nos dois jeitos de ler, e a fila (uma etapa por vez) só chegava de novo
 * depois da leitura de 27 min). Se a leitura falha por sessão LOGO no começo (primeiros 90 s), espera 4 s, 12 s e 30 s e tenta de novo, em vez de desistir.
 * Falha de sessão depois disso (a pessoa saiu do Onvio de verdade) não repete.
 */
export async function comEsperaDeSessao(fn, { esperas = [4000, 12000, 30000], dorme = pausa, cedo = 90000, agora = Date.now } = {}) {
  const t0 = agora();
  for (let k = 0; ; k++) {
    try { return await fn(); }
    catch (e) { if (!(e instanceof AuthError) || k >= esperas.length || agora() - t0 > cedo) throw e; await dorme(esperas[k]); }
  }
}
const soltar = async () => { try { const t = (await st().get(CHAVE_TRAVA))[CHAVE_TRAVA]; if (t && t.id === idAba) await st().remove(CHAVE_TRAVA); } catch (x) { /* nada */ } };

// Dois jeitos de ler: de dentro da página (mesma origem, com o cookie) e, se não der, pelo service worker no mundo da página.
const brutoIsolado = async url => { try { const r = await fetch(url, { credentials: 'include' }); return { status: r.status, ct: r.headers.get('content-type'), body: await r.text() }; } catch (e) { return { status: 0, ct: '', body: String(e) }; } };
const brutoPagina = async url => { try { return (await chrome.runtime.sendMessage({ tipo: 'ler-onvio', url })) || { status: 0, ct: '', body: 'sem resposta' }; } catch (e) { return { status: 0, ct: '', body: String(e) }; } };
const criarFetcher = ({ onChamada } = {}) => { const base = fetcherComFallback([{ via: 'página (mesma origem)', f: brutoIsolado }, { via: 'página do Onvio (mundo da página)', f: brutoPagina }]); const lim = limitado(guardar(base, onChamada), { max: LIMITE_MAXIMO, min: LIMITE_MINIMO, inicio: LIMITE_INICIAL }); return { base, f: lim, lim }; };
const compactos = cl => cl.map(c => ({ ids: c.ids, codigo: c.codigo, nome: c.nome, cnpj: c.cnpj, inativo: c.inativo }));

/** " · faltam ~N min" depois de algumas empresas lidas (só estimativa pelo ritmo até agora). */
export function previsao(t0, feito, total, agora = Date.now()) {
  if (feito < 15 || !total || feito >= total) return '';
  const min = Math.ceil(((agora - t0) / feito) * (total - feito) / 60000);
  return ` · faltam ~${min < 1 ? 1 : min} min`;
}
/** Lista de funcionários do escritório (para saber quem enviou cada arquivo); se não vier, a leitura segue com a dedução. */
async function equipeSegura(f) { try { return await idsDaEquipe(f); } catch (e) { if (e instanceof AuthError) throw e; return null; } }
let rodando = false;
/**
 * Por que uma leitura demorou (0.37.11; Josué mandou uma leitura de 10 min 29 s com o Onvio respondendo tão rápido quanto nas de 2 min 42 s):
 * quanto tempo a aba do Onvio ficou em segundo plano e quantas vezes a página parou (5 s ou mais sem nenhuma resposta), que é o que o
 * Chrome faz com aba escondida ou congelada. Só números.
 */
function medidorDaAba() {
  let escondidaDesde = document.hidden ? Date.now() : 0, escondidaMs = 0, ultima = Date.now(), paradas = 0, paradoMs = 0;
  const vis = () => { if (document.hidden) escondidaDesde = Date.now(); else if (escondidaDesde) { escondidaMs += Date.now() - escondidaDesde; escondidaDesde = 0; } };
  document.addEventListener('visibilitychange', vis);
  return {
    chamada() { const agora = Date.now(), gap = agora - ultima; if (gap >= 5000) { paradas++; paradoMs += gap; } ultima = agora; },
    fim() { document.removeEventListener('visibilitychange', vis); if (escondidaDesde) escondidaMs += Date.now() - escondidaDesde; return { segundoPlanoMs: escondidaMs, paradas, paradoMs }; },
  };
}
/**
 * Enquanto lê, a página segura uma "trava" do navegador (Web Locks): o Chrome não congela nem descarta uma aba que segura uma trava,
 * e a leitura não para quando a aba do Onvio fica em segundo plano (a economia de energia congela abas escondidas).
 */
function segurarAba(fn, nome = 'leitura') {
  try { if (navigator.locks && navigator.locks.request) return navigator.locks.request(`controlmon-${nome}-` + idAba, () => fn()); } catch (e) { /* sem Web Locks */ }
  return fn();
}
/** Leitura completa (ao vivo). */
async function leituraCompleta(cfg, avisa) {
  const tInicio = Date.now();
  const rotas = {};                                                            // quantas chamadas por rota (só nomes de rota sem ids, nunca dados)
  const aba = medidorDaAba();
  const { base, f, lim } = criarFetcher({ onChamada: c => { rotas[c.rota] = (rotas[c.rota] || 0) + 1; aba.chamada(); } });
  try { const perfil = perfilDaSessao(await f(API + 'security/v1/session-and-bindings')); if (perfil === 'cliente') { avisa({ estado: 'cliente', fimEm: Date.now(), msg: 'Acesso de cliente: não lê.' }); return; } } catch (e) { /* sessão é só informativa */ }
  // em paralelo com a lista de empresas (0.43.13): a equipe do escritório e a leitura anterior não dependem dela (antes vinham uma depois da outra)
  const equipeP = equipeSegura(f), anteriorP = loadSnapshotCompleto(); equipeP.catch(() => {}); anteriorP.catch(() => {});
  avisa({ estado: 'rodando', feito: 0, total: 0, msg: 'Lendo a lista de empresas…' });
  const { clientes, falhaCnd } = await listarClientes(f, { pausa, onLista: l => avisa({ estado: 'rodando', feito: 0, total: 0, msg: `Lendo a lista de empresas… ${l.lidos}${l.total ? ' de ' + l.total : ''}` }) });
  try { await st().set({ [CHAVE_CLIENTES]: { em: Date.now(), clientes: compactos(clientes) } }); } catch (e) { /* cache é só para a releitura rápida */ }
  // o padrão de pastas vem da empresa modelo (9999); falhar aqui não derruba a leitura (vale a lista das configurações). Roda JUNTO com a leitura das
  // empresas (antes a leitura esperava essa) e só a sessão caída a interrompe, no fim.
  const modeloP = (async () => {
    try {
      const pm = await pastasDoModelo(f, clientes, cfg.empresaModelo || '9999');
      if (pm.ok) await st().set({ [CHAVE_PASTAS_MODELO]: { em: Date.now(), codigo: pm.codigo, empresa: pm.empresa, nomes: pm.nomes } });
    } catch (e) { if (e instanceof AuthError) throw e; }
  })();
  modeloP.catch(() => {});
  const ativas = clientes.filter(c => !c.inativo && c.ids.length).length;
  const prioridade = new Set([...(cfg.trained || []).map(t => t.cnpj), ...raizesParaLer(cfg.trained)]);   // treinadas e seus outros estabelecimentos (mesma raiz) primeiro
  const equipeIds = await equipeP;
  // incremental (0.43.7 e 0.43.8): com a última leitura confiável, as pastas que não mudaram vêm dela; senão, inteira (que renova a medição e,
  // com a leitura anterior em mãos, confere se a data do Onvio acompanhou tudo o que mudou)
  const anterior = await anteriorP;
  const plano = planoLeitura(anterior, { equipeIds });
  const baseInc = plano.modo === 'inteira' ? null : baseIncremental(anterior, plano);
  const inteira = plano.modo !== 'reusar', ca = (anterior && anterior.confere) || { iguais: 0, diferentes: 0 };
  const falhou = r => new Set(r.falharam || []);
  const comVelhos = r => { const f = falhou(r); return f.size && anterior && Array.isArray(anterior.docs) ? r.docs.concat(anterior.docs.filter(d => f.has(d.cnpj || d.empresa)).map(d => ({ ...d, velho: true }))) : r.docs; };      // 0.45.26: empresa que falhou mantém os arquivos da leitura anterior
  const montar = (r, parcial) => ({ fonte: 'onvio', coletadoEm: Date.now(), docs: parcial ? r.docs : comVelhos(r), empresas: r.empresas || [], ver: r.ver || {}, verEmpresa: r.verEmpresa || {}, totalEmpresas: ativas, qualidade: r.qualidade, parcial, lendo: parcial, falhaCnd: falhaCnd || '', auto: true, via: base.via || '',
    marcas: parcial ? (anterior && anterior.marcas) || {} : r.marcas || {},
    leitura: plano.modo, motivoInteira: plano.motivo || '',
    inteiraEm: !inteira || parcial ? (anterior && anterior.inteiraEm) || 0 : Date.now(),
    datasInteira: !inteira || parcial ? (anterior && anterior.datasInteira) || null : (r.qualidade && r.qualidade.datasPastas) || null,
    // conferência: a da última inteira; as diferenças achadas pelas amostras das leituras que reaproveitam se somam (uma basta para a próxima ler tudo)
    confere: parcial ? ca : inteira ? (plano.modo === 'conferir' ? { ...r.qualidade.confere } : null) : { iguais: ca.iguais, diferentes: ca.diferentes + ((r.qualidade.confere || {}).diferentes || 0) } });
  const t0 = Date.now(), listaMs = t0 - tInicio;
  avisa({ estado: 'rodando', feito: 0, total: ativas, msg: `0 de ${ativas} empresas` });
  const andou = espacado(avisa, 700), bate = espacado(batida, 5000);
  let r; try { r = await coletar(f, clientes, { limite: 0, pausa, conhecidas: cfg.allowedFolders, descer: DEPARTAMENTOS_LIDOS, paralelo: PARALELO, rapido: true, prioridade, equipeIds, base: baseInc,
    onProgresso: p => { bate(); andou({ estado: 'rodando', feito: p.feito, total: p.total, msg: `${p.feito} de ${p.total} empresas${previsao(t0, p.feito, p.total)}` }); },
    // com uma leitura completa guardada, a tela mostra ela até a nova terminar: as parciais (cópia grande da lista) quase não são gravadas
    cadaParcialMs: anterior && anterior.fonte === 'onvio' ? 60000 : 2500,
    onParcial: async p => { await saveSnapshot(montar(p, true)); } });
  } finally { andou.parar(); bate.parar(); }
  await modeloP;                                  // sessão caída na leitura do padrão de pastas ainda interrompe, como antes
  const final = montar(r, !!r.qualidade.interrompida);
  const ms = Date.now() - t0, e = lim.estatisticas(), daAba = aba.fim();
  final.desempenho = { ...daAba, ms, empresas: r.qualidade.lidas, falhas: r.qualidade.falhas, recuperadas: r.qualidade.recuperadas || 0, pastasVaziasPuladas: r.qualidade.pastasVaziasPuladas || 0, paginasPoupadas: r.qualidade.paginasPoupadas || 0, datasPastas: r.qualidade.datasPastas || null, leitura: plano.modo, reaproveitados: r.qualidade.reaproveitados || 0, confere: r.qualidade.confere || null, chamadas: e.chamadas, chamadasPorSegundo: ms ? Math.round(e.chamadas / (ms / 1000) * 10) / 10 : 0, latenciaMediaMs: e.latenciaMediaMs, limiteFinal: e.limiteFinal, limitePico: e.limitePico, limiteMedio: e.limiteMedio, reducoesPorErro: e.reducoesPorErro || 0, motivosFalha: r.qualidade.motivosFalha || [], chamadasRepetidas: r.qualidade.chamadasRepetidas || 0, motivosRepetidas: r.qualidade.motivosRepetidas || [], fases: { listaMs, empresasMs: Math.max(0, ms - (r.qualidade.passadasMs || 0)), passadasMs: r.qualidade.passadasMs || 0 }, recuos: e.recuos, reducoesPorLentidao: e.reducoesPorLentidao, porRota: Object.fromEntries(Object.entries(rotas).sort((a, b) => b[1] - a[1]).slice(0, 6)) };
  await saveSnapshot(final);
  if (!final.parcial) await saveSnapshotCompleto(final);                 // só uma leitura que terminou vira o "último resultado completo"
  avisa({ estado: 'ok', fimEm: Date.now(), feito: r.qualidade.lidas, total: ativas, msg: `Leitura concluída: ${r.qualidade.lidas} empresas em ${duracao(ms)}` });
  // uma pasta sorteada mostrou diferença do que veio da leitura anterior: lê tudo de novo agora (nada de ficar com um dado errado até a próxima)
  return { refazer: !final.parcial && plano.modo === 'reusar' && ((r.qualidade.confere || {}).diferentes || 0) > 0 };
}
/** Releitura rápida: só as empresas prioritárias (treinadas), trocando as linhas delas no que já foi lido. */
async function leituraRapida(cfg, snap, avisa) {
  const guardado = (await st().get(CHAVE_CLIENTES))[CHAVE_CLIENTES];
  if (!guardado || !guardado.clientes) return;
  const raizes = raizesParaLer(cfg.trained);
  const alvo = guardado.clientes.filter(c => raizes.has(String(c.cnpj || '').slice(0, 8)) && !c.inativo && c.ids.length);
  if (!alvo.length) return;
  const { f } = criarFetcher();
  const equipeIds = await equipeSegura(f);
  const plano = planoLeitura(snap, { equipeIds }), baseInc = plano.modo === 'reusar' ? baseIncremental(snap, plano) : null;
  avisa({ estado: 'rodando', feito: 0, total: alvo.length, msg: `Atualizando ${alvo.length} empresas treinadas…`, rapida: true });
  const andou = espacado(avisa, 700), bate = espacado(batida, 5000);
  let r; try { r = await coletar(f, alvo, { limite: 0, pausa, conhecidas: cfg.allowedFolders, descer: DEPARTAMENTOS_LIDOS, paralelo: PARALELO, rapido: true, equipeIds, base: baseInc,
    onProgresso: p => { bate(); andou({ estado: 'rodando', feito: p.feito, total: p.total, msg: `Atualizando treinadas: ${p.feito} de ${p.total}`, rapida: true }); } });
  } finally { andou.parar(); bate.parar(); }
  const atual = await loadSnapshot();
  const base = atual && atual.fonte === 'onvio' ? atual : snap;
  const novo = { ...base, docs: mesclarEmpresas(base.docs, r.docs, [...new Set([...(r.empresas || []).map(e => e.cnpj), ...r.docs.map(d => d.cnpj)].filter(Boolean))]), ver: { ...(base.ver || {}), ...(r.ver || {}) }, verEmpresa: { ...(base.verEmpresa || {}), ...(r.verEmpresa || {}) }, marcas: marcasDepois(base.marcas, r), rapidaEm: Date.now(),
    confere: base.confere && baseInc ? { ...base.confere, diferentes: base.confere.diferentes + ((r.qualidade.confere || {}).diferentes || 0) } : base.confere };
  await saveSnapshot(novo);
  if (!novo.lendo && !novo.parcial) await saveSnapshotCompleto(novo);
  avisa({ estado: 'ok', fimEm: Date.now(), feito: r.qualidade.lidas, total: alvo.length, msg: `Treinadas atualizadas: ${r.qualidade.lidas}`, rapida: true });
}

// 0.45.25: as marcas da leitura anterior valem só para as empresas que NÃO foram relidas agora; a relida cortada (sem marca nova) perde a antiga
function marcasDepois(antes, r) {
  const m = { ...(antes || {}), ...(r.marcas || {}) };
  for (const e of r.empresas || []) { const k = e.cnpj || e.empresa; if (k && !(r.marcas || {})[k]) delete m[k]; }
  return m;
}

/** Notificações da equipe do escritório (poucas chamadas): lê toda a equipe e guarda só nome, estado e sim/não. Falha aqui não derruba a leitura das empresas. */
async function lerNotifs(cfg) {
  const { f: f0 } = criarFetcher(), f = comRetentativa(f0, { base: 400 });      // 0.45.26
  const r = await lerNotificacoesEscritorio(f, { pausa, campos: { email: cfg.notifCampoEmail, sistema: cfg.notifCampoSistema }, modelo: cfg.notifModelo });
  await st().set({ [CHAVE_NOTIF]: { fonte: 'onvio', em: Date.now(), total: r.total, recusados: r.recusados || 0, campos: r.campos, modelo: r.modelo, itens: r.itens } });
}
export const CHAVE_NOTIF_ESTADO = 'monitor-notificacoes-estado';
let lendoNotif = false;
/** Leitura própria das notificações: não depende da leitura das empresas (nem da trava, nem do recuo de 30 min dela). */
export async function rodarNotifs() {
  if (lendoNotif) return;
  try {
    const cfg = await loadConfig();
    if (cfg.autoLer === false) return;
    const g = (await st().get(CHAVE_NOTIF))[CHAVE_NOTIF], e = (await st().get(CHAVE_NOTIF_ESTADO))[CHAVE_NOTIF_ESTADO];
    if (!precisaNotifs(g, cfg)) return;
    if (e && e.estado === 'lendo' && Date.now() - e.em < 3 * 60 * 1000) return;                  // outra aba está lendo
    if (e && e.estado !== 'lendo' && Date.now() - e.em < 90 * 1000) return;                      // falhou há pouco: espera 90 s (era 5 min)
    lendoNotif = true;
    await st().set({ [CHAVE_NOTIF_ESTADO]: { estado: 'lendo', em: Date.now() } });
    const { f: f0 } = criarFetcher(), f = comRetentativa(f0, { base: 400 });      // 0.45.26: um 5xx isolado não derruba a leitura inteira
    try { const perfil = perfilDaSessao(await f(API + 'security/v1/session-and-bindings')); if (perfil === 'cliente') { await st().set({ [CHAVE_NOTIF_ESTADO]: { estado: 'cliente', em: Date.now(), msg: 'Acesso de cliente: não lê.' } }); return; } } catch (x) { /* só informativa */ }
    await comEsperaDeSessao(() => lerNotifs(cfg));
    await st().set({ [CHAVE_NOTIF_ESTADO]: { estado: 'ok', em: Date.now() } });
  } catch (x) {
    try { await st().set({ [CHAVE_NOTIF_ESTADO]: { estado: x instanceof AuthError ? 'sem_sessao' : 'erro', em: Date.now(), msg: String(x && x.message || x).slice(0, 200) } }); } catch (y) { /* nada */ }
  } finally { lendoNotif = false; }
}
/** Treinados direto do Hub: com o código e o Hub aberto numa aba, a cada `horasAuto` (10 min depois de uma tentativa que não deu certo). */
export async function rodarTreinados() {
  try {
    const cfg = await loadConfig();
    if (!String(cfg.hubCodigo || '').trim() || cfg.hubAuto === false) return;
    const e = (await st().get(CHAVE_HUB_ESTADO))[CHAVE_HUB_ESTADO], agora = Date.now();
    // lista puxada com uma regra antiga (antes da conferência dos contatos, 0.43.3): puxa de novo já
    if (e && (!e.ok || e.regra === REGRA_TREINADAS) && agora - (e.em || 0) < (e.ok ? (cfg.horasAuto || 6) * 3600 * 1000 : 10 * 60 * 1000)) return;
    await puxarTreinados();
  } catch (x) { /* só os treinados falharam */ }
}
/**
 * Último uso do portal pelas Solicitações de Serviço, de TODAS as empresas (só as listas + os trâmites que precisam, ver solicitacoes.js):
 * a cada hora. O "último envio" só por arquivos não é confiável (empresa que só usa Solicitações parecia anos parada), então as duas fontes valem.
 * Falhar aqui não derruba o resto. Guarda só CNPJ -> data (monitor-solicitacoes); recuo de 10 min depois de uma falha.
 */
export const CHAVE_SOLIC = 'monitor-solicitacoes', CHAVE_SOLIC_ESTADO = 'monitor-solicitacoes-estado';
export const ESCOPO_SOLIC = 'todas-v2';
let lendoSolic = false;
export async function rodarSolicitacoes() {
  if (lendoSolic) return;
  try {
    const cfg = await loadConfig();
    if (cfg.autoLer === false) return;
    const g = (await st().get(CHAVE_SOLIC))[CHAVE_SOLIC], e = (await st().get(CHAVE_SOLIC_ESTADO))[CHAVE_SOLIC_ESTADO], agora = Date.now();
    if (g && g.escopo === ESCOPO_SOLIC && g.completo !== false && agora - (g.em || 0) < 3600 * 1000 && g.assinatura === assinaturaTreinadas(cfg.trained)) return;   // a parcial (só as treinadas) não segura: termina a leitura
    if (e && e.estado === 'lendo' && agora - e.em < 5 * 60 * 1000) return;
    if (e && e.estado !== 'lendo' && e.estado !== 'ok' && agora - e.em < 10 * 60 * 1000) return;
    const guardado = (await st().get(CHAVE_CLIENTES))[CHAVE_CLIENTES];
    if (!guardado || !guardado.clientes) return;       // a lista de clientes vem da leitura principal; sem ela as Solicitações esperam (nunca refaz a lista aqui)
    lendoSolic = true;
    await st().set({ [CHAVE_SOLIC_ESTADO]: { estado: 'lendo', em: agora } });
    const { f: f0 } = criarFetcher(), f = comRetentativa(f0, { base: 400 });      // 0.45.26
    try { if (perfilDaSessao(await f(API + 'security/v1/session-and-bindings')) === 'cliente') { await st().set({ [CHAVE_SOLIC_ESTADO]: { estado: 'cliente', em: Date.now() } }); return; } } catch (x) { /* só informativa */ }
    const ativos = guardado.clientes.filter(c => c.codigo && c.cnpj && !c.inativo);
    const codCnpj = {}; for (const c of ativos) codCnpj[String(c.codigo)] = c.cnpj;
    // treinadas: data exata (lê também as respostas do cliente); a empresa treinada vale pela raiz do CNPJ (todos os estabelecimentos do grupo)
    const raizes = raizesParaLer(cfg.trained);
    const precisos = ativos.filter(c => raizes.has(String(c.cnpj).slice(0, 8))).map(c => String(c.codigo));
    const dia = n => new Date(agora - n * 864e5).toISOString().slice(0, 10);
    const semCodigo = cfg.trained.filter(t => { const rs = raizesParaLer([t]); return !ativos.some(c => rs.has(String(c.cnpj).slice(0, 8))); }).length;
    const gravar = (r, completo) => {
      const porCnpjDia = {};
      for (const [cod, d] of Object.entries(r.porCodigo)) { const cnpj = codCnpj[cod]; if (cnpj && d > (porCnpjDia[cnpj] || '')) porCnpjDia[cnpj] = d; }
      return st().set({ [CHAVE_SOLIC]: { em: Date.now(), escopo: ESCOPO_SOLIC, completo, assinatura: assinaturaTreinadas(cfg.trained), porCnpj: porCnpjDia, lidas: r.lidas, tramites: r.tramites, limitada: r.limitada, semAcesso: r.semAcesso, semCodigo } });
    };
    // as treinadas prontas já valem para o bloco "Treinados sem envio" (as outras empresas só servem para "Últimos envios"); se já havia
    // uma leitura completa e recente, ela fica até a nova terminar (nada de trocar o bom pelo parcial)
    const onTreinadas = async parcial => { const atual = (await st().get(CHAVE_SOLIC))[CHAVE_SOLIC]; if (!atual || atual.escopo !== ESCOPO_SOLIC || atual.completo === false || atual.assinatura !== assinaturaTreinadas(cfg.trained)) await gravar(parcial, false);
      await st().set({ [CHAVE_SOLIC_ESTADO]: { estado: 'lendo', em: Date.now() } }); };     // ainda lendo as outras: renova o aviso para outra aba não começar de novo
    // em paralelo com a leitura das empresas (0.43.2): enquanto ela roda, 1 chamada por vez para não pesar no Onvio; sozinha, 3
    const r = await segurarAba(() => lerEnviosPorSolicitacao(f, null, { desde: dia(730), recorte: dia(cfg.diasSemEnvio || 30), precisos, pausa, onTreinadas, paralelo: rodando ? 1 : 3 }), 'solicitacoes');
    await gravar(r, true);
    await st().set({ [CHAVE_SOLIC_ESTADO]: { estado: 'ok', em: Date.now() } });
  } catch (x) {
    try { await st().set({ [CHAVE_SOLIC_ESTADO]: { estado: x instanceof AuthError ? 'sem_sessao' : 'erro', em: Date.now(), msg: String(x && x.message || x).slice(0, 200) } }); } catch (y) { /* nada */ }
  } finally { lendoSolic = false; }
}
export const precisaNotifs = (g, cfg, agora = Date.now()) => !g || agora - (g.em || 0) >= (cfg.horasAuto || 6) * 3600 * 1000;

export async function rodarAgora({ onEstado } = {}) {
  if (rodando) return;
  const avisa = e => { gravarEstado(e); if (onEstado) onEstado(e); };
  try {
    const cfg = await loadConfig(), snap = await loadSnapshot(), estado = (await st().get(CHAVE_ESTADO))[CHAVE_ESTADO];
    if (estado && estado.estado !== 'ok' && estado.estado !== 'rodando' && estado.fimEm && Date.now() - estado.fimEm < 30 * 60 * 1000) return;   // falhou há pouco: espera 30 min
    const completa = precisaColetar({ snapshot: snap, cfg, estado }), rapida = !completa && precisaRapida({ snapshot: snap, cfg });
    if (!completa && !rapida) return;
    rodando = true;
    if (!(await pegarTrava())) { rodando = false; return; }
    const res = await segurarAba(() => comEsperaDeSessao(() => (completa ? leituraCompleta(cfg, avisa) : leituraRapida(cfg, snap, avisa))));
    if (res && res.refazer) await segurarAba(() => leituraCompleta(cfg, avisa));      // a conferência achou diferença: a próxima já é inteira
  } catch (e) {
    registrarErro('leitura-automatica', e);
    avisa({ estado: e instanceof AuthError ? 'sem_sessao' : 'erro', fimEm: Date.now(), msg: textoErro(e).slice(0, 240) });
    // a leitura parou: o que já foi lido fica, mas a tela não pode continuar dizendo "lendo ao vivo"
    try { const s = await loadSnapshot(); if (s && s.lendo) await saveSnapshot({ ...s, lendo: false, parcial: true, interrompida: true }); } catch (x) { /* só o aviso */ }
  } finally { rodando = false; await soltar(); }
}

/**
 * Um ciclo por vez, em fila, para nada disputar o Onvio com a leitura principal das empresas (que é a que importa e a mais pesada):
 * primeiro o que é leve e rápido (treinados do Hub e notificações da equipe), depois a leitura principal e SÓ DEPOIS os extras
 * (Solicitações e histórico). Se um ciclo ainda está rodando, o minuto seguinte espera: nada se acumula nem roda em paralelo.
 */
let cicloAtivo = false;
export async function ciclo(onEstado) {
  if (cicloAtivo) return;
  cicloAtivo = true;
  try {
    await rodarTreinados();        // a lista do Hub é rápida e o bloco Treinados sem envio depende dela: vem primeiro (0.37.9)
    // as notificações têm fila própria (iniciar): a leitura das empresas (27 min) não pode segurar a nova tentativa delas (0.43.12)
    // as Solicitações têm fila própria (iniciar): não esperam mais a leitura completa das empresas acabar (0.43.2, Josué 30/11/2026:
    // "sem envio continua demorando muito para carregar"; a leitura das ~1.000 empresas segurava as Solicitações por muitos minutos)
    await rodarAgora({ onEstado });
    await rodarHistorico();
  } catch (e) { /* cada etapa já guarda o próprio erro; o ciclo seguinte tenta de novo */ }
  finally { cicloAtivo = false; }
}

/** Liga a leitura: começa 2 s depois de a página abrir e confere a cada minuto se há o que ler (completa a cada `horasAuto`, rápida a cada 10 min). */
export function iniciar({ onEstado, atrasoMs = 2000, cadaMs = 60 * 1000 } = {}) {
  setTimeout(() => ciclo(onEstado), atrasoMs);
  setInterval(() => ciclo(onEstado), cadaMs);
  // fila própria das Solicitações (o bloco "Treinados sem envio" depende delas): começa junto, roda ao lado da leitura das empresas
  setTimeout(() => rodarNotifs(), atrasoMs + 500);
  setInterval(() => rodarNotifs(), 30 * 1000);
  setTimeout(() => rodarSolicitacoes(), atrasoMs + 1500);
  setInterval(() => rodarSolicitacoes(), cadaMs);
  // A página do Onvio saiu no meio da leitura (recarga, "Ver no portal" indo a outra tela): solta a vez na hora, para a próxima página
  // recomeçar logo em vez de esperar 3 min. O que já foi lido fica.
  // Na saída da página só dá tempo de UMA gravação, sem esperar nada antes: apaga a trava (lendo nesta aba, a trava é desta aba). A próxima
  // página recomeça a leitura e grava o andamento por cima.
  // Mesma ideia para as Solicitações e as notificações: marca a leitura como interrompida (em: 0) para a próxima página recomeçar já,
  // em vez de esperar 5 min achando que outra aba ainda está lendo.
  addEventListener('pagehide', () => {
    try {
      // uma gravação só (não dá tempo de duas): a trava vencida (em: 0) vale como solta
      const g = {};
      if (rodando) g[CHAVE_TRAVA] = { id: '', em: 0 };
      if (lendoSolic) g[CHAVE_SOLIC_ESTADO] = { estado: 'interrompida', em: 0 };
      if (lendoNotif) g[CHAVE_NOTIF_ESTADO] = { estado: 'interrompida', em: 0 };
      if (Object.keys(g).length) st().set(g);
    } catch (e) { /* extensão atualizada */ }
  });
}
