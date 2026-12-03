// Registro dos últimos erros (0.45.23): só o código, o lugar e o texto já limpo (sem CNPJ, CPF, e-mail nem identificadores). Serve ao "Copiar diagnóstico".
import { explicarErro, limparTexto } from './erros.js';

export const CHAVE_ERROS = 'monitor-erros';
export const MAX_ERROS = 40;

/** A linha do registro para um erro. */
export function entradaDeErro(onde, e, agora = Date.now()) {
  const x = explicarErro(e);
  return { em: agora, onde: limparTexto(onde, 40), codigo: x.codigo, detalhe: x.detalhe, n: 1 };
}

/** Junta uma entrada nova à lista: a mesma coisa em seguida só soma no contador; guarda só as últimas MAX_ERROS. */
export function juntarErros(lista, nova, max = MAX_ERROS) {
  const l = Array.isArray(lista) ? lista.slice() : [];
  const ult = l[l.length - 1];
  if (ult && ult.onde === nova.onde && ult.codigo === nova.codigo && ult.detalhe === nova.detalhe) l[l.length - 1] = { ...ult, em: nova.em, n: (ult.n || 1) + 1 };
  else l.push(nova);
  return l.slice(-max);
}

/** Guarda o erro (nunca lança: registrar não pode causar outro erro). */
export async function registrarErro(onde, e) {
  try {
    const st = typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local; if (!st) return;
    const atual = (await st.get(CHAVE_ERROS))[CHAVE_ERROS];
    await st.set({ [CHAVE_ERROS]: juntarErros(atual, entradaDeErro(onde, e)) });
  } catch (x) { /* sem storage: o registro é só para ajudar */ }
}

export async function lerErros() {
  try { return (await chrome.storage.local.get(CHAVE_ERROS))[CHAVE_ERROS] || []; } catch (e) { return []; }
}
export async function limparErros() { try { await chrome.storage.local.remove(CHAVE_ERROS); } catch (e) { /* nada */ } }
