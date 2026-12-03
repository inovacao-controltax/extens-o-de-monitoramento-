// De onde vêm os dados do painel: leitura real ou exemplo, recontagem das pendências (recompute), filtros (data) e o que falta ler (falta).
// (saiu do hub/hub.js na divisão em módulos; o comportamento é o mesmo)
import { SISTEMAS, acharAba, avisoAba, garantirAba } from '../src/abas.js';
import { loadConfig } from '../src/config.js';
import { textoErro } from '../src/erros.js';
import { lerPermissoes, mesclarPermissoes } from '../src/gestta-reader.js';
import { criarLeitorGestta } from '../src/gestta-tab.js';
import { SAMPLE } from '../src/mock.js';
import { registrarErro } from '../src/registro-erros.js';
import { analyze, checkNotificacoesOnvio } from '../src/rules.js';
import { snapshotEstavel } from '../src/snapshot.js';
import { E } from './estado.js';
import { KEYS, TABS, state } from './abas.js';
import { renderSuave } from './ciclo.js';
import { hubConferiu, motivoAmigavel, render } from './telas.js';
import { renderNav, toast } from './ui.js';
import { $, esc } from './util.js';

      // registro das correções feitas no Onvio (nome antigo e novo), para desfazer: monitor-correcoes
   // pastas enviadas para a lixeira do Onvio: monitor-correcoes-pastas
     // permissões tiradas no Gestta (quem e o nome exato tirado), para devolver: monitor-correcoes-perm
    // notificações colocadas no padrão (configuração antes e depois): monitor-correcoes-notif
               // { parar } enquanto uma rodada está andando
     // { em, codigo, empresa, nomes }: as pastas da empresa modelo (9999), que são o padrão
      // { em, mapa: { raiz: [setores com demanda] } } puxado do Hub (Hub 436)

export const VELHO_H = 6, LIM = 200;   // linhas por tabela de cada vez (a leitura pode trazer milhares)
export const real = () => E.snapEst;      // a coleta estável: a terminada ou, enquanto a nova é lida, a última completa (os números não sobem e descem)
export const lendoSemDados = () => !real() && !!E.andamento && E.andamento.estado === 'rodando';   // lendo, ainda sem nenhuma empresa: nunca mostrar os números de exemplo
export const source = () => (real() ? { docs: real().docs, notif: E.nsnap, solic: E.ssnap && E.ssnap.porCnpj, demanda: E.demandaHub && E.demandaHub.mapa, pastasModelo: E.pastasModelo && E.pastasModelo.nomes, users: (E.gsnap && E.gsnap.users) || [], trained: [] } : E.gsnap ? { docs: [], users: E.gsnap.users, trained: [] } : lendoSemDados() ? { docs: [], users: [], trained: [] } : SAMPLE);   // Gestta (usuários) entra na Fase 5

export const recompute = () => { if (!E.cfg) return; E.ultimoRecompute = Date.now(); E.snapEst = snapshotEstavel(E.snap, E.snapCompleto); E.R = analyze(source(), E.cfg); if (E.nsnap) E.R.notificacoes = checkNotificacoesOnvio(E.nsnap, E.cfg); marcarIcone(); };   // notificações lidas do Onvio valem mesmo sem a coleta das empresas
// Número de pendências no ícone da extensão (só com dados reais)
export function marcarIcone() {
  try { const n = real() ? Object.values(E.R).reduce((s, l) => s + l.length, 0) : 0; chrome.action.setBadgeText({ text: n ? String(n) : '' }); chrome.action.setBadgeBackgroundColor({ color: '#C2000C' }); } catch (e) { /* fora da extensão */ }
}
export const universo = () => (real() ? Math.max(1, real().qualidade.lidas || 0) : lendoSemDados() ? 1 : SAMPLE.totalEmpresas);
export const coletadoEm = () => (real() ? Math.max(real().coletadoEm, real().rapidaEm || 0) : SAMPLE.coletadoEm);
export const fonteNome = () => (!real() && E.gsnap && !lendoSemDados() ? 'Dados do Gestta' : real() ? (real().lendo ? 'Lendo o Onvio ao vivo' : 'Dados do Onvio') : lendoSemDados() ? 'Lendo o Onvio…' : 'Dados de exemplo');
export const hora = () => new Date(coletadoEm()).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
export function recadoAndamento() {
  if (!E.andamento) return real() ? [] : [{ id: 'semleitura', titulo: 'A extensão ainda não leu o Onvio neste navegador', texto: 'Abra o Onvio (Portal do Cliente, visão do escritório) e recarregue a página (F5): a leitura começa sozinha. Depois de atualizar a extensão, recarregue também as abas do Onvio já abertas.' }];
  if (E.andamento.estado === 'rodando') return [{ id: 'lendo', titulo: 'Lendo o Onvio agora', texto: `${E.andamento.msg || 'Em andamento'}. Pode usar o Onvio normalmente; os números atualizam sozinhos.` }];
  if (E.andamento.estado === 'sem_sessao') return [{ id: 'semsessao', titulo: 'Leitura automática parada', texto: `${E.andamento.msg}. Entre no Onvio com o usuário do escritório; tenta de novo em até 30 min.` }];
  if (E.andamento.estado === 'erro') return [{ id: 'erroleitura', titulo: 'A leitura automática falhou', texto: `${E.andamento.msg}. Abra Coleta do Onvio e use "Testar leitura" para ver o motivo.` }];
  return [];
}
export function recadosAtuais() {
  return [...recadoAndamento(), ...recadosBase()];
}
export function recadosBase() {
  if (!real()) return lendoSemDados() ? [] : SAMPLE.recados;
  const q = real().qualidade, out = [];
  const horas = Math.floor((Date.now() - real().coletadoEm) / 36e5);
  if (horas >= VELHO_H) out.push({ id: 'velho', titulo: `Dados de ${horas} h atrás`, texto: 'Clique em "Coletar do Onvio" para atualizar.' });
  if (real().parcial && !real().lendo) out.push({ id: 'parcial', titulo: 'Coleta parcial', texto: `Foram lidas ${q.lidas} de ${real().totalEmpresas} empresas ativas. Os números valem só para elas. Rode "Coletar agora" com 0 para ler todas.` });
  if (q.docs && q.origemIndefinida === q.docs) out.push({ id: 'origem', titulo: 'Autor do arquivo não identificado', texto: 'Não deu para saber quem enviou cada arquivo, então nomenclatura e "treinados sem envio" ficam vazios. Rode "Testar leitura" e envie o relatório.' });
  if (q.semCnpj) out.push({ id: 'cnpj', titulo: `${q.semCnpj} empresa(s) sem CNPJ`, texto: 'Sem CNPJ elas não casam com a lista de treinados do Hub.' });
  if (!E.cfg.trained.length && !hubConferiu()) out.push({ id: 'treinados', titulo: 'Lista de treinados vazia', texto: 'Cadastre os clientes treinados em Configurações para ativar "Treinados sem envio".' });
  if (!E.nsnap) out.push({ id: 'notif', titulo: 'Notificações ainda não lidas', texto: 'A leitura das notificações da equipe é automática com o Onvio aberto.' });
  else if (E.nsnap.itens.some(u => u && u.estado === 'sem-acesso')) { const l = E.nsnap.itens.filter(u => u && u.estado === 'sem-acesso').map(u => u.nome);
    out.push({ id: 'notifrecusa', titulo: `Notificações: o Onvio não deixou ler ${l.length} funcionário(s)`, texto: `Ficaram de fora da comparação: ${l.slice(0, 6).join(', ')}${l.length > 6 ? ` e mais ${l.length - 6}` : ''}. Os outros foram lidos normalmente.` }); }
  else if (E.nsnap.itens.length && E.nsnap.itens.every(u => u.estado === 'padrao')) out.push({ id: 'notifpadrao', titulo: 'Notificações: nenhum funcionário com configuração salva', texto: 'Nenhum funcionário teve a configuração alterada. No Onvio eles aparecem desmarcados: marque a opção em Coleta para listá-los.' });
  return out;
}
export const term = () => $('search').value.trim().toLowerCase();
export const data = k => E.R[k].filter(r => {
  const s = TABS[k].setores(r).filter(Boolean);
  if (k !== 'notificacoes' && k !== 'permissoes') {   // a equipe do escritório não tem setor no Onvio: o filtro de setor não vale aqui
    if (state.setor !== 'Todos' && s.length && !s.includes(state.setor)) return false;
    if (state.setor !== 'Todos' && !s.length) return false;
  }
  return !term() || Object.values(r).join(' ').toLowerCase().includes(term());
});
// ---- Bloco só com número quando as leituras dele terminaram (0.37.9; Josué, 27/11/2026: "os dois blocos é uma falha de demora de leitura";
// "houve essa demora, o que não gera confiabilidade"). Treinados sem envio depende da lista de treinados e da demanda do Hub, das Solicitações
// do Portal e das empresas lidas; Notificações, da leitura das notificações da equipe e do padrão do usuário modelo. Enquanto falta algo,
// o bloco diz "Lendo…" e o quê (ou "Sem dados" e o motivo, se a leitura falhou) e fica fora do total e dos próximos passos; nunca "0 · Em dia".

export const falhouLeitura = e => !!e && ['erro', 'sem_sessao', 'cliente'].includes(e.estado);
export function falta(k) {
  if (!real()) return null;                       // exemplo ou nada lido: o resto da tela já avisa
  if (k === 'permissoes') return faltaPermissoes();
  if (k !== 'semEnvio' && k !== 'notificacoes') return null;
  if (!E.extrasProntos) return { txt: 'Carregando…' };
  if (k === 'notificacoes') {
    if (!E.nsnap) return falhouLeitura(E.nestado) ? { txt: `Não deu para ler as notificações${E.nestado.msg ? ': ' + motivoAmigavel(E.nestado.msg) : ''}${E.nestado.em ? ` (tentativa às ${new Date(E.nestado.em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })})` : ''}. Tenta de novo sozinho.`, falhou: true } : { txt: 'Lendo as notificações da equipe…' };
    const m = E.nsnap.modelo;
    if (m && m.estado === 'sem-acesso') return { txt: `O Onvio não deixou ler as notificações de ${m.nome}, que é o padrão: troque o usuário modelo em Coleta do Onvio ou confira o acesso dele.`, falhou: true };
    if (!(m && m.estado === 'configurado' && m.campos)) return { txt: `Falta o padrão: abra as notificações de ${(m && m.nome) || E.cfg.notifModelo || 'usuário modelo'} no Onvio e clique em Salvar sem mudar nada.`, falhou: true };
    return null;
  }
  const hubFalhou = E.hubEst && E.hubEst.ok === false && E.hubEst.motivo !== 'sem-codigo';
  if (!E.cfg.trained.length && !hubConferiu()) {
    if (!String(E.cfg.hubCodigo || '').trim()) return { txt: 'Sem a lista de treinados: cole o código do Hub em Configurações.', falhou: true };
    return hubFalhou ? { txt: `Não deu para puxar os treinados do Hub: ${E.hubEst.msg || 'tenta de novo em 10 min'}`, falhou: true } : { txt: 'Lendo os treinados do Hub…' };
  }
  if (String(E.cfg.hubCodigo || '').trim() && !E.demandaHub && !(E.hubEst && E.hubEst.ok)) return hubFalhou ? null : { txt: 'Lendo a demanda do Hub…' };
  if (!E.ssnap || E.ssnap.escopo !== 'todas-v2') return falhouLeitura(E.solicEst) ? { txt: `Não deu para ler as Solicitações do Portal${E.solicEst.msg ? ': ' + E.solicEst.msg : ''}. Tenta de novo sozinho.`, falhou: true } : { txt: 'Lendo as Solicitações do Portal…' };
  if (real().lendo && !E.snapCompleto) return { txt: 'Lendo as empresas do Onvio…' };
  return null;
}
// Abas por trás (0.43.0, Josué 30/11/2026: "transitar entre o Onvio e o Gestta livremente, sem sair da tela da extensão"): ao abrir o
// painel, o sistema que não estiver aberto é aberto numa aba por trás, para as leituras automáticas dele rodarem. Uma vez a cada 30 min
// por sistema (se a pessoa fechar a aba, ela não volta logo em seguida; uma correção que precise dela abre de novo na hora).
// 0.43.2 (Josué, 30/11/2026: "anexar não abriu o Gestta por trás"): antes era uma tentativa só, ao abrir o painel, e 30 min sem tentar de novo;
// agora confere a cada 2 min enquanto o painel está aberto (reabre no máximo a cada 5 min o que a pessoa fechou) e guarda o que aconteceu
// de verdade (abrindo, aberta, pede login, erro), que é o que o bloco mostra.
export const estadoAba = { onvio: null, gestta: null };
export async function abrirAbasPorTras() {
  try {
    const c = await loadConfig(); if (c.abasPorTras === false) { estadoAba.gestta = estadoAba.onvio = { desligado: true }; return; }
    const ss = chrome.storage.session;
    for (const sis of ['onvio', 'gestta']) {
      const k = `aba-auto-${sis}`, ult = ss ? (await ss.get(k))[k] : 0;
      const existe = await acharAba(sis);
      if (existe) { estadoAba[sis] = { aberta: true, login: existe.status === 'complete' && !SISTEMAS[sis].logado(existe.url || '') }; continue; }
      if (ult && Date.now() - ult < 5 * 60 * 1000) continue;
      if (ss) await ss.set({ [k]: Date.now() });
      estadoAba[sis] = { abrindo: true }; renderSuave();
      const r = await garantirAba(sis), msg = avisoAba(sis, r);
      estadoAba[sis] = { aberta: !!r.tab, login: !!r.login, erro: r.erro || '' };
      if (msg) toast(msg, r.login || r.erro ? 'warn' : 'ok');
    }
    if (estadoAba.gestta && estadoAba.gestta.aberta && !estadoAba.gestta.login && (!E.gsnap || !('permissoesVistas' in E.gsnap))) lerPermAgora(true);   // sem dados do Gestta: a leitura leve já traz as permissões
  } catch (e) { /* fora da extensão ou sem permissão de abas */ }
  finally { recompute(); renderNav(); renderSuave(); }
}
// Lê as permissões no Gestta agora (aba aberta e o botão "Ler agora"): sem contar tarefas, só o cadastro de cada um. Ao abrir a aba, só se a
// última leitura tem mais de 30 s; nunca enquanto uma correção está andando.

export async function lerPermAgora(silencioso = false) {
  if (E.lendoPerm || E.corrigindo) return;
  if (silencioso && E.gsnap && Date.now() - Math.max(E.gsnap.permEm || 0, E.gsnap.coletadoEm || 0) < 30 * 1000) return;
  E.lendoPerm = true; if (state.view === 'permissoes') render(false);
  try {
    const leitor = await criarLeitorGestta(), cfgAgora = await loadConfig();
    const r = await lerPermissoes(leitor, { permissao: cfgAgora.gesttaPermNaoRec || '' });
    const atual = (await chrome.storage.local.get('monitor-gestta'))['monitor-gestta'];
    E.gsnap = mesclarPermissoes(atual, r); E.erroPerm = ''; await chrome.storage.local.set({ 'monitor-gestta': E.gsnap });
    if (!silencioso) toast(`Permissões lidas no Gestta agora: ${r.funcionarios.filter(f => !f.admin && f.anexaNaoReconhecido).length} com a permissão.`);
  } catch (e) { registrarErro('permissoes', e); E.erroPerm = textoErro(e); if (!silencioso) toast(E.erroPerm, 'warn'); }
  finally { E.lendoPerm = false; recompute(); renderNav(); render(false); }
}
// Qual permissão está sendo comparada, para dar para conferir (o nome interno do Gestta ainda não foi confirmado: 0.41.0 acha pelo nome).
export function permInfoHtml() {
  if (!E.gsnap || !E.gsnap.permissao) return '';
  const quando = Math.max(E.gsnap.permEm || 0, E.gsnap.coletadoEm || 0);
  const lida = `<span style="display:flex;gap:8px;align-items:center;margin:10px 16px 0"><span class="muted">${E.lendoPerm ? '<span class="gira" aria-hidden="true"></span> Lendo as permissões no Gestta…' : `Lido no Gestta às ${esc(new Date(quando).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }))} · atualiza sozinho a cada 3 min com o Gestta aberto`}</span>${E.lendoPerm ? '' : '<button type="button" class="btn btn-sm" data-ler-perm>Ler agora</button>'}</span>`;
  return lida;   // sem o texto "Permissão comparada…" (Josué, 30/11/2026: "é pra tirar esses dois textos também"); o nome segue na confirmação
}
// A permissão vem da leitura do Gestta (aba do Gestta aberta, com administrador ou gestor logado). Sem ela, o bloco diz o que falta, nunca "0".
export function faltaPermissoes() {
  const e = E.gestado, rodando = e && e.estado === 'rodando';
  if (!E.gsnap || !('permissoesVistas' in E.gsnap)) {
    if (rodando) return { txt: e.msg || 'Lendo os funcionários do Gestta…' };
    if (e && e.estado === 'sem_acesso') return { txt: 'O seu usuário do Gestta não vê o cadastro dos funcionários: entre no Gestta com um administrador.', falhou: true };
    if (e && (e.estado === 'erro' || e.estado === 'sem_sessao')) return { txt: `Não deu para ler o Gestta${e.msg ? ': ' + e.msg : ''}. Tenta de novo sozinho.`, falhou: true };
    const a = estadoAba.gestta;
    if (E.lendoPerm) return { txt: 'Lendo as permissões no Gestta…' };
    if (a && a.login) return { txt: 'O Gestta pede login: entre no Gestta uma vez (a aba dele está aberta por trás) e a leitura começa sozinha.', falhou: true };
    if (a && a.abrindo) return { txt: 'Abrindo o Gestta por trás…' };
    if (a && a.desligado) return { txt: 'Abra o Gestta logado (abrir por trás está desligado em Coleta do Onvio).', falhou: true };
    if (E.erroPerm) return { txt: `Não deu para ler o Gestta: ${E.erroPerm}`, falhou: true };
    if (a && a.aberta) return { txt: 'Gestta aberto por trás: lendo as permissões…' };
    return E.gsnap ? { txt: 'Lendo as permissões no Gestta…' } : { txt: 'Abrindo o Gestta por trás para ler as permissões…' };
  }
  if (!E.gsnap.permissao) return { txt: 'Não identifiquei a permissão no Gestta: escolha em Coleta do Onvio › Gestta.', falhou: true };
  return null;
}
export const contaveis = () => KEYS.filter(k => !falta(k));
export const total = () => contaveis().reduce((n, k) => n + data(k).length, 0);
