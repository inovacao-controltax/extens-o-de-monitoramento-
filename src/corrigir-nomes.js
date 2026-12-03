// Correção de nomes de arquivo fora do padrão (parte 1: só PROPOR; nada é escrito no Onvio aqui).
// Padrão oficial: "MM-AAAA nome" (a competência antes do nome). De onde vem a competência, do mais certo ao menos (`de`):
//   'nome'  1) está no próprio nome do arquivo (AAAA-MM, MM.AAAA, "Folha 10-2026", "outubro 2026"...);
//   'pasta' 2) está no caminho da pasta (Fiscal/2026/11, Pessoal/11-2026);
//   'mes'   3) o nome só tem o MÊS ("09.zip", "ICMS setembro.pdf"): o ano vem da pasta ou, sem ela, do envio
//              (o último mês com esse número até a data de envio: "09" enviado em 20/10/2026 = 09-2026);
//   'envio' 4) nada no nome nem na pasta: o mês ANTERIOR ao envio ("Recibo .pdf" enviado em 17/09/2026 = 08-2026), marcado para conferir
//              (Josué, 30/11/2026: "essas nomenclaturas na qual não tem competência, quero que ele identifique qual é a competência").
// Duas competências diferentes no nome continuam sem proposta. Nome que é só a competência ("09.zip") ganha o nome da pasta.
const MESES = { janeiro: 1, fevereiro: 2, marco: 3, abril: 4, maio: 5, junho: 6, julho: 7, agosto: 8, setembro: 9, outubro: 10, novembro: 11, dezembro: 12 };
const sa = s => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const mm = n => String(n).padStart(2, '0');
const valida = (m, a) => m >= 1 && m <= 12 && a >= 2000 && a <= 2099;
const SEP = '[-_./ ]';

// 0.45.25: palavra de número de documento antes ("NF 10 2026", "Doc 12 2026", "NF_102045"): o número solto não é competência
const RX_DOC = /(?:^|[^a-z])(?:nf[-a-z]{0,3}|notas?|n[o.]{0,2}|num(?:ero)?|pedido|ped|doc(?:umento)?|protocolo|lote|parcela|contrato)\s*[-:.#_]*\s*$/;
const depoisDeDoc = (t, ini) => RX_DOC.test(sa(t.slice(0, ini)));
/** Todas as competências achadas num texto: [{ m, a, ini, fim }] (sem confundir com datas completas dd-mm-aaaa). */
export function competenciasNoTexto(texto) {
  const t = String(texto ?? ''), out = [];
  const add = (m, a, ini, fim) => { if (valida(m, a)) out.push({ m, a, ini, fim }); };
  let r;
  const aaaaMm = new RegExp(`(?<![\\d])(20\\d{2})${SEP}(0?[1-9]|1[0-2])(?![\\d])(?![-./]\\d)`, 'g');      // 2026-10 (não 2026-10-15; "Folha 2026-10 2 via" vale)
  while ((r = aaaaMm.exec(t))) { if (/\d[ _]\d/.test(r[0]) && depoisDeDoc(t, r.index)) continue; add(+r[2], +r[1], r.index, r.index + r[0].length); }
  const mmAaaa = new RegExp(`(?<![\\d])(?<!\\d[-./])(0?[1-9]|1[0-2])${SEP}(20\\d{2})(?![\\d])`, 'g');           // 10-2026 (não 15-10-2026; "Recibo 3 10-2026" vale: o 3 é outro número)
  while ((r = mmAaaa.exec(t))) { if (/\d[ _]\d/.test(r[0]) && depoisDeDoc(t, r.index)) continue; add(+r[1], +r[2], r.index, r.index + r[0].length); }
  // MMAAAA colado, entre separadores (ex.: recibos da DCTF Web "Recibo_<cnpj>_082026_40_..."): só 6 dígitos exatos, nunca dentro de um número maior
  const colado = /(?<=^|[_\s-])(0[1-9]|1[0-2])(20\d{2})(?=$|[_\s.-])/g;
  while ((r = colado.exec(t))) { if (+r[2] < 2015 || +r[2] > 2040 || depoisDeDoc(t, r.index)) continue; add(+r[1], +r[2], r.index, r.index + r[0].length); }      // MMAAAA colado: ano plausível e fora de número de documento
  const sem = sa(t), porExtenso = new RegExp(`(?<![a-z])(${Object.keys(MESES).join('|')})(?:${SEP}+(?:de${SEP}+)?)(20\\d{2})(?![\\d])`, 'g');
  while ((r = porExtenso.exec(sem))) add(MESES[r[1]], +r[2], r.index, r.index + r[0].length);       // sem acento mantém o tamanho do texto
  return out;
}

/** Competência do caminho da pasta ("Fiscal/2026/11", "Pessoal/11-2026"): { m, a } ou null (null também se for ambíguo). */
export function competenciaDoCaminho(pasta) {
  const partes = String(pasta ?? '').split('/').map(s => s.trim()).filter(Boolean);
  const achadas = [];
  partes.forEach((p, i) => {
    const c = competenciasNoTexto(p); if (c.length) achadas.push(...c.map(({ m, a }) => ({ m, a })));
    const ano = /^(20\d{2})$/.exec(p), mes = /^(0?[1-9]|1[0-2])$/.exec(partes[i + 1] || '');
    if (ano && mes) achadas.push({ m: +mes[1], a: +ano[1] });
  });
  const unicas = [...new Map(achadas.map(c => [`${c.a}-${c.m}`, c])).values()];
  return unicas.length === 1 ? unicas[0] : null;
}

/** Ano único no caminho da pasta ("Fiscal/2026/Apuração") ou null. */
export function anoDoCaminho(pasta) {
  const anos = new Set(String(pasta ?? '').split('/').map(x => /(?<!\d)(20\d{2})(?!\d)/.exec(x)).filter(Boolean).map(r => +r[1]));
  return anos.size === 1 ? [...anos][0] : null;
}

/** Só o mês no nome, sem ano: "09", "ICMS 10", "Folha_setembro". { m, ini, fim } ou null (null se houver outro número ou dois meses). */
export function mesSozinhoNoTexto(texto) {
  const t = String(texto ?? ''), nums = [...t.matchAll(/\d+/g)];
  if (nums.length === 1) {
    const r = nums[0];
    // 0.45.21: número que acompanha "NF", "nota", "nº", "pedido"… é número de documento, não mês ("NF 12.pdf")
    if (depoisDeDoc(t, r.index) || /folha de ponto\s*$/.test(sa(t.slice(0, r.index)))) return null;
    if (r[0].length === 2 && +r[0] >= 1 && +r[0] <= 12) return { m: +r[0], ini: r.index, fim: r.index + 2 };
    return null;
  }
  if (nums.length) return null;
  const sem = sa(t), meses = [...sem.matchAll(new RegExp(`(?<![a-z])(${Object.keys(MESES).join('|')})(?![a-z])`, 'g'))];
  return meses.length === 1 ? { m: MESES[meses[0][1]], ini: meses[0].index, fim: meses[0].index + meses[0][0].length } : null;
}

/** Data de envio "AAAA-MM-DD" → { m, a } ou null. */
const doEnvio = d => { const r = /^(20\d{2})-(\d{2})-\d{2}/.exec(String(d ?? '')); return r ? { m: +r[2], a: +r[1] } : null; };
/** Nome da pasta onde o arquivo está, para o arquivo que só tinha a competência no nome. */
const nomeDaPasta = pasta => String(pasta ?? '').split('/').map(x => x.trim()).filter(Boolean).filter(x => !/^\d+$/.test(x) && !competenciasNoTexto(x).length).pop() || '';

/**
 * Proposta de novo nome para UM arquivo. { ok:true, novo, de: 'nome'|'pasta'|'mes'|'envio' } ou { ok:false, motivo }:
 * 'ja-no-padrao' | 'sem-competencia' | 'competencia-ambigua' | 'sem-nome'. `enviado` = data de envio "AAAA-MM-DD" (opcional).
 */
export function proporNome(arquivo, pasta, padrao, enviado = '') {
  const nome = String(arquivo ?? '').trim();
  if (padrao && padrao.test(nome)) return { ok: false, motivo: 'ja-no-padrao' };
  const dot = nome.lastIndexOf('.'), ext = dot > 0 && nome.length - dot <= 6 ? nome.slice(dot) : '', base = ext ? nome.slice(0, dot) : nome;
  const noNome = competenciasNoTexto(base), unicas = [...new Map(noNome.map(c => [`${c.a}-${c.m}`, c])).values()];
  let comp = null, de = '', resto = base;
  if (unicas.length > 1) return { ok: false, motivo: 'competencia-ambigua' };
  if (unicas.length === 1) {
    comp = unicas[0]; de = 'nome';
    // tira só o trecho da competência (todas as ocorrências iguais), com os separadores que sobram nas pontas
    resto = noNome.sort((x, y) => y.ini - x.ini).reduce((s, c) => s.slice(0, c.ini) + ' ' + s.slice(c.fim), base);
  } else if ((comp = competenciaDoCaminho(pasta))) de = 'pasta';
  else {
    const env = doEnvio(enviado), mes = mesSozinhoNoTexto(base), ano = anoDoCaminho(pasta);
    if (mes && (ano || env)) {
      comp = { m: mes.m, a: ano || (mes.m <= env.m ? env.a : env.a - 1) }; de = 'mes';
      resto = base.slice(0, mes.ini) + ' ' + base.slice(mes.fim);
    } else if (env && !mes) {
      comp = env.m === 1 ? { m: 12, a: env.a - 1 } : { m: env.m - 1, a: env.a }; de = 'envio';
      if (ano && ano !== comp.a) return { ok: false, motivo: 'sem-competencia' };      // a pasta diz outro ano: não dá para saber
    } else return { ok: false, motivo: 'sem-competencia' };
  }
  const limpa = x => x.replace(/[_-]\s+[_-]/g, '_').replace(/\s+/g, ' ').replace(/^[\s\-_.–—:,]+|[\s\-_.–—:,]+$/g, '').trim();
  resto = limpa(resto) || limpa(nomeDaPasta(pasta));
  if (!resto) return { ok: false, motivo: 'sem-nome' };
  const novo = `${mm(comp.m)}-${comp.a} ${resto}${ext}`;
  if (padrao && !padrao.test(novo)) return { ok: false, motivo: 'sem-competencia' };       // a proposta tem de passar no padrão, senão não vale
  if (novo === nome) return { ok: false, motivo: 'ja-no-padrao' };
  return { ok: true, novo, de };
}

/** De onde veio a competência, em palavras (lista, confirmação e propostas). */
export const ORIGEM_COMPETENCIA = { nome: 'competência do nome', pasta: 'competência da pasta', mes: 'mês do nome, ano do envio', envio: 'mês anterior ao envio · confira' };

export const MOTIVOS_SEM_PROPOSTA = {
  'sem-competencia': 'Sem competência no nome, na pasta nem data de envio',
  'competencia-ambigua': 'Mais de uma competência no nome',
  'sem-nome': 'Só a competência, sem nome',
  'duplicado': 'Já existe um arquivo com o nome novo na pasta',
  'sem-id': 'Sem identificador do arquivo (leia de novo)',
};

/**
 * Plano de correção das linhas de "Nomenclatura": [{ ...linha, novo, de }] prontas e [{ ...linha, motivo }] que precisam de escolha.
 * `existentes` (todos os arquivos lidos) serve para nunca propor um nome que já existe na mesma pasta da mesma empresa.
 */
export function planoDeCorrecao(linhas, padrao, existentes = []) {
  const usados = new Set(existentes.map(d => `${d.cnpj}|${d.pasta}|${String(d.arquivo).toLowerCase()}`));
  const prontas = [], pendentes = [];
  for (const l of linhas) {
    const p = proporNome(l.arquivo, l.pasta, padrao, l.data);
    if (!p.ok) { pendentes.push({ ...l, motivo: p.motivo }); continue; }
    const k = `${l.cnpj}|${l.pasta}|${p.novo.toLowerCase()}`;
    if (usados.has(k)) { pendentes.push({ ...l, motivo: 'duplicado' }); continue; }
    if (!l.docId) { pendentes.push({ ...l, motivo: 'sem-id', novo: p.novo }); continue; }
    usados.add(k); prontas.push({ ...l, novo: p.novo, de: p.de });
  }
  return { prontas, pendentes };
}
