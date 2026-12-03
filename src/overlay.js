// Camada por cima do Onvio: uma bolinha na página e, ao clicar, o hub em tela cheia (iframe da extensão).
// Regras (as mesmas do Control Onvio): nunca abre sozinha (só com clique de verdade, atalho ou ícone), não lê a página,
// não usa rede, não roda na visão do cliente. Fechar só esconde: uma coleta em andamento continua por trás.
// Única exceção de leitura: no "Ver no portal" a camada procura na tela só o nome do item pedido, para desenhar o contorno por cima
// (nada é guardado nem enviado, e a página do Onvio não é alterada).
(() => {
  if (window.top !== window || window.__controlMonCamada) return;
  const NO_GESTTA = location.hostname === 'app.gestta.com.br';
  if (!NO_GESTTA && /^\/clientcenter(\/|$)/i.test(location.pathname)) return;
  window.__controlMonCamada = true;

  const ORIGEM = new URL(chrome.runtime.getURL('')).origin;
  try { const velho = document.getElementById('controlmon-camada'); if (velho) velho.remove(); } catch (e) { /* sem DOM */ }      // 0.45.20: camada de um script órfão (extensão atualizada) não fica empilhada
  const host = document.createElement('div');
  host.id = 'controlmon-camada';
  host.style.cssText = 'all:initial;position:fixed;z-index:2147483647;inset:0;pointer-events:none;';
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `<style>
    *{box-sizing:border-box}
    /* 0.37.3 (Josué, 27/11/2026: "o control onvio não é uma bolinha, é um retângulo com pontas arredondadas que parece sair da tela"): a aba do
       Control Onvio, presa na borda direita (parada, só a marca à vista; com o mouse, desliza para fora e diz o estado; a faixa da esquerda segue a
       situação), com as cores trocadas ("branco com o fundo preto"): aba branca e a marca no círculo preto. Arrasta só para cima e para baixo. */
    #b{--faixa:#6BAAC9;pointer-events:auto;position:fixed;right:0;bottom:24px;height:48px;display:flex;align-items:center;gap:10px;padding:0 16px 0 8px;border:0;border-radius:14px 0 0 14px;background:#fff;color:#101820;cursor:pointer;text-align:left;font:inherit;touch-action:none;box-shadow:-3px 4px 14px rgba(16,24,32,.28),inset 0 0 0 1px rgba(16,24,32,.12);transform:translateX(calc(100% - 52px));transition:transform .22s ease,box-shadow .15s ease}
    #b::before{content:"";position:absolute;left:0;top:10px;bottom:10px;width:3px;border-radius:0 3px 3px 0;background:var(--faixa)}
    #b:hover,#b:focus-visible,#b.mostra,#b.arr{transform:translateX(0);box-shadow:-6px 8px 22px rgba(16,24,32,.34),inset 0 0 0 1px rgba(16,24,32,.12)}
    #b.lendo{--faixa:#B5530C} #b.novas{--faixa:#C2000C}
    #b .mk{position:relative;flex:none;width:34px;height:34px;border-radius:50%;background:#0E151B;display:grid;place-items:center;pointer-events:none}
    #b img{width:17px;height:21px;display:block}
    #b .tx{display:flex;flex-direction:column;gap:1px;line-height:1.2;white-space:nowrap;pointer-events:none}
    #b .tx b{font:600 13px system-ui,-apple-system,"Segoe UI",sans-serif;color:#101820}
    #b .tx small{font:500 11.5px system-ui,-apple-system,"Segoe UI",sans-serif;color:#47545F}
    #n{position:absolute;top:-7px;left:-6px;min-width:18px;height:18px;padding:0 4px;border-radius:9px;background:#C2000C;color:#fff;font:700 11.5px/18px system-ui,sans-serif;text-align:center;box-shadow:0 0 0 2px #fff}
    #n[hidden]{display:none}
    #b:focus-visible{outline:2px solid #6BAAC9;outline-offset:2px} #b.arr{cursor:grabbing}
    @media (prefers-reduced-motion:reduce){#b{transition:none}}
    #v{pointer-events:auto;position:fixed;inset:0;background:#0B1015}
    #v[hidden],#b[hidden]{display:none}
    iframe{width:100%;height:100%;border:0;display:block;background:#fff}
    #av{position:absolute;top:0;left:0;right:0;z-index:2;display:flex;gap:12px;align-items:center;justify-content:center;flex-wrap:wrap;padding:14px 16px;background:#7A1F12;color:#fff;font:600 14px/1.4 system-ui,sans-serif;box-shadow:0 4px 16px rgba(0,0,0,.35)}
    #vp{pointer-events:auto;position:fixed;right:16px;bottom:16px;width:min(340px,calc(100vw - 32px));max-height:calc(100vh - 32px);overflow:auto;background:#fff;color:#101820;border:1px solid #C9D3DC;border-top:3px solid #3C659B;border-radius:8px;box-shadow:0 8px 24px rgba(16,24,32,.24),0 2px 6px rgba(16,24,32,.14);font:13px/1.4 system-ui,-apple-system,"Segoe UI",sans-serif;padding:10px 12px 12px}
    #vp[hidden],#hl[hidden],#cv[hidden]{display:none}
    /* aviso de "carregando" no topo da extensão enquanto ela prepara a tela do Onvio por baixo (Josué, 30/11/2026: "a extensão fica aberta enquanto
       mexe no Onvio, e aparece alguma coisa mostrando que está carregando"); o quadro do canto só aparece quando ele some */
    /* colado nos setores, à esquerda deles (Josué, 30/11/2026: "ainda está tampando, chegue ele mais pra perto dos setores"): os setores ficam a ~1070 px do lado direito da tela, então o aviso termina 1080 px da direita, longe do título e do subtítulo; */
    #cv{pointer-events:auto;position:fixed;top:19px;right:1080px;width:30px;height:30px;display:grid;place-items:center;cursor:pointer;background:#101820;border:1px solid #3C659B;border-radius:50%;box-shadow:0 4px 14px rgba(16,24,32,.3)}
    /* tema claro (o do painel, guardado em monitor-tema; sem ele, o do sistema); as regras ficam DEPOIS das de #cv e valem mais (atributo) */
    #cv{display:none!important}
    #v:not([hidden]) ~ #vp,#v:not([hidden]) ~ #hl{display:none!important}
    #cv[data-t="light"]{background:#fff;color:#101820;border-color:#C9D3DC;box-shadow:0 4px 14px rgba(16,24,32,.18)}
    #cv[data-t="light"] .cvs{border-color:rgba(60,101,155,.25);border-top-color:#3C659B}
    #cv:focus-visible{outline:3px solid #8CC6EC;outline-offset:2px}
    #cv .cvs{flex:none;width:16px;height:16px;border-radius:50%;border:2px solid rgba(140,198,236,.3);border-top-color:#8CC6EC;animation:cvg .9s linear infinite}
    @keyframes cvg{to{transform:rotate(360deg)}}
    @media (prefers-reduced-motion:reduce){#cv .cvs{animation:none;border-color:#8CC6EC}}
    #cv:not([hidden]) ~ #vp,#cv:not([hidden]) ~ #hl,#cv:not([hidden]) ~ .mk2{display:none}      /* os contornos do Onvio de baixo só aparecem quando a extensão sai */
    #vp.cima{bottom:auto;top:16px}
    #vp .top{display:flex;align-items:center;gap:8px}
    #vp .eti{display:inline-flex;align-items:center;gap:5px;color:#3C659B;font-weight:700;font-size:11.5px;letter-spacing:.04em;text-transform:uppercase;white-space:nowrap}
    #vp .eti svg{width:14px;height:14px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
    #vp .tit{font-weight:700;font-size:13.5px;margin:4px 0 6px}
    #vp dl{display:grid;grid-template-columns:auto minmax(0,1fr);gap:1px 10px;margin:0 0 6px;font-size:12.5px}
    #vp dt{color:#47545F} #vp dd{margin:0;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    #vp .mud{margin:0 0 6px;padding:5px 8px;background:#DCE8F1;border-radius:4px;font-size:12.5px;font-weight:600;overflow-wrap:anywhere}
    #vp .st{margin:0 0 8px;color:#47545F;font-size:12px;display:flex;gap:6px;align-items:baseline}
    #vp .st i{flex:none;width:7px;height:7px;border-radius:50%;background:#B5530C;display:inline-block;transform:translateY(-1px)} #vp .st.ok i{background:#2E7D4F} #vp .st.no i{background:#7A8791}
    #vp .bts{display:flex;gap:6px;flex-wrap:wrap}
    #vp button{font:600 12.5px system-ui,sans-serif;height:30px;padding:0 10px;border-radius:4px;cursor:pointer;border:1px solid #C9D3DC;background:#fff;color:#101820}
    #vp button.p{background:#3C659B;border-color:#3C659B;color:#fff} #vp button.p:hover{background:#335789} #vp button:not(.p):hover{background:#F5F8FA}
    #vp button.f{margin-left:auto;height:24px;padding:0 6px;border-color:transparent;color:#47545F;font-size:12px}
    #vp button:focus-visible{outline:3px solid #8CC6EC;outline-offset:2px}
    .mk2{position:fixed;pointer-events:none;border:2px solid #B5530C;border-radius:6px;box-shadow:0 0 0 3px rgba(181,83,12,.18)}
    .mk2[hidden]{display:none}
    #hl{position:fixed;pointer-events:none;border:3px solid #3C659B;border-radius:6px;box-shadow:0 0 0 4px rgba(60,101,155,.28);animation:pul 1.4s ease-in-out infinite}
    @keyframes pul{50%{box-shadow:0 0 0 9px rgba(60,101,155,.12)}}
    @media (prefers-reduced-motion:reduce){#hl{animation:none}}
    #av[hidden]{display:none} #av button{font:700 13px system-ui,sans-serif;padding:8px 14px;border-radius:4px;border:1px solid #fff;background:#fff;color:#7A1F12;cursor:pointer} #av button.s{background:transparent;color:#fff}
  </style>
  <button id="b" type="button" aria-label="Abrir o Hub de Monitoramento" title="Hub de Monitoramento (Alt+Shift+M)"><span class="mk"><img alt="" src="${chrome.runtime.getURL('hub/logo.svg')}"><span id="n" hidden></span></span><span class="tx"><b>Monitoramento</b><small id="bs">Portal do Cliente</small></span></button>
  <div id="v" hidden role="dialog" aria-modal="true" aria-label="Hub de Monitoramento do Portal"><div id="av" hidden role="alert"><span id="avt"></span><button type="button" id="avr">Recarregar a página</button><button type="button" id="avf" class="s">Fechar</button></div></div>
  <div id="cv" hidden role="status" aria-live="polite" tabindex="0"><div class="cvs" aria-hidden="true"></div></div>
  <div id="hl" hidden></div><section id="vp" hidden aria-label="Vendo no portal"></section>`;
  document.documentElement.appendChild(host);
  const b = root.getElementById('b'), v = root.getElementById('v'), nBadge = root.getElementById('n'), av = root.getElementById('av'), vp = root.getElementById('vp'), hl = root.getElementById('hl'), cv = root.getElementById('cv');
  let frame = null, ultimoBatimento = 0, abertoEm = 0, vigia = null;
  // Depois de a extensão ser atualizada ou recarregada com esta página aberta, este script fica "órfão": o endereço do painel deixa de existir
  // e o Chrome mostra "Este arquivo pode ter sido movido, editado ou excluído". Em vez disso, avisa e oferece recarregar a página.
  const vivo = () => { try { return !!(chrome.runtime && chrome.runtime.id); } catch (e) { return false; } };
  // "Ver no portal" das notificações: o Onvio não informa o endereço da tela de notificações dos usuários do escritório. A extensão aprende
  // pelo pedido que SÓ essa tela faz ao abrir um funcionário: a configuração do BOX-e dele (boxe/v1/contact-notifications/{contato}; a extensão
  // nunca faz esse pedido). Vê só o ENDEREÇO dos recursos que a própria página carregou (Resource Timing), nunca o conteúdo nem a resposta.
  // Guarda o endereço da tela sem identificadores e, se o endereço tiver o contato aberto, um modelo que abre direto a tela de cada funcionário.
  // (0.37.4: antes aprendia por "notifica" no endereço, que podia pegar outra tela do Onvio; a chave antiga é deixada de lado.)
  const semIds = h => h.replace(/\/[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}(?=[/?#]|$)/gi, '').replace(/\/[0-9a-f]{24,32}(?=[/?#]|$)/gi, '');
  const RX_BOXE = /\/api\/boxe\/v1\/contact-notifications\/([0-9a-z-]{6,64})(?=[/?#]|$)/i;
  let ultimoBoxe = '';
  function aprenderNotif(recurso) {
    const m = RX_BOXE.exec(recurso || ''); if (!m || !vivo() || NO_GESTTA) return;
    const contato = m[1].toLowerCase(), href = location.href, chave = contato + '|' + href;
    if (chave === ultimoBoxe) return; ultimoBoxe = chave;
    const pos = href.toLowerCase().indexOf(contato);
    const pessoa = pos >= 0 ? href.slice(0, pos) + '{contato}' + href.slice(pos + contato.length) : '';
    try { chrome.storage.local.set({ 'monitor-url-notif2': { url: semIds(href), pessoa, em: Date.now() } }); } catch (e) { /* extensão atualizada: a página antiga não grava */ }
  }
  try { new PerformanceObserver(l => { for (const e of l.getEntries()) aprenderNotif(e.name); }).observe({ type: 'resource', buffered: true }); } catch (e) { /* navegador sem Resource Timing */ }
  function avisarOrfao() {
    root.getElementById('avt').textContent = 'A extensão foi atualizada e esta página ainda usa a versão antiga. Recarregue a página para abrir o painel.';
    av.hidden = false; v.hidden = false; b.hidden = true;
    root.getElementById('avr').onclick = () => location.reload();
    root.getElementById('avf').onclick = () => { av.hidden = true; v.hidden = true; b.hidden = false; };
  }

  const aberto = () => !v.hidden;
  // volta = { k, id, corrigir }: quem veio do "Ver no portal" volta para a mesma linha (e, se pediu, a correção dela abre com a confirmação de sempre)
  // 0.45.14 (Josué 02/12/2026: "ainda não ta fazendo o que pedi"): quem conferiu o item no Onvio e volta à extensão pela bolinha, pelo ícone ou por Alt+Shift+O
  // (e não pelo botão Voltar da barra) também cai na mesma tela e no mesmo arquivo, com a confirmação do renomear aberta. Vale por 20 min e uma vez.
  let ultimoVer = null;
  // 0.45.16: o quadro novo (criado depois de o Onvio recarregar) já nasce sabendo a linha do arquivo, sem depender de uma mensagem que pode chegar antes de ele estar pronto
  const paramsVolta = () => (ver ? ver.paramsDaVolta(ultimoVer) : '');      // a regra mora em src/ver-portal.js (testada)
  const pastaDe = a => { const l = (a.linhas || []).find(x => x[0] === 'Pasta'); return l ? l[1] : ''; };
  const voltaDe = (a, corrigir) => (ver ? ver.voltaDoAlvo(a, corrigir) : { k: a.k, id: a.id, corrigir });
  function abrir(volta) {
    if (!vivo()) return avisarOrfao();
    if (!volta && ultimoVer && Date.now() - ultimoVer.em < 20 * 60e3 && ultimoVer.id) volta = { k: ultimoVer.k, id: ultimoVer.id, corrigir: !!ultimoVer.rascunho, arq: ultimoVer.arq || '', pasta: ultimoVer.pasta || '' };
    ultimoVer = null;
    esconderBarra();
    if (!frame) {
      frame = document.createElement('iframe');
      frame.title = 'Hub de Monitoramento do Portal';
      frame.allow = 'clipboard-write';      // "Copiar relatório" e "Copiar texto" funcionarem dentro do quadro
      const q = volta ? `&volta=${encodeURIComponent(volta.k)}&linha=${encodeURIComponent(volta.id || '')}${volta.corrigir ? '&corrigir=1' : ''}${volta.arq ? '&arq=' + encodeURIComponent(volta.arq) : ''}${volta.pasta ? '&pasta=' + encodeURIComponent(volta.pasta) : ''}` : '';
      frame.src = chrome.runtime.getURL('hub/hub.html?camada=1' + q);
      v.appendChild(frame);
    } else if (volta) { try { frame.contentWindow.postMessage({ tipo: 'controlmon-voltar', k: volta.k, id: volta.id || '', corrigir: !!volta.corrigir, arq: volta.arq || '', pasta: volta.pasta || '' }, ORIGEM); } catch (e) { /* quadro recarregando */ } }
    v.hidden = false; b.hidden = true; abertoEm = Date.now(); ultimoBatimento = abertoEm;
    if (!vigia) vigia = setInterval(() => {      // o painel avisa que está vivo a cada 3 s; sem aviso (ou sem extensão) por muito tempo, mostra a saída
      if (v.hidden || !av.hidden) return;
      if (!vivo() || (Date.now() - abertoEm > 7000 && Date.now() - ultimoBatimento > 9000)) { root.getElementById('avt').textContent = vivo() ? 'O painel não respondeu. Se a extensão foi atualizada, recarregue a página.' : 'A extensão foi atualizada e esta página ainda usa a versão antiga. Recarregue a página para abrir o painel.'; av.hidden = false; root.getElementById('avr').onclick = () => location.reload(); root.getElementById('avf').onclick = () => { av.hidden = true; fechar(); }; }
    }, 2000);
    setTimeout(() => { try { frame.focus(); } catch (e) { /* sem foco */ } }, 50);
  }
  // 0.45.20: fechar durante a cobertura (Esc ou olho) solta a cobertura também; antes ficava sem nenhuma tela visível até o limite de 75 s
  function fechar() { v.hidden = true; if (!cv.hidden) { clearTimeout(tCobertura); cv.hidden = true; cobrindoCamada = false; tirarCortina(); } b.hidden = !vp.hidden; }
  const alternar = () => (aberto() ? fechar() : abrir());

  // Clique de verdade (nunca um clique forjado pela página) abre; arrastar só muda a altura (a aba fica sempre na borda direita).
  let arr = null;
  const altura = v => Math.max(4, Math.min(innerHeight - 52, v));
  b.addEventListener('pointerdown', e => { if (!e.isTrusted) return; arr = { x: e.clientX, y: e.clientY, bt: innerHeight - b.getBoundingClientRect().bottom, mov: false }; b.setPointerCapture(e.pointerId); });
  b.addEventListener('pointermove', e => {
    if (!arr) return;
    const dy = e.clientY - arr.y;
    if (!arr.mov && Math.hypot(e.clientX - arr.x, dy) < 5) return;
    arr.mov = true; b.classList.add('arr');
    b.style.bottom = altura(arr.bt - dy) + 'px';
  });
  b.addEventListener('pointerup', e => {
    const tinha = !!arr, moveu = arr && arr.mov; b.classList.remove('arr'); arr = null;
    if (!tinha) return;      // 0.45.20: soltar o mouse aqui sem ter apertado aqui (arrastar texto) não abre a extensão
    if (moveu) { try { chrome.storage.local.set({ posBolinhaMonitor: { bottom: b.style.bottom } }); } catch (x) { /* sem storage */ } return; }
    if (e.isTrusted) abrir();
  });
  b.addEventListener('pointercancel', () => { b.classList.remove('arr'); arr = null; });
  b.addEventListener('keydown', e => { if (e.isTrusted && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); abrir(); } });
  try { chrome.storage.local.get('posBolinhaMonitor').then(r => { const p = r && r.posBolinhaMonitor, y = p && parseFloat(p.bottom); if (y >= 0) b.style.bottom = altura(y) + 'px'; }); } catch (e) { /* sem storage */ }

  window.addEventListener('keydown', e => { if (aberto() && e.key === 'Escape') fechar(); }, true);
  // O hub (dentro do quadro) pede para fechar. Só vale da janela do nosso quadro e da origem da extensão.
  window.addEventListener('message', e => {
    if (!(frame && e.source === frame.contentWindow && e.origin === ORIGEM && e.data)) return;
    if (e.data.tipo === 'controlmon-fechar') fechar();
    if (e.data.tipo === 'controlmon-cabecalho') { const fim = +e.data.fim, seg = +e.data.seg; if (isFinite(fim) && isFinite(seg) && fim >= 0 && seg > fim) { cabecalho = { fim, seg }; posicionarAviso(); } if (temCortina()) tirarCortina(); }
    if (e.data.tipo === 'controlmon-ver' && !NO_GESTTA) verNoPortal(e.data.alvo);
    if (e.data.tipo === 'controlmon-vivo') { ultimoBatimento = Date.now(); if (!av.hidden && vivo()) av.hidden = true; }
  });
  chrome.runtime.onMessage.addListener(m => { if (m && m.tipo === 'controlmon-alternar') alternar(); if (m && m.tipo === 'controlmon-ver' && !NO_GESTTA) verNoPortal(m.alvo); });

  // ---- "Ver no portal" (0.37.0) ----
  // A camada sai da frente, o Onvio daqui vai até o item (pelo endereço que o próprio Onvio dá) e esta barra diz o que vai mudar.
  // "Voltar e corrigir" volta à mesma linha e abre a correção dela, que continua pedindo a confirmação de sempre: daqui nada é escrito.
  // Procura/posicionamento na tela do Onvio sem travar a página (0.45.4, Josué 02/12/2026: "nenhuma travada"): cada rodada mede o próprio custo e a próxima só
  // vem depois de 6x esse tempo (uma tela pesada do Onvio é varrida devagar, uma leve continua a 4x por segundo); com a aba escondida, nem roda.
  const leve = (fn, ms, k = 6) => { let prox = 0; return setInterval(() => { if (document.hidden) return; const t0 = performance.now(); if (t0 < prox) return; try { fn(); } finally { const t1 = performance.now(); prox = t1 + (t1 - t0) * k; } }, ms); };
  let ver = null, barra = null, laco = null;      // barra = { alvo, el, t0, rolou }
  const escH = x => String(x ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const OLHO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  function esconderBarra(guardado = true) {
    if (laco) { clearInterval(laco); laco = null; }
    barra = null; vp.hidden = true; hl.hidden = true; vp.innerHTML = ''; limparMarcas(); liberarCobertura();
    if (v.hidden) b.hidden = false;
    if (guardado && ver) { try { chrome.storage.local.remove(ver.CHAVE_VER); } catch (e) { /* extensão atualizada */ } }
  }
  // Achado o item (ou desistindo de procurar), o pedido guardado para depois da recarga acaba: outras páginas não mostram o quadro de novo.
  function consumirPedido() { if (!ver || !barra || barra.consumido) return; barra.consumido = true; try { chrome.storage.local.remove(ver.CHAVE_VER); } catch (e) { /* extensão atualizada */ } }
  // Tela de espera por cima do Onvio (Josué, 30/11/2026: "a extensão só vai sair quando o Onvio de baixo estiver com a tela nas configurações,
  // mas sem ter enviado"): enquanto a camada prepara o rascunho (recarrega, vai ao item, abre o renomear ou a tela do analista, já no padrão),
  // esta tela cobre o Onvio e mostra o passo; sai quando está pronto, quando algo falha (aí o quadro diz o quê), em 75 s ou pelo botão.
  let tCobertura = null, cobrindoCamada = false, origemCamada = '';
  // o aviso de carregando no vão entre o título do painel e os setores, perto dos setores (o painel diz onde um termina e o outro começa); sem folga
  // suficiente ou sem a medida, fica no lugar do CSS (ao lado dos setores, ou embaixo do cabeçalho em tela estreita)
  // o passo atual vai na dica do anel (e no texto para leitor de tela); clicar no anel mostra o Onvio na hora
  const passoAviso = t => { const x = (t ? t + ' ' : '') + '(clique para ver o Onvio)'; cv.title = x; cv.setAttribute('aria-label', 'Preparando a tela no Onvio: ' + x); };
  let cabecalho = null;
  function posicionarAviso() {
    if (!cabecalho) return;
    // o anel fica no vão entre o título e os setores, perto dos setores (14 px de folga), nunca antes do fim do título
    const folga = 14, w = 30;
    cv.style.top = '19px'; cv.style.right = 'auto';
    cv.style.left = Math.round(Math.max(cabecalho.fim + 8, cabecalho.seg - folga - w)) + 'px';
  }


  const aplicarTema = t => { cv.dataset.t = t === 'light' || t === 'dark' ? t : (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'); };
  aplicarTema(null);
  try {
    chrome.storage.local.get('monitor-tema').then(r => aplicarTema(r && r['monitor-tema'])).catch(() => {});
    chrome.storage.onChanged.addListener((ch, area) => { if (area === 'local' && ch['monitor-tema']) aplicarTema(ch['monitor-tema'].newValue); });
  } catch (e) { /* sem storage */ }
  // a camada (o painel) fica aberta por cima durante a preparação; reabre sozinha se a página recarregar (sem apagar a barra)
  // Sem tela branca (0.43.1, Josué 30/11/2026): depois da recarga, a cortina (src/cortina.js) cobre a página desde o começo; o painel nasce
  // invisível e só aparece já desenhado (o hub manda o cabeçalho ao desenhar), e aí a cortina sai suavemente. Sem resposta em 8 s, mostra assim mesmo.
  const temCortina = () => !!document.getElementById('controlmon-cortina');
  let tCortina = null;
  function tirarCortina() {
    clearTimeout(tCortina);
    if (frame) frame.style.opacity = ''; cv.style.visibility = '';
    document.dispatchEvent(new CustomEvent('controlmon-cortina-sai'));
  }
  function garantirCamada() {
    if (!vivo()) return;
    const cortina = temCortina();
    if (!frame) { frame = document.createElement('iframe'); frame.title = 'Hub de Monitoramento do Portal'; frame.allow = 'clipboard-write'; if (cortina) frame.style.opacity = '0'; frame.src = chrome.runtime.getURL('hub/hub.html?camada=1' + (origemCamada ? '&origem=' + encodeURIComponent(origemCamada) : '') + paramsVolta()); v.appendChild(frame); }
    if (cortina) { cv.style.visibility = 'hidden'; clearTimeout(tCortina); tCortina = setTimeout(tirarCortina, 8000); }
    v.hidden = false; b.hidden = true; abertoEm = Date.now(); ultimoBatimento = abertoEm;
  }
  function mostrarCobertura(texto, camada = false) {
    cv.hidden = false; passoAviso(texto); posicionarAviso();
    if (camada) { cobrindoCamada = true; garantirCamada(); } else b.hidden = true;
    clearTimeout(tCobertura); tCobertura = setTimeout(liberarCobertura, 75000);
  }
  function liberarCobertura() {
    clearTimeout(tCobertura); tirarCortina();
    if (cv.hidden) return;
    cv.hidden = true;
    if (cobrindoCamada) { cobrindoCamada = false; fechar(); }          // pronto: a extensão sai e o Onvio de baixo aparece
    else if (v.hidden && vp.hidden) b.hidden = false;
  }
  cv.addEventListener('click', e => { if (e.isTrusted) liberarCobertura(); });
  cv.addEventListener('keydown', e => { if (e.isTrusted && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); liberarCobertura(); } });
  function estadoBusca(cls, texto) {
    if (cls === 'no' || (cls === 'ok' && !(barra && barra.preparando))) liberarCobertura();
    else if (!cv.hidden) passoAviso(texto);
    if (cls === 'ok' || cls === 'no') consumirPedido();
    if (cls === 'no') setTimeout(() => mostrarDiagnostico(), 0);      // não achou: oferece copiar o que viu
    const st = vp.querySelector('.st'); if (!st) return;
    if (st.dataset.cls === cls && st.dataset.t === texto) return;
    st.dataset.cls = cls; st.dataset.t = texto; st.className = 'st ' + cls; st.innerHTML = `<i></i><span>${escH(texto)}</span>`;
  }
  // A tela do Onvio vista por inteiro: a página, as "sombras" dos componentes (o Portal do Cliente monta partes da tela assim, e a busca
  // comum não entra nelas) e os quadros do próprio onvio.com.br. Só para achar texto e desenhar por cima; nada é guardado.
  const sombraDe = el => { try { return el.shadowRoot || (chrome.dom && chrome.dom.openOrClosedShadowRoot ? chrome.dom.openOrClosedShadowRoot(el) : null); } catch (e) { return null; } };
  let vistos = { sombras: 0, quadros: 0 };
  function* elementos(raiz = document.body, prof = 0) {
    if (!raiz) return;
    if (prof === 0) vistos = { sombras: 0, quadros: 0 };
    const w = document.createTreeWalker(raiz, NodeFilter.SHOW_ELEMENT, { acceptNode: x => (x === host ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      yield n;
      const sr = prof < 10 && sombraDe(n); if (sr) { vistos.sombras++; yield* elementos(sr, prof + 1); }
      if (n.tagName === 'IFRAME' && prof < 4) { let d = null; try { d = n.contentDocument; } catch (e) { /* quadro de outro site: nunca */ } if (d && d.body) {   /* só abre o quadro que o navegador deixa ler: o do mesmo site */ vistos.quadros++; yield* elementos(d.body, prof + 1); } }
    }
  }
  function* textos(limite = 60000) {
    let i = 0;
    for (const el of elementos()) {
      if (el.tagName === 'SCRIPT' || el.tagName === 'STYLE') continue;
      for (const c of el.childNodes) if (c.nodeType === 3) { if (++i > limite) return; yield c; }
    }
  }
  // posição na tela de cima (soma o deslocamento dos quadros)
  function retangulo(el) {
    const r = el.getBoundingClientRect(); let x = r.left, y = r.top;
    try { let w = el.ownerDocument.defaultView; while (w && w !== window && w.frameElement) { const f = w.frameElement.getBoundingClientRect(); x += f.left + w.frameElement.clientLeft; y += f.top + w.frameElement.clientTop; w = w.parent; } } catch (e) { /* quadro de outro site */ }
    return { left: x, top: y, width: r.width, height: r.height, right: x + r.width, bottom: y + r.height };
  }
  const visivelEl = el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const textoProfundo = (max = 8000) => { let t = ''; for (const n of textos()) { t += ' ' + n.nodeValue; if (t.length > max) break; } return t; };
  // O nome do item no texto da tela (o que estiver visível; o igual ganha do parecido). Devolve a linha da lista, se for uma linha curta.
  function acharNaTela(nome, pessoa = false, minimo = 1) {
    if (!ver || !document.body) return null;
    let melhor = null, nota = 0;
    for (const n of textos()) {
      const t = n.nodeValue; if (!t || t.length < 2 || t.length > 400) continue;
      // pessoa: o texto igual ou as mesmas partes do nome (2); com partes a mais, só parecido (1). Nunca "contém" solto (outro analista)
      const c = pessoa ? Math.max(ver.casaTexto(t, nome) === 2 ? 2 : 0, ver.casaNome(t, nome)) : ver.casaTexto(t, nome);
      if (!c || c < minimo || c <= nota) continue;
      const el = n.parentElement; if (!el || !visivelEl(el)) continue;
      melhor = el; nota = c; if (c === 2) break;
    }
    acharNaTela.nota = nota;
    if (!melhor) return null;
    const linha = melhor.closest('tr,[role="row"],li');
    // só vale como "a linha" se for UMA linha: um contêiner de várias linhas baixas (3 linhas de 30 px) não é (tem mais de um campo de marcar)
    if (linha && linha.querySelectorAll('input[type="checkbox"]').length <= 1) { const r = linha.getBoundingClientRect(); if (r.height && r.height <= 120) return linha; }
    return melhor;
  }
  // contornos das linhas que a camada trocou na tela do analista (laranja: "isto muda"), além do contorno azul do título
  let marcas = [];
  function limparMarcas() { for (const m of marcas) m.caixa.remove(); marcas = []; }
  function marcar(el) { const caixa = document.createElement('div'); caixa.className = 'mk2'; caixa.hidden = true; root.appendChild(caixa); marcas.push({ el, caixa }); }
  function posicionarMarcas() {
    for (const m of marcas) {
      if (!m.el.isConnected) { m.caixa.hidden = true; continue; }
      const r = retangulo(m.el);
      if (!r.width || !r.height || r.bottom < 0 || r.top > innerHeight) { m.caixa.hidden = true; continue; }
      Object.assign(m.caixa.style, { left: (r.left - 4) + 'px', top: (r.top - 3) + 'px', width: (r.width + 8) + 'px', height: (r.height + 6) + 'px' }); m.caixa.hidden = false;
    }
  }
  function posicionar() {
    posicionarMarcas();
    // 0.45.7: com o renomear aberto (rascunho), o contorno azul da linha de baixo saía por cima da janela do Onvio; fica só o contorno laranja do campo
    if (!barra || !barra.el || !barra.el.isConnected || barra.rascunho) { hl.hidden = true; return; }
    const r = retangulo(barra.el);
    if (!r.width || !r.height || r.bottom < 0 || r.top > innerHeight) { hl.hidden = true; return; }
    hl.hidden = false; hl.style.left = (r.left - 5) + 'px'; hl.style.top = (r.top - 5) + 'px'; hl.style.width = (r.width + 10) + 'px'; hl.style.height = (r.height + 10) + 'px';
    // o quadro fica no canto de baixo à direita e nunca cobre o item: se o item passa por esse canto, o quadro sobe para o canto de cima
    const w = vp.offsetWidth + 24, h = vp.offsetHeight + 24;
    const cima = r.right > innerWidth - w && r.bottom > innerHeight - h;
    if (vp.classList.contains('cima') !== cima) vp.classList.toggle('cima', cima);
  }
  function procurar() {
    if (!barra) return;
    const a = barra.alvo;
    if (!a.destaque) return;
    if (document.hidden) return;                       // aba escondida: não varre a tela (a leitura do Onvio roda nesta mesma aba)
    if (barra.rascunho) return;                        // o rascunho do renomear está em andamento (ou terminou): quem diz o estado é ele
    if (barra.paginando) return;                       // percorrendo as páginas: quem procura (e diz o estado) é a paginação
    // 0.45.20: o Onvio reaproveita linhas da lista ao reordenar; a linha achada com o nome exato que passou a mostrar outro arquivo é descartada
    if (barra.el && barra.el.isConnected && barra.nota === 2 && a.k !== 'notificacoes' && !String(barra.el.textContent || '').toLowerCase().includes(String(a.destaque).toLowerCase())) { barra.el = null; barra.rolou = false; }
    if (!barra.el || !barra.el.isConnected) {
      barra.el = acharNaTela(a.destaque, a.k === 'notificacoes', barra.soExato ? 2 : 1);
      barra.nota = barra.el ? acharNaTela.nota : 0;
      if (barra.el && !barra.rolou) { barra.rolou = true; try { barra.el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) { /* sem rolagem */ } }
    }
    posicionar();
    if (barra.paginando && !barra.el) return;          // percorrendo as páginas da lista: o estado é dela
    if (barra.el && a.k === 'notificacoes' && barra.nota === 1) estadoBusca('no', `Não achei exatamente ${a.destaque}. Em destaque o mais parecido: "${textoEl(barra.el).slice(0, 60)}". Confira antes de corrigir.`);
    else if (barra.el && a.k === 'notificacoes' && a.roteiro === 'notif' && !barra.abriu) { barra.abriu = true; abrirTelaDaPessoa(); }
    else if (barra.el && a.k === 'nomenclatura' && a.rascunho && !barra.abriuRasc) { barra.abriuRasc = true; abrirRascunho(); }
    else if (barra.el && !barra.telaPessoa && !barra.rascunho) estadoBusca('ok', barra.pagina ? `Em destaque na página ${barra.pagina} da lista (contorno azul).` : 'Em destaque na tela (contorno azul).');
    else if (Date.now() - barra.t0 > 60000 && !barra.desistiu) {
      // 0.45.6: o Onvio pesado pode demorar mais de 20 s para desenhar a lista (diagnóstico de 02/12/2026: o item apareceu depois que a busca desistiu).
      // Só avisa depois de 60 s e continua procurando devagar (a rodada mede o próprio custo, `leve`), por até 5 min: se o item aparecer, ele é achado.
      barra.desistiu = true;
      estadoBusca('no', `Não apareceu nesta tela: role a lista ou procure pelo nome${a.copiado ? ' (já copiado: Ctrl+V na busca do Onvio)' : ''}.${barra.diag || a.k === 'notificacoes' ? ` [${[barra.diag, a.k === 'notificacoes' ? parecidoNaTela(a.destaque) : ''].filter(Boolean).join('; ')}]` : ''}`);
      mostrarDiagnostico();
    } else if (barra.desistiu && Date.now() - barra.t0 > 300000 && laco) { clearInterval(laco); laco = null; }
    else if (barra.desistiu) return;      // 0.45.20: já avisou que não achou; não apaga a mensagem com "Procurando…"
    else estadoBusca('', 'Procurando na tela do Onvio…');
  }
  // "Copiar diagnóstico" (0.37.11): quando não acha, o quadro oferece copiar o que a camada viu na tela, para corrigir sem adivinhar.
  // Só a estrutura (endereço sem identificadores, paginação, campos, botões, quantas linhas) e até 3 textos da lista para ver o formato dos nomes.
  function diagnosticoTela() {
    const a = barra && barra.alvo; if (!a) return '';
    const pag = lerPaginacao(), ir = acharIrAPagina(), prox = acharProxima(), busca = acharCampoBusca(false);
    const linhas = []; for (const el of elementos()) { if (el.matches && el.matches('tr, [role="row"]') && visivelEl(el)) linhas.push(el); if (linhas.length > 60) break; }
    const amostra = linhas.slice(1, 4).map(l => textoEl(l).slice(0, 60));
    const desc = el => el ? `${el.tagName.toLowerCase()}${el.getAttribute('type') ? '[' + el.getAttribute('type') + ']' : ''}${el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : ''}${textoEl(el) ? ' "' + textoEl(el).slice(0, 15) + '"' : ''}${el.getAttribute('aria-label') ? ' aria="' + el.getAttribute('aria-label').slice(0, 20) + '"' : ''}` : 'não achado';
    return [
      `Diagnóstico do Ver no portal · versão ${chrome.runtime.getManifest().version}`,
      `Tela: ${location.origin}${semIds(location.pathname + location.hash)} · procurando: ${a.destaque} (${a.k})`,
      `Situação: ${(vp.querySelector('.st') || {}).textContent || ''}`,
      `Paginação: ${pag ? `página ${pag.atual} de ${pag.total}` : 'não achada'} · Ir a página: ${ir ? `${desc(ir.campo)} + ${desc(ir.botao)}` : 'não achado'} · próxima: ${desc(prox)}`,
      barra.diagPag ? `Troca de página: ${JSON.stringify(barra.diagPag)}` : '',
      barra.diagRasc ? `Rascunho do renomear: ${JSON.stringify(barra.diagRasc)}` : '',
      barra.diagForm ? `Tela do analista: ${JSON.stringify(barra.diagForm)}` : '',
      `Campo de busca: ${desc(busca)} · linhas de tabela visíveis: ${linhas.length} · componentes: ${vistos.sombras} · quadros: ${vistos.quadros}`,
      `Amostra da lista: ${amostra.map(x => '"' + x + '"').join(' | ') || '—'}`,
      `Mais parecido: ${parecidoNaTela(a.destaque)}`,
    ].filter(Boolean).join('\n');
  }
  function mostrarDiagnostico() {
    if (!barra || vp.querySelector('[data-a="diag"]')) return;
    const bts = vp.querySelector('.bts'); if (!bts) return;
    const b = document.createElement('button'); b.type = 'button'; b.dataset.a = 'diag'; b.textContent = 'Copiar diagnóstico';
    b.title = 'Copia o que a extensão viu nesta tela, para mandar a quem cuida da extensão';
    b.addEventListener('click', async e => {
      if (!e.isTrusted) return;
      const t = diagnosticoTela(); let ok = false;
      try { await navigator.clipboard.writeText(t); ok = true; } catch (x) {
        try { const ta = document.createElement('textarea'); ta.value = t; ta.style.cssText = 'position:fixed;opacity:0'; root.appendChild(ta); ta.select(); ok = document.execCommand('copy'); ta.remove(); } catch (y) { /* sem cópia */ }
      }
      b.textContent = ok ? 'Diagnóstico copiado' : 'Não deu para copiar';
      setTimeout(() => { b.textContent = 'Copiar diagnóstico'; }, 3000);
    });
    bts.appendChild(b);
  }
  // o texto da tela mais parecido com o nome procurado (só para dizer no quadro o que a tela mostra, quando não acha)
  function parecidoNaTela(nome) {
    let melhor = '', nota = 0;
    for (const n of textos()) {
      const t = (n.nodeValue || '').replace(/\s+/g, ' ').trim(); if (t.length < 3 || t.length > 80) continue;
      const c = ver.partesEmComum(t, nome); if (c > nota && n.parentElement && visivelEl(n.parentElement)) { melhor = t; nota = c; }
    }
    return melhor ? `parecido na tela: "${melhor.slice(0, 50)}"` : `nenhuma parte do nome na tela; ${vistos.sombras} componentes, ${vistos.quadros} quadros`;
  }
  addEventListener('scroll', () => { if (barra) posicionar(); }, true);
  addEventListener('resize', () => { if (barra) posicionar(); });
  function mostrarBarra(alvo, indo = false) {
    if (laco) { clearInterval(laco); laco = null; }
    barra = { alvo, el: null, t0: Date.now(), rolou: false };
    const linhas = alvo.linhas.map(([r, x]) => `<dt>${escH(r)}</dt><dd title="${escH(x)}">${escH(x)}</dd>`).join('');
    const aviso = !alvo.url ? (alvo.semUrl || 'Ainda não tenho o endereço deste item no Onvio. Procure à mão com os dados acima.') : '';
    vp.innerHTML = `<div class="top"><span class="eti">${OLHO}Vendo no portal</span><button type="button" class="f" data-a="ficar" title="Esconde este quadro; a bolinha abre a extensão de novo">Ficar no Onvio</button></div>
      <div class="tit">${escH(alvo.titulo)}</div>
      <dl>${linhas}</dl>${alvo.mudanca ? `<p class="mud">${escH(alvo.mudanca)}</p>` : ''}
      <p class="st" aria-live="polite"></p>
      <div class="bts">${alvo.acao ? `<button type="button" class="p" data-a="corrigir">${escH(alvo.acao)}</button>` : ''}<button type="button" data-a="voltar" title="Volta à mesma linha na extensão">Voltar</button></div>`;
    vp.hidden = false; b.hidden = true;
    if (indo) estadoBusca('', 'Abrindo no Onvio…');          // a página vai recarregar: procura só depois, na página nova
    else if (aviso) estadoBusca('no', aviso + (alvo.copiado ? ' O nome já está copiado: Ctrl+V na busca do Onvio.' : ''));
    else if (alvo.roteiro === 'notif') { if (ver.ehPortal(location.pathname)) roteiroNotif(alvo); else estadoBusca('', 'Abrindo o Portal do Cliente…'); }
    else if (alvo.destaque) { procurar(); laco = leve(procurar, 120, 2); }      // 0.45.8: procura ~8x por segundo (antes 2 a 4x), esperando só 2x o custo da própria varredura
    else estadoBusca('ok', alvo.copiado ? 'O nome já está copiado: Ctrl+V na busca do Onvio.' : 'Esta é a tela do item no Onvio.');
    vp.querySelectorAll('[data-a]').forEach(x => x.addEventListener('click', e => {
      if (!e.isTrusted) return;          // só o clique de verdade da pessoa
      const acao = x.dataset.a, a = barra && barra.alvo; if (!a) return;
      if (acao === 'ficar') return esconderBarra();
      if (barra.telaPessoa) fecharTelaPessoa();          // "Cancelar" na tela do analista (nunca "Salvar")
      if (barra.telaRascunho) fecharRascunho();          // "Cancelar" no renomear do Onvio (nunca confirma)
      // 0.45.10 (Josué 02/12/2026): quem foi conferir o renomear no Onvio volta ao arquivo com a confirmação "Renomear?" já aberta, só falta apertar Renomear
      abrir(voltaDe(a, acao === 'corrigir' || (acao === 'voltar' && !!(a.rascunho || a.acao))));
    }));
    setTimeout(() => { const p = vp.querySelector('button.p') || vp.querySelector('[data-a="voltar"]'); try { p && p.focus({ preventScroll: true }); } catch (e) { /* sem foco */ } }, 50);
  }
  // ---- Roteiro das notificações (0.37.7; Josué, 27/11/2026: "ele tem que abrir o portal por baixo, ir em configurações, clicar na parte de
  // notificações do escritório e achar o analista") ----
  // Só cliques de NAVEGAÇÃO, e só em dois itens do menu do Portal do Cliente achados pelo texto exato ("Configurações" e o item de
  // Notificações do Escritório, src/ver-portal.js); nada é marcado, salvo nem enviado. Depois do menu, guarda o endereço verdadeiro da tela
  // (monitor-url-notif2) para a próxima vez ir direto. Na tela: o contorno no funcionário; se ele não aparece, escreve o nome na busca da
  // própria tela (só preenche o campo, não aperta nenhum botão).
  let roteiroId = 0;
  const textoEl = el => (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
  const CLICAVEL = 'a, button, [role="menuitem"], [role="tab"], [role="button"], [role="link"], li, [tabindex]';
  // o item pelo texto exato de um pedaço de texto da tela (qualquer elemento); devolve o clicável mais próximo (até 4 níveis acima)
  function acharItem(teste) {
    let reserva = null;
    for (const n of textos()) {
      const t = (n.nodeValue || '').replace(/\s+/g, ' ').trim(); if (!t || t.length > 90 || !teste(t)) continue;
      const el = n.parentElement; if (!el || !visivelEl(el)) continue;
      let c = el; for (let k = 0; k < 4 && c; k++, c = c.parentElement) if (c.matches && c.matches(CLICAVEL)) return c;
      if (!reserva) reserva = el;
    }
    return reserva;
  }
  function clicarNavegacao(el) {
    const v = el.ownerDocument.defaultView || window;
    for (const t of ['pointerover', 'mouseover', 'mouseenter', 'pointerdown', 'mousedown', 'pointerup', 'mouseup']) {
      const E = t.startsWith('pointer') && v.PointerEvent ? v.PointerEvent : v.MouseEvent;
      el.dispatchEvent(new E(t, { bubbles: t !== 'mouseenter', cancelable: true, composed: true, view: v }));
    }
    el.click();
  }
  const dicaCampo = el => [el.placeholder, el.getAttribute('aria-label'), el.name, el.id, el.title].filter(Boolean).join(' ');
  function acharCampoBusca(soUnico = false) {
    const campos = [];
    for (const el of elementos()) {
      if (el.tagName !== 'INPUT' || !visivelEl(el) || el.disabled || el.readOnly) continue;
      const tipo = (el.getAttribute('type') || 'text').toLowerCase(); if (tipo !== 'text' && tipo !== 'search') continue;
      if (ver.ehCampoBusca(dicaCampo(el))) return el;
      const ir = acharIrAPagina(); if (ir && ir.campo === el) continue;       // o "Ir a página" da paginação não é busca
      campos.push(el);
    }
    return soUnico && campos.length === 1 ? campos[0] : null;      // sem dica: só se for o único campo de texto da tela
  }
  // como o Control Onvio faz na grade do Portal: escreve e aperta Enter (só no campo de busca; nenhum botão)
  function preencherBusca(campo, valor) {
    const v = campo.ownerDocument.defaultView || window;
    const set = Object.getOwnPropertyDescriptor(v.HTMLInputElement.prototype, 'value').set;
    campo.focus(); set.call(campo, valor);
    campo.dispatchEvent(new v.Event('input', { bubbles: true, composed: true }));
    for (const t of ['keydown', 'keypress', 'keyup']) campo.dispatchEvent(new v.KeyboardEvent(t, { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, composed: true }));
    campo.dispatchEvent(new v.Event('change', { bubbles: true }));
  }
  const esperaMs = ms => new Promise(r => setTimeout(r, ms));
  // ---- A tela de notificações do analista (0.37.13; Josué, 30/11/2026: "antes de enviar ter a opção de ver no portal, no qual já abria a
  // tela do analista mostrando as configurações de notificações") ----
  // Achado o analista exato na lista, a camada clica no LÁPIS (editar) da linha dele: abre "Notificações para {nome}", como está hoje.
  // Só esse clique de navegação; NUNCA "Salvar". Na volta para a extensão, clica em "Cancelar" nessa tela, para um "Salvar" depois não
  // gravar por cima da correção os valores antigos que a tela mostrava.
  function acharLapis(el) {
    // dica de "editar" no próprio clicável ou num ícone dentro dele (classe, nome, título; também o <use> de um svg)
    const dicaDe = x => [x.getAttribute('aria-label'), x.title, x.getAttribute('alt'), x.getAttribute('data-icon'), x.getAttribute('href') && !/^https?:/i.test(x.getAttribute('href')) ? x.getAttribute('href') : '',
      typeof x.className === 'string' ? x.className : (x.className && x.className.baseVal) || ''].filter(Boolean).join(' ');
    const ehEditar = x => /editar|edit|pencil|pen\b|l[aá]pis|caneta/i.test([x, ...x.querySelectorAll('i, span, svg, use, img')].map(dicaDe).join(' '));
    const soIcone = x => !/[\p{L}\p{N}]/u.test(textoEl(x));            // sem letra nem número: um ícone (✎, svg, <i>)
    let c = el;
    for (let k = 0; k < 6 && c; k++, c = c.parentElement) {
      if (c.getBoundingClientRect().height > 140) break;            // além da linha do analista
      const clicaveis = [...c.querySelectorAll('button, a, [role="button"]')].filter(visivelEl);
      const pelaDica = clicaveis.find(ehEditar);
      if (pelaDica) return pelaDica;
      const icones = [...c.querySelectorAll('i, span, svg, img')].filter(x => visivelEl(x) && /editar|edit|pencil|pen\b|l[aá]pis|caneta/i.test(dicaDe(x)));
      if (icones.length) return icones[0].closest('button, a, [role="button"], [tabindex]') || icones[0];
      const icone = clicaveis.filter(soIcone);                       // o único botão de ícone da linha (coluna Ações)
      if (icone.length === 1 && c !== el) return icone[0];
    }
    return null;
  }
  function acharTituloPessoa(nome) {
    const partes = ver.partesDoNome(nome).length;
    for (const n of textos()) {
      if (!/notifica/i.test(n.nodeValue || '')) continue;
      let el = n.parentElement;
      for (let k = 0; k < 3 && el; k++, el = el.parentElement) {
        const t = textoEl(el); if (t.length > 120) break;
        if (ver.partesEmComum(t, nome) >= partes && visivelEl(el)) return el;
      }
    }
    return null;
  }
  async function abrirTelaDaPessoa() {
    const a = barra.alvo, gen = barra.gen, ativo = () => !!barra && barra.alvo === a && barra.gen === gen;
    if (laco) { clearInterval(laco); laco = null; }
    const lapis = acharLapis(barra.el);
    if (!lapis) { laco = leve(posicionar, 700); return estadoBusca('ok', `Em destaque${barra.pagina ? ` na página ${barra.pagina}` : ''}. Não achei o lápis de editar: clique nele para ver as notificações de ${a.destaque}.`); }
    estadoBusca('', `Achei ${a.destaque}${barra.pagina ? ` na página ${barra.pagina}` : ''}. Abrindo a tela de notificações…`);
    await esperaMs(400); if (!ativo()) return;
    clicarNavegacao(lapis);
    let titulo = null;
    for (let t = 0; t < 45 && ativo() && !titulo; t++) { await esperaMs(200); titulo = acharTituloPessoa(a.destaque); }
    if (!ativo()) return;
    barra.telaPessoa = true; barra.el = titulo; posicionar(); laco = leve(posicionar, 700);
    if (a.padrao && titulo) { await esperaMs(300); if (!ativo()) return; barra.preparando = true; return mostrarNoPadrao(a); }
    estadoBusca('ok', titulo ? `Aberta a tela de notificações de ${a.destaque}, como está hoje no Onvio. Confira e volte para colocar no padrão.` : `Cliquei no lápis de ${a.destaque}. Confira a tela e volte para colocar no padrão.`);
  }
  // ---- A tela do analista já no padrão (0.37.14; Josué, 30/11/2026: "quando eu clicar em ver no portal as configurações devem estar
  // já configuradas no padrão") ----
  // Só as 4 seções da correção (nova solicitação, trâmite realizado, trâmite concluído, vínculo de responsável): marca ou desmarca
  // "Via email"/"Via sistema" e escolhe "Todos os usuários"/"Somente desse usuário" iguais ao padrão. Só na tela: NADA é gravado;
  // nunca clica em Salvar. Caixa que não dá para ler não é tocada.
  const CAIXA = 'input[type="checkbox"], [role="checkbox"], [class*="checkbox" i]';
  function caixaDaLinha(linha) {
    const els = [...linha.querySelectorAll(CAIXA)];
    return els.find(e => e.matches('input[type="checkbox"]')) || els.find(e => e.matches('[role="checkbox"]')) || els[0] || null;
  }
  function estadoCaixa(el) {
    if (!el) return null;
    if (el.matches('input[type="checkbox"]')) return el.checked;
    const dentro = el.querySelector && el.querySelector('input[type="checkbox"]'); if (dentro) return dentro.checked;
    const aria = el.getAttribute('aria-checked'); if (aria === 'true' || aria === 'false') return aria === 'true';
    const cl = typeof el.className === 'string' ? el.className : '';
    return /(^|[\s-])(checked|is-checked|marcad)/i.test(cl) ? true : null;
  }
  function clicarCaixa(el) {
    if (el.matches('input[type="checkbox"]') && !visivelEl(el)) {      // campo escondido com um desenho por cima: clica no rótulo ou no desenho
      const lb = el.closest('label') || (el.id && el.ownerDocument.querySelector(`label[for="${CSS.escape(el.id)}"]`));
      if (lb) return clicarNavegacao(lb);
      const caixa = el.parentElement; if (caixa) return clicarNavegacao(caixa);
    }
    clicarNavegacao(el);
  }
  const selecionado = b => {
    for (const at of ['aria-pressed', 'aria-selected', 'aria-checked']) { const v = b.getAttribute(at); if (v === 'true') return true; if (v === 'false') return false; }
    const cl = typeof b.className === 'string' ? b.className : '';
    return /(^|[\s-])(active|selected|ativo|checked)\b/i.test(cl) ? true : null;
  };
  function linhasDoFormulario() {
    const linhas = []; let secao = '';
    for (const n of textos()) {
      const t = (n.nodeValue || '').replace(/\s+/g, ' ').trim(); if (!t || t.length > 120) continue;
      const sec = ver.secaoNotif(t); if (sec !== null) { secao = sec; continue; }
      const via = ver.viaNotif(t); if (!via || !secao) continue;
      let linha = n.parentElement;                                     // a linha: sobe até ter a caixa, sem pegar a linha de baixo
      for (let k = 0; k < 5 && linha; k++, linha = linha.parentElement) {
        const vias = [...linha.querySelectorAll('*')].filter(e => [...e.childNodes].some(c => c.nodeType === 3 && ver.viaNotif(c.nodeValue || ''))).length + ([...linha.childNodes].some(c => c.nodeType === 3 && ver.viaNotif(c.nodeValue || '')) ? 1 : 0);
        if (vias > 1) { linha = null; break; }
        if (caixaDaLinha(linha)) break;
      }
      if (!linha || !caixaDaLinha(linha)) { linhas.push({ campo: secao + via, linha: n.parentElement, caixa: null }); continue; }
      // o par "Todos os usuários / Somente desse usuário" da mesma linha (pode estar um nível acima)
      let par = linha, todos = null, somente = null;
      for (let k = 0; k < 3 && par && !(todos && somente); k++, par = par.parentElement) {
        const bts = [...par.querySelectorAll('button, a, [role="button"], [role="radio"], label, span, div')].filter(b => visivelEl(b) && b.childElementCount <= 2);
        // o próprio botão (texto exato), nunca o grupo dos dois ("Todos os usuários Somente desse usuário")
        todos = bts.find(b => /^todos os usu[aá]rios$/i.test(textoEl(b))) || null; somente = bts.find(b => /^somente desse usu[aá]rio$/i.test(textoEl(b))) || null;
        if (par !== linha && [...par.querySelectorAll(CAIXA)].length > 1) { todos = somente = null; break; }
      }
      linhas.push({ campo: secao + via, linha, caixa: caixaDaLinha(linha), todos, somente });
    }
    return linhas;
  }
  async function mostrarNoPadrao(a) {
    const bar = barra, ativo = () => !!barra && barra === bar;      // 0.45.25: Voltar ou Ficar no Onvio no meio dos cliques interrompe o preparo (antes seguia clicando na tela de baixo)
    const p = a.padrao, linhas = linhasDoFormulario().filter(l => l.campo in p);
    let trocadas = 0, naoLidas = 0;
    for (const l of linhas) {
      const tem = estadoCaixa(l.caixa);
      if (tem === null) { naoLidas++; continue; }
      let mudou = false;
      if (!ativo()) return;
      if (tem !== p[l.campo]) { clicarCaixa(l.caixa); await esperaMs(200); mudou = true; if (!ativo()) return; }
      const todosCampo = l.campo + 'AllContacts';
      if (todosCampo in p && (l.todos || l.somente)) {
        const b = p[todosCampo] ? l.todos : l.somente;
        const outro = b === l.todos ? l.somente : l.todos;
        if (b && !b.disabled && b.getAttribute('aria-disabled') !== 'true') {
          const sel = selecionado(b), outroSel = outro ? selecionado(outro) : null;
          if (sel !== true) { clicarNavegacao(b); await esperaMs(200); if (!ativo()) return; if (sel === false || outroSel === true) mudou = true; }
        }
      }
      if (mudou) { trocadas++; marcar(l.linha); }
    }
    await esperaMs(300); if (!ativo()) return;
    const errado = linhasDoFormulario().filter(l => l.campo in p && l.caixa && estadoCaixa(l.caixa) !== null && estadoCaixa(l.caixa) !== p[l.campo]).length;
    barra.diagForm = { linhas: linhas.length, trocadas, naoLidas, errado, pares: linhas.filter(l => l.todos || l.somente).length };
    posicionar();
    if (!linhas.length || naoLidas === linhas.length) {
      barra.preparando = false;
      estadoBusca('no', `Aberta a tela de ${a.destaque}, mas não consegui preparar as opções no padrão (não li as caixas desta tela). Confira e volte para colocar no padrão. Nada foi gravado.`);
      return;
    }
    barra.preparando = false;
    estadoBusca('ok', `Na tela já está como vai ficar (o padrão${a.modelo ? ` de ${a.modelo}` : ''}): ${trocadas ? `${trocadas} ${trocadas === 1 ? 'linha trocada' : 'linhas trocadas'}, com contorno laranja` : 'já estava igual'}${errado ? `; ${errado} não aceitou a troca` : ''}. Nada foi gravado: volte e coloque no padrão (a extensão grava e fecha esta tela sem salvar) ou clique em SALVAR aqui no Onvio.`);
  }
  // ---- Rascunho do renomear (0.39.0; Josué, 30/11/2026: "corrigir e ver rascunho… a tela do Onvio com as modificações feitas, sem ter enviado") ----
  // Segue o caminho da própria tela de Documentos: marca o arquivo na lista, abre Gerenciar › Renomear e digita o nome novo no campo.
  // Só navegação e preenchimento: NUNCA aperta o botão que confirma (OK/Salvar); a gravação é do botão do próprio Onvio ou da extensão
  // (Voltar e corrigir). Cada passo que não achar vira uma mensagem com o que viu (Copiar diagnóstico).
  const ateMs = async (fn, ms, ativo) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (!ativo()) return null; const x = fn(); if (x) return x; await esperaMs(120); } return null; };
  const textosCurtos = (max = 14) => { const out = []; for (const n of textos(8000)) { const t = (n.nodeValue || '').replace(/\s+/g, ' ').trim(); if (t && t.length <= 30 && n.parentElement && visivelEl(n.parentElement) && !out.includes(t)) out.push(t); if (out.length >= max) break; } return out; };
  async function abrirRascunho() {
    const a = barra.alvo, gen = barra.gen, ativo = () => !!barra && barra.alvo === a && barra.gen === gen;
    barra.preparando = true; barra.rascunho = true;
    if (laco) { clearInterval(laco); laco = null; }
    const d = barra.diagRasc = { caixa: false, gerenciar: false, renomear: false, campo: false, itens: [] };
    const falha = txt => { if (!barra) return; barra.preparando = false; laco = leve(posicionar, 700); estadoBusca('no', `${txt} Nada foi gravado. Faça o renomear à mão ou volte e corrija pela extensão.`); };
    estadoBusca('', 'Selecionando o arquivo na lista…');
    // a lista do Gestão se reordena depois de carregar, reaproveitando as linhas: espera o arquivo ficar no mesmo lugar (a mesma linha em
    // leituras seguidas), marca a caixa dele e CONFERE que a linha marcada ainda é a do arquivo; se a lista mexeu, desmarca e tenta de novo
    // A caixa de marcar do arquivo, achada pela POSIÇÃO e não pela estrutura (a tela real usa componentes que escondem o conteúdo e uma
    // caixa desenhada): o quadradinho à esquerda do nome, na mesma faixa de altura, em qualquer componente. O mais perto do nome ganha;
    // a do cabeçalho "marcar todos" fica em outra altura.
    const SEL_CAIXA = 'input[type="checkbox"], [role="checkbox"], [class*="check" i], [type="checkbox"]';
    const caixaPorPosicao = nome => {
      const rn = retangulo(nome), cy = rn.top + rn.height / 2; let melhor = null;
      for (const e of elementos()) {
        if (!e.matches || !e.matches(SEL_CAIXA)) continue;
        let r = retangulo(e); if ((!r.width || !r.height) && e.parentElement) r = retangulo(e.parentElement);       // campo escondido: vale o desenho dele
        if (r.width < 8 || r.height < 8 || r.width > 34 || r.height > 34) continue;
        const ec = r.top + r.height / 2;
        if (Math.abs(ec - cy) > Math.max(10, rn.height * 0.8) || r.right > rn.left + 4) continue;
        const dist = rn.left - r.right;
        if (!melhor || dist < melhor.dist) melhor = { el: e, dist };
      }
      return melhor;
    };
    // marcado ou não: o campo (input) dentro dele, o aria-checked ou uma classe de "marcado" nele ou no contêiner; null se não dá para saber
    const estadoGeral = el => {
      const dentro = el.matches('input[type="checkbox"]') ? el : [...(el.querySelectorAll ? el.querySelectorAll('input[type="checkbox"]') : [])][0] || (el.parentElement && el.parentElement.querySelector('input[type="checkbox"]'));
      if (dentro) return dentro.checked;
      for (let c = el, k = 0; c && k < 3; k++, c = c.parentElement) {
        for (const x of [c, ...(c.querySelectorAll ? [...c.querySelectorAll('[aria-checked]')].slice(0, 2) : [])]) { const v = x.getAttribute && x.getAttribute('aria-checked'); if (v === 'true' || v === 'false') return v === 'true'; }
        const cl = typeof c.className === 'string' ? c.className : '';
        if (/(^|[\s_-])(checked|is-checked|marcad[oa]|highlight|active|selected)([\s_-]|$)/i.test(cl)) return true;
      }
      return null;
    };
    // Rápido e certo (0.43.1): segue no ritmo curto, mas confere no fim. Se o Renomear abrir com o nome de OUTRO arquivo (a lista do Gestão
    // se reordenou depois da conferência), cancela, desmarca e seleciona de novo, até 3 vezes. Nunca confirma nada.
    const atualSemExt = a.rascunho.atual.replace(/\.[a-z0-9]{1,5}$/i, '');
    const ehCampoNome = e => e.tagName === 'INPUT' && visivelEl(e) && !e.disabled && /^(text|)$/i.test(e.getAttribute('type') || '');
    const casaNomeAtual = e => ver.normalizar(e.value) === ver.normalizar(a.rascunho.atual) || ver.normalizar(e.value) === ver.normalizar(atualSemExt);
    let campo = null;
    for (let rodada = 0; rodada < 3 && !campo; rodada++) {
      let cx = null, escolhido = false, pecaQueMarcou = null;
      for (let tentativa = 0; tentativa < 3 && !escolhido && ativo(); tentativa++) {
        let antesEl = null, antesTopo = null, estavel = 0, el = null;
        for (let t = 0; t < 50 && ativo() && estavel < 3; t++) {                 // 3 leituras seguidas iguais (0,75 s) = a lista assentou (antes 1,6 s)
          el = acharNaTela(a.destaque, false); const topo = el ? Math.round(retangulo(el).top) : null;
          estavel = el && el === antesEl && topo === antesTopo ? estavel + 1 : 0;
          antesEl = el; antesTopo = topo; if (estavel < 3) await esperaMs(250);
        }
        if (!ativo()) return;
        if (!el || !el.isConnected) return falha('Não consegui fixar a linha do arquivo na lista (ela continuou mudando).');
        barra.el = el; posicionar();
        const ach = caixaPorPosicao(el); d.caixa = !!ach;
        if (!ach) return falha('Achei o arquivo, mas não achei a caixa de marcar dele na lista.');
        cx = ach.el;
        pecaQueMarcou = null;
        if (estadoGeral(cx) !== true) {
          // o campo pode estar escondido com um desenho por cima: tenta a caixa, o desenho/contêiner e cada peça visível dentro dele, até marcar
          const pai = cx.closest('label') || cx.parentElement || cx;
          const pecas = [...new Set([cx, pai, ...[...pai.querySelectorAll('*')].filter(e => e !== cx && visivelEl(e))])];
          for (const peca of pecas) { if (!ativo()) return; if (peca === cx && cx.matches('input[type="checkbox"]') && !visivelEl(cx)) continue; clicarNavegacao(peca); await esperaMs(250); const st = estadoGeral(cx); if (st === true || st === null) { pecaQueMarcou = peca; break; } }
          if (estadoGeral(cx) === false) return falha('Cliquei na caixa do arquivo, mas ela não ficou marcada.');
        }
        await esperaMs(300); if (!ativo()) return;
        // a linha marcada ainda é a do arquivo? (a caixa mais perto do nome AGORA é a que marcamos)
        const agora = acharNaTela(a.destaque, false), ainda = agora && caixaPorPosicao(agora);
        if (ainda && ainda.el === cx) { escolhido = true; barra.caixaMarcada = cx; const peca = pecaQueMarcou; barra.desmarcarCaixa = () => { if (peca && cx.isConnected && estadoGeral(cx) !== false) clicarNavegacao(peca); }; }       // só desmarca o que a extensão marcou, pela mesma peça
        else { if (pecaQueMarcou) clicarNavegacao(pecaQueMarcou); await esperaMs(300); }       // a lista mexeu: desmarca e tenta de novo
      }
      if (!escolhido) return falha('A lista do Onvio continuou mudando e não consegui marcar o arquivo certo.');
      if (!ativo()) return;
      estadoBusca('', 'Abrindo Gerenciar…');
      const ger = acharItem(ver.ehMenuGerenciar); d.gerenciar = !!ger;
      if (!ger) return falha('Achei o arquivo, mas não achei o menu Gerenciar.');
      const antes = new Set(textosCurtos(600));
      clicarNavegacao(ger); await esperaMs(250); if (!ativo()) return;
      d.itens = textosCurtos(600).filter(t => !antes.has(t)).slice(0, 14);      // só o que apareceu ao abrir o Gerenciar
      estadoBusca('', 'Abrindo Renomear…');
      const item = await ateMs(() => acharItem(ver.ehItemRenomear), 3000, ativo); d.renomear = !!item;
      if (!ativo()) return;
      if (!item) return falha('Abri Gerenciar, mas não achei a opção Renomear.');
      clicarNavegacao(item);
      const tAbriu = Date.now();
      const achado = await ateMs(() => {
        const ins = [...elementos()].filter(ehCampoNome), bom = ins.find(casaNomeAtual);
        if (bom) return { campo: bom };
        const outro = Date.now() - tAbriu > 400 && acharItem(ver.ehCancelar) && ins.find(e => e.value);
        return outro ? { outro } : null;
      }, 6000, ativo);
      d.campo = !!(achado && achado.campo);
      if (!ativo()) return;
      if (achado && achado.campo) { campo = achado.campo; break; }
      if (!(achado && achado.outro) || rodada === 2) break;
      estadoBusca('', 'A lista mudou: selecionando o arquivo de novo…');
      const c = acharItem(ver.ehCancelar); if (c) clicarNavegacao(c);
      await esperaMs(150);
      if (barra.desmarcarCaixa) { try { barra.desmarcarCaixa(); } catch (e) { /* tela mudou */ } barra.desmarcarCaixa = null; barra.caixaMarcada = null; }
      await esperaMs(250); if (!ativo()) return;
      barra.el = null;
    }
    if (!campo) return falha('Abri Renomear, mas não achei o campo do nome.');
    const novo = ver.nomeParaCampo(campo.value, a.rascunho.atual, a.rascunho.novo), vv = campo.ownerDocument.defaultView || window;
    campo.focus(); Object.getOwnPropertyDescriptor(vv.HTMLInputElement.prototype, 'value').set.call(campo, novo);
    campo.dispatchEvent(new vv.Event('input', { bubbles: true, composed: true })); campo.dispatchEvent(new vv.Event('change', { bubbles: true }));
    limparMarcas(); marcar(campo); barra.telaRascunho = true; barra.preparando = false;
    laco = leve(posicionar, 700); posicionar();
    estadoBusca('ok', `Rascunho pronto: o nome novo (${novo}) já está digitado na tela de renomear do Onvio, com contorno laranja. Nada foi gravado. Para gravar, confirme no próprio Onvio ou volte e corrija pela extensão.`);
  }
  // Voltar: cancela o renomear do Onvio (nunca confirma) e desmarca o arquivo que a camada marcou
  function fecharRascunho() {
    const c = acharItem(ver.ehCancelar); if (c) clicarNavegacao(c);
    const desmarcar = barra && barra.desmarcarCaixa;       // guarda já: a barra some quando a extensão volta
    if (desmarcar) setTimeout(() => { try { desmarcar(); } catch (e) { /* tela mudou */ } }, 600);
  }
  function fecharTelaPessoa() {
    const c = acharItem(t => /^cancelar$/i.test(t.trim()));
    if (c && !/salvar/i.test(textoEl(c))) clicarNavegacao(c);
  }
  // Paginação das grades do Onvio ("Página 1 de 20", "Ir a página" e o botão "Ir"): lida pelo texto; trocar de página é só navegação.
  function lerPaginacao() {
    for (const el of elementos()) {
      if (el.childElementCount > 4) continue;
      const t = el.textContent; if (!t || t.length > 40) continue;
      const p = ver.paginaDe(t); if (p && visivelEl(el)) return p;
    }
    return null;
  }
  function acharIrAPagina() {
    for (const n of textos()) {
      if (!ver.ehIrAPagina(n.nodeValue || '') || !n.parentElement || !visivelEl(n.parentElement)) continue;
      let c = n.parentElement;
      for (let k = 0; k < 4 && c; k++, c = c.parentElement) {      // o campo e o botão "Ir" ficam juntos do rótulo
        const campo = [...c.querySelectorAll('input')].find(i => visivelEl(i) && !i.disabled && /^(text|number|search|)$/i.test(i.getAttribute('type') || ''));
        const botao = [...c.querySelectorAll('button, a, [role="button"], input[type="button"], input[type="submit"]')].find(b => visivelEl(b) && ver.ehBotaoIr(b.value || textoEl(b)));
        if (campo && botao) return { campo, botao };
      }
    }
    return null;
  }
  // a lista mudou? (assinatura do texto da tela, para não procurar o nome antes de a página nova chegar)
  const assinaturaTela = () => { let t = '', k = 0; for (const n of textos(20000)) { t += '|' + n.nodeValue; if (++k > 4000) break; } let h = 0; for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0; return h + ':' + t.length; };
  // botões da paginação: "Próxima página" e "Primeira página" (pelo nome do botão, pela setinha ou pela posição entre os 4 botões
  // de navegação). No Onvio real: button.btn.btn-outline-primary com aria-label "Próxima página" (diagnóstico de 30/11/2026).
  function acharNavPagina(qual) {
    const dica = qual === 'primeira' ? /primeir|first/i : /pr[oó]xim|next|seguinte|avan[cç]/i;
    const seta = qual === 'primeira' ? /^(«|\|<|\|‹|⏮|⇤)$/ : /^(›|>|→)$/;
    for (const el of elementos()) {
      if (el.childElementCount > 4) continue;
      const t = el.textContent; if (!t || t.length > 40 || !ver.paginaDe(t) || !visivelEl(el)) continue;
      let c = el.parentElement;
      for (let k = 0; k < 4 && c; k++, c = c.parentElement) {
        const bts = [...c.querySelectorAll('button, a, [role="button"]')].filter(b => visivelEl(b) && !b.disabled && b.getAttribute('aria-disabled') !== 'true');
        const pelaDica = bts.find(b => dica.test([b.getAttribute('aria-label'), b.title].filter(Boolean).join(' ')));
        if (pelaDica) return pelaDica;
        const pelaSeta = bts.find(b => seta.test(textoEl(b)));
        if (pelaSeta) return pelaSeta;
        const nav = bts.filter(b => !textoEl(b) || /^[‹›<>«»|]+$/.test(textoEl(b)));
        if (nav.length === 4) return nav[qual === 'primeira' ? 0 : 2];
      }
    }
    return null;
  }
  const acharProxima = () => acharNavPagina('proxima');
  function irParaPagina(n) {
    const ir = acharIrAPagina(); if (!ir) return false;
    const v = ir.campo.ownerDocument.defaultView || window, set = Object.getOwnPropertyDescriptor(v.HTMLInputElement.prototype, 'value').set;
    ir.campo.focus(); set.call(ir.campo, String(n));
    for (const t of ['input', 'change']) ir.campo.dispatchEvent(new v.Event(t, { bubbles: true, composed: true }));
    ir.campo.dispatchEvent(new v.KeyboardEvent('keyup', { bubbles: true, composed: true, key: String(n).slice(-1) }));
    clicarNavegacao(ir.botao);
    return true;
  }
  // Procura o funcionário na lista: na página aberta; se a lista tem páginas ("Ir a página"), uma por uma até achar; se tem campo de
  // busca, escreve o nome (inteiro e, se não achar, só o primeiro nome). O quadro diz o que foi feito.
  async function procurarFuncionario(alvo, ativo0) {
    if (!ativo0()) return;
    const gen = barra.gen = (barra.gen || 0) + 1, ativo = () => ativo0() && !!barra && barra.gen === gen;     // uma procura por vez
    if (laco) clearInterval(laco);
    Object.assign(barra, { t0: Date.now(), el: null, rolou: false, diag: '', pagina: 0, paginando: false, soExato: true, parecida: null });
    procurar(); laco = leve(procurar, 250);
    await ateMs(() => barra && barra.el, 2500, ativo);      // a grade termina de carregar (sai antes se já achou)
    if (!ativo() || barra.el) return;
    const pag = lerPaginacao();
    if (!(pag && pag.total > 1)) setTimeout(() => { if (ativo() && barra && !barra.el) barra.soExato = false; }, 6000);
    if (pag && pag.total > 1 && (acharProxima() || acharIrAPagina())) {
      barra.paginando = true;
      const d = barra.diagPag = { total: pag.total, ir: !!acharIrAPagina(), proxima: !!acharProxima(), trocou: 0, naoTrocou: 0, modo: acharProxima() ? 'seta' : 'ir' };
      const esperarPagina = async (n, antes) => {        // até 7,5 s: a paginação mostra a página n e a lista muda
        for (let t = 0; t < 75 && ativo(); t++) { await esperaMs(100); const p = lerPaginacao(); if (p && p.atual === n && assinaturaTela() !== antes) return true; }
        return false;
      };
      const pelaSeta = async n => {                         // "Primeira página" se precisa voltar; depois "Próxima página" até a n
        let p = lerPaginacao(); if (!p) return false;
        if (p.atual > n) { const b = acharNavPagina('primeira'); if (!b) return false; const a = assinaturaTela(); clicarNavegacao(b); if (!(await esperarPagina(1, a))) return false; p = lerPaginacao(); }
        for (let g = 0; p && p.atual < n && g < 500 && ativo(); g++) {
          const b = acharProxima(); if (!b) return false;
          const a = assinaturaTela(), proxima = p.atual + 1; clicarNavegacao(b);
          if (!(await esperarPagina(proxima, a))) return false;
          p = lerPaginacao();
        }
        return !!p && p.atual === n;
      };
      const irPara = async n => {                           // pela seta e, se não der, pelo "Ir a página" (ou o contrário, o que funcionou por último)
        for (const modo of d.modo === 'seta' ? ['seta', 'ir'] : ['ir', 'seta']) {
          if (!ativo()) return false;
          if (modo === 'seta' ? await pelaSeta(n) : (await (async () => { const a = assinaturaTela(); return irParaPagina(n) && esperarPagina(n, a); })())) { d.modo = modo; d.trocou++; return true; }
        }
        d.naoTrocou++; return false;
      };
      const olharPagina = async n => {                      // o nome exato nesta página (o parecido fica guardado para o fim)
        for (let t = 0; t < 4 && ativo() && !barra.el; t++) {      // 0.45.8: 4 olhadas de 100 ms (antes 4 de 300 ms) por página
          const el = acharNaTela(alvo.destaque, true, 2);
          if (el) { barra.el = el; barra.pagina = n; barra.rolou = true; try { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) { /* sem rolagem */ } return; }
          if (!barra.parecida) { const q = acharNaTela(alvo.destaque, true, 1); if (q) barra.parecida = { pagina: n, texto: textoEl(q).slice(0, 60) }; }
          await esperaMs(100);
        }
      };
      try {
        await olharPagina(pag.atual);
        for (let i = 1; i < pag.total && ativo() && !barra.el; i++) {
          const n = ((pag.atual - 1 + i) % pag.total) + 1;
          estadoBusca('', `Procurando ${alvo.destaque} na página ${n} de ${pag.total}…`);
          if (!(await irPara(n))) { barra.diag = `não consegui ir à página ${n} (nem pela seta nem pelo "Ir a página")`; break; }
          await esperaMs(120);                               // a lista termina de desenhar (a olhada seguinte ainda repete 4x)
          await olharPagina(n);
        }
      } finally { if (barra) { barra.paginando = false; if (barra.el && !barra.pagina) barra.pagina = (lerPaginacao() || {}).atual || 0; } }
      if (!ativo() || barra.el) return;
      if (laco) { clearInterval(laco); laco = null; }
      barra.soExato = false;
      if (barra.parecida) {      // nenhum com o nome exato: volta ao mais parecido (outro formato ou nome mais longo) e avisa
        const pq = barra.parecida;
        estadoBusca('', `Voltando à página ${pq.pagina}, a do nome mais parecido…`);
        barra.paginando = true; const foi = await irPara(pq.pagina); if (barra) barra.paginando = false;
        if (!ativo()) return;
        if (foi) { Object.assign(barra, { t0: Date.now(), el: null, rolou: false, pagina: pq.pagina }); laco = leve(procurar, 700); procurar(); return; }
        return estadoBusca('no', `Não achei exatamente ${alvo.destaque}. O mais parecido está na página ${pq.pagina}: "${pq.texto}". Confira antes de corrigir.`);
      }
      estadoBusca('no', `Não achei ${alvo.destaque} nas ${pag.total} páginas da lista. [${[barra.diag, parecidoNaTela(alvo.destaque)].filter(Boolean).join('; ')}]`);
      return mostrarDiagnostico();
    }
    const buscar = (valor, rotulo) => {
      if (!ativo() || !barra || barra.el) return false;
      const campo = acharCampoBusca(true);
      if (!campo) { barra.diag = pag ? `lista com ${pag.total} página(s), sem "Ir a página" nem busca` : 'sem campo de busca na tela'; return false; }
      preencherBusca(campo, valor); barra.t0 = Date.now();
      barra.diag = `busca "${(dicaCampo(campo) || 'sem nome').slice(0, 30)}" com ${rotulo}`;
      return true;
    };
    if (!buscar(alvo.destaque, 'o nome inteiro')) return;
    await esperaMs(5000);
    if (ver.partesDoNome(alvo.destaque).length >= 2) buscar(alvo.destaque.split(/\s+/)[0], 'o nome inteiro e depois o primeiro nome');
  }
  async function roteiroNotif(alvo) {
    const id = ++roteiroId, ativo = () => !!barra && barra.alvo === alvo && id === roteiroId;
    const espera = ms => new Promise(r => setTimeout(r, ms));
    const ate = async (fn, ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (!ativo()) return null; const x = fn(); if (x) return x; await espera(150); } return null; };
    const e404 = () => ver.ehPagina404(textoProfundo());
    const caminho = u => { try { return new URL(u).pathname.replace(/\/+$/, ''); } catch (e) { return '?'; } };
    let aprendido = null; try { aprendido = (await chrome.storage.local.get('monitor-url-notif2'))['monitor-url-notif2'] || null; } catch (e) { /* sem storage */ }
    const aqui = () => location.pathname.replace(/\/+$/, '');
    const naTela = () => (alvo.url !== ver.PORTAL_INICIO && aqui() === caminho(alvo.url)) || (aprendido && aprendido.url && aqui() === caminho(aprendido.url));
    estadoBusca('', 'Abrindo o Portal do Cliente…');
    const cfg = await ate(() => acharItem(ver.ehMenuConfig), 20000);
    if (!ativo()) return;
    let deu404 = false;
    if (naTela()) {          // o endereço aprendido: procura o funcionário e vigia a página; deu "Página não encontrada", volta pelo menu
      procurarFuncionario(alvo, ativo);
      const r = await ate(() => (e404() ? 'erro' : barra && barra.el ? 'achou' : null), 6000);
      if (r !== 'erro') return;
      deu404 = true; if (barra) barra.gen = (barra.gen || 0) + 1;      // para a procura desta página de erro
      if (laco) { clearInterval(laco); laco = null; }
    }
    if (!cfg) return estadoBusca('no', `Não achei o menu Configurações do Portal do Cliente. Abra Configurações › Notificações do Escritório e procure pelo nome (já copiado). [detalhe: ${vistos.sombras} componentes, ${vistos.quadros} quadros]`);
    estadoBusca('', 'Abrindo Configurações…');
    let item = acharItem(ver.ehMenuNotif);
    if (!item) { clicarNavegacao(cfg); item = await ate(() => acharItem(ver.ehMenuNotif), 5000); }
    if (!ativo()) return;
    if (!item) return estadoBusca('no', `Abri Configurações, mas não achei as notificações do escritório. Clique nelas e procure pelo nome (já copiado). [detalhe: ${vistos.sombras} componentes, ${vistos.quadros} quadros]`);
    estadoBusca('', `Abrindo ${textoEl(item)}…`);
    const antes = location.href; clicarNavegacao(item);
    await ate(() => location.href !== antes, 5000); await espera(250);
    if (!ativo()) return;
    if ((location.href !== antes || deu404) && !e404()) {        // guarda o endereço verdadeiro da tela (e se ele só abre pelo menu)
      const mesma = aprendido && aprendido.url && caminho(aprendido.url) === aqui();
      const pessoa = mesma && aprendido.pessoa ? aprendido.pessoa : '';
      // o Portal do Cliente real só abre esta tela pelo menu: o endereço direto dá "Página não encontrada" (30/11/2026). Lembrado, o
      // "Ver no portal" não tenta mais o endereço direto (vai pelo Portal e pelo menu)
      const direto = !(mesma && (deu404 || aprendido.direto === false));
      try { chrome.storage.local.set({ 'monitor-url-notif2': { url: semIds(location.href), pessoa, em: Date.now(), fonte: 'menu', direto } }); } catch (e) { /* sem storage */ }
    }
    estadoBusca('', 'Procurando na tela do Onvio…');
    procurarFuncionario(alvo, ativo);
  }
  async function verNoPortal(bruto) {
    if (!vivo()) return avisarOrfao();
    if (!ver) { try { ver = await import(chrome.runtime.getURL('src/ver-portal.js')); } catch (e) { return; } }
    const alvo = ver.alvoSeguro(bruto); if (!alvo) return;
    // com rascunho ou tela já no padrão, a extensão FICA aberta (com o aviso de carregando) e só sai quando a tela de baixo está pronta
    // alvo.ficar (0.45.4): a extensão não sai da frente; o Onvio vai até o item por baixo e a barra aparece quando a pessoa fecha a extensão
    // 0.45.6 (Josué 02/12/2026: "voltou a sair da tela que eu tava"): em TODO pedido a extensão fica na frente, na tela em que a pessoa estava, até o Onvio de baixo
    // estar pronto; só então sai (liberarCobertura). Nada de sair antes de a tela do Onvio estar à mostra.
    origemCamada = alvo.origem || '';
    ultimoVer = { k: alvo.k, id: alvo.id, rascunho: !!(alvo.rascunho || alvo.acao), arq: alvo.destaque || '', pasta: pastaDe(alvo), em: Date.now() };
    if (alvo.ficar) { /* fica como está */ } else mostrarCobertura('Abrindo o Onvio…', true);
    // notificações sem endereço aprendido e já no Portal do Cliente: não recarrega, vai pelo menu desta página mesmo
    const modo = alvo.roteiro === 'notif' && ver.ehPortal(location.pathname) && alvo.url === ver.PORTAL_INICIO ? 'ficar' : ver.comoNavegar(location.href, alvo.url);
    // vai direto, sem perguntar (Josué, 27/11/2026: "nada ainda"): se uma leitura estava andando nesta aba, ela solta a vez ao sair e recomeça depois
    // Onvio Gestão (/staff/): trocar só o trecho depois do # não refaz a seleção da empresa e da pasta (a tela de Documentos abre vazia,
    // diagnóstico de 30/11/2026); então muda o endereço e **recarrega a página**, como uma abertura nova
    const recarregar = modo === 'abrir' || (modo === 'hash' && /^\/staff(\/|$)/i.test(location.pathname));
    mostrarBarra(alvo, recarregar);
    if (recarregar) {
      try { await chrome.storage.local.set({ [ver.CHAVE_VER]: { alvo, em: Date.now() } }); } catch (e) { /* sem storage: a barra não volta depois da recarga */ }
      if (modo === 'hash') { location.hash = new URL(alvo.url).hash; setTimeout(() => location.reload(), 150); }
      else location.assign(alvo.url);
    } else if (modo === 'hash') location.hash = new URL(alvo.url).hash;
  }
  // Depois da recarga que o "Ver no portal" pediu, a barra volta sozinha nesta página (até 2 min).
  import(chrome.runtime.getURL('src/ver-portal.js')).then(async m => {
    ver = m;
    const g = (await chrome.storage.local.get(m.CHAVE_VER))[m.CHAVE_VER];
    if (g && m.pedidoValeAqui(g, location.href)) { const a = m.alvoSeguro(g.alvo); if (a) { origemCamada = a.origem || ''; ultimoVer = { k: a.k, id: a.id, rascunho: !!(a.rascunho || a.acao), arq: a.destaque || '', pasta: pastaDe(a), em: Date.now() }; if (a.ficar) abrir({ k: a.k, id: a.id }); else mostrarCobertura('Procurando o item no Onvio…', true); mostrarBarra(a); } }
  }).catch(() => { /* extensão atualizada */ });

  // A aba diz o estado (como a do Control Onvio): número de pendências NOVAS ainda não vistas (histórico, fase 6; só mostra, quem marca como vista
  // é o painel) e a leitura em andamento. Faixa da esquerda: vermelha com novas, laranja lendo, azul em dia. Novas chegando: a aba sai por 4 s.
  const sub = root.getElementById('bs'), dica = 'Hub de Monitoramento (Alt+Shift+M)';
  let nNovas = null, lendo = false, msgLeitura = '', tMostra = null;
  const plural = (n, a, b2) => `${n > 99 ? '99+' : n} ${n === 1 ? a : b2}`;
  function atualizarAba() {
    const n = nNovas || 0;
    b.classList.toggle('novas', n > 0); b.classList.toggle('lendo', lendo && !n);
    nBadge.hidden = !n; nBadge.textContent = n > 99 ? '99+' : String(n);
    sub.textContent = n ? plural(n, 'pendência nova', 'pendências novas') + (lendo ? ' · lendo…' : '') : lendo ? 'Lendo o Onvio…' : 'Portal do Cliente';
    b.title = `${dica}${n ? `\n${plural(n, 'pendência nova', 'pendências novas')}` : ''}${msgLeitura ? `\n${msgLeitura}` : ''}`;
  }
  const marcaNovas = h => {
    const n = ((h && h.novas) || []).filter(x => !x.visto).length, antes = nNovas;
    nNovas = n; atualizarAba();
    if (antes !== null && n > antes && !matchMedia('(prefers-reduced-motion: reduce)').matches) { b.classList.add('mostra'); clearTimeout(tMostra); tMostra = setTimeout(() => b.classList.remove('mostra'), 4000); }
  };
  try {
    chrome.storage.local.get('monitor-historico').then(r => marcaNovas(r['monitor-historico']));
    chrome.storage.onChanged.addListener((ch, area) => { if (area === 'local' && ch['monitor-historico']) marcaNovas(ch['monitor-historico'].newValue); });
  } catch (e) { /* sem storage */ }
  // Leitura automática do Onvio em segundo plano (sem clique). O andamento aparece na aba (faixa laranja e "Lendo o Onvio…") e na dica.
  function estado(e) {
    lendo = e.estado === 'rodando';
    msgLeitura = e.estado === 'rodando' ? `Lendo o Onvio: ${e.msg || ''}` : e.estado === 'ok' ? (e.msg || '') : e.estado === 'cliente' ? '' : `Leitura: ${e.msg || e.estado}`;
    atualizarAba();
  }
  // A leitura do Onvio só começa em página do Onvio (no Gestta quem lê é src/gestta-auto.js).
  if (!NO_GESTTA) import(chrome.runtime.getURL('src/auto-coleta.js')).then(m => m.iniciar({ onEstado: estado })).catch(() => { /* leitura automática indisponível */ });
})();
