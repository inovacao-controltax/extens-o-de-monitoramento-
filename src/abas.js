// Abas por trás (0.43.0, Josué 30/11/2026: "queria que ela pudesse transitar entre o Onvio e o Gestta livremente, sem sair da tela da
// extensão"; escolheu "Abas por trás": quando precisar de um sistema que não está aberto, a extensão abre a aba sozinha em segundo plano,
// sem tirar a pessoa da tela, usa e deixa aberta para as próximas leituras). Só abre o endereço de início de cada sistema; a pessoa
// precisa estar logada nos dois (se a aba cair no login, a extensão avisa e não insiste).
import { PORTAL_INICIO } from './ver-portal.js';

export const SISTEMAS = {
  onvio: { nome: 'Onvio', padrao: 'https://onvio.com.br/*', url: PORTAL_INICIO, logado: u => /^https:\/\/onvio\.com\.br\//i.test(u) && !/\/(login|signin)/i.test(u) && !/^\/clientcenter(\/|$)/i.test(caminho(u)) },
  gestta: { nome: 'Gestta', padrao: 'https://app.gestta.com.br/*', url: 'https://app.gestta.com.br/', logado: u => /^https:\/\/app\.gestta\.com\.br\//i.test(u) && !/login/i.test(u) },
};
function caminho(u) { try { return new URL(u).pathname; } catch (e) { return ''; } }
const dorme = ms => new Promise(r => setTimeout(r, ms));
const chave = sis => `aba-por-tras-${sis}`;
const sessao = () => (chrome.storage && chrome.storage.session) || null;
const andando = {};
// o interruptor fica em Coleta do Onvio ("Abrir o Onvio e o Gestta por trás quando precisar"); de fábrica, ligado
async function ligado() { try { const c = (await chrome.storage.local.get('monitor-config'))['monitor-config']; return !c || c.abasPorTras !== false; } catch (e) { return true; } }      // um pedido por sistema nesta página (leitura e correção ao mesmo tempo não abrem duas abas)

/** A aba do sistema que já está aberta e carregada (a ativa primeiro), ou null. */
export async function acharAba(sis) {
  const abas = (await chrome.tabs.query({ url: SISTEMAS[sis].padrao })).filter(t => !t.discarded);
  const boa = t => t.status === 'complete' && SISTEMAS[sis].logado(t.url || '');
  return abas.find(t => t.active && boa(t)) || abas.find(boa) || abas[0] || null;
}

/** Espera a aba terminar de carregar (e o sistema decidir se manda para o login). */
async function esperarCarregar(id, esperaMs) {
  const fim = Date.now() + esperaMs; let t = null;
  while (Date.now() < fim) {
    try { t = await chrome.tabs.get(id); } catch (e) { return null; }
    if (t.status === 'complete') { await dorme(1500); try { return await chrome.tabs.get(id); } catch (e) { return null; } }
    await dorme(500);
  }
  return t;
}

/**
 * A aba do sistema, abrindo por trás se não houver: { tab, aberta (abriu agora), login (caiu no login), erro }.
 * Não abre de novo se outra tela da extensão abriu a mesma há menos de 1 min (espera a aba dela).
 */
export function garantirAba(sis, { esperaMs = 30000, abrir = true } = {}) {
  if (andando[sis]) return andando[sis];
  const p = (async () => {
    const s = SISTEMAS[sis];
    let tab = await acharAba(sis);
    if (tab) return tab.status === 'complete' && !s.logado(tab.url || '') ? { tab, aberta: false, login: true } : { tab, aberta: false };
    if (!abrir || !(await ligado())) return { tab: null, aberta: false, erro: 'desligado' };
    const ss = sessao(), marca = ss ? (await ss.get(chave(sis)))[chave(sis)] : null;
    if (marca && Date.now() - marca.em < 60 * 1000) {          // outra tela acabou de abrir: espera a aba dela aparecer
      const fim = Date.now() + esperaMs;
      while (Date.now() < fim) { await dorme(700); tab = await acharAba(sis); if (tab && tab.status === 'complete') return { tab, aberta: false, login: !s.logado(tab.url || '') }; }
    }
    if (ss) await ss.set({ [chave(sis)]: { em: Date.now() } });
    const nova = await chrome.tabs.create({ url: s.url, active: false });
    try { await chrome.tabs.update(nova.id, { autoDiscardable: false }); } catch (e) { /* versão antiga do Chrome */ }
    const t = await esperarCarregar(nova.id, esperaMs);
    if (!t) return { tab: null, aberta: true, erro: 'a aba foi fechada' };
    return s.logado(t.url || '') ? { tab: t, aberta: true } : { tab: t, aberta: true, login: true };
  })();
  andando[sis] = p; p.finally(() => { andando[sis] = null; });
  return p;
}

/** Mensagem curta para a tela, a partir do resultado de garantirAba. */
export function avisoAba(sis, r) {
  const n = SISTEMAS[sis].nome;
  if (r && r.erro === 'desligado') return `Não há aba do ${n} aberta. Abra o ${n} e faça login (abrir por trás está desligado em Coleta do Onvio).`;
  if (!r || r.erro) return `Não consegui abrir o ${n} por trás${r && r.erro ? ` (${r.erro})` : ''}.`;
  if (r.login) return `O ${n} pede login: entre no ${n} uma vez (a aba dele já está aberta) e a extensão segue sozinha.`;
  return r.aberta ? `Abri o ${n} numa aba por trás; a extensão usa ela daqui para frente.` : '';
}
