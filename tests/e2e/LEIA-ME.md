# Testes de ponta a ponta da camada sobre o Onvio

Rodam a extensão de verdade num Chromium, sobre uma página **simulada** do Onvio (`pagina-onvio.html`) e uma API simulada: nenhuma chamada vai ao Onvio real e nenhum dado de cliente é usado.
Não fazem parte do `npm test` (precisam do Playwright e de um Chromium; o `npm test` não tem dependências).

```bash
# uma vez: npm i -g playwright (ou use o Playwright que já estiver no ambiente)
NODE_PATH=$(npm root -g) node tests/e2e/ver-no-onvio.e2e.cjs
```

Variáveis: `EXT` (pasta da extensão; padrão a raiz do repositório) e `SAIDA` (pasta das capturas de tela; padrão a pasta temporária).

`ver-no-onvio.e2e.cjs` confere o fluxo inteiro: Corrigir, "Ver no Onvio", a extensão na frente com o Renomear aberto durante a espera, o Onvio recarregando e abrindo o renomear com o nome novo, e o Voltar caindo na mesma linha com **uma** confirmação aberta. Falha (código de saída diferente de zero) se algo sair do esperado.

`painel.e2e.cjs` semeia uma leitura simulada (arquivos, pastas, notificações e permissões do Gestta) e percorre todas as abas do painel, a gaveta "Ver aqui" de cada uma e a confirmação de cada correção (abrindo e cancelando, sem escrever nada). Falha se aparecer erro de página ou se uma aba esperada vier vazia. É a rede de proteção para reorganizar o `hub/hub.js`.

Verificação estática: `eslint src hub` (config em `eslint.config.mjs`) acusa nome indefinido, duplicado ou usado antes de existir, o que `node --check` não pega ao mover código entre módulos.
