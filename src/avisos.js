// Avisos do Chrome com o painel fechado (0.44.0; Josué, 02/12/2026: "faça o item 1": avisar quando algo muda, sem precisar abrir a extensão).
// Funções puras: decidem SE e O QUE avisar a partir do histórico de novidades (src/historico.js) e do estado do último aviso. O service worker
// (src/avisos-sw.js) só executa o plano. Regras de não ser insistente (Josué, 30/11/2026: "não seja insistente e nem toda hora"):
//  - só o que é NOVO desde o último aviso (cada pendência avisa uma vez só);
//  - no máximo um aviso por `intervaloMin` (o que chegar nesse meio tempo vai junto no próximo);
//  - só em dia útil e no horário de trabalho (de fábrica seg a sex, 8h às 18h; o que chegar fora fica para a próxima janela);
//  - ao ligar, o que já existe NÃO vira aviso (só o que aparecer depois);
//  - o que a pessoa já viu no painel, e o tipo desligado, entram como "já sabido" sem avisar.
// Nada de conteúdo de arquivo: só empresa, nome de arquivo e de funcionário, como o histórico que já existe.

export const CHAVE_AVISOS = 'monitor-avisos';
export const AVISOS_PADRAO = {
  ligado: false,
  tipos: { semEnvio: true, permissoes: true, nomenclatura: true, pastas: false, notificacoes: false, leituraParada: true },
  soHorarioUtil: true, inicio: 8, fim: 18,
  intervaloMin: 60,
  resumoDiario: false,
  leituraParadaHoras: 12,
};
export const TIPOS_AVISO = [
  ['semEnvio', 'Cliente treinado sem usar o portal'],
  ['permissoes', 'Permissão indevida no Gestta (anexar não reconhecidos)'],
  ['nomenclatura', 'Arquivo fora do padrão de nome'],
  ['pastas', 'Pasta fora da estrutura'],
  ['notificacoes', 'Funcionário fora do padrão de notificações'],
  ['leituraParada', 'Leitura do Onvio parada'],
];
const ORDEM = ['permissoes', 'leituraParada', 'semEnvio', 'nomenclatura', 'pastas', 'notificacoes'];
const HORA = 3600e3, DIA = 24 * HORA, GUARDA = 30 * DIA;

export const avisosDe = cfg => {
  const a = (cfg && cfg.avisos) || {};
  return { ...AVISOS_PADRAO, ...a, tipos: { ...AVISOS_PADRAO.tipos, ...(a.tipos || {}) } };
};
export const estadoNovo = e => ({ iniciado: false, chaves: {}, ultimoEm: 0, resumoDia: '', ultimaParada: 0, ...(e || {}), chaves: { ...((e && e.chaves) || {}) } });

/** Dentro da janela de avisos? (dia útil e horário de trabalho, se a pessoa deixou assim) */
export function noHorario(agora, av) {
  if (!av.soHorarioUtil) return true;
  const d = agora.getDay(), h = agora.getHours();
  return d >= 1 && d <= 5 && h >= av.inicio && h < av.fim;
}
const diaDe = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const quemDe = texto => String(texto || '').split(': ')[0];
const plural = (n, um, varios) => (n === 1 ? um : varios);

const ROTULOS = {
  semEnvio: n => `${n} ${plural(n, 'empresa treinada passou', 'empresas treinadas passaram')} do prazo sem usar o portal`,
  permissoes: n => `${n} ${plural(n, 'pessoa com a permissão', 'pessoas com a permissão')} de anexar não reconhecidos no Gestta`,
  nomenclatura: n => `${n} ${plural(n, 'arquivo fora', 'arquivos fora')} do padrão de nome`,
  pastas: n => `${n} ${plural(n, 'pasta fora', 'pastas fora')} da estrutura`,
  notificacoes: n => `${n} ${plural(n, 'funcionário fora', 'funcionários fora')} do padrão de notificações`,
};

/** { titulo, mensagem, total } a partir de itens [{ k, texto }]. Até 3 nomes por tipo ("e mais N"). */
export function textoDoAviso(itens) {
  const por = new Map();
  for (const i of itens) (por.get(i.k) || por.set(i.k, []).get(i.k)).push(i);
  const linhas = [];
  for (const k of ORDEM) {
    const l = por.get(k); if (!l) continue;
    if (k === 'leituraParada') { linhas.push(l[0].texto); continue; }
    const nomes = [...new Set(l.map(i => quemDe(i.texto)).filter(Boolean))];
    const mostra = nomes.slice(0, 3).join(', ') + (nomes.length > 3 ? ` e mais ${nomes.length - 3}` : '');
    linhas.push(`${ROTULOS[k](l.length)}${nomes.length ? `: ${mostra}` : ''}`);
  }
  const total = itens.length;
  return { titulo: `Hub de Monitoramento: ${total} ${plural(total, 'novidade', 'novidades')}`, mensagem: linhas.join('\n'), total };
}

/** Resumo do dia a partir da última contagem do histórico: { titulo, mensagem } */
export function textoDoResumo(hist, av) {
  const n = ((hist && hist.serie && hist.serie.length ? hist.serie[hist.serie.length - 1].n : null)) || {};
  const nomes = { semEnvio: 'sem envio', permissoes: 'com permissão indevida', nomenclatura: 'arquivos fora do padrão', pastas: 'pastas fora da estrutura', notificacoes: 'fora do padrão de notificações' };
  const partes = Object.keys(nomes).filter(k => av.tipos[k] && n[k] > 0).map(k => `${n[k]} ${nomes[k]}`);
  return { titulo: 'Hub de Monitoramento: resumo do dia', mensagem: partes.length ? `Pendências agora: ${partes.join(' · ')}.` : 'Nenhuma pendência nos monitores ligados.' };
}

/**
 * Decide o que fazer agora. Devolve { estado, aviso, motivo }: `estado` é o novo estado a guardar (sempre) e `aviso` é { titulo, mensagem, tipo } ou null.
 * agora: Date. leituraEm: quando a última leitura completa das empresas terminou (ms), ou 0.
 */
export function planejarAviso({ estado, hist, cfg, agora, leituraEm = 0 }) {
  const av = avisosDe(cfg), e = estadoNovo(estado), t = agora.getTime();
  if (!av.ligado) return { estado: e, aviso: null, motivo: 'desligado' };
  const novas = (hist && hist.novas) || [];
  if (!e.iniciado) {      // ao ligar: o que já existe não vira aviso
    for (const n of novas) e.chaves[n.key] = t;
    e.iniciado = true; e.ultimaParada = t;
    return { estado: e, aviso: null, motivo: 'inicio' };
  }
  // pendências novas que ainda não foram avisadas; as já vistas no painel e as de tipo desligado entram como sabidas, sem aviso
  const candidatas = [];
  for (const n of novas) {
    if (e.chaves[n.key]) continue;
    if (n.visto || !av.tipos[n.k]) { e.chaves[n.key] = t; continue; }
    candidatas.push({ k: n.k, key: n.key, texto: n.texto });
  }
  for (const k of Object.keys(e.chaves)) if (t - e.chaves[k] > GUARDA) delete e.chaves[k];      // guarda 30 dias
  if (!noHorario(agora, av)) return { estado: e, aviso: null, motivo: 'fora-do-horario' };
  // leitura parada há muito tempo (uma vez por dia)
  const itens = candidatas.slice();
  if (av.tipos.leituraParada && leituraEm && t - leituraEm > av.leituraParadaHoras * HORA && t - e.ultimaParada > DIA) {
    const h = Math.floor((t - leituraEm) / HORA);
    itens.push({ k: 'leituraParada', key: '', texto: `A leitura do Onvio está parada há ${h} h: abra o Onvio para a extensão voltar a ler.` });
  }
  if (itens.length) {
    if (e.ultimoEm && t - e.ultimoEm < av.intervaloMin * 60000) return { estado: e, aviso: null, motivo: 'intervalo' };      // junta com o próximo
    for (const i of candidatas) e.chaves[i.key] = t;
    if (itens.some(i => i.k === 'leituraParada')) e.ultimaParada = t;
    e.ultimoEm = t;
    return { estado: e, aviso: { ...textoDoAviso(itens), tipo: 'novidades' }, motivo: 'novidades' };
  }
  const hoje = diaDe(agora);
  if (av.resumoDiario && e.resumoDia !== hoje) {
    e.resumoDia = hoje;
    return { estado: e, aviso: { ...textoDoResumo(hist, av), tipo: 'resumo' }, motivo: 'resumo' };
  }
  return { estado: e, aviso: null, motivo: 'nada' };
}
