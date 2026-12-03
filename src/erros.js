// Erros em português claro (0.45.23, Josué 03/12/2026: "mensagens de erro em português").
// Puro (sem chrome.*): recebe um Error ou um texto e devolve o que aconteceu, o que fazer e um código curto para o diagnóstico.
// O texto original nunca some: `detalhe` guarda o que o navegador ou o Onvio disseram (limitado), para o "Copiar diagnóstico".

const REGRAS = [
  // [código, teste, o que aconteceu, o que fazer]
  ['extensao-atualizada', /Extension context invalidated|context invalidated|extensão foi atualizada/i,
    'A extensão foi atualizada e esta página ainda usa a versão antiga.', 'Recarregue a página do Onvio (F5).'],
  ['aba-fechada', /No tab with id|tab was closed|Cannot access .* tab|The tab was closed|Frame with ID .* was removed|Receiving end does not exist|Could not establish connection/i,
    'A aba do Onvio ou do Gestta fechou ou recarregou no meio do trabalho.', 'Abra o Onvio de novo, espere carregar e repita. O que já foi feito antes aparece no registro.'],
  ['sem-sessao', /HTTP 401|sess[aã]o (expirou|perdida)|não está (logad|conectad)/i,
    'O Onvio não reconheceu a sua sessão (ela pode ter expirado).', 'Entre de novo no Onvio (visão do escritório) e repita. A leitura automática volta sozinha.'],
  ['sem-permissao', /HTTP 403|Forbidden|sem permiss/i,
    'O sistema recusou por falta de permissão para esta ação ou leitura.', 'Confira com a gestão se o seu acesso permite isso. Nada foi alterado.'],
  ['nao-achou', /HTTP 404|Not Found/i,
    'O item não existe mais ou o endereço mudou no sistema.', 'Faça uma nova coleta para atualizar a lista e confira o item.'],
  ['mudou', /HTTP (409|412)|Conflict|Precondition/i,
    'O item foi alterado por outra pessoa ou outra tela enquanto a extensão trabalhava.', 'Releia (Coletar do Onvio) e repita só se ainda fizer sentido.'],
  ['pedido-recusado', /HTTP (400|413|415|422)|Bad Request|Unprocessable/i,
    'O sistema não aceitou o pedido (dado em formato que ele não espera).', 'Nada foi alterado. Se se repetir, use "Copiar diagnóstico" e envie ao responsável.'],
  ['muitas-chamadas', /HTTP 429|Too Many Requests|calma/i,
    'O Onvio pediu calma (muitas chamadas em pouco tempo).', 'Espere alguns minutos. A extensão reduz o ritmo sozinha.'],
  ['sistema-instavel', /HTTP (500|502|503|504)|Bad Gateway|Service Unavailable|Gateway Time-?out/i,
    'O sistema está instável ou fora do ar neste momento.', 'Tente de novo em alguns minutos. Se o Onvio abre normalmente no navegador, repita a coleta.'],
  ['sem-rede', /Failed to fetch|NetworkError|Network request failed|falha de rede|ERR_(INTERNET|NETWORK|CONNECTION|NAME)/i,
    'Não houve conexão com o sistema (internet ou VPN).', 'Confira a conexão e repita.'],
  ['tempo-esgotado', /AbortError|timed? ?out|tempo (esgotado|limite)/i,
    'O sistema demorou demais para responder.', 'Tente de novo; se o Onvio estiver lento, espere alguns minutos.'],
  ['armazenamento-cheio', /QUOTA_BYTES|quota|storage.*(full|cheio)|espaço/i,
    'O armazenamento da extensão no navegador encheu.', 'Em Coleta, use "Apagar dados coletados" e colete de novo.'],
  ['leitura-nao-permitida', /leitura não permitida|escrita não permitida|pedido recusado/i,
    'A extensão barrou o pedido por segurança (só faz o que está na lista de ações aprovadas).', 'Nada foi alterado. Se você esperava que funcionasse, avise o responsável com o diagnóstico.'],
];

/** Tira do texto o que não deve viajar num diagnóstico: CNPJ/CPF, GUIDs longos, e-mails e parâmetros de endereço. */
export function limparTexto(t, max = 200) {
  return String(t ?? '')
    .replace(/\b\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}\b/g, '[cnpj]')
    .replace(/\b[0-9A-Z]{2}\.?[0-9A-Z]{3}\.?[0-9A-Z]{3}\/?[0-9A-Z]{4}-?\d{2}\b/g, '[cnpj]')      // CNPJ alfanumérico (0.45.25)
    .replace(/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g, '[cpf]')
    .replace(/\b[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}\b/gi, '[id]')
    .replace(/\b[0-9a-f]{24,32}\b/gi, '[id]')
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[email]')
    .replace(/(\?|&)[^\s&#]+=[^\s&#]*/g, '$1…')
    .replace(/\s+/g, ' ').trim().slice(0, max);
}

/** { codigo, aconteceu, fazer, detalhe } para qualquer erro ou texto de erro. */
export function explicarErro(e) {
  const bruto = typeof e === 'string' ? e : (e && (e.message || e.msg || e.erro)) || String(e ?? '');
  const detalhe = limparTexto(bruto, 240);
  for (const [codigo, re, aconteceu, fazer] of REGRAS) if (re.test(bruto)) return { codigo, aconteceu, fazer, detalhe };
  // texto que já está em português e não é técnico (as mensagens da própria extensão) passa como está
  if (detalhe && /\b(não|nao|tente|abra|aba|para|com|em|de|da|do|um|uma|o|a|os|as|pedido|erro)\b/i.test(detalhe) && !/\b(the|is|was|failed|cannot|unexpected|error:)\b/i.test(detalhe) && !/^(TypeError|ReferenceError|SyntaxError|RangeError|Error:|Uncaught)/i.test(detalhe) && !/\bundefined\b|\bnull\b|is not a function|Cannot read/i.test(detalhe)) {
    return { codigo: 'mensagem', aconteceu: detalhe.replace(/[.\s]+$/, '') + '.', fazer: '', detalhe };
  }
  return { codigo: 'inesperado', aconteceu: 'Aconteceu um erro inesperado na extensão.', fazer: 'Nada foi alterado sem confirmação. Se se repetir, use "Copiar diagnóstico" e envie ao responsável.', detalhe };
}

/** Uma frase para o aviso na tela: "o que aconteceu. O que fazer." */
export function textoErro(e) {
  const x = explicarErro(e);
  return x.fazer ? `${x.aconteceu} ${x.fazer}` : x.aconteceu;
}
