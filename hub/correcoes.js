// As rodadas de correção no Onvio e no Gestta (renomear, lixeira, notificações, permissões), o histórico e o desfazer.
// (saiu do hub/hub.js na divisão em módulos; o comportamento é o mesmo)
import { compilePattern, formatCnpj } from '../src/config.js';
import { MOTIVOS_FALHA, corrigirNomes, desfazerNomes } from '../src/corrigir-escrita.js';
import { MOTIVOS_SEM_PROPOSTA, ORIGEM_COMPETENCIA, planoDeCorrecao } from '../src/corrigir-nomes.js';
import { MOTIVOS_NOTIF, corpoDoPadrao, corrigirNotificacoes, desfazerNotificacoes } from '../src/corrigir-notif.js';
import { textoErro } from '../src/erros.js';
import { MOTIVOS_PASTA, enviarPastasParaLixeira, gruposExcluiveis, liberadoComConteudo } from '../src/excluir-pastas.js';
import { MOTIVOS_PERM, devolverPermissao, tirarPermissao } from '../src/gestta-permissao.js';
import { criarEscritorGestta, criarLeitorGestta } from '../src/gestta-tab.js';
import { paraCsv } from '../src/historico.js';
import { criarEscritor, criarFetcher } from '../src/onvio-tab.js';
import { registrarErro } from '../src/registro-erros.js';
import { loadSnapshot, loadSnapshotCompleto, saveSnapshot, saveSnapshotCompleto } from '../src/snapshot.js';
import { confirmModal } from './config-view.js';
import { E } from './estado.js';
import { state } from './abas.js';
import { alvoDe, idLinha, verAlvos, verLinhas, verNoPortal } from './alvos.js';
import { data, falta, real, recompute, source, term } from './fontes.js';
import { render } from './telas.js';
import { cartaoAndamento, renderNav, toast } from './ui.js';
import { dataHora, esc, papelGestta } from './util.js';
import { verAqui } from './veraqui.js';

// Resumo do dia: o que apareceu nas últimas 24 h e quanto cada monitor mudou desde ontem (do histórico; nada novo é lido nem notificado).
// De onde vem o padrão de pastas: as da empresa modelo (9999), quando já foram lidas; senão, a lista das configurações.
// Correção de nomes (parte 1: só PROPÕE; escrever no Onvio vem depois de mapear a chamada de renomear). Só entra a proposta com competência CERTA.
export const MAX_RODADA = 200;
// renomear: 10 por rodada (Josué, 01/12/2026: "com um número grande desse a chance de erros são maiores, coloque como 10 arquivos");
// a confirmação mostra todos os da rodada e o próximo clique segue de onde parou
export const MAX_NOMES = 10;
export const primeiraCorrecao = () => !E.correcoes.rodadas.some(r => r.feitos.length);
export const ultimaRodada = () => { const l = E.correcoes.rodadas.filter(r => r.feitos.length && !r.desfeita); return l.length ? l[l.length - 1] : null; };
export async function guardarCorrecoes() { try { E.correcoes.rodadas = E.correcoes.rodadas.slice(-20); await chrome.storage.local.set({ 'monitor-correcoes': E.correcoes }); } catch (e) { /* o registro é só para desfazer */ } }
// troca o nome na última leitura guardada (sem reler o Onvio): é só o que o monitor mostra até a próxima coleta
export async function aplicarNomesNaLeitura(trocas) {
  const mapa = new Map(trocas.map(t => [t.docId, t.novo]));
  for (const [ler, salvar] of [[loadSnapshot, saveSnapshot], [loadSnapshotCompleto, saveSnapshotCompleto]]) {
    const s = await ler(); if (!s || !Array.isArray(s.docs)) continue;
    let mudou = false; s.docs.forEach(d => { if (d.docId && mapa.has(d.docId)) { d.arquivo = mapa.get(d.docId); mudou = true; } });
    if (mudou) await salvar(s);
  }
}
export async function corrigirNomesAgora(botao, soUm = null) {      // soUm: { docId } (linha com proposta) ou a linha inteira com .novo (nome digitado)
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
export async function desfazerNomesAgora() {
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
export const primeiraLixeira = () => !E.correcoesPastas.rodadas.some(r => r.feitos.length);
export function excluirPastasHtml() {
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
export async function aplicarPastasNaLeitura(ids) {
  const set = new Set(ids);
  for (const [ler, salvar] of [[loadSnapshot, saveSnapshot], [loadSnapshotCompleto, saveSnapshotCompleto]]) {
    const s = await ler(); if (!s || !Array.isArray(s.docs)) continue;
    const antes = s.docs.length; s.docs = s.docs.filter(d => !(d.pastaTipo === 'Projects' && set.has(d.pastaId)));
    if (s.docs.length !== antes) await salvar(s);
  }
}
// 0.45.11 (Josué 02/12/2026: "a função ver onvio em todas as abas com os mesmos funcionamentos"): Ver aqui / Ver no Onvio também nas confirmações de pasta e de permissão
export function verDaConfirmacao(k, linha, modo) { if (!linha) return; const ch = `${k}:${idLinha(k, linha)}`; verAlvos.set(ch, alvoDe(k, linha)); verLinhas.set(ch, linha); return modo === 'extra' ? verAqui(ch) : verNoPortal(ch); }
export async function enviarParaLixeiraAgora(botao, nome, conteudo = false, soPasta = null) {      // nome nulo = todas as vazias; conteudo = as COM conteúdo de um nome liberado; soPasta = só a pasta da linha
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
export function linhasHistorico(tipo) {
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
export function historicoCorrecoesHtml(tipo) {
  const l = linhasHistorico(tipo); if (!l.length) return '';
  if (tipo === 'notif') return historicoNotifHtml(l);
  const nomes = tipo === 'nomes', lim = 100;
  const linhas = l.slice(0, lim).map(x => `<tr${x.desfeita ? ' style="opacity:.7"' : ''}><td class="num" style="white-space:nowrap">${esc(dataHora(x.em))}</td><td>${esc(x.empresa)}</td>${nomes ? `<td class="col-sec">${esc(x.pasta || '—')}</td><td>${esc(x.antes)}</td><td><b>${esc(x.depois)}</b>${x.desfeita ? ' <span class="badge s-warn">desfeita</span>' : ''}</td>` : `<td>${esc(x.pasta)}</td><td>${esc(x.depois)}</td>`}</tr>`).join('');
  const cab = nomes ? '<th>Quando</th><th>Empresa</th><th class="col-sec">Pasta</th><th>Nome antes</th><th>Nome depois</th>' : '<th>Quando</th><th>Empresa</th><th>Pasta</th><th>Destino</th>';
  return `<div class="pl-bar"><div><span class="pl-t">${nomes ? 'Nomes corrigidos' : 'Pastas enviadas para a lixeira'}</span><span class="muted"> · ${l.length} no histórico</span></div><button type="button" class="btn btn-sm" data-hist-csv="${tipo}">Baixar CSV</button></div>
    <div class="pl-corpo"><details><summary class="pl-mais" style="cursor:pointer;color:var(--ink-2);padding:6px 0">Ver o histórico${l.length > lim ? ` (as ${lim} mais recentes; o CSV tem todas)` : ''}</summary><div class="tbl-wrap"><table class="pl-tab"><thead><tr>${cab}</tr></thead><tbody>${linhas}</tbody></table></div></details></div>`;
}
export function baixarCsvLinhas(linhas, nome) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([paraCsv(linhas)], { type: 'text/csv;charset=utf-8' }));
  a.download = `${nome}-${new Date().toISOString().slice(0, 10)}.csv`; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  toast(`${linhas.length - 1} linhas exportadas`);
}
export function historicoNotifHtml(l) {
  const linhas = l.slice(0, 100).map(x => `<tr${x.desfeita ? ' style="opacity:.7"' : ''}><td class="num" style="white-space:nowrap">${esc(dataHora(x.em))}</td><td>${esc(x.empresa)}</td><td>${esc(x.antes)}</td><td><b>${esc(x.depois)}</b>${x.desfeita ? ' <span class="badge s-warn">desfeita</span>' : ''}</td></tr>`).join('');
  return `<div class="pl-bar"><div><span class="pl-t">Notificações colocadas no padrão</span><span class="muted"> · ${l.length} no histórico</span></div><button type="button" class="btn btn-sm" data-hist-csv="notif">Baixar CSV</button></div>
    <div class="pl-corpo"><details><summary style="cursor:pointer;color:var(--ink-2);padding:6px 0">Ver o histórico</summary><div class="tbl-wrap"><table class="pl-tab"><thead><tr><th>Quando</th><th>Funcionário</th><th>O que estava diferente</th><th>Ficou</th></tr></thead><tbody>${linhas}</tbody></table></div></details></div>`;
}
// ---- Anexar não reconhecidos: tirar a permissão no Gestta (Josué, 30/11/2026: "quero que coloque uma função na qual tire a permissão desses
// analistas"). Rota mapeada pelo modo aprender (PUT admin/v2/company/user/{id}/permission); travas em src/gestta-permissao.js. ----
export const primeiraPerm = () => !E.correcoesPerm.rodadas.some(r => r.feitos.length);
export const ultimaPerm = () => { const l = E.correcoesPerm.rodadas.filter(r => r.feitos.length && !r.desfeita); return l.length ? l[l.length - 1] : null; };
export function tirarPermHtml() {
  const linhas = falta('permissoes') ? [] : data('permissoes');
  if (!linhas.length && !ultimaPerm()) return '';
  const botao = linhas.length && E.gsnap && E.gsnap.permissao ? `<button type="button" class="btn btn-primary btn-sm" data-tirar-perm>${E.corrigindo ? 'Parar' : primeiraPerm() ? 'Tirar de 1 (teste)' : `Tirar de ${Math.min(linhas.length, MAX_RODADA)}`}</button>` : '';
  const desfazer = ultimaPerm() && !E.corrigindo ? `<button type="button" class="btn btn-sm" data-devolver-perm>Devolver a última rodada (${ultimaPerm().feitos.length})</button>` : '';
  return `<div class="pl-bar"><div><span class="pl-t">Tirar a permissão no Gestta</span><span class="muted"> · ${linhas.length} com a permissão</span></div><span style="display:inline-flex;gap:8px">${desfazer}${botao}</span></div>
    <p class="note-txt" style="margin:0 16px 8px">Tira só a permissão <span class="num">${esc((E.gsnap && E.gsnap.permissao) || '—')}</span> de cada um, um por vez, conferindo o cadastro antes; as outras permissões ficam como estão e administradores nunca são mexidos. ${primeiraPerm() ? 'A primeira vez tira de <b>só 1</b>, para você conferir no Gestta.' : ''} Dá para devolver.</p>`;
}
export function historicoPermHtml() {
  const l = []; for (const r of E.correcoesPerm.rodadas.slice().reverse()) for (const f of (r.feitos || []).slice().reverse()) l.push({ em: r.em, nome: f.nome, tirou: (f.tirou || []).join(', '), desfeita: !!r.desfeita });
  if (!l.length) return '';
  const linhas = l.slice(0, 100).map(x => `<tr${x.desfeita ? ' style="opacity:.7"' : ''}><td class="num" style="white-space:nowrap">${esc(dataHora(x.em))}</td><td>${esc(x.nome)}</td><td><span class="num">${esc(x.tirou)}</span>${x.desfeita ? ' <span class="badge s-warn">devolvida</span>' : ''}</td></tr>`).join('');
  return `<div class="pl-bar"><div><span class="pl-t">Permissões tiradas</span><span class="muted"> · ${l.length} no histórico</span></div></div>
    <div class="pl-corpo"><details><summary style="cursor:pointer;color:var(--ink-2);padding:6px 0">Ver o histórico</summary><div class="tbl-wrap"><table class="pl-tab"><thead><tr><th>Quando</th><th>Funcionário</th><th>Permissão tirada</th></tr></thead><tbody>${linhas}</tbody></table></div></details></div>`;
}
// troca o sim/não na última leitura do Gestta guardada (sem reler): é o que o monitor mostra até a próxima leitura
export async function aplicarPermNaLeitura(ids, valor) {
  try {
    const x = (await chrome.storage.local.get('monitor-gestta'))['monitor-gestta']; if (!x || !Array.isArray(x.users)) return;
    const s = new Set(ids); x.users.forEach(u => { if (u && s.has(u.id)) u.anexaNaoReconhecido = valor; });
    await chrome.storage.local.set({ 'monitor-gestta': x }); E.gsnap = x;
  } catch (e) { /* a próxima leitura acerta */ }
}
export async function guardarPerm() { try { E.correcoesPerm.rodadas = E.correcoesPerm.rodadas.slice(-20); await chrome.storage.local.set({ 'monitor-correcoes-perm': E.correcoesPerm }); } catch (e) { /* só o registro */ } }
export async function tirarPermAgora(botao, soId = null) {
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
export async function devolverPermAgora() {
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
export const primeiraNotif = () => !E.correcoesNotif.rodadas.some(r => r.feitos.length);
export const ultimaNotif = () => { const l = E.correcoesNotif.rodadas.filter(r => r.feitos.length && !r.desfeita); return l.length ? l[l.length - 1] : null; };
export function corrigirNotifHtml() {
  const linhas = data('notificacoes').filter(r => r.situacao === 'difere'), alvo = corpoDoPadrao(E.nsnap && E.nsnap.modelo && E.nsnap.modelo.campos);
  if (!linhas.length && !ultimaNotif()) return '';
  const botao = linhas.length && alvo ? `<button type="button" class="btn btn-primary btn-sm" data-corrigir-notif>${E.corrigindo ? 'Parar' : primeiraNotif() ? 'Colocar 1 no padrão (teste)' : `Colocar ${Math.min(linhas.length, MAX_RODADA)} no padrão`}</button>` : '';
  const desfazer = ultimaNotif() && !E.corrigindo ? `<button type="button" class="btn btn-sm" data-desfazer-notif>Desfazer a última rodada (${ultimaNotif().feitos.length})</button>` : '';
  return `<div class="pl-bar"><div><span class="pl-t">Colocar no padrão</span><span class="muted"> · ${linhas.length} fora do padrão${!alvo && linhas.length ? ' · o padrão do modelo está incompleto: leia as notificações de novo' : ''}</span></div><span style="display:inline-flex;gap:8px">${desfazer}${botao}</span></div>
    <p class="note-txt" style="margin:0 16px 8px">Deixa as opções de Solicitações de Serviço de cada um iguais às do modelo, um por vez, conferindo antes. CND, BOX-e, documentos e OnBalance não são mexidos. ${primeiraNotif() ? 'A primeira vez corrige <b>só 1</b>, para você conferir no Onvio.' : ''} Dá para desfazer.</p>`;
}
export async function aplicarNotifNaLeitura(contatos, alvo, voltar) {
  try {
    const x = (await chrome.storage.local.get('monitor-notificacoes'))['monitor-notificacoes']; if (!x || !Array.isArray(x.itens)) return;
    const mapa = new Map(contatos.map(c => [c.contato, c.cfg]));
    x.itens.forEach(i => { if (i && mapa.has(i.contato)) i.cfg = { ...(i.cfg || {}), ...(voltar ? mapa.get(i.contato) : alvo) }; });
    await chrome.storage.local.set({ 'monitor-notificacoes': x });
  } catch (e) { /* a próxima leitura acerta */ }
}
export async function corrigirNotifAgora(botao, soContato = null) {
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
export async function desfazerNotifAgora() {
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
export function baixarHistoricoCsv(tipo) {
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

export function planoNomes() {
  const { re } = compilePattern(E.cfg.filePattern); if (!re) return { prontas: [], pendentes: [] };
  const docs = source().docs || [], filtro = `${state.setor}|${term()}`, c = E.planoCache;
  const mapas = v => { E.propostaNomes = new Map(v.prontas.map(p => [p.docId, p.novo])); E.origemNomes = new Map(v.prontas.map(p => [p.docId, p.de])); return v; };      // 0.45.25: sempre em dia, em qualquer aba (o Hoje e a gaveta liam mapas velhos)
  if (c.valor && c.lista === E.R.nomenclatura && c.filtro === filtro && c.padrao === E.cfg.filePattern && c.docs === docs) return c.valor === c.mapado ? c.valor : mapas(c.valor);
  const valor = mapas(planoDeCorrecao(data('nomenclatura'), re, docs));
  E.planoCache = { lista: E.R.nomenclatura, filtro, padrao: E.cfg.filePattern, docs, valor, mapado: valor };
  return valor;
}
export function correcaoNomesHtml() {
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
