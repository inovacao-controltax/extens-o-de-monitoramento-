// Tirar a permissão "anexar documentos não reconhecidos" no Gestta (Josué, 30/11/2026: "quero que coloque uma função na qual tire a
// permissão desses analistas que estão com a permissão"). Mapeado em 30/11/2026 pelo modo aprender (o Josué desmarcou a permissão de um
// analista e salvou): o Gestta grava a LISTA INTEIRA de permissões da pessoa, já sem a desmarcada, em
//   PUT https://api.gestta.com.br/admin/v2/company/user/{id}/permission   corpo { permission: [textos] }
// e devolve o cadastro com `permissions`. Travas, no código: lista fechada (só esse PUT, só { permission: [textos] }); relê o cadastro antes
// e só tira se a pessoa ainda tem a permissão; nunca administrador; a lista nova é a lida MENOS essa permissão (nada mais muda); confere a
// resposta e, se outra permissão sumiu, devolve a lista de antes e para; um por vez; para na primeira recusa 401/403 e depois de 3 erros.
// O token do Gestta nunca sai da página (a gravação roda dentro dela, como a leitura).
import { GESTTA_API } from './gestta-reader.js';

const ID24 = /^[0-9a-f]{24}$/i, ROTA = /^\/admin\/v2\/company\/user\/([0-9a-f]{24})\/permission$/i;
const NOME_PERM = /^[A-Za-z0-9_.:-]{1,80}$/;
const mesma = (a, b) => String(a).toUpperCase() === String(b).toUpperCase();

export const urlUsuario = id => `${GESTTA_API}/admin/company/user/${id}`;
export const pedidoPermissao = (id, lista) => ({ metodo: 'PUT', url: `${GESTTA_API}/admin/v2/company/user/${id}/permission`, corpo: { permission: [...lista] } });

/** Lista fechada: só o PUT mapeado, no api.gestta.com.br, sem consulta, com o corpo exatamente { permission: [nomes de permissão] }. */
export function permissaoPermitida(p) {
  if (!p || p.metodo !== 'PUT' || typeof p.url !== 'string') return false;
  let u; try { u = new URL(p.url); } catch (e) { return false; }
  if (u.origin !== GESTTA_API || u.username || u.password || u.search || u.hash || !ROTA.test(u.pathname)) return false;
  const c = p.corpo; if (!c || typeof c !== 'object' || Array.isArray(c)) return false;
  const ks = Object.keys(c);
  return ks.length === 1 && ks[0] === 'permission' && Array.isArray(c.permission) && c.permission.length <= 200 && c.permission.every(x => typeof x === 'string' && NOME_PERM.test(x));
}

export const MOTIVOS_PERM = {
  'ja-sem': 'Já estava sem a permissão quando foi conferido; não foi alterado',
  'administrador': 'É administrador no Gestta: não é mexido',
  'ja-tem': 'Já estava com a permissão de volta; não foi alterado',
  'formato': 'O cadastro veio num formato que a extensão não conhece; não foi alterado',
  'sem-leitura': 'Não deu para ler o cadastro antes; não foi alterado',
  'recusado': 'O Gestta recusou',
  'reversao-falhou': 'A resposta do Gestta não bateu e a devolução da lista de antes também falhou: confira o cadastro desta pessoa no Gestta (pode estar sem outras permissões) e parei',
  'conferencia': 'A resposta do Gestta não bateu (outra permissão mudou): a lista de antes foi devolvida e parei',
  'sem-permissao': 'O Gestta recusou por falta de permissão (401/403): parei',
};
const dorme = ms => new Promise(r => setTimeout(r, ms));
const listaDoCadastro = d => { const p = d && (d.permissions ?? d.permission); return Array.isArray(p) && p.every(x => typeof x === 'string') ? p : null; };
const ehAdmin = d => !!d && (d.root === true || /ADMIN/i.test(String(d.role || '')));
const ok2xx = r => r && r.status >= 200 && r.status < 300;
const corpoDe = r => { try { return r && typeof r.body === 'string' ? JSON.parse(r.body) : (r && r.body) || null; } catch (e) { return null; } };

/**
 * Tira `codigo` de cada funcionário, um por vez. itens: [{ id, nome }]. ler(url) -> cadastro (JSON); escrever(pedido) -> { status, body }.
 * Devolve { feitos: [{ id, nome, tirou: [nomes exatos tirados] }], falhas: [{ ...item, motivo }], parou: '' | 'sem-permissao' | 'erros' | 'conferencia' | 'pedido' }.
 */
export async function tirarPermissao(itens, codigo, { ler, escrever, parar, onProgresso, pausaMs = 250 } = {}) {
  const feitos = [], falhas = []; let parou = '', seguidos = 0, n = 0;
  if (!NOME_PERM.test(String(codigo || ''))) return { feitos, falhas: itens.map(i => ({ ...i, motivo: 'formato' })), parou: 'sem-codigo' };
  for (const it of itens) {
    if (parar && parar()) { parou = 'pedido'; break; }
    n++;
    const falha = motivo => falhas.push({ ...it, motivo });
    if (!ID24.test(String(it.id || ''))) { falha('formato'); continue; }
    let d; try { d = await ler(urlUsuario(it.id)); } catch (e) { falha('sem-leitura'); continue; }
    if (ehAdmin(d)) { falha('administrador'); continue; }
    const antes = listaDoCadastro(d); if (!antes) { falha('formato'); continue; }
    const tirar = antes.filter(x => mesma(x, codigo)); if (!tirar.length) { falha('ja-sem'); continue; }
    const depois = antes.filter(x => !mesma(x, codigo)), p = pedidoPermissao(it.id, depois);
    if (!permissaoPermitida(p)) { falha('formato'); continue; }
    let r; try { r = await escrever(p); } catch (e) { r = { status: 0 }; }      // 0.45.20: aba fechada no meio não perde o que já foi feito
    if (ok2xx(r)) {
      // confere: a resposta tem de trazer exatamente a lista nova (sem a tirada e com todas as outras); senão devolve a de antes e para
      let volta = listaDoCadastro(corpoDe(r));
      if (!volta) { try { volta = listaDoCadastro(await ler(urlUsuario(it.id))); } catch (e) { volta = null; } }      // 0.45.22: resposta sem a lista: confere relendo o cadastro, nunca aceita sem conferir
      const bate = !!volta && (volta.length === depois.length && depois.every(x => volta.some(y => mesma(x, y))) && !volta.some(y => mesma(y, codigo)));
      if (!bate) {
        // 0.45.25: devolve a lista de antes SEM perder o que já foi feito se a aba fechou, e diz a verdade se a devolução também falhou
        const pv = pedidoPermissao(it.id, antes); let rv = null;
        if (permissaoPermitida(pv)) { try { rv = await escrever(pv); } catch (e) { rv = { status: 0 }; } }
        falha(ok2xx(rv) ? 'conferencia' : 'reversao-falhou'); parou = 'conferencia'; break;
      }
      feitos.push({ id: it.id, nome: it.nome, tirou: tirar }); seguidos = 0;
    } else if (r && (r.status === 401 || r.status === 403)) { falha('sem-permissao'); parou = 'sem-permissao'; break; }
    else { falha('recusado'); if (++seguidos >= 3) { parou = 'erros'; break; } }
    if (onProgresso) onProgresso({ feito: n, total: itens.length, ok: feitos.length });
    if (pausaMs) await dorme(pausaMs);
  }
  return { feitos, falhas, parou };
}

/** Desfaz: devolve a permissão a cada um, só se ainda estiver sem ela (nada mais muda na lista). */
export async function devolverPermissao(feitos, { ler, escrever, parar, onProgresso, pausaMs = 250 } = {}) {
  const res = { feitos: [], falhas: [], parou: '' };
  const lista = feitos.slice().reverse();
  for (const [i, f] of lista.entries()) {
    if (onProgresso) onProgresso({ feito: i, total: lista.length, ok: res.feitos.length });      // o da vez (a tela mostra quem está sendo desfeito)
    if (parar && parar()) { res.parou = 'pedido'; break; }
    let d; try { d = await ler(urlUsuario(f.id)); } catch (e) { res.falhas.push({ ...f, motivo: 'sem-leitura' }); continue; }
    const atual = listaDoCadastro(d); if (!atual) { res.falhas.push({ ...f, motivo: 'formato' }); continue; }
    const faltam = (f.tirou || []).filter(x => !atual.some(y => mesma(x, y)));
    if (!faltam.length) { res.falhas.push({ ...f, motivo: 'ja-tem' }); continue; }
    const p = pedidoPermissao(f.id, [...atual, ...faltam]);
    if (!permissaoPermitida(p)) { res.falhas.push({ ...f, motivo: 'formato' }); continue; }
    let r; try { r = await escrever(p); } catch (e) { r = { status: 0 }; }      // 0.45.20: aba fechada no meio não perde o que já foi feito
    if (ok2xx(r)) res.feitos.push({ id: f.id, nome: f.nome });
    else { res.falhas.push({ ...f, motivo: r && (r.status === 401 || r.status === 403) ? 'sem-permissao' : 'recusado' }); if (r && (r.status === 401 || r.status === 403)) { res.parou = 'sem-permissao'; break; } }
    if (pausaMs) await dorme(pausaMs);
  }
  return res;
}
