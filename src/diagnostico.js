// Diagnóstico para copiar e enviar ao responsável (0.45.23, Josué 03/12/2026: "um diagnóstico para copiar").
// Puro: recebe os dados já lidos do armazenamento e devolve o texto. NUNCA inclui nome de empresa ou de pessoa, CNPJ, CPF, e-mail, nome de arquivo
// nem o conteúdo de nada; só versões, horários, contagens e os últimos erros já limpos.
import { limparTexto } from './erros.js';

const hora = v => { if (!v) return '—'; const d = new Date(v); return Number.isNaN(d.getTime()) ? '—' : d.toISOString().replace('T', ' ').slice(0, 19) + ' UTC'; };
const n = v => (v === undefined || v === null ? '—' : String(v));
const sn = v => (v ? 'sim' : 'não');

export function montarDiagnostico({ versao, navegador, agora = Date.now(), config, snapshot, completo, coleta, gestta, notif, hub, erros, abas } = {}) {
  const L = [];
  L.push('Diagnóstico da extensão Hub de Monitoramento do Portal');
  L.push(`Versão: ${n(versao)} · gerado em ${hora(agora)}`);
  if (navegador) L.push(`Navegador: ${limparTexto(navegador, 160)}`);
  if (abas) L.push(`Abas abertas agora: Onvio ${n(abas.onvio)} · Gestta ${n(abas.gestta)}`);
  L.push('');
  L.push('— Configuração (só números e opções) —');
  if (config) {
    L.push(`Clientes treinados na lista: ${n((config.trained || []).length)} · pastas permitidas: ${n((config.allowedFolders || []).length)} · grupos: ${n((config.grupos || []).length)}`);
    L.push(`Leitura automática: ${sn(config.autoLer)} · dias sem envio: ${n(config.diasSemEnvio)} · padrão de nome definido: ${sn(config.filePattern)}`);
  } else L.push('Sem configuração salva (valores de fábrica).');
  L.push('');
  L.push('— Última coleta do Onvio —');
  const s = completo || snapshot;
  if (s && s.fonte === 'onvio') {
    const q = s.qualidade || {};
    L.push(`Terminou em: ${hora(s.coletadoEm)} · parcial: ${sn(s.parcial)} · lendo agora: ${sn(snapshot && snapshot.lendo)}`);
    L.push(`Empresas lidas: ${n(q.lidas)} de ${n(s.totalEmpresas)} · falhas: ${n(q.falhas)} · arquivos: ${n((s.docs || []).length)} · truncadas: ${n(q.truncadas)}`);
    L.push(`Autores: método ${n(q.autores && q.autores.metodo)} · modo da leitura: ${n(q.modo)} · reaproveitados: ${n(q.reaproveitados)}`);
    const velhos = (s.docs || []).filter(d => d.velho).length;
    if (velhos) L.push(`Arquivos mantidos da leitura anterior (a empresa falhou nesta): ${velhos}`);
    if (q.listasCortadas) L.push(`ATENÇÃO: ${q.listasCortadas} lista(s) cortada(s) no limite de 40 páginas.`);
    const semId = (s.docs || []).filter(d => d.arquivo && (!d.docId || !d.pastaId)).length;
    if (semId) L.push(`ATENÇÃO: ${semId} arquivo(s) sem identificador (leitura antiga): rode "Coletar do Onvio" de novo.`);
  } else L.push('Nenhuma coleta real guardada (o painel mostra dados de exemplo).');
  if (coleta) L.push(`Estado da leitura automática: ${n(coleta.estado)} · fim: ${hora(coleta.fimEm)}${coleta.msg ? ' · ' + limparTexto(coleta.msg, 120) : ''}`);
  L.push('');
  L.push('— Outras fontes —');
  L.push(`Notificações do escritório: ${notif ? `${n((notif.itens || []).length)} funcionário(s) lido(s) em ${hora(notif.em)}` : 'não lidas'}`);
  L.push(`Gestta: ${gestta ? `${n((gestta.users || []).length)} usuário(s) lido(s) · permissão ${gestta.permissao ? 'identificada' : 'não identificada'}` : 'não lido'}`);
  L.push(`Control Hub: ${hub ? `${hub.ok ? 'lista puxada' : 'sem lista'} em ${hora(hub.em)}${hub.fora && hub.fora.length ? ' · ' + hub.fora.length + ' fora da regra' : ''}` : 'sem conexão registrada'}`);
  L.push('');
  L.push(`— Últimos erros (${(erros || []).length}) —`);
  if (!erros || !erros.length) L.push('Nenhum erro registrado.');
  else for (const e of erros.slice(-15)) L.push(`${hora(e.em)} · ${limparTexto(e.onde, 40)} · ${limparTexto(e.codigo, 30)}${e.n > 1 ? ` (x${e.n})` : ''} · ${limparTexto(e.detalhe, 160)}`);
  return L.join('\n') + '\n';
}
