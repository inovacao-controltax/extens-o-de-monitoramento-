// Lista de clientes treinados puxada direto do Control Hub (Hub 432). O Hub só manda as empresas 100% treinadas e com contato;
// aqui a resposta vira a lista de treinados da configuração (o Hub é a fonte: a lista inteira é trocada).
import { normalizeCnpj, isValidCnpj, SETORES, loadConfig, saveConfig, raizesDoGrupo } from './config.js';

export const CHAVE_HUB_ESTADO = 'monitor-hub-estado', CHAVE_DEMANDA = 'monitor-demanda';
const st = () => chrome.storage.local;

/** Resposta do Hub -> linhas da configuração (CNPJ válido, setores conhecidos, data AAAA-MM-DD ou vazia). */
export function treinadosParaConfig(lista) {
  const rows = [], descartadas = [], vistos = new Set();
  for (const x of Array.isArray(lista) ? lista : []) {
    const cnpj = normalizeCnpj(x && x.cnpj);
    if (!isValidCnpj(cnpj)) { descartadas.push(String((x && x.empresa) || '?')); continue; }
    if (vistos.has(cnpj)) continue; vistos.add(cnpj);
    const demanda = (Array.isArray(x.demanda) ? x.demanda : []).filter(s => SETORES.includes(s));
    rows.push({ empresa: String(x.empresa || '').slice(0, 200), cnpj, treinadoEm: /^\d{4}-\d{2}-\d{2}$/.test(String(x.treinadoEm)) ? x.treinadoEm : '', demanda });
  }
  return { rows, descartadas };
}
/** Resposta do Hub -> { raiz(8): ['Pessoal', ...] } (só setores conhecidos). */
export function demandaParaMapa(lista) {
  const mapa = {};
  for (const x of Array.isArray(lista) ? lista : []) {
    const raiz = String((x && x.raiz) || '').toUpperCase().replace(/[^0-9A-Z]/g, '');
    if (raiz.length !== 8) continue;
    const s = (Array.isArray(x.setores) ? x.setores : []).filter(v => SETORES.includes(v));
    mapa[raiz] = [...new Set([...(mapa[raiz] || []), ...s])];
  }
  return mapa;
}
// Regra das treinadas (0.43.3, Josué 30/11/2026: "a Technort nem está treinada, pois está sem contato do cliente"; "só treinadas 100%";
// "e com contatos cadastrados"). O Hub (Hub 434) manda a empresa quando os contatos dos setores QUE TÊM contato estão treinados, e deixava
// passar setor com demanda sem contato nenhum. Aqui, cada empresa do Hub só fica se CADA setor com demanda tem contato do cliente cadastrado
// e TODOS esses contatos estão com o treinamento concluído. Sem a demanda do Hub, valem os setores que o Hub mandou.
export const REGRA_TREINADAS = 3;      // 3 = a lista "Só as 100%" do Portal (Hub 471); 2 = conferência dos contatos
export function conferirTreinada(row, contatos, setoresDemanda) {
  const lista = Array.isArray(contatos) ? contatos : [];
  const setores = [...new Set((setoresDemanda && setoresDemanda.length ? setoresDemanda : (row && row.demanda) || []).filter(x => SETORES.includes(x)))];
  if (!lista.length) return { ok: false, motivo: 'sem contato do cliente cadastrado' };
  const tem = s => lista.some(c => (c.setores || []).includes(s));
  const semContato = setores.filter(x => !tem(x));
  if (semContato.length) return { ok: false, motivo: `sem contato do cliente em ${semContato.join(', ')}` };
  const pend = lista.filter(c => (setores.length ? setores.some(x => (c.setores || []).includes(x)) : true) && !c.treinado);
  if (pend.length) return { ok: false, motivo: `${pend.length} contato${pend.length === 1 ? '' : 's'} sem o treinamento concluído` };
  return { ok: true, setores };
}

export const MOTIVOS = {
  'sem-codigo': 'Cole o código de pareamento do Hub em Configurações.',
  'sem-hub': 'Abra o Control Hub numa aba do claude.ai (logado) e tente de novo.',
  'sem-ponte': 'A aba do Hub está aberta, mas precisa ser recarregada (F5) para a extensão enxergá-la.',
  'token': 'O Hub recusou o código de pareamento. Confira se é o mesmo que aparece no Hub.',
  'sem-resposta': 'O Hub não respondeu a tempo. Tente de novo.',
  'versao-antiga': 'O Hub publicado ainda não tem a ligação com esta extensão (Hub 432 ou mais novo).',
  'acao': 'O Hub publicado ainda não tem esta função (precisa do Hub 435 ou mais novo para os contatos e do 436 para a demanda).',
  'recusado': 'Pedido recusado.',
};
const msg = r => MOTIVOS[r.motivo] || r.mensagem || `Não deu certo (${r.motivo || 'erro'}).`;

/** Pergunta ao Hub (via claude.ai aberto) e troca a lista de treinados. Devolve { ok, n, msg }. */
export async function puxarTreinados() {
  const grava = async e => { const x = { ...e, em: Date.now() }; try { await st().set({ [CHAVE_HUB_ESTADO]: x }); } catch (y) { /* sem storage */ } return x; };
  try {
    const cfg = await loadConfig();
    if (!String(cfg.hubCodigo || '').trim()) return grava({ ok: false, motivo: 'sem-codigo', msg: MOTIVOS['sem-codigo'] });
    const r = await chrome.runtime.sendMessage({ tipo: 'puxar-treinados' });
    if (!r || !r.ok) return grava({ ok: false, motivo: (r && r.motivo) || 'erro', msg: msg(r || {}) });
    const { rows: doHub, descartadas } = treinadosParaConfig(r.treinados);
    const doPortal = r.fonte === 'portal';
    // Nunca troca uma lista que existe por uma vazia: se o Hub não devolveu nenhuma empresa (ainda carregando, sem permissão...), mantém a atual.
    // A lista do Portal vazia é resposta (nenhuma empresa 100% agora): vale vazia.
    if (!doHub.length && !doPortal) return grava({ ok: false, motivo: 'vazia', msg: 'O Hub não devolveu nenhuma empresa 100% treinada. Mantive a lista atual; confira se o Hub terminou de carregar e tente de novo.' });
    const dem = await puxarDemanda();      // a demanda por setor vem antes: ela diz quais setores precisam de contato
    const mapa = ((await st().get(CHAVE_DEMANDA))[CHAVE_DEMANDA] || {}).mapa || {};
    // Hub 471 (Josué, 01/12/2026: "a lista está no Hub, ela vai pegar da lista do Hub as empresas e ver se elas utilizaram o portal"): com a
    // lista "Só as 100%" do Portal (fonte 'portal'), ela vale como está. Só a lista antiga (pelos contatos, Hub sem o 471) passa pela conferência.
    const rows = [], fora = []; let semConferir = 0;
    if (doPortal) rows.push(...doHub);
    else for (const row of doHub) {
      const raizes = raizesDoGrupo(normalizeCnpj(row.cnpj).slice(0, 8));
      const setoresDem = [...new Set(raizes.flatMap(x => mapa[x] || []))];
      const c = await contatosDoHub(row.cnpj);
      if (!c.ok) { semConferir++; rows.push(row); continue; }
      const v = conferirTreinada(row, c.contatos, setoresDem);
      if (v.ok) rows.push(row); else fora.push({ empresa: row.empresa, cnpj: row.cnpj, motivo: v.motivo });
    }
    const nova = { ...(await loadConfig()), trained: rows };        // a conferência pode deixar a lista vazia: aí vale vazia (o Hub respondeu)
    const s = await saveConfig(nova);
    if (!s.ok) return grava({ ok: false, motivo: 'salvar', msg: 'Não foi possível salvar a lista.' });
    return grava({ ok: true, regra: REGRA_TREINADAS, fonte: doPortal ? 'portal' : 'contatos', listaEm: doPortal ? String(r.listaEm || '') : '', n: rows.length, fora: fora.slice(0, 40), semConferir, descartadas: descartadas.length, demanda: dem.ok ? dem.n : 0, msg: `${rows.length} empresas ${doPortal ? '100% no Portal do Cliente' : '100% treinadas e com contatos'}${fora.length ? ` (${fora.length} do Hub ficaram de fora: setor sem contato ou contato sem treinar)` : ''}${descartadas.length ? `, ${descartadas.length} sem CNPJ válido` : ''}${dem.ok ? `; demanda de ${dem.n} empresas` : '; demanda por setor não veio (' + (dem.msg || dem.motivo) + ')'}.` });
  } catch (e) { return grava({ ok: false, motivo: 'erro', msg: String(e && e.message || e).slice(0, 160) }); }
}

/** Demanda por setor de cada empresa, vinda do Hub (Hub 436). Guarda só { raiz: [setores] } e a hora. Nunca troca por uma lista vazia. */
export async function puxarDemanda() {
  try {
    const r = await chrome.runtime.sendMessage({ tipo: 'puxar-demanda' });
    if (!r || !r.ok) return { ok: false, motivo: (r && r.motivo) || 'erro', msg: msg(r || {}) };
    const mapa = demandaParaMapa(r.demanda);
    if (!Object.keys(mapa).length) return { ok: false, motivo: 'vazia', msg: 'O Hub não devolveu a demanda das empresas.' };
    await st().set({ [CHAVE_DEMANDA]: { em: Date.now(), mapa } });
    return { ok: true, n: Object.keys(mapa).length };
  } catch (e) { return { ok: false, motivo: 'erro', msg: String(e && e.message || e).slice(0, 160) }; }
}

/** Contatos do grupo da empresa no Hub (para o aviso). Devolve { ok, contatos, msg }. Nada é guardado. */
export async function contatosDoHub(cnpj) {
  try {
    const cfg = await loadConfig();
    if (!String(cfg.hubCodigo || '').trim()) return { ok: false, motivo: 'sem-codigo', msg: MOTIVOS['sem-codigo'] };
    // o grupo todo (Atacapet, RB e YB...): os contatos de cada raiz, sem repetir e-mail
    const contatos = [], vistos = new Set();
    for (const raiz of raizesDoGrupo(normalizeCnpj(cnpj).slice(0, 8))) {
      const r = await chrome.runtime.sendMessage({ tipo: 'puxar-contatos', raiz });
      if (!r || !r.ok) return { ok: false, motivo: (r && r.motivo) || 'erro', msg: msg(r || {}) };
      for (const c of r.contatos || []) { const k = String(c.email || '').toLowerCase(); if (k && !vistos.has(k)) { vistos.add(k); contatos.push(c); } }
    }
    return { ok: true, contatos };
  } catch (e) { return { ok: false, motivo: 'erro', msg: String(e && e.message || e).slice(0, 160) }; }
}
