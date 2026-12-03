// Leitor do Onvio (Fase 4c). SÓ LEITURA: GET numa lista fechada de rotas, dentro da sessão do usuário do escritório.
// Rotas e formatos seguem o mapeamento do Control Onvio (portal-do-cliente.md, hub-envio-completo). Tudo que o Onvio
// pode ter mudado falha de forma visível (diagnóstico), nunca vira número errado em silêncio.
// O "fetcher" é injetado: no navegador vem da aba do Onvio (src/onvio-tab.js); nos testes é uma API simulada.

export const API = 'https://onvio.com.br/api/';
const PERMITIDAS = [
  /^security\/v1\/session-and-bindings$/i,
  /^br-payroll-sr\/v1\/clients$/i,
  /^cnd\/v1\/clients$/i,
  /^manifesto\/v1\/clients$/i,
  /^br-payroll-sr\/v1\/employees$/i,                                    // equipe do escritório (ativos): id, contactId, nome
  /^service-requesting\/v1\/contact-notifications\/[0-9a-f-]{8,40}$/i,     // configuração de notificação de um contato (observada no portal)
  /^storage\/v1\/projects$/i,
  // Solicitações de Serviço (só leitura, para saber quando o cliente enviou anexo): as 10 listas e os trâmites delas
  /^service-requesting\/v1\/tickets\/generic$/i,
  /^br-payroll-sr\/v1\/(employees-registrations|taxpayers-registrations|interns-registrations|prior-notice-vacations|vacation-calculations|prior-notice-terminations|termination-calculations|employee-leave|payroll-entries)$/i,
  /^(service-requesting\/v1\/tickets|br-payroll-sr\/v1\/(tickets|employees-registrations|payroll-entries))\/[0-9a-f-]{8,40}\/topics$/i,
  /^storage\/v2\/(Projects|Folders)\/[^/]+\/children$/i,
  /^storage\/v1\/projects\/[^/]+$/i,                                       // conferência antes de enviar uma pasta vazia para a lixeira
  /^storage\/v1\/folders\/[^/]+\/documents\/[^/]+\/metadata$/i,         // conferência antes de renomear (só os metadados do arquivo)
];
/** Leitura do conteúdo de UM arquivo, só para o "Ver aqui" (0.45.0): GET storage/v1/Folders/{pasta}/documents/{arquivo}, sem parâmetros, só no Onvio. Nada é guardado. */
export const documentoPermitido = u => { try { const x = new URL(u); return x.protocol === 'https:' && x.hostname === 'onvio.com.br' && /^\/api\/storage\/v1\/Folders\/[0-9A-Za-z-]{6,64}\/documents\/[0-9A-Za-z-]{6,64}$/.test(x.pathname) && !x.search && !x.hash; } catch (e) { return false; } };
export class AuthError extends Error {}

/** Só estas rotas, só no onvio.com.br. Qualquer outra recusa antes de sair da extensão. */
export function leituraPermitida(url) {
  let u; try { u = new URL(url); } catch (e) { return false; }
  if (u.origin !== 'https://onvio.com.br' || !u.pathname.startsWith('/api/')) return false;
  const caminho = u.pathname.slice(5);
  return PERMITIDAS.some(r => r.test(caminho));
}
/** Nome da rota sem ids e sem valores (para o relatório): storage/v2/Folders/{id}/children. */
export const rotulo = url => { try { return new URL(url).pathname.slice(5).replace(/\/[^/]+(?=\/children$)/, '/{id}').replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|[0-9a-f]{32}/gi, '{id}') + (new URL(url).searchParams.has('primaryAssociationId') ? '?primaryAssociationId={id}' : ''); } catch (e) { return String(url).slice(0, 60); } };
/**
 * Limite GERAL de chamadas ao mesmo tempo (motor de leitura 0.43.11; Josué, 02/12/2026: "esse tempo de leitura é inaceitável… o tempo de leitura fica
 * variando, uma hora ele lê rápido e na outra ele demora"; "se for preciso troque o motor de leitura").
 * O controle antigo comparava o tempo de resposta com o MELHOR já visto (que só descia): o tamanho da página muda muito o tempo de cada chamada,
 * então qualquer fase mais pesada parecia "o Onvio saturando" e o limite caía até 2 (94 reduções numa leitura de 27 min com 4,7 chamadas/s).
 * Agora o controle é o de redes (AIMD) por sinal CLARO do Onvio, sem comparar com o melhor de todos os tempos:
 *  - começa ALTO (`inicio`) e sobe de um em um a cada 20 respostas boas, até `max`;
 *  - cai pela metade (mínimo `min`) em 429/502/503/504 e em falha de rede, e só volta a subir depois de respostas boas;
 *  - trava de segurança por lentidão EXTREMA: a mediana das últimas 40 respostas mais de 8 vezes o patamar (20% mais rápido das últimas 400) reduz
 *    em 25%, com pausa de 60 chamadas antes da próxima redução (nunca em cadeia).
 *  - (0.43.13) trava por TAXA DE ERRO: 4 erros de servidor (500, resposta inválida...) nas últimas 50 chamadas reduzem em 25%, com pausa de 100 chamadas;
 *    erro isolado, 404/400/412 e sessão não contam (são da pasta, não do ritmo).
 * `estatisticas()` devolve o que aconteceu (inclui o limite médio, para saber se o ritmo ficou estável).
 */
export function limitado(fetcher, { max = 32, min = 2, inicio = 6 } = {}) {
  let alvo = Math.min(inicio, max), ativos = 0, boas = 0, n = 0, pico = alvo, recuos = 0, lentos = 0, soma = 0, somaAlvo = 0, pausaReducao = 0, pausaErro = 0, porErro = 0;
  const janela = []; let nErros = 0;        // últimas 50 chamadas: 1 = erro de servidor
  const marcar = erro => { janela.push(erro ? 1 : 0); nErros += erro ? 1 : 0; if (janela.length > 50) nErros -= janela.shift(); if (pausaErro > 0) pausaErro--; };
  const anel = []; let pos = 0;
  const fila = [];
  const andar = () => { while (ativos < alvo && fila.length) { ativos++; fila.shift()(); } };
  const percentil = (lista, q) => { const o = lista.slice().sort((a, b) => a - b); return o[Math.min(o.length - 1, Math.floor(q * o.length))]; };
  const medir = ms => {
    ms = Math.max(1, ms);
    n++; soma += ms; somaAlvo += alvo;
    if (anel.length < 400) anel.push(ms); else { anel[pos] = ms; pos = (pos + 1) % 400; }
    if (pausaReducao > 0) pausaReducao--;
    marcar(false);
    if (n >= 100 && n % 20 === 0) {
      const recentes = anel.length < 400 ? anel.slice(-40) : [...anel.slice(pos), ...anel.slice(0, pos)].slice(-40);
      if (pausaReducao === 0 && alvo > min && percentil(recentes, 0.5) > 8 * percentil(anel, 0.2)) { alvo = Math.max(min, Math.floor(alvo * 0.75)); lentos++; boas = 0; pausaReducao = 60; }
    }
    if (boas >= 20 && alvo < max) { alvo++; pico = Math.max(pico, alvo); boas = 0; }
  };
  const f = url => new Promise((ok, erro) => {
    fila.push(async () => {
      const t0 = Date.now();
      try { const r = await fetcher(url); boas++; medir(Date.now() - t0); ok(r); }
      catch (e) {
        const m = String(e && e.message || e);
        if (/HTTP (429|502|503|504)|falha de rede/.test(m)) { alvo = Math.max(min, Math.floor(alvo / 2)); boas = 0; recuos++; marcar(false); }
        else if (!(e instanceof AuthError) && !/HTTP (400|401|403|404|412)|leitura não permitida/.test(m)) {
          marcar(true);
          if (nErros >= 4 && pausaErro === 0 && alvo > min) { alvo = Math.max(min, Math.floor(alvo * 0.75)); porErro++; boas = 0; pausaErro = 100; }
        } else marcar(false);
        erro(e);
      }
      finally { ativos--; andar(); }
    });
    andar();
  });
  f.via = fetcher.via; f.alvo = () => alvo; f.ativos = () => ativos;
  f.estatisticas = () => ({ chamadas: n, latenciaMediaMs: n ? Math.round(soma / n) : 0, limiteFinal: alvo, limitePico: pico, limiteMedio: n ? Math.round((somaAlvo / n) * 10) / 10 : alvo, recuos, reducoesPorLentidao: lentos, reducoesPorErro: porErro });
  return f;
}
export const guardar = (fetcher, onChamada) => async url => {
  if (!leituraPermitida(url)) throw new Error('leitura não permitida: ' + String(url).slice(0, 80));
  const t0 = Date.now();
  try { const r = await fetcher(url); if (onChamada) onChamada({ rota: rotulo(url), ok: true, ms: Date.now() - t0 }); return r; }
  catch (e) { if (onChamada) onChamada({ rota: rotulo(url), ok: false, erro: String(e && e.message || e).slice(0, 90), ms: Date.now() - t0 }); throw e; }
};
/** Junta as chamadas por rota: quantas, quantas falharam e o último erro. */
export function resumirChamadas(log) {
  const por = new Map();
  for (const c of log) { const g = por.get(c.rota) || { rota: c.rota, n: 0, falhas: 0, erro: '' }; g.n++; if (!c.ok) { g.falhas++; g.erro = c.erro; } por.set(c.rota, g); }
  return [...por.values()];
}

const semAcento = t => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
export const listaDe = d => Array.isArray(d) ? d : (d && (d.items || d.content || (d.data && (d.data.items || d.data)))) || [];
const nomeDe = x => String((x && (x.name || x.title || x.displayName)) || '');
export const ehPasta = x => !!x && (/folder|container|project/i.test(String(x.itemType || x.type || '')) ||
  (x.itemType == null && x.type == null && !x.mimeType && !x.documentType && x.originalItemSize == null));

// ---------- Perfil: só a visão do escritório ----------
const CHAVE_TIPO = /^(user)?(type|kind|role|roles|profile|perfil|tipo|audience|usertype|accounttype|persona|context|product|application|app)$/i;
const EH_CLIENTE = /\b(client|cliente|clientes|customer|contact|clientcenter|client_?user|portal_?client)\b/i;
const EH_ESCRITORIO = /\b(staff|firm|escrit[oó]rio|employee|accountant|contador|professional|onvio_?staff|staffcenter)\b/i;
/** 'escritorio' | 'cliente' | null (sem sinal claro). */
export function perfilDaSessao(s) {
  if (!s || typeof s !== 'object') return null;
  let cli = false, esc = false;
  const ver = (o, prof) => {
    if (!o || typeof o !== 'object' || prof > 4) return;
    for (const [k, v] of Object.entries(o)) {
      const kn = k.replace(/[_\s-]/g, '');
      if (/^(OnvioStaffAccess|DefaultStaff)$/i.test(kn) && (v === true || (typeof v === 'string' && !/^(|false|no|none|deny|denied|0)$/i.test(v.trim())))) esc = true;
      if (typeof v === 'boolean' && v) {
        if (/^is(client|clientuser|contact|customer|cliente)$/i.test(kn)) cli = true;
        if (/^is(staff|staffuser|firm|firmuser|employee|escritorio)$/i.test(kn)) esc = true;
      } else if ((typeof v === 'string' || Array.isArray(v)) && CHAVE_TIPO.test(kn)) {
        const txt = [].concat(v).filter(x => typeof x === 'string').join(' ').replace(/([a-z])([A-Z])/g, '$1 $2');
        if (EH_CLIENTE.test(txt)) cli = true;
        if (EH_ESCRITORIO.test(txt)) esc = true;
      } else if (v && typeof v === 'object') ver(v, prof + 1);
    }
  };
  ver(s, 0);
  return cli && !esc ? 'cliente' : esc && !cli ? 'escritorio' : null;
}

// ---------- Clientes ----------
/** Roda as tarefas com no máximo `n` ao mesmo tempo, devolvendo os resultados na ordem. */
async function emParalelo(tarefas, n) {
  const out = new Array(tarefas.length); let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, tarefas.length) }, async () => { while (i < tarefas.length) { const k = i++; out[k] = await tarefas[k](); } }));
  return out;
}
const urlPagina = (caminho, p) => `${API}${caminho}?itemsPerPage=100&pageIndex=${p}&startIndex=${(p - 1) * 100}`;
/** Lê a lista inteira: a 1ª página diz o total e as demais vêm 4 de cada vez. Sem total, segue página a página. */
async function paginar(fetcher, caminho, pausa, onPagina) {
  const d1 = await fetcher(urlPagina(caminho, 1));
  const itens = [...listaDe(d1)];
  const total = Number(d1 && (d1.totalItems || d1.totalElements)) || 0;
  const paginas = Number(d1 && d1.totalPages) || (total ? Math.ceil(total / 100) : 0);
  if (onPagina) onPagina(itens.length, total);
  if (itens.length < 100 || (total && itens.length >= total)) return itens;
  if (paginas > 1) {
    if (paginas > 40) ESTAT.listasCortadas++;      // 0.45.26: lista com mais de 40 páginas (4.000 itens) é cortada: conta, para aparecer no diagnóstico
    const resto = await emParalelo(Array.from({ length: Math.min(paginas, 40) - 1 }, (_, k) => async () => { const d = await fetcher(urlPagina(caminho, k + 2)); const l = listaDe(d); if (onPagina) onPagina(null, total, l.length); return l; }), 4);
    resto.forEach(l => itens.push(...l));
    return itens;
  }
  for (let pagina = 2; pagina <= 40; pagina++) {           // o Onvio não informou o total: página a página
    const d = await fetcher(urlPagina(caminho, pagina)); const lote = listaDe(d); itens.push(...lote);
    if (onPagina) onPagina(itens.length, total);
    if (lote.length < 100) break;
    if (pagina === 40) ESTAT.listasCortadas++;
    if (pausa) await pausa(150);
  }
  return itens;
}
/**
 * Empresas, juntando pelo código as listas que o usuário conseguir ler: folha (id, código, nome), CND (CNPJ, situação) e,
 * se as duas não derem nada, a de NF-e. Cada fonte é independente: quem não é do Pessoal leva 403 na folha e a leitura segue pela CND.
 * O id usado nos documentos pode ser o da folha ou o da CND (o Control Onvio tenta os dois): guardamos todos.
 * Só falha de vez se NENHUMA fonte responder; aí devolve o motivo de cada uma.
 */
export async function listarClientes(fetcher, { pausa, onLista } = {}) {
  const por = new Map(), fontes = {};
  const nova = (codigo, id, nome) => ({ ids: id == null ? [] : [String(id)], codigo, nome: nome || '', cnpj: '', inativo: false, situacao: '' });
  const juntar = (c, nome, cnpj, inativo) => {
    if (!c) return;
    const codigo = c.code == null ? '' : String(c.code);
    const chave = codigo || `id:${c.id}`;
    const e = por.get(chave) || por.set(chave, nova(codigo, null, nome(c))).get(chave);
    if (c.id != null && !e.ids.includes(String(c.id))) e.ids.push(String(c.id));
    if (!e.nome) e.nome = nome(c);
    const doc = cnpj(c); if (doc) e.cnpj = doc;
    if (inativo(c)) e.inativo = true;
    if (c.clientStatus != null) e.situacao = String(c.clientStatus).slice(0, 30);
  };
  const doc = v => String(v || '').toUpperCase().replace(/[^0-9A-Z]/g, '');
  const rodar = async (nome, caminho, tratar) => {
    let lidos = 0;
    try { const itens = await paginar(fetcher, caminho, pausa, (n, total, mais) => { lidos = n != null ? Math.max(lidos, n) : lidos + (mais || 0); if (onLista) onLista({ fonte: nome, lidos, total }); }); itens.forEach(tratar); fontes[nome] = { ok: true, n: itens.length }; }
    catch (e) { fontes[nome] = { ok: false, erro: String(e && e.message || e), auth: e instanceof AuthError }; }
  };
  await rodar('folha', 'br-payroll-sr/v1/clients', c => c && c.id != null && juntar(c, x => x.name || x.clientName, () => '', () => false));
  await rodar('cnd', 'cnd/v1/clients', c => c && juntar(c, x => x.clientName || x.name, x => doc(x.nationalIdentity), x => /inativ|inactive|desativ|baixad/i.test(String(x.clientStatus || ''))));
  if (!por.size) await rodar('nfe', 'manifesto/v1/clients', c => c && juntar(c, x => x.name || x.clientName, x => doc(x.nationalIdentity), x => x.active === false || /inativ|inactive|desativ|baixad/i.test(String(x.clientStatus || ''))));
  if (!por.size) {
    const motivo = Object.entries(fontes).map(([k, v]) => `${k}: ${v.ok ? 'vazia' : v.erro}`).join(' · ');
    throw (Object.values(fontes).some(v => v.auth) ? new AuthError(motivo) : new Error(motivo));
  }
  return { clientes: [...por.values()], falhaCnd: fontes.cnd && !fontes.cnd.ok ? fontes.cnd.erro : '', fontes };
}

// ---------- Documentos ----------
const URL_PROJETOS = id => `${API}storage/v1/projects?primaryAssociationId=${encodeURIComponent(id)}&primaryAssociationType=Client&getScheduleItems=true`;
let TAM_PAGINA = 500;           // páginas grandes = menos chamadas por pasta; se o Onvio recusar (400/413/422), volta a 100 e lembra
export const tamanhoDaPagina = () => TAM_PAGINA;
const URL_FILHOS = (tipo, id, de, n = TAM_PAGINA) => `${API}storage/v2/${tipo}/${encodeURIComponent(id)}/children?from=${de}&pageSize=${n}&sort=name:asc&containersOnly=false&trashed=false&countDocuments=false&calculateLocks=true`;

/** O que a leitura deixou de pedir ao Onvio sem perder nada (para o Desempenho): zerado a cada coleta. */
export const ESTAT = { listasCortadas: 0, pastasVazias: 0, paginasPoupadas: 0, reaproveitados: 0, confere: { iguais: 0, diferentes: 0 }, datas: { projetos: 0, projetosOk: 0, pastas: 0, pastasOk: 0 } };
// Medição (só contagem, nada muda na leitura): a data de alteração que o Onvio dá a uma pasta acompanha o que entra lá dentro, até nas subpastas?
// Se sempre acompanhar, a leitura pode pular as pastas que não mudaram desde a última leitura. "ok" = nada dentro é mais novo que a data da pasta.
const quando = v => { const t = Date.parse(v || ''); return isNaN(t) ? 0 : t; };
const TOLERANCIA_MS = 2 * 60 * 1000;
function contarDatas(regs) {
  for (const g of regs) {
    if (!g.mod || !g.max) continue;
    const ok = g.max <= g.mod + TOLERANCIA_MS;
    if (g.projeto) { ESTAT.datas.projetos++; if (ok) ESTAT.datas.projetosOk++; } else { ESTAT.datas.pastas++; if (ok) ESTAT.datas.pastasOk++; }
  }
}
export async function filhosDe(fetcher, tipo, id, pausa) {      // pausa só no modo suave; no rápido o limite geral cuida do ritmo
  const out = []; out.truncado = false;      // 0.45.22: true se parou no limite de 20 páginas com mais itens (antes cortava sem avisar)
  for (let de = 1, n = 0; n < 20; n++) {
    let d;
    try { d = await fetcher(URL_FILHOS(tipo, id, de)); }
    catch (e) { if (TAM_PAGINA > 100 && /HTTP (400|413|422)/.test(String(e && e.message))) { TAM_PAGINA = 100; d = await fetcher(URL_FILHOS(tipo, id, de, 100)); } else throw e; }
    const lote = listaDe(d);
    out.push(...lote);
    const pag = (d && d.data && !Array.isArray(d.data) ? d.data : d) || {};
    // Sem "hasMore" (o Onvio não manda), há mais página só se veio a página cheia. Se o Onvio confirmou o tamanho pedido (itemsPerPage),
    // a página cheia é esse tamanho; senão vale o mínimo seguro de 100 (como antes). Poupa a chamada que voltava vazia em pastas de 100 a 499 itens.
    const pedido = TAM_PAGINA, aceito = Number(pag.itemsPerPage) || 0, cheia = aceito && aceito === pedido ? pedido : 100;
    if (!lote.length || !(pag.hasMore === true || (pag.hasMore == null && lote.length >= cheia))) { if (pag.hasMore == null && lote.length >= 100 && cheia > 100) ESTAT.paginasPoupadas++; break; }
    de += lote.length;
    if (n === 19) out.truncado = true;
    if (pausa) await pausa(200);
  }
  return out;
}

const AUTOR = /(creat|upload|added|owner|author)/i, LEITURA = /(read|view|vis)/i;
/** Quem enviou o arquivo: 'cliente' | 'escritorio' | 'indefinida'. Procura pistas nos campos de autoria (a confirmar no portal real). */
export function origemDoDocumento(d) {
  let cli = false, esc = false;
  const ver = (o, prof, autor) => {
    if (!o || typeof o !== 'object' || prof > 3) return;
    for (const [k, v] of Object.entries(o)) {
      if (LEITURA.test(k)) continue; // "lido pelo cliente" não é autoria
      const a = autor || AUTOR.test(k);
      if (typeof v === 'boolean') {
        if (a && v) { if (/client|cliente|customer/i.test(k)) cli = true; if (/staff|firm|escrit|employee/i.test(k)) esc = true; }
      } else if (typeof v === 'string') {
        if (a && /(type|role|kind|tipo|profile)/i.test(k)) { if (EH_CLIENTE.test(v)) cli = true; if (EH_ESCRITORIO.test(v)) esc = true; }
      } else if (v && typeof v === 'object' && !Array.isArray(v)) ver(v, prof + 1, a);
    }
  };
  ver(d, 0, false);
  return cli && !esc ? 'cliente' : esc && !cli ? 'escritorio' : 'indefinida';
}
/** Identificador de quem criou o item (o Onvio só informa `createdBy.userGuid`, sem dizer se é cliente ou escritório). */
const autorDe = x => { const c = x && (x.createdBy || x.uploadedBy || x.addedBy); return c && typeof c === 'object' && c.userGuid ? String(c.userGuid) : ''; };
const GUID = /^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i;
export const normGuid = s => String(s || '').toLowerCase().replace(/-/g, '');
const grupoDe = d => { const n = String(d.cnpj || '').toUpperCase().replace(/[^0-9A-Z]/g, ''); return n.length >= 8 ? n.slice(0, 8) : (n || d.empresa); };   // matriz e filiais contam como UMA empresa
/** Identificadores (GUID) de todos os funcionários do escritório, para comparar com quem enviou cada arquivo. Só em memória. */
export async function idsDaEquipe(fetcher) {
  const ids = new Set(); let vistos = 0;
  for (let pag = 0; pag < 5; pag++) {
    const d = await fetcher(`${API}br-payroll-sr/v1/employees?itemsPerPage=500&pageIndex=${pag}`);
    for (const x of listaDe(d)) {
      if (!x || typeof x !== 'object') continue; vistos++;
      const ver = (o, prof) => { for (const v of Object.values(o)) { if (typeof v === 'string' && GUID.test(v)) ids.add(normGuid(v)); else if (v && typeof v === 'object' && !Array.isArray(v) && prof < 2) ver(v, prof + 1); } };
      ver(x, 0);
    }
    const total = Number(d && d.totalItems) || 0, paginas = Number(d && d.totalPages) || 0, cheia = listaDe(d).length >= 500;
    if (paginas ? pag + 1 >= paginas : (total ? vistos >= total : !cheia)) break;      // 0.45.26: sem totais, só para quando a página vem curta (antes parava na 1ª)
  }
  return ids;
}
/**
 * Define a origem de cada arquivo pelo autor (o Onvio só informa `createdBy.userGuid`, sem dizer se é cliente ou escritório):
 *  1) EXATO, se o identificador de algum autor aparece na lista de funcionários do escritório (`equipeIds`): quem está na lista é escritório e
 *     os demais são clientes. Um GUID não bate por acaso, então basta UM autor coincidir para o vínculo valer;
 *  2) senão, heurística: quem envia para MUITAS empresas (ou é o usuário logado) é do escritório. Matriz e filiais contam como UMA empresa (um
 *     funcionário do cliente que envia para as 14 filiais do grupo não é do escritório).
 * Sem autor, mantém o que já tinha ('indefinida'). minEmpresas: em quantos grupos diferentes o autor tem de aparecer (3; 6 se a leitura for grande).
 */
export function classificarAutores(docs, { minEmpresas, equipeIds, forcarEquipe = false } = {}) {
  const empresasDe = new Map(), eu = new Set();
  const nEmp = new Set(docs.map(grupoDe)).size;
  const min = minEmpresas || (nEmp >= 30 ? 6 : 3);
  for (const d of docs) {
    if (!d.autor) continue;
    if (d.eu) eu.add(d.autor);
    (empresasDe.get(d.autor) || empresasDe.set(d.autor, new Set()).get(d.autor)).add(grupoDe(d));
  }
  const naEquipe = equipeIds && equipeIds.size ? [...empresasDe.keys()].filter(g => equipeIds.has(normGuid(g))) : [];
  // 0.45.25: na releitura rápida (só as treinadas) pode não haver ninguém da equipe no subconjunto; com a lista da equipe em mãos vale o método exato mesmo assim
  const exato = naEquipe.length > 0 || (forcarEquipe && !!(equipeIds && equipeIds.size));
  // 0.45.21: a lista da equipe é só de ativos; quem saiu e enviou arquivos em muitas empresas (10 ou mais: um cliente quase nunca passa disso) continua sendo do escritório
  const muitas = Math.max(min * 2, 10);
  const esc = exato ? new Set([...naEquipe, ...[...empresasDe].filter(([g, e]) => e.size >= muitas).map(([g]) => g)]) : new Set([...empresasDe].filter(([g, e]) => e.size >= min).map(([g]) => g));
  eu.forEach(g => esc.add(g));
  for (const d of docs) {
    if (!d.arquivo) { delete d.autor; delete d.eu; continue; }
    if (d.autor) d.origem = esc.has(d.autor) ? 'escritorio' : 'cliente';
    delete d.autor; delete d.eu;                                       // o identificador não fica guardado
  }
  return { distintos: empresasDe.size, escritorio: esc.size, clientes: empresasDe.size - esc.size, minEmpresas: min, metodo: exato ? 'equipe' : 'heuristica', naEquipe: naEquipe.length };
}
// 0.45.21: a data de envio é o dia de Brasília (um envio às 22h30 de 30/11 chega como 01/12 em UTC); sem fuso no texto, vale o dia escrito
const dia = v => {
  const s = String(v || ''); if (!/^\d{4}-\d{2}-\d{2}/.test(s)) return '';
  if (/T\d{2}:\d{2}.*(Z|[+-]\d{2}:?\d{2})$/.test(s)) { const t = Date.parse(s); if (!Number.isNaN(t)) { try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(t); } catch (e) { /* usa o dia escrito */ } } }
  return s.slice(0, 10);
};

/**
 * Pastas do padrão = as pastas de primeiro nível (projetos) da empresa modelo (Josué, 26/11/2026: EMPRESA EXEMPLO SIMPLES NACIONAL LTDA, código 9999,
 * "está com o padrão correto"). Uma chamada por id da empresa; só nomes de pasta, nada de arquivo. { ok, empresa, codigo, nomes } ou { ok:false, motivo }.
 */
export async function pastasDoModelo(fetcher, clientes, codigo = '9999') {
  const c = (clientes || []).find(x => String(x.codigo) === String(codigo));
  if (!c) return { ok: false, motivo: 'nao-achou' };
  for (const id of c.ids || []) {
    const nomes = [...new Set(listaDe(await fetcher(URL_PROJETOS(id))).filter(p => p && p.id != null).map(p => String(nomeDe(p) || '').trim()).filter(Boolean))];
    if (nomes.length) return { ok: true, empresa: c.nome, codigo: String(codigo), nomes };
  }
  return { ok: false, motivo: 'sem-pastas' };
}

/**
 * Lê as pastas e arquivos de UMA empresa. Os "projetos" do cliente são os departamentos (Pessoal, Fiscal...) e viram a pasta de
 * primeiro nível. Se houver um projeto só e o nome dele não for um departamento conhecido, a raiz é esse projeto (desenho antigo).
 */
/** O Onvio diz, na própria listagem, que a pasta não tem nada (nem arquivo nem subpasta): não precisa abrir. Só vale com a informação explícita. */
export const pastaSemNada = x => !!x && (x.hasChildren === false || (x.hasFiles === false && x.hasFolders === false));
// ---- Leitura incremental (0.43.7 e 0.43.8) ----
// Cada pasta (departamento ou subpasta) lida ganha uma marca: a data de alteração que o Onvio dá + o caminho (resumido). Na leitura seguinte,
// a pasta com a mesma marca não é aberta: os arquivos dela (e das subpastas) vêm da leitura anterior. Pasta movida ou renomeada muda o caminho,
// então é lida de novo. Duas pastas irmãs com o mesmo nome são sempre lidas (o caminho não as separa).
const hashTxt = t => { let h = 2166136261; for (let k = 0; k < t.length; k++) { h ^= t.charCodeAt(k); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
export const marcaPasta = (mod, caminho) => mod ? `${Math.round(mod / 1000).toString(36)}.${hashTxt(caminho.join('/'))}` : '';
const caminhoTxt = c => c.join('/');
const sobCaminho = (d, P) => d.arquivo && (P === '' || d.pasta === P || String(d.pasta || '').startsWith(P + '/'));
/** Assinatura do que está numa pasta (e nas subpastas): só id, nome e pasta de cada arquivo. Para conferir se a data do Onvio acompanhou tudo. */
const assinatura = (docs, P) => docs.filter(d => sobCaminho(d, P)).map(d => `${d.docId}|${d.arquivo}|${d.pasta}`).sort().join('\n');
const repetidos = lista => { const vistos = new Set(), dup = new Set(); for (const x of lista) { const n = semAcento(nomeDe(x)); if (vistos.has(n)) dup.add(n); vistos.add(n); } return dup; };

/**
 * Lê as pastas e arquivos de UMA empresa. `antes` (opcional) = a leitura anterior dela: { marcas: {id: marca}, docs, reusar, pastas, conferir, amostra }.
 *  - reusar: pasta com a mesma marca vem da leitura anterior (só os departamentos; com `pastas`, também as subpastas);
 *  - conferir: lê tudo e, nas pastas com a mesma marca, compara o que achou com o da leitura anterior (prova se a data pega também apagar e renomear);
 *  - amostra(): na leitura que reaproveita, sorteia pastas para ler mesmo assim e conferir (rede de segurança contínua).
 */
export async function lerEmpresa(fetcher, cliente, { pausa, profMax = 5, itensMax = 3000, conhecidas = [], soConhecidas = false, descer, rapido = false, antes = null } = {}) {
  if (rapido) pausa = null;                                     // modo rápido: sem pausas; o limite geral de chamadas (limitado) protege o Onvio
  let projetos = [];
  for (const id of cliente.ids) {
    projetos = listaDe(await fetcher(URL_PROJETOS(id))).filter(p => p && p.id != null);
    if (projetos.length) break;
    if (pausa) await pausa(200);
  }
  const ok = new Set(conhecidas.map(semAcento));
  const raizUnica = projetos.length === 1 && !ok.has(semAcento(nomeDe(projetos[0])));
  // Para ler mais rápido, só desce nos projetos conhecidos (departamentos que importam); os outros entram só pelo nome.
  const lerSo = new Set((descer || conhecidas).map(semAcento));
  const regs = [];      // datas das pastas abertas (medição)
  // "Ver no portal": o endereço que o próprio Onvio dá para cada pasta (staffCenterViewPath), só o caminho
  const ver = {}, caminhoDe = x => { const v = x && (x.staffCenterViewPath || x.viewPath); return typeof v === 'string' && v.length <= 400 ? v : ''; };
  for (const p of projetos) { const v = caminhoDe(p); if (v) ver[String(p.id)] = v; }
  const desce = p => !soConhecidas || raizUnica || lerSo.has(semAcento(nomeDe(p)));
  const marcas = {}, docsAntes = [], conferir = [];       // conferir: [caminho] das pastas lidas que tinham a mesma marca
  let reaproveitados = 0;
  const marcaAntes = id => (antes && antes.marcas && antes.marcas[String(id)]) || '';
  // decide, para uma pasta com marca igual à anterior, se vem da leitura anterior (true) ou é lida (false, e entra na conferência)
  const reusa = (id, marca, caminho, ehSub, dup) => {
    if (!antes || !marca || dup || marcaAntes(id) !== marca) return false;
    if (antes.conferir || (antes.amostra && antes.amostra())) { conferir.push(caminhoTxt(caminho)); return false; }
    if (!antes.reusar || (ehSub && !antes.pastas)) return false;
    docsAntes.push(...antes.docs.filter(d => sobCaminho(d, caminhoTxt(caminho))).map(d => ({ ...d }))); reaproveitados++; ESTAT.reaproveitados++;
    return true;
  };
  const dupProj = repetidos(projetos);
  const fila = [];
  for (const p of projetos.filter(desce)) {
    const caminho = raizUnica ? [] : [nomeDe(p)], m = quando(p.modifiedDate), marca = marcaPasta(m, caminho);
    if (marca) marcas[String(p.id)] = marca;
    if (pastaSemNada(p)) { ESTAT.pastasVazias++; continue; }
    if (reusa(p.id, marca, caminho, false, dupProj.has(semAcento(nomeDe(p))))) continue;
    const g = { mod: m, max: 0, projeto: true }; regs.push(g);
    fila.push({ tipo: 'Projects', id: p.id, caminho, prof: 0, regs: [g] });
  }
  const docs = projetos.filter(p => !desce(p)).map(p => ({ empresa: cliente.nome, cnpj: cliente.cnpj, pasta: nomeDe(p), arquivo: '', data: '', origem: 'sistema',
    // o que o Onvio informa da pasta (sem abrir): vazia? (hasChildren) e se o usuário pode excluir. null = o Onvio não disse.
    pastaId: p.id != null ? String(p.id) : '', pastaTipo: 'Projects', vazia: p.hasChildren === false ? true : p.hasChildren === true ? false : null, podeExcluir: p.permissions && typeof p.permissions.delete === 'boolean' ? p.permissions.delete : null }));
  const _amostra = { pasta: null, doc: null }; let truncado = false, itens = 0;
  const NOS_POR_VEZ = rapido ? 6 : 1;                           // pastas da mesma empresa lidas juntas (o resultado é o mesmo, só chega antes)
  while (fila.length) {
    const lote = fila.splice(0, NOS_POR_VEZ);
    if (pausa) await pausa(120);
    const lidos = await Promise.all(lote.map(async no => ({ no, filhos: await filhosDe(fetcher, no.tipo, no.id, pausa) })));
    for (const { no, filhos } of lidos) {
      if (filhos.truncado) truncado = true;
      const dup = repetidos(filhos.filter(ehPasta));
      for (const x of filhos) {
        if (++itens > itensMax) { truncado = true; break; }
        const tx = Math.max(quando(x.createdDate), quando(x.modifiedDate));
        if (tx) for (const g of no.regs || []) if (tx > g.max) g.max = tx;
        if (ehPasta(x)) {
          _amostra.pasta = _amostra.pasta || x;
          if (pastaSemNada(x)) { ESTAT.pastasVazias++; continue; }
          if (no.prof < profMax && x.id != null) {
            const caminho = [...no.caminho, nomeDe(x)], m = quando(x.modifiedDate), marca = marcaPasta(m, caminho);
            if (marca) marcas[String(x.id)] = marca;
            { const v = caminhoDe(x); if (v) ver[String(x.id)] = v; }
            if (reusa(x.id, marca, caminho, true, dup.has(semAcento(nomeDe(x))))) continue;
            const g = { mod: m, max: 0 }; regs.push(g);
            fila.push({ tipo: 'Folders', id: x.id, caminho, prof: no.prof + 1, regs: [...(no.regs || []), g] });
          } else truncado = true;
        }
        else { _amostra.doc = _amostra.doc || x; docs.push({ empresa: cliente.nome, cnpj: cliente.cnpj, pasta: no.caminho.join('/'), arquivo: nomeDe(x), docId: x.id != null ? String(x.id) : '', pastaId: no.id != null ? String(no.id) : '', pastaTipo: no.tipo, data: dia(x.createdDate || x.modifiedDate), origem: origemDoDocumento(x), autor: autorDe(x), eu: !!(x.createdBy && x.createdBy.isCurrentUser) }); }
      }
      if (itens > itensMax) break;
    }
    if (itens > itensMax) break;
  }
  if (!truncado) contarDatas(regs);      // leitura cortada não serve para medir
  // conferência: o que estava na pasta com a mesma data é exatamente o que estava antes? (cada pasta conta uma vez; as de dentro de uma conferida já estão nela)
  const conf = { iguais: 0, diferentes: 0 };
  if (!truncado && conferir.length) {
    const lidosAgora = docs.concat(docsAntes);
    for (const P of conferir) { if (assinatura(lidosAgora, P) === assinatura(antes.docs, P)) conf.iguais++; else conf.diferentes++; }
    ESTAT.confere.iguais += conf.iguais; ESTAT.confere.diferentes += conf.diferentes;
  }
  docs.push(...docsAntes);
  const verEmpresa = projetos.map(caminhoDe).find(Boolean) || '';
  // as marcas só valem para a próxima leitura se esta leu tudo (cortada = a próxima abre de novo). As das subpastas que vieram da leitura anterior
  // continuam valendo (quem junta é coletar).
  return { docs, projetos: projetos.length, raizUnica, truncado, _amostra, ver, verEmpresa, marcas: truncado ? null : marcas, reaproveitados, confere: conf };
}

/**
 * Repete a chamada que falhou por motivo passageiro (5xx, rede, resposta inválida): até 3 tentativas, esperando 250 ms e 1 s, FORA do limite de
 * chamadas (a espera não segura vaga). Antes, uma chamada ruim derrubava a empresa inteira (de ~8 chamadas) e ela era relida do zero no fim.
 * Sessão (401/403) e recusa da rota (400/404/412) não se repetem: outra tentativa não ajuda.
 */
const NAO_REPETE_CHAMADA = /HTTP (400|404|412)|leitura não permitida/;
export function comRetentativa(fetcher, { tentativas = 3, base = 250, espera = dorme, aoRepetir = null } = {}) {
  const f = async url => {
    for (let k = 1; ; k++) {
      try { return await fetcher(url); }
      catch (e) {
        if (e instanceof AuthError || k >= tentativas || NAO_REPETE_CHAMADA.test(String(e && e.message || ''))) throw e;
        if (aoRepetir) aoRepetir(e);
        await espera(base * k * k);
      }
    }
  };
  f.via = fetcher.via;
  return f;
}
const motivoCurto = e => String(e && e.message || e).replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|[0-9a-f]{32}/gi, '{id}').replace(/\d{6,}/g, '#').slice(0, 110);

/**
 * Coleta várias empresas, `paralelo` de cada vez (padrão 1). `prioridade` (Set de CNPJ) lê essas primeiro.
 * onProgresso({feito,total}); onParcial({docs, qualidade}) a cada `cadaParcialMs` com o que já foi lido (docs já classificados, cópia);
 * parar() => true interrompe. Erro de sessão (AuthError) interrompe tudo; falha numa empresa não derruba as outras.
 */
export async function coletar(fetcher, clientes, { limite = 0, pausa, onProgresso, parar, conhecidas, descer, paralelo = 1, prioridade, onParcial, cadaParcialMs = 2500, rapido = false, equipeIds, base = null, esperaTentativa = 250 } = {}) {
  const brutoFetcher = fetcher; const repetidas = new Map(); let nRepetidas = 0;
  fetcher = comRetentativa(brutoFetcher, { base: esperaTentativa, aoRepetir: e => { nRepetidas++; const m = motivoCurto(e); repetidas.set(m, (repetidas.get(m) || 0) + 1); } });      // as chamadas da leitura repetem sozinhas; a sessão (sessaoViva) usa o bruto
  let alvo = clientes.filter(c => !c.inativo && c.ids.length);
  const ehPrior = c => !!prioridade && (prioridade.has(c.cnpj) || prioridade.has(String(c.cnpj || '').slice(0, 8)));   // pelo CNPJ ou pela raiz (matriz e filiais)
  if (prioridade && prioridade.size) alvo = [...alvo.filter(ehPrior), ...alvo.filter(c => !ehPrior(c))];
  alvo = alvo.slice(0, limite > 0 ? limite : undefined);
  const docs = [], q = { empresas: alvo.length, lidas: 0, falhas: 0, semProjeto: 0, truncadas: 0, semCnpj: 0, docs: 0, origemIndefinida: 0 };
  ESTAT.listasCortadas = 0; ESTAT.pastasVazias = 0; ESTAT.paginasPoupadas = 0; ESTAT.reaproveitados = 0; ESTAT.confere = { iguais: 0, diferentes: 0 }; ESTAT.datas = { projetos: 0, projetosOk: 0, pastas: 0, pastasOk: 0 };
  let i = 0, fatal = null, ultimo = 0, gravando = null, recusasSessao = 0;
  const ver = base && base.ver ? { ...base.ver } : {}, verEmpresa = {}, marcas = {}, chaveDe = c => c.cnpj || c.nome || '';
  const antesDe = c => { if (!base || !base.porEmpresa) return null; const a = base.porEmpresa.get(chaveDe(c)); return a ? { ...a, reusar: base.modo === 'reusar', conferir: base.modo === 'conferir', pastas: !!base.pastas, amostra: base.amostra } : null; };
  // marcas para a próxima leitura: as desta; quando algo veio da leitura anterior, as de lá continuam valendo para as subpastas não abertas
  const guardarVer = (c, r) => { Object.assign(ver, r.ver || {}); if (r.verEmpresa && c.cnpj) verEmpresa[c.cnpj] = r.verEmpresa;
    const k = chaveDe(c), a = antesDe(c); if (r.marcas && k) marcas[k] = r.reaproveitados && a ? { ...a.marcas, ...r.marcas } : r.marcas; };
  // Uma recusa numa empresa não prova que a sessão caiu (o Onvio recusa pastas soltas): confere a sessão antes de parar tudo.
  // Mais de 30 recusas com a sessão viva também param (algo está errado e não adianta insistir).
  const sessaoViva = async () => { if (++recusasSessao > 30) return false; try { await brutoFetcher(API + 'security/v1/session-and-bindings'); return true; } catch (e) { return false; } }; const falhadas = [], empresas = [], ultimoErro = new Map();   // empresas = as que foram lidas (mesmo sem nenhum arquivo): para listar quem nunca enviou                       // o 1º parcial sai logo depois da 1ª empresa
  const resumo = (lista) => { const x = { ...q }; x.docs = lista.filter(d => d.arquivo).length; x.origemIndefinida = lista.filter(d => d.arquivo && d.origem === 'indefinida').length; return x; };
  async function trabalhador() {
    while (!fatal) {
      if (parar && parar()) { q.interrompida = true; return; }
      const c = alvo[i++]; if (!c) return;
      try {
        const r = await lerEmpresa(fetcher, c, { pausa, conhecidas, soConhecidas: true, descer, rapido, antes: antesDe(c) });
        docs.push(...r.docs); q.lidas++; empresas.push({ empresa: c.nome, cnpj: c.cnpj }); guardarVer(c, r);
        if (!r.projetos) q.semProjeto++;
        if (r.truncado) q.truncadas++;
      } catch (e) {
        if (e instanceof AuthError && !(await sessaoViva())) { fatal = e; return; }      // a sessão caiu mesmo: para tudo
        q.falhas++; falhadas.push(c); ultimoErro.set(c, motivoCurto(e));                 // só esta empresa falhou: relida no fim (até 2 passadas)
      }
      if (!c.cnpj) q.semCnpj++;
      if (onProgresso) onProgresso({ feito: q.lidas + q.falhas, total: alvo.length });
      // cadência adaptativa: quanto mais linhas já lidas, mais caro é entregar um parcial
      if (onParcial && !gravando && Date.now() - ultimo >= (cadaParcialMs === 0 ? 0 : Math.max(cadaParcialMs, Math.min(15000, docs.length * 0.15)))) {
        ultimo = Date.now();
        const copia = docs.map(d => ({ ...d })); const aut = classificarAutores(copia, { equipeIds, forcarEquipe: rapido });
        // em segundo plano: a leitura segue enquanto o parcial é gravado (um de cada vez; o próximo espera este terminar)
        gravando = Promise.resolve(onParcial({ docs: copia, empresas: empresas.slice(), ver: { ...ver }, verEmpresa: { ...verEmpresa }, qualidade: { ...resumo(copia), autores: aut } })).catch(() => {}).finally(() => { gravando = null; });
        if (cadaParcialMs === 0) await gravando;      // testes que pedem todo parcial esperam cada um
      }
      if (pausa && !rapido) await pausa(paralelo > 1 ? 60 : 150);
    }
  }
  await Promise.all(Array.from({ length: Math.max(1, paralelo) }, trabalhador));
  if (gravando) await gravando;      // o último parcial termina antes do resultado final (nunca grava por cima dele)
  // Confiabilidade: o que falhou é lido de novo no fim, em até 2 passadas (a 1ª com 6 empresas juntas; a 2ª, depois de 2,5 s de calma, com 3);
  // só o que falhar de novo conta como falha, com o motivo.
  q.recuperadas = 0; const tPassadas = Date.now();
  for (const passada of [{ juntas: 6, calma: 0 }, { juntas: 3, calma: 2500 }]) {
    if (fatal || !falhadas.length || (parar && parar())) break;
    if (passada.calma && esperaTentativa > 0) await dorme(passada.calma);
    const restantes = falhadas.splice(0);
    await Promise.all(Array.from({ length: Math.min(passada.juntas, restantes.length) }, async () => {
      for (let c; (c = restantes.shift()) && !fatal;) {
        try {
          const r = await lerEmpresa(fetcher, c, { pausa, conhecidas, soConhecidas: true, descer, rapido, antes: antesDe(c) });
          docs.push(...r.docs); q.lidas++; q.falhas--; q.recuperadas++; empresas.push({ empresa: c.nome, cnpj: c.cnpj }); guardarVer(c, r); ultimoErro.delete(c);
          if (!r.projetos) q.semProjeto++;
          if (r.truncado) q.truncadas++;
        } catch (e) {
          if (e instanceof AuthError && !(await sessaoViva())) { fatal = e; return; }
          falhadas.push(c); ultimoErro.set(c, motivoCurto(e));      // falhou de novo: fica para a próxima passada ou como falha
        }
        if (onProgresso) onProgresso({ feito: q.lidas + q.falhas, total: alvo.length });
      }
    }));
  }
  q.passadasMs = Date.now() - tPassadas; q.chamadasRepetidas = nRepetidas;
  q.motivosRepetidas = [...repetidas].sort((x, y) => y[1] - x[1]).slice(0, 4).map(([motivo, n]) => ({ motivo, n }));
  { const por = new Map(); for (const m of ultimoErro.values()) por.set(m, (por.get(m) || 0) + 1); q.motivosFalha = [...por].sort((x, y) => y[1] - x[1]).slice(0, 6).map(([motivo, n]) => ({ motivo, n })); }
  if (fatal) throw fatal;
  const aut = classificarAutores(docs, { equipeIds, forcarEquipe: rapido });
  const fim = resumo(docs); Object.assign(q, { listasCortadas: ESTAT.listasCortadas, docs: fim.docs, origemIndefinida: fim.origemIndefinida, autores: aut, pastasVaziasPuladas: ESTAT.pastasVazias, paginasPoupadas: ESTAT.paginasPoupadas, datasPastas: { ...ESTAT.datas }, reaproveitados: ESTAT.reaproveitados, confere: { ...ESTAT.confere }, modo: base ? base.modo : 'inteira' });
  // 0.45.26: quem falhou em todas as passadas devolve o nome, para a leitura guardada manter os arquivos que já tinha (marcados `velho`), em vez de sumir da tela
  const falharam = [...ultimoErro.keys()].map(c => c.cnpj || c.nome).filter(Boolean);
  return { docs, empresas, qualidade: q, ver, verEmpresa, marcas, falharam };
}

// ---------- Diagnóstico (só nomes de campos, nunca valores) ----------
export function camposDe(o, max = 40) {
  const out = [];
  const ver = (x, cam, prof) => {
    if (!x || typeof x !== 'object' || prof > 2 || out.length >= max) return;
    for (const [k, v] of Object.entries(x)) {
      const c = cam ? `${cam}.${k}` : k;
      out.push(`${c}:${Array.isArray(v) ? 'lista' : v === null ? 'nulo' : typeof v}`);
      if (v && typeof v === 'object' && !Array.isArray(v)) ver(v, c, prof + 1);
    }
  };
  ver(o, '', 0);
  return out;
}
const contar = arr => arr.reduce((m, x) => (m[x] = (m[x] || 0) + 1, m), {});

export async function diagnosticar(fetcher, { pausa, conhecidas = [], chamadas = [], via = '' } = {}) {
  const rep = { passos: [], avisos: [], via };
  const passo = (nome, ok, detalhe = '') => rep.passos.push({ nome, ok, detalhe });
  // 1) Sessão: informativa. Se esta rota falhar, o resto ainda é tentado (só para se for claramente acesso de cliente).
  try {
    const sessao = await fetcher(API + 'security/v1/session-and-bindings');
    rep.perfil = perfilDaSessao(sessao);
    passo('Sessão do Onvio', true, `perfil: ${rep.perfil || 'não confirmado'}`);
    if (rep.perfil === 'cliente') { passo('Visão do escritório', false, 'o Onvio está com acesso de cliente: nada foi lido'); return finalizar(rep, chamadas); }
  } catch (e) { passo('Sessão do Onvio', false, `${e.message} (seguindo mesmo assim)`); }
  // 2) Empresas
  let lista;
  try { lista = await listarClientes(fetcher, { pausa }); } catch (e) { passo('Lista de empresas', false, e.message); return finalizar(rep, chamadas); }
  const cl = lista.clientes;
  rep.fontes = Object.fromEntries(Object.entries(lista.fontes).map(([k, v]) => [k, v.ok ? `ok (${v.n})` : `falhou: ${v.erro}`]));
  rep.situacoes = contar(cl.map(c => c.situacao || '(vazio)'));
  rep.empresas = { total: cl.length, comCnpj: cl.filter(c => c.cnpj).length, inativas: cl.filter(c => c.inativo).length, comDoisIds: cl.filter(c => c.ids.length > 1).length };
  passo('Lista de empresas', cl.length > 0, `${cl.length} empresas, ${rep.empresas.comCnpj} com CNPJ`);
  if (rep.empresas.comCnpj < cl.length) rep.avisos.push('Há empresas sem CNPJ: elas não casam com a lista de treinados do Hub.');
  if (Object.values(lista.fontes).some(v => !v.ok)) rep.avisos.push('Alguma lista de empresas não respondeu (veja "Fontes"). A leitura segue com as que responderam.');
  // 3) Pastas e arquivos de uma empresa de teste
  const amostra = cl.find(c => !c.inativo && c.ids.length);
  if (!amostra) { passo('Pastas e arquivos', false, 'nenhuma empresa ativa para testar'); return finalizar(rep, chamadas); }
  try {
    const r = await lerEmpresa(fetcher, amostra, { pausa, profMax: 2, itensMax: 300, conhecidas });
    const projetos = [];
    for (const id of amostra.ids) { const p = listaDe(await fetcher(URL_PROJETOS(id))); if (p.length) { projetos.push(...p); rep.idQueFunciona = id === amostra.ids[0] ? 'primeiro (folha)' : 'segundo (CND)'; break; } }
    rep.amostra = { projetos: r.projetos, nomesDeNivel1: [...new Set(r.docs.map(d => d.pasta.split('/')[0]).filter(Boolean))], raizUnica: r.raizUnica, docsLidos: r.docs.length, truncado: r.truncado,
      origens: contar(r.docs.map(d => d.origem)), camposProjeto: camposDe(projetos[0]) };
    rep.amostra.camposPasta = camposDe(r._amostra.pasta); rep.amostra.camposDocumento = camposDe(r._amostra.doc);
    const autores = new Set(r.docs.map(d => d.autor).filter(Boolean));
    rep.amostra.autores = { distintos: autores.size, doUsuarioLogado: r.docs.filter(d => d.eu).length, comAutor: r.docs.filter(d => d.autor).length };
    passo('Pastas e arquivos', r.projetos > 0, `${r.projetos} projeto(s), ${r.docs.length} arquivo(s) até 2 níveis`);
    if (!rep.amostra.camposDocumento.length) rep.avisos.push('A empresa de teste não tem nenhum arquivo nos 2 primeiros níveis: os campos do documento não puderam ser vistos.');
    if (!r.projetos) rep.avisos.push('A empresa de teste não tem projeto no portal de documentos pelos ids tentados. Pode ser outro id (veja "Campos da empresa").');
    if (rep.amostra.origens.indefinida === r.docs.length && r.docs.length) rep.avisos.push('Não foi possível saber quem enviou cada arquivo (nenhum campo de autoria reconhecido). Veja "camposDocumento" e mande o relatório para ajustar a regra.');
  } catch (e) { passo('Pastas e arquivos', false, e.message); }
  return finalizar(rep, chamadas);
}
function finalizar(rep, chamadas) { rep.chamadas = resumirChamadas(chamadas); return rep; }
export function textoDoRelatorio(rep) {
  const L = ['RELATÓRIO DE LEITURA DO ONVIO (sem nomes de empresas ou pessoas)', ''];
  for (const p of rep.passos) L.push(`${p.ok ? '[ok]' : '[FALHOU]'} ${p.nome}: ${p.detalhe}`);
  if (rep.via) L.push('', `Jeito de ler: ${rep.via}`);
  if (rep.fontes) L.push(`Fontes das empresas: ${Object.entries(rep.fontes).map(([k, v]) => `${k} ${v}`).join(' · ')}`);
  if (rep.empresas) L.push('', `Empresas: ${JSON.stringify(rep.empresas)}`);
  if (rep.situacoes) L.push(`Situação das empresas: ${JSON.stringify(rep.situacoes)}`);
  if (rep.idQueFunciona) L.push(`Id usado nos documentos: ${rep.idQueFunciona}`);
  if (rep.amostra) {
    const a = rep.amostra;
    L.push('', `Projetos da empresa de teste: ${a.projetos}${a.raizUnica ? ' (raiz única)' : ''}`, `Pastas de primeiro nível: ${a.nomesDeNivel1.join(' | ') || '(nenhuma)'}`,
      `Origem dos arquivos lidos: ${JSON.stringify(a.origens)}`, `Autores na amostra: ${JSON.stringify(a.autores)}`, `Campos do projeto: ${(a.camposProjeto || []).join(', ')}`, `Campos da pasta: ${(a.camposPasta || []).join(', ')}`, `Campos do documento: ${(a.camposDocumento || []).join(', ')}`);
  }
  if (rep.avisos.length) L.push('', ...rep.avisos.map(a => `AVISO: ${a}`));
  if (rep.chamadas && rep.chamadas.length) L.push('', 'Chamadas ao Onvio (rota, quantas, falhas):', ...rep.chamadas.map(c => `  ${c.falhas ? '[FALHOU]' : '[ok]    '} ${c.rota}  x${c.n}${c.falhas ? `  falhas: ${c.falhas}  ${c.erro}` : ''}`));
  return L.join('\n');
}

// ---------- Resposta HTTP -> dados (ou erro que diz o que aconteceu) ----------
export function lerResposta(v) {
  const tipo = String(v.ct || '').split(';')[0] || 'sem tipo';
  if (v.status === 401 || v.status === 403) throw new AuthError('HTTP ' + v.status);
  if (v.status >= 300 && v.status < 400) throw new AuthError('redirecionou (HTTP ' + v.status + ')');
  if (v.status < 200 || v.status >= 300) throw new Error('HTTP ' + v.status);
  if (!/json/i.test(v.ct || '')) throw new AuthError('o Onvio devolveu uma página (' + tipo + ') em vez de dados');
  try { return JSON.parse(v.body); } catch (e) { throw new Error('resposta inválida do Onvio'); }
}
const dorme = ms => new Promise(r => setTimeout(r, ms));
/**
 * Lê com o jeito que funcionar: tenta os "brutos" na ordem (lembrando o que deu certo). Espera e tenta de novo em 503/429.
 * brutos: [{ via, f: async url => ({status, ct, body}) }]. Devolve fetcher; fetcher.via diz o jeito usado por último.
 */
export function fetcherComFallback(brutos, { espera = dorme } = {}) {
  let preferido = 0;
  const f = async url => {
    const falhas = []; let soSessao = true;      // só é "sessão" se TODAS as tentativas falharam por sessão (401/403, redirecionamento, página de login)
    for (let k = 0; k < brutos.length; k++) {
      const i = (preferido + k) % brutos.length, b = brutos[i];
      let v = await b.f(url);
      if (v.status === 503 || v.status === 500 || v.status === 502 || v.status === 504) { await espera(800); v = await b.f(url); }   // erro passageiro do Onvio: tenta mais uma vez
      if (v.status === 429) { await espera(3000); v = await b.f(url); }
      try { const dados = lerResposta(v); preferido = i; f.via = b.via; return dados; }
      catch (e) {
        if (!(e instanceof AuthError)) soSessao = false;
        if (v.status === 0) falhas.push(`${b.via}: falha de rede`);
        else if (v.status >= 200 && v.status < 300 && /json/i.test(v.ct || '')) throw e;   // resposta boa, mas inválida: outro jeito não ajuda
        else if (v.status === 404 || v.status === 400 || v.status === 412) throw e;           // a rota recusou o pedido: outro jeito não ajuda
        else falhas.push(`${b.via}: ${e.message}`);
      }
    }
    // Antes, qualquer falha virava "sem sessão" e derrubava a leitura inteira (ex.: 500 do Onvio numa pasta + 401 do jeito que não é o usado).
    // Agora: só sessão de verdade é AuthError; erro do Onvio (5xx), de rede etc. é falha comum, que fica só naquela empresa e é relida no fim.
    const msg = 'Tentativas: ' + falhas.join(' · ');
    throw soSessao ? new AuthError(msg) : new Error(msg);
  };
  return f;
}

// ---------- Leitura automática ----------
/** Precisa ler agora? Dados do Onvio ausentes ou velhos, leitura ligada e sem tentativa recente. */
export function precisaColetar({ snapshot, cfg, agora = Date.now(), estado }) {
  if (cfg.autoLer === false) return false;
  const horas = Number(cfg.horasAuto) > 0 ? Number(cfg.horasAuto) : 6;
  const velho = !snapshot || snapshot.fonte !== 'onvio' || snapshot.parcial || agora - snapshot.coletadoEm > horas * 36e5;
  if (!velho) return false;
  if (estado && estado.fimEm && estado.estado !== 'ok' && agora - estado.fimEm < 30 * 60 * 1000) return false;   // falhou há pouco: espera 30 min
  return true;
}

/**
 * Como ler agora (0.43.8), a partir da última leitura guardada:
 *  - 'inteira': sem marcas da anterior (primeira vez): abre tudo;
 *  - 'conferir': abre tudo e compara, nas pastas com a mesma marca, o que achou com o da anterior. Acontece quando a última leitura inteira
 *    passou do prazo (24 h; 7 dias depois que as conferências provaram que a data do Onvio pega tudo, inclusive arquivo apagado e renomeado:
 *    pelo menos 200 pastas conferidas e nenhuma diferença), quando a medição das datas não deixa reaproveitar ou sem a equipe do escritório;
 *  - 'reusar': as pastas com a mesma marca vêm da anterior (as subpastas só se a medição das subpastas também passou), e 3% delas
 *    são abertas assim mesmo e conferidas (uma diferença manda ler tudo de novo).
 */
export const CONFERE_MINIMO = 200, AMOSTRA_CONFERE = 0.03;
export const datasProvadas = c => !!c && c.iguais >= CONFERE_MINIMO && c.diferentes === 0;
export function planoLeitura(base, { agora = Date.now(), equipeIds, minimo = 50, taxa = 0.99 } = {}) {
  if (!base || base.fonte !== 'onvio' || base.parcial || base.lendo || !base.marcas || !Object.keys(base.marcas).length) return { modo: 'inteira', motivo: 'sem-datas' };
  // 0.45.12 (Josué 02/12/2026: "voce tirou o botão de renomear"): leitura guardada sem o identificador do arquivo (docId) não pode ser reaproveitada, senão o Corrigir fica
  // sem botão para sempre; lê tudo de novo (uma vez) e os identificadores voltam
  if ((base.docs || []).some(d => d && d.arquivo && (!d.docId || !d.pastaId))) return { modo: 'inteira', motivo: 'sem-identificador' };
  const horas = datasProvadas(base.confere) ? 7 * 24 : 24;
  if (!base.inteiraEm || agora - base.inteiraEm >= horas * 36e5) return { modo: 'conferir', motivo: 'inteira-velha' };
  if (base.confere && base.confere.diferentes > 0) return { modo: 'conferir', motivo: 'diferenca' };
  const d = base.datasInteira || {};
  if (!(d.projetos >= minimo) || d.projetosOk / d.projetos < taxa) return { modo: 'conferir', motivo: 'datas-nao-confiaveis' };
  const aut = base.qualidade && base.qualidade.autores;
  if (!aut || aut.metodo !== 'equipe' || !equipeIds || !equipeIds.size) return { modo: 'conferir', motivo: 'sem-equipe' };
  return { modo: 'reusar', pastas: d.pastas >= minimo && d.pastasOk / d.pastas >= taxa };
}
/** A leitura anterior arrumada por empresa (CNPJ ou nome): marcas e arquivos. */
export function baseIncremental(snap, plano, { amostra = () => Math.random() < AMOSTRA_CONFERE } = {}) {
  const porEmpresa = new Map();
  for (const [k, m] of Object.entries(snap.marcas || {})) porEmpresa.set(k, { marcas: m || {}, docs: [] });
  for (const d of snap.docs || []) { const a = porEmpresa.get(d.cnpj || d.empresa || ''); if (a) a.docs.push(d); }
  return { porEmpresa, ver: snap.ver || {}, modo: plano.modo, pastas: !!plano.pastas, amostra: plano.modo === 'reusar' ? amostra : null };
}

/** Releitura rápida (as empresas prioritárias) quando os dados são recentes mas têm mais de `minutos`. */
export function precisaRapida({ snapshot, cfg, agora = Date.now(), minutos = 10 }) {
  if (cfg.autoLer === false || !snapshot || snapshot.fonte !== 'onvio' || snapshot.parcial) return false;
  if (!(cfg.trained && cfg.trained.length)) return false;
  return agora - Math.max(snapshot.coletadoEm || 0, snapshot.rapidaEm || 0) >= minutos * 60 * 1000;
}
/** Troca no snapshot as linhas das empresas relidas (por CNPJ), mantendo as demais. */
export function mesclarEmpresas(docsAntigos, docsNovos, cnpjsLidos) {
  const lidos = new Set(cnpjsLidos);
  return [...docsAntigos.filter(d => !lidos.has(d.cnpj)), ...docsNovos];
}

// ---------- Notificações dos funcionários do escritório (Fase 5b) ----------
/** Equipe ativa do escritório. O pageIndex começa em 0 e página pequena repete/perde itens (mapa do Control Onvio): uma página grande. */
export async function listarEquipe(fetcher) {
  const por = new Map();
  for (let pag = 0; pag < 5; pag++) {
    const d = await fetcher(`${API}br-payroll-sr/v1/employees?itemsPerPage=500&pageIndex=${pag}`);
    for (const x of listaDe(d)) if (x && x.id != null && !por.has(String(x.id))) por.set(String(x.id), { id: String(x.id), contactId: String(x.contactId || ''), nome: String(x.name || '') });
    const total = Number(d && d.totalItems) || 0, paginas = Number(d && d.totalPages) || 0, cheia = listaDe(d).length >= 500;
    if (paginas ? pag + 1 >= paginas : (total ? por.size >= total : !cheia)) break;      // 0.45.26: sem totais, só para quando a página vem curta
  }
  return [...por.values()];
}
/** Todos os campos verdadeiro/falso (até 4 níveis), só os caminhos. */
/** Campos de configuração (sim/não, números e opções curtas como "ALL"/"OWN"), sem ids, datas nem textos livres: para comparar com o padrão. */
export function camposDaConfig(o) {
  const out = {}, FORA = /(^|\.)(id|contactId|companyId|userId|apiVersion|lang|created|updated|createdDate|modifiedDate|etag)$/i;
  const ver = (x, cam, prof) => {
    if (!x || typeof x !== 'object' || Array.isArray(x) || prof > 4) return;
    for (const [k, v] of Object.entries(x)) {
      const c = cam ? `${cam}.${k}` : k; if (FORA.test(c)) continue;
      if (typeof v === 'boolean' || typeof v === 'number' || (typeof v === 'string' && /^[A-Za-z_]{1,30}$/.test(v))) out[c] = v;
      else if (v && typeof v === 'object') ver(v, c, prof + 1);
    }
  };
  ver(o && o.data && typeof o.data === 'object' && !Array.isArray(o.data) ? o.data : o, '', 0); return out;
}
export function caminhosBooleanos(o) {
  const out = [];
  const ver = (x, cam, prof) => {
    if (!x || typeof x !== 'object' || Array.isArray(x) || prof > 4) return;
    for (const [k, v] of Object.entries(x)) { const c = cam ? `${cam}.${k}` : k; if (typeof v === 'boolean') out.push([c, v]); else if (v && typeof v === 'object') ver(v, c, prof + 1); }
  };
  ver(o, '', 0); return out;
}
const codigoHttp = e => { const m = /HTTP (\d{3})/.exec(String(e && e.message)); return m ? Number(m[1]) : 0; };
const URL_NOTIF = id => `${API}service-requesting/v1/contact-notifications/${encodeURIComponent(id)}`;

/**
 * Sonda a configuração de notificação de uma amostra de funcionários: códigos HTTP, nomes de campos e, por campo
 * verdadeiro/falso, QUANTOS têm sim e não (contagens; nunca valores por pessoa).
 */
export async function diagnosticarNotificacoes(fetcher, { amostra = Infinity, pausa, chamadas = [], via = '' } = {}) {
  const rep = { passos: [], avisos: [], via };
  const passo = (nome, ok, detalhe = '') => rep.passos.push({ nome, ok, detalhe });
  let equipe;
  try { equipe = await listarEquipe(fetcher); } catch (e) { passo('Equipe do escritório', false, e.message); rep.chamadas = resumirChamadas(chamadas); return rep; }
  passo('Equipe do escritório', equipe.length > 0, `${equipe.length} funcionários ativos`);
  rep.equipe = { total: equipe.length, semContactId: equipe.filter(f => !f.contactId).length };
  const alvo = equipe.slice(0, amostra);
  // qual identificador a rota usa: o contactId ou o id do funcionário
  let campoId = 'contactId';
  if (alvo.length) {
    const a = alvo[0], tenta = async id => { try { await fetcher(URL_NOTIF(id)); return 200; } catch (e) { return codigoHttp(e) || -1; } };
    const sc = a.contactId ? await tenta(a.contactId) : -1;
    if (sc !== 200 && a.id !== a.contactId) { const si = await tenta(a.id); if (si === 200) campoId = 'id'; }
  }
  rep.identificador = campoId;
  const status = {}, nomes = new Set(), bool = new Map(); let lidos = 0;
  for (const f of alvo) {
    const id = campoId === 'id' ? f.id : f.contactId; if (!id) continue;
    try {
      const d = await fetcher(URL_NOTIF(id)); status[200] = (status[200] || 0) + 1; lidos++;
      camposDe(d, 80).forEach(n => nomes.add(n));
      for (const [c, v] of caminhosBooleanos(d)) { const g = bool.get(c) || { sim: 0, nao: 0 }; v ? g.sim++ : g.nao++; bool.set(c, g); }
    } catch (e) { const c = codigoHttp(e) || -1; status[c] = (status[c] || 0) + 1; if (e instanceof AuthError) throw e; }
    if (pausa) await pausa(120);
  }
  rep.amostra = { funcionarios: alvo.length, status, comConfiguracao: lidos };
  rep.campos = [...nomes].slice(0, 80);
  rep.deteccao = detectarCamposNovaSolicitacao([...bool.keys()].map(c => [c]));
  rep.booleanos = Object.fromEntries([...bool.entries()].map(([c, g]) => [c, `sim ${g.sim} · não ${g.nao}`]));
  passo('Configuração de notificação (amostra)', lidos > 0 || Object.keys(status).length > 0, `status ${JSON.stringify(status)}`);
  if (!lidos && status[404]) rep.avisos.push('A rota respondeu 404 para todos da amostra: provavelmente 404 significa "ainda sem configuração salva" (valores padrão) ou o identificador usado não é o certo. Abra a configuração de um funcionário que JÁ foi alterada e use o modo aprender para ver a resposta 200.');
  else if (status[404]) rep.avisos.push(`${status[404]} de ${alvo.length} funcionários deram 404 (sem configuração salva?). O monitor precisa saber o que o Onvio considera "ligado" nesse caso (padrão).`);
  rep.chamadas = resumirChamadas(chamadas);
  return rep;
}
/** Acha, entre os campos verdadeiro/falso, os de "nova Solicitação de Serviço" por e-mail e por sistema (ou usa os caminhos informados). */
export function detectarCamposNovaSolicitacao(caminhos, { email = '', sistema = '' } = {}) {
  const nomes = caminhos.map(([c]) => c);
  const nova = c => /(nova|new|novo).*(solicit|request|servi|ticket)|(solicit|request|ticket).*(nova|new)/i.test(c);
  const ehMail = c => /e-?mail/i.test(c), ehSis = c => /(sistema|system|inapp|in_app|app|push|portal)/i.test(c);
  const e = email && nomes.includes(email) ? email : nomes.find(c => nova(c) && ehMail(c)) || '';
  const si = sistema && nomes.includes(sistema) ? sistema : nomes.find(c => nova(c) && ehSis(c) && !ehMail(c)) || '';
  return { email: e, sistema: si };
}
/**
 * Lê a configuração de notificação de TODA a equipe ativa. 200 = configurado (lê "nova Solicitação de Serviço" por e-mail e sistema);
 * 404 = sem configuração salva (padrão do Onvio). Devolve só o necessário para o monitor (nome, estado, sim/não), nunca e-mails.
 */
export async function lerNotificacoesEscritorio(fetcher, { pausa, paralelo = 4, campos = {}, onProgresso, modelo = '' } = {}) {
  let equipe;
  // a mensagem diz QUAL chamada falhou (antes vinha só "Tentativas: … HTTP 401", sem dizer se foi a lista da equipe ou uma pessoa)
  try { equipe = await listarEquipe(fetcher); }
  catch (e) { const m = 'Lista da equipe do escritório: ' + (e && e.message || e); throw e instanceof AuthError ? new AuthError(m) : Object.assign(new Error(m), { status: e && e.status }); }
  const itens = new Array(equipe.length), cam = new Map();
  let prox = 0, feito = 0, recusados = 0, ultimaRecusa = '';
  const um = async () => {
    for (;;) {
      const i = prox++; if (i >= equipe.length) return;
      const f = equipe[i], id = f.contactId || f.id, item = { nome: f.nome, contato: String(id || ''), estado: 'erro', email: null, sistema: null };
      try {
        const d = await fetcher(URL_NOTIF(id)); item.estado = 'configurado'; item._c = caminhosBooleanos(d); item.cfg = camposDaConfig(d);
        for (const [c, v] of item._c) { const g = cam.get(c) || { sim: 0, nao: 0 }; v ? g.sim++ : g.nao++; cam.set(c, g); }
      } catch (e) {
        // o Onvio recusou (401/403) as notificações DESTA pessoa: ela fica de fora, com aviso, e a leitura segue com as outras
        // (antes uma recusa derrubava a leitura da equipe inteira; Josué, 30/11/2026: "não deu pra ler"). Se recusar todo mundo, é sessão.
        if (e instanceof AuthError) { item.estado = 'sem-acesso'; recusados++; ultimaRecusa = String(e.message || e).slice(0, 160); }
        else if (codigoHttp(e) === 404) item.estado = 'padrao';
      }
      itens[i] = item; feito++; if (onProgresso) onProgresso({ feito, total: equipe.length });
      if (pausa) await pausa(80);
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, paralelo) }, um));
  if (equipe.length && recusados === equipe.length) throw new AuthError(`Notificações: o Onvio recusou as de todos os ${recusados} funcionários (${ultimaRecusa})`);
  const sel = detectarCamposNovaSolicitacao([...cam.keys()].map(c => [c]), campos);
  for (const it of itens) {
    if (it._c) { const m = new Map(it._c); if (sel.email) it.email = m.has(sel.email) ? m.get(sel.email) : null; if (sel.sistema) it.sistema = m.has(sel.sistema) ? m.get(sel.sistema) : null; }
    delete it._c;
  }
  // O padrão é a configuração salva do usuário modelo (Josué, 27/11/2026: a tela da Patricia Barcelos "tem que ser o padrão").
  const nm = s => String(s || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
  const m = modelo ? itens.find(it => it && nm(it.nome) === nm(modelo)) : null;
  const modeloInfo = m ? { nome: m.nome, estado: m.estado, campos: m.estado === 'configurado' ? m.cfg : null } : (modelo ? { nome: modelo, estado: 'nao-achado', campos: null } : null);
  return { itens, total: equipe.length, recusados, campos: sel, modelo: modeloInfo, booleanos: Object.fromEntries([...cam.entries()].map(([c, g]) => [c, `sim ${g.sim} · não ${g.nao}`])) };
}
export function textoRelatorioNotificacoes(rep) {
  const L = ['RELATÓRIO DAS NOTIFICAÇÕES DO ESCRITÓRIO (Onvio; sem nomes, e-mails nem valores por pessoa)', ''];
  for (const p of rep.passos) L.push(`${p.ok ? '[ok]' : '[FALHOU]'} ${p.nome}: ${p.detalhe}`);
  if (rep.via) L.push('', `Jeito de ler: ${rep.via}`);
  if (rep.equipe) L.push(`Equipe: ${JSON.stringify(rep.equipe)}`);
  if (rep.identificador) L.push(`Identificador que a rota aceita: ${rep.identificador}`);
  if (rep.amostra) L.push(`Amostra: ${JSON.stringify(rep.amostra)}`);
  if (rep.campos && rep.campos.length) L.push('', `Campos da resposta: ${rep.campos.join(', ')}`);
  if (rep.deteccao) L.push(`Campos de nova solicitação detectados: ${JSON.stringify(rep.deteccao)}`);
  if (rep.booleanos && Object.keys(rep.booleanos).length) L.push('Campos verdadeiro/falso (contagem na amostra):', ...Object.entries(rep.booleanos).map(([c, v]) => `  ${c}: ${v}`));
  if (rep.avisos.length) L.push('', ...rep.avisos.map(a => `AVISO: ${a}`));
  if (rep.chamadas && rep.chamadas.length) L.push('', 'Chamadas ao Onvio (rota, quantas, falhas):', ...rep.chamadas.map(c => `  ${c.falhas ? '[FALHOU]' : '[ok]    '} ${c.rota}  x${c.n}${c.falhas ? `  falhas: ${c.falhas}  ${c.erro}` : ''}`));
  return L.join('\n');
}


// ---------- Conferir autoria (amostra): o que a extensão decidiu de cada arquivo e se o vínculo com a equipe do escritório funciona ----------
export async function diagnosticarAutoria(fetcher, clientes, { amostra = 12, prioridade, equipeIds, conhecidas = [], descer, pausa } = {}) {
  const ehP = c => !!prioridade && (prioridade.has(c.cnpj) || prioridade.has(String(c.cnpj || '').slice(0, 8)));
  let alvo = clientes.filter(c => !c.inativo && c.ids.length);
  alvo = [...alvo.filter(ehP), ...alvo.filter(c => !ehP(c))].slice(0, amostra);
  const docs = [], lidas = []; let falhas = 0;
  for (const c of alvo) {
    try { const r = await lerEmpresa(fetcher, c, { pausa, conhecidas, soConhecidas: true, descer, rapido: true }); r.docs.forEach(d => { d.empresa = c.nome; }); docs.push(...r.docs); lidas.push(c); }
    catch (e) { if (e instanceof AuthError) throw e; falhas++; }
  }
  const comArquivo = docs.filter(d => d.arquivo);
  const heur = comArquivo.map(d => ({ ...d })), exa = comArquivo.map(d => ({ ...d }));
  const rh = classificarAutores(heur, {}), re = classificarAutores(exa, { equipeIds });
  const guids = new Map();
  for (const d of comArquivo) if (d.autor) { const g = guids.get(d.autor) || guids.set(d.autor, { grupos: new Set(), arquivos: 0 }).get(d.autor); g.grupos.add(grupoDe(d)); g.arquivos++; }
  const naEquipe = new Set([...guids.keys()].filter(g => equipeIds && equipeIds.has(normGuid(g))));
  const vinculo = re.metodo === 'equipe';
  let divergentes = 0, heurEscritorioMasCliente = 0, heurClienteMasEscritorio = 0;
  comArquivo.forEach((d, i) => {
    if (!vinculo || !d.autor) return;
    if (heur[i].origem !== exa[i].origem) { divergentes++; if (heur[i].origem === 'escritorio') heurEscritorioMasCliente++; else heurClienteMasEscritorio++; }
  });
  const conta = (lista, o) => lista.filter(d => d.origem === o).length;
  // Estabelecimentos com o mesmo nome (matriz e filiais) viram uma linha só: antes cada um repetia a soma de todos.
  const porEmpresa = [...new Set(lidas.map(c => c.nome))].map(nome => {
    const idx = comArquivo.map((d, i) => (d.empresa === nome ? i : -1)).filter(i => i >= 0);
    return { empresa: nome, arquivos: idx.length, clienteEquipe: vinculo ? idx.filter(i => exa[i].origem === 'cliente').length : null, escritorioEquipe: vinculo ? idx.filter(i => exa[i].origem === 'escritorio').length : null,
      clienteHeuristica: idx.filter(i => heur[i].origem === 'cliente').length, escritorioHeuristica: idx.filter(i => heur[i].origem === 'escritorio').length, semAutor: idx.filter(i => !comArquivo[i].autor).length };
  });
  return { empresasLidas: lidas.length, falhas, arquivos: comArquivo.length, autoresDistintos: guids.size, funcionariosNaLista: equipeIds ? equipeIds.size : 0, autoresNaEquipe: naEquipe.size, vinculo,
    metodoUsado: re.metodo, porHeuristica: { cliente: conta(heur, 'cliente'), escritorio: conta(heur, 'escritorio'), semAutor: heur.filter(d => !d.autor && d.origem === 'indefinida').length || conta(heur, 'indefinida') },
    porEquipe: vinculo ? { cliente: conta(exa, 'cliente'), escritorio: conta(exa, 'escritorio') } : null, divergentes, heuristicaDizEscritorioMasEClienteNaEquipe: heurEscritorioMasCliente, heuristicaDizClienteMasEEscritorioNaEquipe: heurClienteMasEscritorio, porEmpresa };
}
export function textoRelatorioAutoria(r) {
  const L = ['CONFERÊNCIA DE AUTORIA (amostra; só contagens, sem nomes de pessoas nem identificadores)', ''];
  L.push(`Empresas lidas: ${r.empresasLidas}${r.falhas ? ` (${r.falhas} falharam)` : ''} · arquivos: ${r.arquivos} · autores distintos: ${r.autoresDistintos}`);
  L.push(`Funcionários do escritório com identificador na lista: ${r.funcionariosNaLista} · autores dos arquivos que são funcionários: ${r.autoresNaEquipe}`);
  L.push(r.vinculo ? '[ok] O identificador de quem enviou o arquivo BATE com a lista de funcionários: a autoria é exata (cliente = quem não é funcionário).' : '[ATENÇÃO] Nenhum autor dos arquivos aparece na lista de funcionários: a autoria é uma dedução (quem envia para vários grupos de empresas é escritório) e pode errar.');
  L.push(`Pela dedução: cliente ${r.porHeuristica.cliente} · escritório ${r.porHeuristica.escritorio}`);
  if (r.porEquipe) L.push(`Pela lista de funcionários: cliente ${r.porEquipe.cliente} · escritório ${r.porEquipe.escritorio} · onde divergem: ${r.divergentes} (a dedução dizia escritório e é cliente: ${r.heuristicaDizEscritorioMasEClienteNaEquipe}; dizia cliente e é escritório: ${r.heuristicaDizClienteMasEEscritorioNaEquipe})`);
  L.push('', 'Por empresa (arquivos · cliente/escritório pela lista de funcionários · cliente/escritório pela dedução · sem autor):');
  for (const e of r.porEmpresa) L.push(`  ${e.empresa}: ${e.arquivos} · ${e.clienteEquipe === null ? '—' : e.clienteEquipe + '/' + e.escritorioEquipe} · ${e.clienteHeuristica}/${e.escritorioHeuristica} · ${e.semAutor}`);
  return L.join('\n');
}
