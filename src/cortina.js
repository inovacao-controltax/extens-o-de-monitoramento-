// Cortina (0.43.1, Josué 30/11/2026: "quando você clica [em Corrigir e ver rascunho] tem uma transição onde a tela fica branca e depois
// aparece a tela da extensão, quero que tire isso"). A Gestão do Onvio precisa recarregar a página para abrir a empresa e a pasta certas;
// durante a recarga, tudo some até o script principal (document_idle) recriar o painel, e o painel ainda carrega em branco. Este script
// roda no COMEÇO do carregamento (document_start) e, se há um "Ver no portal" com rascunho ou tela no padrão em andamento, pinta na hora
// o fundo da extensão (trilho escuro, fundo e o anel girando) por cima de tudo. Quem tira é o overlay.js, quando o painel já está desenhado
// (ou quando a preparação termina); se nada acontecer, ela sai sozinha em 20 s. Só desenha: não lê a página nem guarda nada.
(() => {
  if (window.top !== window || document.getElementById('controlmon-cortina')) return;
  let pronto = false;
  try {
    chrome.storage.local.get(['monitor-ver', 'monitor-tema']).then(r => {
      const g = r && r['monitor-ver'];
      if (!g || !g.alvo || !(g.alvo.padrao || g.alvo.rascunho) || typeof g.em !== 'number' || Date.now() - g.em > 120000) return;
      const t = r['monitor-tema'], claro = t === 'light' || (t !== 'dark' && matchMedia('(prefers-color-scheme: light)').matches);
      const fundo = claro ? '#FFFFFF' : '#131A21', aro = claro ? 'rgba(60,101,155,.25)' : 'rgba(140,198,236,.25)', ponta = claro ? '#3C659B' : '#8CC6EC';
      const trilho = claro ? 'linear-gradient(180deg,#0E151B 55%,#271412 100%)' : 'linear-gradient(180deg,#080D11 55%,#3B1513 100%)';
      const d = document.createElement('div');
      d.id = 'controlmon-cortina'; d.setAttribute('aria-hidden', 'true');
      d.style.cssText = `position:fixed;inset:0;z-index:2147483646;background:${fundo};transition:opacity .15s ease;pointer-events:auto`;
      d.innerHTML = `<style>@keyframes ctmGira{to{transform:rotate(360deg)}}@media (prefers-reduced-motion:reduce){#controlmon-cortina i{animation-duration:3s!important}}</style>
        <div style="position:absolute;inset:0 auto 0 0;width:72px;background:${trilho}"></div>
        <i style="position:absolute;left:calc(50% + 36px);top:50%;width:28px;height:28px;margin:-14px 0 0 -14px;border-radius:50%;border:3px solid ${aro};border-top-color:${ponta};animation:ctmGira .8s linear infinite"></i>`;
      (document.documentElement || document).appendChild(d);
      setTimeout(() => { if (!pronto && d.isConnected) d.remove(); }, 20000);
    }).catch(() => {});
  } catch (e) { /* extensão atualizada: sem cortina */ }
  // o overlay avisa que o painel já está desenhado (ou que a preparação acabou): a cortina some suavemente
  document.addEventListener('controlmon-cortina-sai', () => {
    pronto = true; const d = document.getElementById('controlmon-cortina'); if (!d) return;
    d.style.opacity = '0'; setTimeout(() => d.remove(), 180);
  });
})();
