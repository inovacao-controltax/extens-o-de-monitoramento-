// "Ver aqui" (0.45.0; Josué, 02/12/2026: "quero que a movimentação da extensão seja igual ao Control Onvio… que navegam pelo Onvio e Portal do Cliente de forma
// fluida, que nem é percebido, e sem precisar sair da extensão momento nenhum"). O olho de cada linha deixou de levar a página do Onvio para outra tela:
// abre um painel DENTRO da extensão com o que se precisa para decidir (o arquivo, o conteúdo da pasta, a diferença das notificações, o uso da empresa).
// Funções puras: montam as listas a partir do que a extensão já leu (instantâneo); só o arquivo é lido na hora (src/onvio-tab.js, lerDocumento).
import { raizDoCnpj, rotuloCampoNotif } from './rules.js';

/** Arquivos da mesma pasta (mesmo id de pasta; sem id, o mesmo caminho) da empresa, em ordem de nome. */
export function arquivosDaPasta(docs, r, max = 80) {
  const lista = (docs || []).filter(d => d.arquivo && d.cnpj === r.cnpj && (r.pastaId ? String(d.pastaId) === String(r.pastaId) : d.pasta === r.pasta));
  return { total: lista.length, itens: lista.sort((a, b) => String(a.arquivo).localeCompare(String(b.arquivo), 'pt-BR', { numeric: true })).slice(0, max) };
}
/** Conteúdo de uma pasta fora do padrão: os arquivos dela e das subpastas, com o caminho relativo. */
export function conteudoDaPasta(docs, r, max = 80) {
  const base = String(r.pasta || ''), lista = (docs || []).filter(d => d.arquivo && d.cnpj === r.cnpj && (d.pasta === base || String(d.pasta || '').startsWith(base + '/')));
  const itens = lista.map(d => ({ ...d, rel: String(d.pasta).slice(base.length).replace(/^\//, '') })).sort((a, b) => (a.rel + '/' + a.arquivo).localeCompare(b.rel + '/' + b.arquivo, 'pt-BR', { numeric: true }));
  return { total: itens.length, itens: itens.slice(0, max) };
}
/** Últimos arquivos que o CLIENTE enviou (a empresa toda, matriz e filiais), do mais novo para o mais antigo. */
export function ultimosEnviosCliente(docs, cnpj, n = 8) {
  const raiz = raizDoCnpj(cnpj);
  const l = (docs || []).filter(d => d.arquivo && d.origem === 'cliente' && d.data && raizDoCnpj(d.cnpj) === raiz).sort((a, b) => String(b.data).localeCompare(String(a.data)));
  return { total: l.length, itens: l.slice(0, n) };
}
const fmtValor = v => (v === true ? 'Ligado' : v === false ? 'Desligado' : v == null ? '—' : String(v));
/** Opção a opção: o padrão (usuário modelo) contra o que o funcionário tem agora. [{ rotulo, padrao, agora }] */
export function diferencasNotif(r, notif) {
  const mod = notif && notif.modelo, padrao = mod && mod.campos ? mod.campos : {};
  const u = ((notif && notif.itens) || []).find(i => (r.contato && i.contato === r.contato) || i.nome === r.nome);
  return (r.campos || []).map(k => ({ rotulo: rotuloCampoNotif(k), padrao: fmtValor(padrao[k]), agora: fmtValor(u && u.cfg ? u.cfg[k] : undefined) }));
}
/** Como mostrar o arquivo lido: 'pdf', 'imagem' ou 'outro' (só baixar). */
export function tipoDoArquivo(ct, nome) {
  const t = String(ct || '').toLowerCase().split(';')[0].trim(), n = String(nome || '').toLowerCase();
  if (t === 'application/pdf' || /\.pdf$/.test(n)) return 'pdf';
  if (/^image\/(png|jpe?g|gif|webp|bmp)$/.test(t) || /\.(png|jpe?g|gif|webp|bmp)$/.test(n)) return 'imagem';
  return 'outro';
}
/** Do conteúdo em base64 (e do tipo que o Onvio disse) para o tipo que o navegador abre. */
export function tipoMime(ct, nome, tipo) { return tipo === 'pdf' ? 'application/pdf' : tipo === 'imagem' ? (/^image\//i.test(ct || '') ? String(ct).split(';')[0] : 'image/png') : (String(ct || '').split(';')[0] || 'application/octet-stream'); }
