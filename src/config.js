// Configurações do hub (Fase 2). Funções puras + persistência em chrome.storage.local.
// Fora da extensão (prévia no navegador comum) cai para localStorage, e sem ele, para memória.

export const DEFAULT_CONFIG = {
  // Padrão oficial da ControlTax (Josué, 25/11/2026): a competência MM-AAAA vem ANTES do nome do arquivo; o que foge disso está errado.
  // Ex.: "10-2026 Folha de pagamento.pdf".
  filePattern: '^(0[1-9]|1[0-2])-20\\d{2} \\S.*$',
  // Os 8 projetos (departamentos) que o Onvio cria em toda empresa, mais Contábil e Comunicados como variações comuns.
  allowedFolders: ['Administrativo', 'Certidão Negativa de Débito', 'Contabilidade', 'Contábil', 'Financeiro', 'Fiscal', 'Patrimônio', 'Pessoal', 'Registro de Empresas', 'Comunicados'],
  pastasLixeiraComConteudo: ['zlkx-c'],   // nomes de pasta fora do padrão que podem ir para a lixeira do Onvio mesmo com conteúdo (a zlkx-c é do Josué); os demais, só vazios
  empresaModelo: '9999',   // código no Onvio da empresa com o padrão correto de pastas (EMPRESA EXEMPLO SIMPLES NACIONAL LTDA): as pastas dela são o padrão
  diasSemEnvio: 90,   // Josué, 26/11/2026: o alerta padrão é de 90 dias (era 30)
  carenciaTreinoDias: 30,   // Josué, 30/11/2026: treinada há menos de 30 dias e sem usar o portal ainda está em carência; passados os 30 dias sem uso, registra
  abasPorTras: true,  // abrir o Onvio/Gestta numa aba por trás quando a extensão precisar e ele não estiver aberto (0.43.0)
  autoLer: true,      // ler o Onvio sozinho, em segundo plano, quando os dados têm mais de horasAuto
  horasAuto: 6,
  gesttaPermNaoRec: '',   // nome da permissão "anexar documentos não reconhecidos" no Gestta (vazio = detectar pelo nome)
  gesttaCampo: '',    // caminho do campo "recebe notificação de tarefa nova" no cadastro do funcionário (vazio = detectar)
  notifModelo: 'Patricia Barcelos',   // usuário do escritório cuja configuração de notificações É o padrão (Josué, 27/11/2026); quem difere dele está fora do padrão
  notifPadraoDesligado: true,   // funcionário SEM configuração salva (404) conta como desativado? Confirmado: no Onvio ele aparece com "nova Solicitação" desmarcada
  notifCampoEmail: '', notifCampoSistema: '',   // caminhos dos campos "nova Solicitação de Serviço" (vazio = detectar)
  hubCodigo: '',      // código de pareamento do Control Hub (o mesmo do Control Onvio): liga a extensão ao Hub para puxar os clientes treinados
  avisos: {},         // avisos do Chrome com o painel fechado (0.44.0; padrões e regras em src/avisos.js: ligado, tipos, horário, intervalo, resumo diário)
  hubAuto: true,      // com o código e o Hub aberto numa aba, atualizar a lista de treinados sozinho a cada horasAuto
  silenciadas: [],    // empresas que não devem aparecer em "sem envio": [{ cnpj, ate: 'AAAA-MM-DD'|'' (sem data), motivo, em }]
  msgAviso: '',        // texto do aviso ao cliente sem uso do portal (vazio = o padrão de src/aviso.js); variáveis {empresa} {dias} {ultima} {assinatura}
  msgAssinatura: 'Equipe ControlTax',
  zimbraUrl: 'https://mail.controltax.com.br/',   // onde abre o rascunho (a extensão nunca envia)
  avisados: {},        // { cnpj: 'AAAA-MM-DD' }: dia em que o rascunho do aviso foi aberto
  // Grupos de empresas (Josué, 26/11/2026: a Atacapet, a RB e a YB são uma só; quem responde pelo grupo é uma empresa): CNPJs de raízes diferentes que contam como
  // UMA empresa no monitor (último uso, treinadas, demanda, leitura). Matriz e filiais (mesma raiz) já contam juntas sem precisar listar.
  grupos: [{ nome: 'Atacapet', cnpjs: ['25096492000191', '66675807000132', '66702493000110'] }],
  trained: [], // [{ empresa, cnpj (14 dígitos), treinadoEm 'AAAA-MM-DD'|'', demanda: ['Pessoal', ...] }]
};

export const SETORES = ['Pessoal', 'Fiscal', 'Contábil'];   // a aba Financeiro saiu (Josué, 26/11/2026); a pasta Financeiro do Onvio continua permitida e lida
// Projetos onde a leitura desce até os arquivos (os outros entram só pelo nome, para a leitura ser mais rápida).
export const DEPARTAMENTOS_LIDOS = ['Pessoal', 'Fiscal', 'Contabilidade', 'Contábil', 'Financeiro'];
const PADRAO_ANTIGO = '^\\d{4}-\\d{2} - [A-Za-z0-9ÇÃÕÁÉÍÓÚ ]+ - .+\\.(pdf|xlsx?|xml|ofx|csv|zip)$';   // exemplo das primeiras versões
const LISTA_ANTIGA = ['Contábil', 'Fiscal', 'Pessoal', 'Financeiro', 'Comunicados'];   // padrão da 1ª versão: dava alarme falso em toda empresa
const KEY = 'monitor-config';

// ---------- CNPJ ----------
// Aceita o CNPJ numérico e o alfanumérico (12 primeiras posições com letras A-Z, 2 dígitos verificadores).
export const normalizeCnpj = s => String(s ?? '').toUpperCase().replace(/[^0-9A-Z]/g, '');

// ---------- Grupos de empresas: raízes de CNPJ diferentes que valem como uma empresa só ----------
let GRUPO_DE = new Map();   // raiz (8) -> { chave: primeira raiz do grupo, nome, raizes: [...] }
/** Liga os grupos da configuração. Chamado por loadConfig; fica na memória da página/service worker. */
export function definirGrupos(grupos) {
  const m = new Map();
  for (const g of Array.isArray(grupos) ? grupos : []) {
    const raizes = [...new Set((g && Array.isArray(g.cnpjs) ? g.cnpjs : []).map(c => normalizeCnpj(c).slice(0, 8)).filter(r => r.length === 8))];
    if (raizes.length < 2) continue;
    const info = { chave: raizes[0], nome: String(g.nome || '').trim(), raizes };
    for (const r of raizes) if (!m.has(r)) m.set(r, info);
  }
  GRUPO_DE = m;
}
/** Raiz que representa o grupo da empresa (a própria raiz quando não está em nenhum grupo). */
export const chaveDoGrupo = raiz => { const g = GRUPO_DE.get(raiz); return g ? g.chave : raiz; };
/** Todas as raízes que valem como a mesma empresa (a própria, se sozinha). */
export const raizesDoGrupo = raiz => { const g = GRUPO_DE.get(raiz); return g ? g.raizes : [raiz]; };
/** Nome para mostrar: "Grupo Atacapet" (para reconhecer de relance que é um grupo); não repete "Grupo" se o nome já começa assim. */
export const nomeDoGrupo = raiz => { const g = GRUPO_DE.get(raiz); if (!g) return ''; const n = g.nome || 'sem nome'; return /^grupo\b/i.test(n) ? n : 'Grupo ' + n; };
/** Raízes a ler: as das treinadas e as dos outros membros do grupo de cada uma. */
export const raizesParaLer = trained => new Set((trained || []).flatMap(t => raizesDoGrupo(normalizeCnpj(t.cnpj).slice(0, 8))));
/** "Nome: cnpj, cnpj" por linha <-> [{ nome, cnpjs }] (CNPJ inválido ou grupo de uma empresa só é ignorado). */
export function gruposDoTexto(txt) {
  const out = [];
  for (const l of String(txt || '').split(/\n/)) {
    const i = l.indexOf(':'); if (i < 0) continue;
    const cnpjs = l.slice(i + 1).split(/[;,\s]+/).map(normalizeCnpj).filter(c => c.length === 14);
    if (new Set(cnpjs.map(c => c.slice(0, 8))).size >= 2) out.push({ nome: l.slice(0, i).trim().slice(0, 80), cnpjs });
  }
  return out;
}
export const gruposParaTexto = grupos => (grupos || []).map(g => `${g.nome}: ${(g.cnpjs || []).map(c => String(c).replace(/^(\w{2})(\w{3})(\w{3})(\w{4})(\w{2})$/, '$1.$2.$3/$4-$5')).join(', ')}`).join('\n');
export const onlyDigits = normalizeCnpj; // nome antigo, mantido por compatibilidade
export function isValidCnpj(v) {
  const d = normalizeCnpj(v);
  if (!/^[0-9A-Z]{12}\d{2}$/.test(d) || /^(.)\1+$/.test(d)) return false;
  const val = c => c.charCodeAt(0) - 48; // 0-9 -> 0-9, A -> 17 ...
  const calc = len => {
    let sum = 0, pos = len - 7;
    for (let i = 0; i < len; i++) { sum += val(d[i]) * pos--; if (pos < 2) pos = 9; }
    const r = sum % 11; return r < 2 ? 0 : 11 - r;
  };
  return calc(12) === Number(d[12]) && calc(13) === Number(d[13]);
}
export function formatCnpj(v) {
  const d = normalizeCnpj(v);
  return d.length === 14 ? d.replace(/^([0-9A-Z]{2})([0-9A-Z]{3})([0-9A-Z]{3})([0-9A-Z]{4})(\d{2})$/, '$1.$2.$3/$4-$5') : String(v ?? '');
}

// ---------- Validação ----------
export function compilePattern(src) {
  try { return { re: new RegExp(src, 'i') }; } catch (e) { return { error: String(e.message).replace(/^Invalid regular expression: (\/.*\/[a-z]*: )?/, '') }; }
}
export function validateConfig(cfg) {
  const errors = {};
  if (!cfg.filePattern?.trim()) errors.filePattern = 'Informe a expressão do padrão de nome.';
  else { const c = compilePattern(cfg.filePattern); if (c.error) errors.filePattern = `Expressão inválida: ${c.error}. Corrija e tente de novo.`; }
  if (!cfg.allowedFolders?.length) errors.allowedFolders = 'Informe pelo menos uma pasta permitida.';
  const d = cfg.diasSemEnvio;
  if (!Number.isInteger(d) || d < 1 || d > 365) errors.diasSemEnvio = 'Use um número inteiro de 1 a 365 dias.';
  return errors;
}
export function testFileName(pattern, nome) {
  const c = compilePattern(pattern);
  if (c.error || !nome.trim()) return null;
  return c.re.test(nome.trim());
}

// ---------- Lista de clientes treinados (colar da planilha) ----------
// Colunas: empresa ; cnpj ; treinado em (dd/mm/aaaa) ; demanda (Pessoal, Fiscal...). Aceita ; ou TAB.
function parseDate(s) {
  s = String(s ?? '').trim(); if (!s) return '';
  const real = (a, mm, d) => { const t = new Date(Date.UTC(+a, +mm - 1, +d)); return t.getUTCFullYear() === +a && t.getUTCMonth() === +mm - 1 && t.getUTCDate() === +d; };      // 0.45.22: 31/02 não existe
  let m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s); if (m) return real(m[3], m[2], m[1]) ? `${m[3]}-${m[2]}-${m[1]}` : null;
  m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s); return m && real(m[1], m[2], m[3]) ? s : null;
}
export function parseTrained(text) {
  const rows = [], errors = [];
  const lines = String(text ?? '').split(/\r?\n/);
  lines.forEach((raw, i) => {
    if (!raw.trim()) return;
    const c = raw.split(/\t|;/).map(x => x.trim());
    if (i === 0 && /^empresa$/i.test(c[0])) return; // cabeçalho
    const n = i + 1;
    if (!c[0]) return errors.push({ linha: n, msg: 'Falta o nome da empresa.' });
    const d = normalizeCnpj(c[1]);
    if (d.length !== 14) return errors.push({ linha: n, msg: `CNPJ com ${d.length} caracteres. Confira o número e tente de novo.` });
    if (!isValidCnpj(d)) return errors.push({ linha: n, msg: 'CNPJ inválido (dígitos verificadores não conferem).' });
    const data = parseDate(c[2]);
    if (data === null) return errors.push({ linha: n, msg: 'Data fora do formato. Use dd/mm/aaaa.' });
    const demanda = (c[3] || '').split(/[,/]/).map(s => s.trim()).filter(Boolean)
      .map(s => SETORES.find(x => x.toLowerCase() === s.toLowerCase()) || s);
    const fora = demanda.find(s => !SETORES.includes(s));
    if (fora) return errors.push({ linha: n, msg: `Setor "${fora}" desconhecido. Use: ${SETORES.join(', ')}.` });
    rows.push({ empresa: c[0], cnpj: d, treinadoEm: data, demanda });
  });
  return { rows, errors };
}
export function mergeTrained(current, incoming) {
  const map = new Map(current.map(t => [t.cnpj, t]));
  incoming.forEach(t => map.set(t.cnpj, t));
  return [...map.values()].sort((a, b) => a.empresa.localeCompare(b.empresa, 'pt-BR'));
}

// ---------- Persistência ----------
let memory = null;
const ext = () => (typeof chrome !== 'undefined' && chrome.storage?.local) || null;
export async function loadConfig() {
  let saved = null;
  try {
    if (ext()) saved = (await ext().get(KEY))[KEY];
    else if (typeof localStorage !== 'undefined') saved = JSON.parse(localStorage.getItem(KEY) || 'null');
    else saved = memory;
  } catch (e) { console.error('loadConfig', e); }
  if (saved && saved.filePattern === PADRAO_ANTIGO) saved.filePattern = DEFAULT_CONFIG.filePattern;   // troca o exemplo antigo pelo padrão oficial
  if (saved && Array.isArray(saved.allowedFolders) && JSON.stringify(saved.allowedFolders) === JSON.stringify(LISTA_ANTIGA)) saved.allowedFolders = structuredClone(DEFAULT_CONFIG.allowedFolders);
  if (saved && saved.diasSemEnvio === 30) saved.diasSemEnvio = DEFAULT_CONFIG.diasSemEnvio;   // 30 era o padrão antigo; quem quiser outro valor escolhe
  const cfg = { ...structuredClone(DEFAULT_CONFIG), ...(saved || {}) };
  definirGrupos(cfg.grupos);
  return cfg;
}
export async function saveConfig(cfg) {
  const errors = validateConfig(cfg);
  if (Object.keys(errors).length) return { ok: false, errors };
  try {
    if (ext()) await ext().set({ [KEY]: cfg });
    else if (typeof localStorage !== 'undefined') localStorage.setItem(KEY, JSON.stringify(cfg));
    else memory = structuredClone(cfg);
    return { ok: true };
  } catch (e) { return { ok: false, errors: { _geral: `Não foi possível salvar: ${e.message}` } }; }
}
