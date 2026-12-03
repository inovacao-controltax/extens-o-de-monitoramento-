// As telas do painel: tabelas, Hoje, Envios, blocos de cada aba, o desenho principal (render) e a troca de tela (go).
// (saiu do hub/hub.js na divisão em módulos; o comportamento é o mesmo)
import { formatCnpj, loadConfig, nomeDoGrupo } from '../src/config.js';
import { corpoDoPadrao } from '../src/corrigir-notif.js';
import { explicarErro } from '../src/erros.js';
import { gruposExcluiveis } from '../src/excluir-pastas.js';
import { resumoDoDia } from '../src/historico.js';
import { puxarTreinados } from '../src/hub-treinados.js';
import { demandaDe, raizDoCnpj, silenciadaAgora, statusEnvio } from '../src/rules.js';
import { loadSnapshot, loadSnapshotCompleto } from '../src/snapshot.js';
import { renderColeta } from './coleta-view.js';
import { renderConfig } from './config-view.js';
import { E } from './estado.js';
import { KEYS, TABS, state } from './abas.js';
import { botaoVer, reaplicarVolta } from './alvos.js';
import { guardarTela, voltarTela } from './ciclo.js';
import { baixarHistoricoCsv, correcaoNomesHtml, corrigirNomesAgora, corrigirNotifAgora, corrigirNotifHtml, desfazerNomesAgora, desfazerNotifAgora, devolverPermAgora, enviarParaLixeiraAgora, excluirPastasHtml, historicoCorrecoesHtml, historicoPermHtml, planoNomes, tirarPermAgora, tirarPermHtml } from './correcoes.js';
import { abrirAviso, abrirSilenciadas, abrirSilenciar, exportarCsv } from './dialogos.js';
import { LIM, contaveis, data, falta, hora, lendoSemDados, lerPermAgora, permInfoHtml, real, recadosAtuais, recompute, source, term, total, universo } from './fontes.js';
import { corrigirManual } from './modais.js';
import { atualizarPill, renderNav, toast } from './ui.js';
import { $, I, badge, diaBr, esc, fmt } from './util.js';
import { atualizarVerAqui, fecharVerAqui, verAqui } from './veraqui.js';

export function tableHtml(k) {
  const t = TABS[k], rows = data(k);
  if (lendoSemDados()) return '<div class="empty"><b>Lendo o Onvio…</b><p>Os resultados aparecem aqui assim que as primeiras empresas forem lidas.</p></div>';
  if (!rows.length && (real() || E.nsnap) && k === 'notificacoes') {
    if (!E.nsnap) {
      const motivo = E.nestado && E.nestado.estado === 'lendo' ? 'Lendo agora…' : E.nestado && E.nestado.msg ? `Última tentativa não deu certo: ${esc(E.nestado.msg)}` : 'A leitura é automática com o Onvio aberto (visão do escritório).';
      return `<div class="empty"><b>Notificações ainda não lidas.</b><p>${motivo} Ou use "Testar leitura das notificações" em Coleta.</p></div>`;
    }
    const padrao = E.nsnap.itens.filter(u => u.estado === 'padrao').length, conf = E.nsnap.itens.filter(u => u.estado === 'configurado').length;
    return `<div class="empty"><b>Ninguém está sem aviso de nova solicitação.</b><p>${conf} funcionário(s) têm configuração salva e todos recebem o aviso (e-mail ou sistema). Outros ${padrao} nunca tiveram a configuração alterada (no Onvio aparecem desmarcados) e não estão sendo contados: marque a opção em Coleta para listá-los.</p></div>`;
  }
  if (!rows.length && real() && k === 'semEnvio' && E.cfg.trained.length && !term() && state.setor === 'Todos') return emDiaHtml();
  if (k === 'permissoes' && falta(k)) { const f = falta(k); return `<div class="empty"><b>${f.falhou ? 'Permissões ainda não lidas.' : 'Lendo o Gestta…'}</b><p>${esc(f.txt)}</p></div>`; }
  if (k === 'permissoes' && !rows.length && E.gsnap) { const n = (E.gsnap.users || []).filter(u => !u.admin && u.anexaNaoReconhecido === false).length;
    return `<div class="empty"><b>Nenhum analista pode anexar documentos não reconhecidos.</b><p>${n} funcionário(s) conferidos no Gestta em ${esc(new Date(E.gsnap.coletadoEm).toLocaleString('pt-BR'))} (permissão <span class="num">${esc(E.gsnap.permissao)}</span>). Administradores não entram: têm tudo pelo papel.</p></div>`; }
  if (!rows.length && real() && k === 'semEnvio' && !E.cfg.trained.length && hubConferiu()) return `<div class="empty"><b>${doPortal100() ? 'Nenhuma empresa está 100% no Portal do Cliente.' : 'Nenhuma empresa está 100% treinada e com contatos cadastrados.'}</b><p>${esc(textoFora())}</p></div>`;
  if (!rows.length && real() && k === 'semEnvio' && !E.cfg.trained.length) return `<div class="empty"><b>Lista de treinados vazia.</b><p>Sem a lista, o monitor não sabe quais empresas acompanhar. ${E.cfg.hubCodigo ? 'Puxe do Control Hub (precisa do Hub aberto numa aba do claude.ai) ou cadastre em Configurações.' : 'Cole o código de pareamento do Hub em Configurações para puxar sozinho, ou cadastre a lista à mão.'}</p><div class="row" style="display:flex;gap:8px;justify-content:center;margin-top:10px">${E.cfg.hubCodigo ? '<button type="button" class="btn btn-primary" data-puxar>Puxar do Hub agora</button>' : ''}<button type="button" class="btn" data-go="config">Abrir Configurações</button></div></div>`;
  if (!rows.length) return `<div class="empty"><b>${term() || state.setor !== 'Todos' ? 'Nada neste filtro.' : 'Nenhuma pendência neste monitor.'}</b><p>${term() || state.setor !== 'Todos' ? 'Ajuste a busca ou o setor.' : 'Tudo em dia na última coleta.'}</p>${term() || state.setor !== 'Todos' ? '<button class="btn btn-sm" data-clear type="button">Limpar filtros</button>' : ''}</div>`;
  return `<div class="tbl-wrap"><table><thead><tr>${t.cols.map(([n, c = '']) => `<th class="${c}">${n}</th>`).join('')}</tr></thead><tbody>${
    rows.slice(0, state.lim[k] || LIM).map(r => `<tr>${t.row(r).map((c, i) => `<td class="${t.cols[i][1] || ''}">${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>${rows.length > (state.lim[k] || LIM) ? `<div class="tbl-foot"><span><button class="btn btn-sm" data-mais="${k}" type="button">Mostrar mais ${LIM}</button></span></div>` : ''}`;   // sem "N de N itens" nem "Fonte" (Josué, 30/11/2026: "esses textos que tem na extensão, quero que tire")
}
export const silAtivas = () => ((E.cfg && E.cfg.silenciadas) || []).filter(x => silenciadaAgora(x));
export function silBarHtml() { const n = silAtivas().length; return `<div class="tbl-foot"><span>${n ? `${n} empresa${n > 1 ? 's' : ''} silenciada${n > 1 ? 's' : ''}` : ''}</span><span style="display:flex;gap:8px">${n ? '<button type="button" class="btn btn-sm" data-sil-ver>Ver silenciadas</button>' : ''}<button type="button" class="btn btn-sm" data-go="envios">Ver últimos envios de todas as empresas</button></span></div>`; }
// Últimos envios de TODAS as empresas lidas (e das treinadas, mesmo sem nada lido): o registro para quem monitora conferir que está tudo certo.
// Uso do portal = o mais recente entre arquivo enviado pelo cliente e atividade do cliente nas Solicitações (de todas as empresas). A empresa treinada
// vale pela raiz do CNPJ (o Hub e o Onvio podem cadastrar estabelecimentos diferentes do mesmo grupo).
export function ultimosEnvios() {
  const src = source(), ult = new Map(), nomes = new Map(), raizes = new Set((E.cfg.trained || []).map(t => raizDoCnpj(t.cnpj)));
  for (const e of (real() && real().empresas) || []) { nomes.set(e.cnpj, e.empresa); if (!ult.has(e.cnpj)) ult.set(e.cnpj, { empresa: e.empresa, cnpj: e.cnpj, data: '', fonte: '', detalhe: '' }); }
  for (const d of src.docs || []) {
    if (d.origem !== 'cliente' || !d.data) continue;
    const x = ult.get(d.cnpj);
    if (!x || !x.data || d.data > x.data) ult.set(d.cnpj, { empresa: d.empresa || (x && x.empresa) || formatCnpj(d.cnpj), cnpj: d.cnpj, data: d.data, fonte: 'arquivo', detalhe: d.arquivo });
  }
  for (const [cnpj, iso] of Object.entries(src.solic || {})) {
    const x = ult.get(cnpj);
    if (!x || !x.data || iso > x.data) ult.set(cnpj, { empresa: (x && x.empresa) || nomes.get(cnpj) || formatCnpj(cnpj), cnpj, data: iso, fonte: 'solicitação', detalhe: '' });
  }
  const tem = new Set([...ult.keys()].map(raizDoCnpj));
  for (const t of E.cfg.trained || []) if (!tem.has(raizDoCnpj(t.cnpj))) ult.set(t.cnpj, { empresa: t.empresa, cnpj: t.cnpj, data: '', fonte: '', detalhe: '' });
  // Uma linha por empresa: matriz e filiais (mesma raiz) e os grupos configurados (Atacapet + RB + YB) viram uma linha só, com o uso mais recente de qualquer membro
  const porChave = new Map(), lista = [];
  for (const x of ult.values()) {
    const k = raizDoCnpj(x.cnpj), a = porChave.get(k);
    if (!a) { const y = { ...x, empresa: nomeDoGrupo(k) || x.empresa }; porChave.set(k, y); lista.push(y); continue; }
    if (x.data && (!a.data || x.data > a.data)) { a.data = x.data; a.fonte = x.fonte; a.detalhe = x.detalhe; }
  }
  const hoje = Date.now(), treinoDe = new Map((E.cfg.trained || []).filter(t => t.treinadoEm).map(t => [raizDoCnpj(t.cnpj), t.treinadoEm]));
  return lista.map(x => { const te = treinoDe.get(raizDoCnpj(x.cnpj)) || '', antes = !!(te && x.data && x.data < te); return { ...x, treinadoEm: te, antesTreino: antes, semUsoTreino: !!te && (!x.data || antes), desdeTreinoDias: te ? Math.max(0, Math.floor((hoje - Date.parse(te + 'T00:00:00Z')) / 864e5)) : null,
    treinada: raizes.has(raizDoCnpj(x.cnpj)), ...demandaDe(E.demandaHub && E.demandaHub.mapa, x.cnpj), dias: x.data ? Math.max(0, Math.floor((hoje - Date.parse(x.data + 'T00:00:00Z')) / 864e5)) : null }; });
}
export function enviosHtml() {
  if (lendoSemDados() || !real()) return '<div class="empty"><b>Nada lido ainda.</b><p>Os últimos envios aparecem assim que as primeiras empresas forem lidas.</p></div>';
  const limite = E.cfg.diasSemEnvio;
  // Parada há mais do limite (ou sem registro) E o Hub diz que a empresa não tem demanda em nenhum setor: não é falta de uso, é falta de o que enviar.
  // uso de antes do treinamento não conta: a treinada que ainda não usou o portal depois do treino está "em carência" até passar o limite de dias
  const carencia = E.cfg.carenciaTreinoDias ?? 30;
  const classe = r => r.semUsoTreino ? (r.comDemanda === false ? 'semdem' : r.desdeTreinoDias < carencia ? 'novo' : 'semreg')
    : (r.dias === null || r.dias > limite) && r.comDemanda === false ? 'semdem' : r.dias === null ? 'semreg' : r.dias > limite ? 'sem' : 'uso';
  let base = ultimosEnvios();
  const q = term(); if (q) base = base.filter(r => `${r.empresa} ${r.cnpj} ${r.detalhe}`.toLowerCase().includes(q));
  if (state.soTreinadas) base = base.filter(r => r.treinada);
  const cont = { uso: 0, sem: 0, semreg: 0, semdem: 0, novo: 0 }; base.forEach(r => cont[classe(r)]++);
  const sel = state.envClasse || 'todas';
  let rows = sel === 'todas' ? base : base.filter(r => classe(r) === sel);
  rows.sort((a, b) => (b.dias ?? 1e6) - (a.dias ?? 1e6));         // quem está há mais tempo sem usar (ou sem registro) primeiro
  const lim = state.lim.envios || LIM, total = rows.length;
  const sit = r => ({ uso: badge('Em uso', 's-ok'), sem: badge('Sem uso', 's-warn'), semreg: badge(r.semUsoTreino ? 'Não usou desde o treino' : 'Sem registro', 's-late'), novo: badge(`Em carência · treinada há ${r.desdeTreinoDias} dias`, 's-pend'), semdem: badge('Sem demanda', 's-ok') })[classe(r)];
  const chip = (k, rot, n) => `<button type="button" data-env-classe="${k}" aria-pressed="${sel === k}">${rot} <small>${n}</small></button>`;
  const todasSolic = E.ssnap && E.ssnap.escopo === 'todas-v2' && E.ssnap.completo !== false;
  const nota = `Uso do portal = arquivo enviado pelo cliente ou atividade do cliente em Solicitações de Serviço${todasSolic ? ' (de todas as empresas)' : ' (por enquanto só das treinadas: a leitura das demais ainda não terminou)'}. Matriz e filiais contam como uma empresa só nas treinadas. Sem uso = mais de ${limite} dias. Sem registro = nenhum arquivo nem solicitação do cliente encontrados.${E.demandaHub ? ' Sem demanda = parada e sem tarefa em nenhum setor no Gestta (segundo o Hub): não entra nos alertas.' : ' Puxe do Hub para saber quais paradas não têm demanda.'}`;
  return `<div class="toolbar"><span class="grow">${base.length} empresa${base.length === 1 ? '' : 's'}</span>
      <div class="seg" role="group" aria-label="Situação">${chip('todas', 'Todas', base.length)}${chip('uso', 'Em uso', cont.uso)}${chip('sem', 'Sem uso', cont.sem)}${chip('semreg', 'Sem registro', cont.semreg)}${cont.novo ? chip('novo', 'Em carência', cont.novo) : ''}${E.demandaHub ? chip('semdem', 'Sem demanda', cont.semdem) : ''}</div>
      <div class="seg" role="group" aria-label="Quais empresas"><button type="button" data-env-trein="0" aria-pressed="${!state.soTreinadas}">Todas as lidas</button><button type="button" data-env-trein="1" aria-pressed="${!!state.soTreinadas}">Só treinadas</button></div></div>
    <section class="blk"><div class="blk-b">${rows.length ? `<div class="tbl-wrap"><table><thead><tr><th>Empresa</th><th>CNPJ</th><th>Treinada</th><th>Último uso</th><th>Há</th><th>Origem</th><th>Demanda</th><th>Situação</th><th></th></tr></thead><tbody>${rows.slice(0, lim).map(r => `<tr><td><span class="emp">${esc(r.empresa)}</span></td><td class="num">${esc(formatCnpj(r.cnpj))}</td><td>${r.treinada ? badge('Sim', 's-ok') : '<span class="muted">—</span>'}</td><td class="num">${r.data ? fmt(r.data) + (r.antesTreino ? ' <span class="muted" title="Uso de antes do treinamento: não conta">· antes do treino</span>' : '') : '<span class="muted">—</span>'}</td><td class="num">${r.dias === null ? '—' : r.dias + ' dias'}</td><td>${esc(r.fonte || '—')}${r.detalhe ? ` <span class="muted" title="${esc(r.detalhe)}">· ${esc(r.detalhe.length > 34 ? r.detalhe.slice(0, 33) + '…' : r.detalhe)}</span>` : ''}</td><td>${r.comDemanda === null ? '<span class="muted" title="O Hub não conhece a empresa ou a demanda ainda não foi puxada">—</span>' : r.comDemanda ? esc(r.setoresDemanda.join(', ')) : '<span class="muted">nenhuma</span>'}</td><td>${sit(r)}</td><td class="r">${botaoVer('envios', r)}</td></tr>`).join('')}</tbody></table></div><div class="tbl-foot"><span>${Math.min(rows.length, lim)} de ${total}${total > lim ? ` · <button class="btn btn-sm" data-mais="envios" type="button">Mostrar mais ${LIM}</button>` : ''}</span><span style="max-width:62ch;text-align:right">${esc(nota)}</span></div>` : '<div class="empty"><b>Nada neste filtro.</b></div>'}</div></section>`;
}
// Nenhuma treinada sem envio: mostra POR QUE (cada empresa com a última atividade e de onde veio), para dar para conferir a leitura.
// A lista do Hub já passou pela conferência dos contatos (0.43.3): vazia aí é resposta, não falta de leitura.
export const hubConferiu = () => !!(E.hubEst && E.hubEst.ok && E.hubEst.regra >= 2);
export const doPortal100 = () => !!(E.hubEst && E.hubEst.ok && E.hubEst.fonte === 'portal');
export function textoFora() {
  const f = (E.hubEst && E.hubEst.fora) || [];
  if (doPortal100()) return 'A lista vem do filtro "Só as 100%" do Portal do Cliente (Control Hub). Quando uma empresa chegar a 100%, ela entra aqui e tem 30 dias depois do treinamento dos clientes para usar o portal.';
  if (!f.length) return 'O Control Hub não tem nenhuma empresa com todos os contatos treinados.';
  return `Do Control Hub, ${f.length === 1 ? 'ficou de fora' : `ficaram de fora ${f.length}`}: ${f.slice(0, 8).map(x => `${x.empresa} (${x.motivo})`).join('; ')}${f.length > 8 ? ` e mais ${f.length - 8}` : ''}.`;
}
// Em carência (0.43.9, Josué 01/12/2026: "essa informação não tá condizente" com o quadro em "0 · tudo no padrão · Em dia" e as 4 empresas
// 100% treinadas no mesmo dia): treinada há menos de `carenciaTreinoDias` e sem uso desde o treinamento ainda não foi conferida, não está "em dia".
export const CARENCIA = () => (E.cfg && E.cfg.carenciaTreinoDias != null ? E.cfg.carenciaTreinoDias : 30);
export function emCarencia() {
  if (!real() || !E.cfg || !E.cfg.trained.length) return [];
  const src = source(), sil = new Set(silAtivas().map(x => x.cnpj));
  return statusEnvio(src.docs, E.cfg.trained, new Date(), src.solic, src.demanda).filter(r => r.comDemanda !== false && !sil.has(r.cnpj) && r.semUsoDesdeTreino && r.desdeTreinoDias < CARENCIA());
}
export const fimCarencia = r => { const d = new Date(String(r.treinadoEm).slice(0, 10) + 'T12:00:00'); d.setDate(d.getDate() + CARENCIA()); return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }); };
export function emDiaHtml() {
  const src = source(), lista = statusEnvio(src.docs, E.cfg.trained, new Date(), src.solic, src.demanda).sort((a, b) => (b.dias ?? -1) - (a.dias ?? -1));
  const silenciadas = new Set(silAtivas().map(x => x.cnpj));
  const avisos = [];
  if (!E.ssnap) avisos.push('As Solicitações de Serviço ainda não foram lidas: por enquanto só os arquivos contam como envio.');
  else if (E.ssnap.semCodigo) avisos.push(`${E.ssnap.semCodigo} empresa(s) treinada(s) sem código no Onvio: para elas as Solicitações não foram consideradas.`);
  if (real().lendo || real()._atualizando) avisos.push('Uma leitura nova das empresas está em andamento; estes números são os da última leitura completa e atualizam quando ela terminar.');
  const semDem = lista.filter(r => r.comDemanda === false && (r.dias === null || r.dias > E.cfg.diasSemEnvio)).length;
  const emDia = lista.filter(r => r.dias !== null && r.dias <= E.cfg.diasSemEnvio).length + semDem;
  const nCar = lista.filter(r => r.semUsoDesdeTreino && r.desdeTreinoDias < CARENCIA() && !silenciadas.has(r.cnpj)).length;
  const titulo = nCar && nCar + emDia >= lista.length ? (nCar === lista.length ? (lista.length === 1 ? `A empresa está em carência: foi treinada há menos de ${CARENCIA()} dias.` : `As ${lista.length} empresas estão em carência: foram treinadas há menos de ${CARENCIA()} dias.`) : `${nCar} em carência (treinada${nCar === 1 ? '' : 's'} há menos de ${CARENCIA()} dias) e ${emDia} usando o portal.`) + ' Quem não usar o portal até o fim da carência entra na lista.' : emDia === lista.length ? (lista.length === 1 ? `A empresa treinada usou o portal nos últimos ${E.cfg.diasSemEnvio} dias.` : `Todas as ${lista.length} empresas treinadas usaram o portal nos últimos ${E.cfg.diasSemEnvio} dias.`) : `Nenhuma empresa para acompanhar agora: ${emDia - semDem} de ${lista.length} usaram o portal nos últimos ${E.cfg.diasSemEnvio} dias${semDem ? `, ${semDem} estão paradas mas sem demanda (segundo o Hub)` : ''} e as outras estão silenciadas ou em carência desde o treinamento.`;
  // de onde vem a lista (Josué, 30/11/2026: "informações não condizentes" com uma empresa só): o Hub manda só as 100% treinadas e com contato
  const quando = x => new Date(x).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  const origemLista = doPortal100() ? `Lista "Só as 100%" do Portal do Cliente (Control Hub): ${E.cfg.trained.length} empresa${E.cfg.trained.length === 1 ? '' : 's'}${E.hubEst.listaEm ? `, atualizada pelo Portal em ${quando(E.hubEst.listaEm)}` : ''}. Cada uma tem 30 dias depois do treinamento dos clientes para usar o portal; sem uso, entra na lista.` : E.hubEst && E.hubEst.ok ? `Lista do Control Hub: ${E.cfg.trained.length} empresa${E.cfg.trained.length === 1 ? '' : 's'} 100% treinada${E.cfg.trained.length === 1 ? '' : 's'} e com contatos em todos os setores com demanda, puxada às ${new Date(E.hubEst.em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}.${E.hubEst.fora && E.hubEst.fora.length ? ' ' + textoFora() : ''}` : `Lista de treinadas: ${E.cfg.trained.length} empresa${E.cfg.trained.length === 1 ? '' : 's'}.`;
  return `<div class="empty"><b>${titulo}</b><p>${esc(origemLista)} Confira abaixo a última atividade de cada uma e de onde veio (arquivo enviado ou Solicitação de Serviço).</p></div>
    <div class="tbl-wrap"><table><thead><tr><th>Empresa</th><th>CNPJ</th><th>Treinamento concluído</th><th>Última atividade</th><th>Situação</th></tr></thead><tbody>${lista.map(r => `<tr><td><span class="emp">${esc(r.empresa)}</span></td><td class="num">${esc(formatCnpj(r.cnpj))}</td><td class="num">${r.treinadoEm ? `${esc(diaBr(r.treinadoEm))}${r.desdeTreinoDias != null ? ` <span class="muted">· há ${r.desdeTreinoDias} dia${r.desdeTreinoDias === 1 ? '' : 's'}</span>` : ''}` : '<span class="muted">sem data</span>'}</td><td>${r.dias === null ? `<span class="muted">${r.usoAnteriorDias != null ? `nenhuma desde o treinamento (antes dele: há ${r.usoAnteriorDias} dias)` : r.desdeTreinoDias != null ? 'nenhuma desde o treinamento' : 'nenhuma registrada'}</span>` : `há ${r.dias} dias <span class="muted">· ${esc(r.fonte)}</span>`}</td><td>${silenciadas.has(r.cnpj) ? badge('Silenciada', 's-warn') : r.dias === null && r.desdeTreinoDias != null && r.desdeTreinoDias < CARENCIA() ? badge(`Carência até ${fimCarencia(r)}`, 's-pend') : r.dias === null ? badge('Sem uso', 's-late') : r.comDemanda === false && r.dias > E.cfg.diasSemEnvio ? badge('Sem demanda', 's-ok') : badge('Em dia', 's-ok')}</td></tr>`).join('')}</tbody></table></div>
    ${avisos.length ? `<p class="note-txt">${avisos.map(esc).join(' ')}</p>` : ''}`;
}
// Sem a demanda do Hub não dá para saber quais treinadas estão "sem demanda" (essas não aparecem em "sem envio"): a pessoa precisa saber.
// "HTTP 401" cru não diz o que fazer (0.43.11, Josué mandou a captura de Notificações com "Tentativas: … HTTP 401"): o Onvio recusou nos dois jeitos de ler,
// quase sempre porque a sessão da aba do Onvio expirou.
export function motivoAmigavel(msg) {
  const t = String(msg || '');
  if (/HTTP 40[13]/.test(t) && !/HTTP (5\d\d)|falha de rede/.test(t)) return 'o Onvio recusou a leitura (401). A extensão repete sozinha a cada 90 s; se continuar, a sessão do Onvio pode ter expirado: entre de novo nele';
  const x = explicarErro(t);
  return x.codigo === 'mensagem' ? t : `${x.aconteceu.replace(/\.$/, '')}. ${x.fazer}`.trim();      // 0.45.23: em português, com o que fazer
}
export function avisoDemandaHtml() {
  const mapa = E.demandaHub && E.demandaHub.mapa;
  if (!E.cfg || !E.cfg.trained.length || (mapa && Object.keys(mapa).length)) return '';
  return '<p class="aviso-lendo falhou" role="status">A demanda das empresas ainda não veio do Hub, então não deu para conferir quais estão sem demanda (essas não entram em "sem envio"). Abra o Portal do Cliente no Hub e clique em Puxar treinadas.</p>';
}
export function blockHtml(k) {
  const t = TABS[k], open = state.open[k];
  const f = falta(k), aviso = f ? `<p class="aviso-lendo${f.falhou ? ' falhou' : ''}" role="status">${f.falhou ? 'Sem dados: ' : 'Ainda lendo: '}${esc(f.txt)}${f.falhou ? '' : ' A lista abaixo pode mudar quando terminar.'}</p>` : '';
  return `${aviso}<section class="blk"><button type="button" class="blk-h" data-blk="${k}" aria-expanded="${open}"><span class="chev">${I.chev}</span><h2>${esc(t.title)}</h2><span class="count">${data(k).length}</span><span class="hint">${esc(t.hint)}</span>${I.info}</button><div class="blk-b" ${open ? '' : 'hidden'}>${k === 'nomenclatura' ? correcaoNomesHtml() + historicoCorrecoesHtml('nomes') : ''}${k === 'pastas' ? excluirPastasHtml() + historicoCorrecoesHtml('pastas') : ''}${k === 'notificacoes' ? corrigirNotifHtml() + historicoCorrecoesHtml('notif') : ''}${k === 'permissoes' ? permInfoHtml() + tirarPermHtml() + historicoPermHtml() : ''}${k === 'semEnvio' ? avisoDemandaHtml() : ''}${tableHtml(k)}${k === 'semEnvio' ? silBarHtml() : ''}</div></section>`;
}
export function resumoDiaHtml() {
  const r = resumoDoDia(E.hist, new Date());
  if (!E.hist || !(E.hist.serie || []).length) return '';
  const nome = k => (TABS[k] ? TABS[k].label : k);
  const novas = r.novas.filter(x => TABS[x.k]);
  const linhas = novas.map(x => `<button type="button" class="step ${TABS[x.k].sev}" data-go="${x.k}"><i class="dot"></i><div><b>${x.n} ${x.n === 1 ? 'novo' : 'novos'} em ${esc(nome(x.k))}</b><small>${esc(x.textos.join(' · '))}${x.n > x.textos.length ? ` · e mais ${x.n - x.textos.length}` : ''}</small></div></button>`).join('');
  const mud = r.variacao.filter(e => TABS[e.k]).map(e => `<span class="chip" title="${esc(nome(e.k))}: ${e.agora} agora">${esc(nome(e.k))} <small>${e.delta > 0 ? '+' : '−'}${Math.abs(e.delta)}</small></span>`).join('');
  return `<section class="card"><h2>Resumo do dia${novas.length ? ` <span class="count">${novas.reduce((s, x) => s + x.n, 0)}</span>` : ''}</h2>${linhas || '<p class="muted" style="margin:6px 0 0">Nada novo nas últimas 24 horas.</p>'}${mud ? `<div class="inner" style="margin-top:8px"><span>Desde ontem:</span>${mud}</div>` : ''}</section>`;
}
export function hojeHtml() {
  const n = total();
  const empresasComPend = new Set(contaveis().filter(k => k !== 'notificacoes').flatMap(k => data(k).map(r => r.cnpj))).size;
  const semLeitura = lendoSemDados() || (!!real() && !(real().qualidade.lidas > 0) && !real().lendo);
  if (semLeitura) return `<div class="card"><div class="empty"><b>${lendoSemDados() ? 'Lendo o Onvio…' : 'Nada foi lido ainda'}</b><p>${lendoSemDados() ? 'Os resultados aparecem aqui assim que as primeiras empresas forem lidas.' : 'A leitura do Onvio não trouxe nenhuma empresa. Veja o andamento em Coleta do Onvio.'}</p></div></div>`;
  // Uma linha de resumo, um número por monitor (clicar abre o monitor) e, embaixo, o que fazer e o que mudou. As tabelas ficam em cada monitor.
  const origem = real() ? (real().lendo ? 'lendo ao vivo' : 'coleta do Onvio') : 'dados de exemplo';
  const SUB = { nomenclatura: 'arquivos de cliente com nome fora do padrão', pastas: 'pastas fora da estrutura', semEnvio: 'clientes treinados sem usar o portal', notificacoes: 'funcionários fora do padrão', permissoes: 'funcionários com a permissão no Gestta' };
  const corrigiveis = k => {
    try {
      if (k === 'nomenclatura') return planoNomes().prontas.length;
      if (k === 'pastas') return gruposExcluiveis(data(k)).reduce((s, g) => s + g.itens.length, 0);
      if (k === 'permissoes') return E.gsnap && E.gsnap.permissao ? data(k).filter(r => r.id).length : 0;
      if (k === 'notificacoes') return corpoDoPadrao(E.nsnap && E.nsnap.modelo && E.nsnap.modelo.campos) ? data(k).filter(r => r.situacao === 'difere').length : 0;
    } catch (e) { /* só o número */ }
    return 0;
  };
  // Opção A com a barra da B (Josué, 27/11/2026): traço e fundo leve na cor da situação, ícone, etiqueta de situação e,
  // nos monitores que têm correção automática, a barra de quanto já está pronto para corrigir (azul).
  const SITUACAO = { 's-warn': 'Atenção', 's-soon': 'Atenção', 's-late': 'Atrasado' };
  const COM_CORRECAO = new Set(['nomenclatura', 'pastas', 'notificacoes', 'permissoes']);
  const kpis = `<div class="kpis">${KEYS.map(k => {
    const f = falta(k);
    if (f) return `<button type="button" class="kpi ${f.falhou ? 's-warn' : 's-lendo'}" data-go="${k}" aria-busy="${!f.falhou}"><span class="kpi-l"><span class="kpi-ic">${TABS[k].icon}</span>${esc(TABS[k].label)}</span><b class="kpi-n kpi-n-lendo">${f.falhou ? '—' : '<span class="gira" aria-hidden="true"></span>'}</b><span class="kpi-s">${esc(f.txt)}</span><span class="kpi-st"><i></i>${f.falhou ? 'Sem dados' : 'Lendo'}</span></button>`;
    const q = data(k).length, c = q ? corrigiveis(k) : 0, car = k === 'semEnvio' && !q ? emCarencia().length : 0, sev = q ? TABS[k].sev : car ? 's-pend' : 's-ok', fmtN = x => x.toLocaleString('pt-BR');
    const barra = q && COM_CORRECAO.has(k) ? `<span class="kpi-barra" title="Azul: já tem correção pronta"><b style="width:${c ? Math.max(2, Math.round(c / q * 100)) : 0}%"></b></span><span class="kpi-a${c ? '' : ' zero'}">${c ? `${fmtN(c)} de ${fmtN(q)} com correção pronta` : 'nenhum com correção pronta'}</span>` : '';
    return `<button type="button" class="kpi ${sev}" data-go="${k}"><span class="kpi-l"><span class="kpi-ic">${TABS[k].icon}</span>${esc(TABS[k].label)}</span><b class="kpi-n">${fmtN(q)}</b><span class="kpi-s">${q ? esc(SUB[k]) : k === 'semEnvio' && !E.cfg.trained.length && hubConferiu() ? (doPortal100() ? 'nenhuma empresa 100% no Portal' : 'nenhuma empresa 100% treinada e com contatos') : k === 'semEnvio' && car ? `${car} em carência: treinada${car === 1 ? '' : 's'} há menos de ${CARENCIA()} dias` : 'tudo no padrão'}</span><span class="kpi-st"><i></i>${q ? SITUACAO[TABS[k].sev] || 'Atenção' : k === 'semEnvio' && car ? 'Em carência' : 'Em dia'}</span>${barra}</button>`;
  }).join('')}</div>`;
  const all = contaveis().flatMap(k => data(k).map(r => ({ k, r }))).sort((a, b) => (TABS[a.k].sev === 's-late' ? 0 : 1) - (TABS[b.k].sev === 's-late' ? 0 : 1));
  const steps = all.slice(0, 5).map(({ k, r }) => { const [a, b] = TABS[k].step(r); return `<div class="step-w"><button type="button" class="step ${TABS[k].sev}" data-go="${k}"><i class="dot"></i><div><b>${esc(a)}</b><small>${esc(b)}</small></div>${I.right}</button>${botaoVer(k, r)}</div>`; }).join('') || '<div class="empty"><b>Nada a acompanhar.</b></div>';
  const recados = recadosAtuais().filter(r => !state.dispensados.has(r.id));
  const notes = recados.length ? `<div class="card notes"><h2>${I.info} Recados</h2>${recados.map(r => `<div class="note"><div><b>${esc(r.titulo)}</b><p>${esc(r.texto)}</p></div><button type="button" data-dismiss="${r.id}" aria-label="Dispensar recado">${I.x}</button></div>`).join('')}</div>` : '';
  return `<div class="toolbar"><span class="grow muted">${n.toLocaleString('pt-BR')} pendências · ${Math.max(0, universo() - empresasComPend).toLocaleString('pt-BR')} de ${universo().toLocaleString('pt-BR')} empresas sem pendência · ${origem} ${hora()}</span><button class="btn" id="exp" type="button" title="Baixa as pendências que estão na tela (respeita busca e setor)">Exportar CSV</button></div>
    ${kpis}
    <div class="grid2"><div class="card"><h2>Próximos passos</h2>${steps}</div><div class="coluna">${resumoDiaHtml()}${notes}</div></div>`;
}

export function render(animar = false) {
  if (E.sujo && (animar || !(real() && real().lendo && Date.now() - E.ultimoRecompute < 4000))) { E.sujo = false; recompute(); }      // dados chegaram enquanto a tela esperava: as contas são refeitas só agora (na leitura ao vivo, no máximo a cada 4 s)
  if (!animar && (state.view === 'config' || state.view === 'coleta') && ($('cfgRoot') || $('coletaRoot'))) return renderNav();      // 0.45.19: uma rodada em segundo plano não apaga o rascunho das Configurações nem solta a Coleta em andamento
  if (state.view === 'config') {
    $('title').textContent = 'Configurações';
    $('sub').textContent = 'Padrões e listas usados nas verificações';
    atualizarPill(); E.htmlAnt = ''; E.vistaAnt = 'config';
    $('view').innerHTML = '<div class="reveal" id="cfgRoot"></div>';
    renderConfig($('cfgRoot'), { toast, onSaved: c => { E.cfg = structuredClone(c); recompute(); renderNav(); } });
    return renderNav();
  }
  if (state.view === 'coleta') {
    $('title').textContent = 'Coleta do Onvio';
    $('sub').textContent = 'Leitura do portal pela sua sessão, só leitura';
    atualizarPill(); E.htmlAnt = ''; E.vistaAnt = 'coleta';
    $('view').innerHTML = '<div class="reveal" id="coletaRoot"></div>';
    renderColeta($('coletaRoot'), { toast, onChanged: async () => { E.snap = await loadSnapshot(); E.snapCompleto = (await loadSnapshotCompleto()) || E.snapCompleto; recompute(); renderNav(); atualizarPill(); } });
    return renderNav();
  }
  try { if (E.cfg && real()) planoNomes(); } catch (e) { /* só os mapas de propostas */ }
  const hoje = state.view === 'hoje';
  const envios = state.view === 'envios';
  $('title').textContent = hoje ? 'Hoje' : envios ? 'Últimos envios' : TABS[state.view].label;
  $('sub').textContent = hoje ? 'Portal do Cliente · ControlTax' : envios ? 'Quando cada empresa usou o portal pela última vez' : TABS[state.view].hint;
  atualizarPill();
  const html = hoje ? hojeHtml() : envios ? enviosHtml() : `<div class="toolbar"><span class="grow">${data(state.view).length} itens</span></div>${blockHtml(state.view)}`;
  // Atualização automática (leitura ao vivo): sem animação, sem perder a rolagem e sem refazer o que não mudou.
  if (!animar && html === E.htmlAnt && E.vistaAnt === state.view) return renderNav();
  const y = window.scrollY, guardado = animar ? null : guardarTela();
  E.htmlAnt = html; E.vistaAnt = state.view;
  $('view').innerHTML = `<div class="${animar ? 'reveal' : ''}">${html}</div>`;
  if (!animar) { window.scrollTo(0, y); voltarTela(guardado); }
  reaplicarVolta();
  const v = $('view');
  v.querySelectorAll('[data-mais]').forEach(e => e.addEventListener('click', () => { state.lim[e.dataset.mais] = (state.lim[e.dataset.mais] || LIM) + LIM; render(false); }));
  v.querySelectorAll('[data-go]').forEach(e => e.addEventListener('click', () => go(e.dataset.go)));
  v.querySelectorAll('[data-blk]').forEach(e => e.addEventListener('click', () => { state.open[e.dataset.blk] = !state.open[e.dataset.blk]; render(); }));
  v.querySelectorAll('[data-dismiss]').forEach(e => e.addEventListener('click', () => { state.dispensados.add(e.dataset.dismiss); render(); }));
  v.querySelectorAll('[data-puxar]').forEach(e => e.addEventListener('click', async () => {
    e.disabled = true; e.textContent = 'Perguntando ao Hub…';
    const r = await puxarTreinados();
    if (r.ok) { E.cfg = await loadConfig(); recompute(); renderNav(); render(false); toast(`${r.n} empresas treinadas puxadas do Hub`); } else { toast(r.msg || 'Não deu certo', 'warn'); e.disabled = false; e.textContent = 'Puxar do Hub agora'; }
  }));
  v.querySelectorAll('[data-env-classe]').forEach(e => e.addEventListener('click', () => { state.envClasse = e.dataset.envClasse; render(false); }));
  v.querySelectorAll('[data-env-trein]').forEach(e => e.addEventListener('click', () => { state.soTreinadas = e.dataset.envTrein === '1'; render(false); }));
  v.querySelectorAll('#exp').forEach(e => e.addEventListener('click', exportarCsv));
  v.querySelectorAll('[data-ver]').forEach(e => e.addEventListener('click', () => verAqui(e.dataset.ver)));
  ligarAcoes(v);
  v.querySelectorAll('[data-hist-csv]').forEach(e => e.addEventListener('click', () => baixarHistoricoCsv(e.dataset.histCsv)));
  v.querySelectorAll('[data-lixeira-conteudo]').forEach(e => e.addEventListener('click', () => enviarParaLixeiraAgora(e, e.dataset.lixeiraConteudo, true)));
  v.querySelectorAll('[data-lixeira-todas]').forEach(e => e.addEventListener('click', () => enviarParaLixeiraAgora(e, null)));
  v.querySelectorAll('[data-corrigir-nomes]').forEach(e => e.addEventListener('click', () => corrigirNomesAgora(e)));
  v.querySelectorAll('[data-desfazer-nomes]').forEach(e => e.addEventListener('click', desfazerNomesAgora));
  v.querySelectorAll('[data-avisar]').forEach(e => e.addEventListener('click', () => abrirAviso(e.dataset.avisar)));
  v.querySelectorAll('[data-sil]').forEach(e => e.addEventListener('click', () => abrirSilenciar(e.dataset.sil)));
  v.querySelectorAll('[data-sil-ver]').forEach(e => e.addEventListener('click', abrirSilenciadas));
  v.querySelectorAll('[data-clear]').forEach(e => e.addEventListener('click', () => { $('search').value = ''; state.setor = 'Todos'; render(); }));
  renderNav(); atualizarVerAqui();
}
// ---- Botões de ação de uma linha, ligados numa raiz (a lista ou o painel "Ver aqui"): os mesmos botões, os mesmos fluxos de confirmação ----
export function ligarAcoes(raiz) {
  raiz.querySelectorAll('[data-lixeira]').forEach(e => e.addEventListener('click', () => enviarParaLixeiraAgora(e, e.dataset.lixeira)));
  raiz.querySelectorAll('[data-corrigir-um]').forEach(e => e.addEventListener('click', () => corrigirNomesAgora(e, { docId: e.dataset.corrigirUm })));
  raiz.querySelectorAll('[data-corrigir-manual]').forEach(e => e.addEventListener('click', () => corrigirManual(e, e.dataset.corrigirManual)));
  raiz.querySelectorAll('[data-lixeira-um]').forEach(e => e.addEventListener('click', () => enviarParaLixeiraAgora(e, e.dataset.nome, false, e.dataset.lixeiraUm)));
  raiz.querySelectorAll('[data-lixeira-um-conteudo]').forEach(e => e.addEventListener('click', () => enviarParaLixeiraAgora(e, e.dataset.nome, true, e.dataset.lixeiraUmConteudo)));
  raiz.querySelectorAll('[data-ler-perm]').forEach(e => e.addEventListener('click', () => lerPermAgora(false)));
  raiz.querySelectorAll('[data-perm-um]').forEach(e => e.addEventListener('click', () => tirarPermAgora(e, e.dataset.permUm)));
  raiz.querySelectorAll('[data-tirar-perm]').forEach(e => e.addEventListener('click', () => tirarPermAgora(e)));
  raiz.querySelectorAll('[data-devolver-perm]').forEach(e => e.addEventListener('click', devolverPermAgora));
  raiz.querySelectorAll('[data-notif-um]').forEach(e => e.addEventListener('click', () => corrigirNotifAgora(e, e.dataset.notifUm)));
  raiz.querySelectorAll('[data-corrigir-notif]').forEach(e => e.addEventListener('click', () => corrigirNotifAgora(e)));
  raiz.querySelectorAll('[data-desfazer-notif]').forEach(e => e.addEventListener('click', desfazerNotifAgora));
}
export function go(k) { fecharVerAqui(); state.view = k; render(true); window.scrollTo(0, 0); if (k === 'permissoes') lerPermAgora(true); }
