# Testes de ponta a ponta da camada sobre o Onvio

Rodam a extensão de verdade num Chromium, sobre uma página **simulada** do Onvio (`pagina-onvio.html`) e uma API simulada: nenhuma chamada vai ao Onvio real e nenhum dado de cliente é usado.
Não fazem parte do `npm test` (precisam do Playwright e de um Chromium; o `npm test` não tem dependências).

```bash
# uma vez: npm i -g playwright (ou use o Playwright que já estiver no ambiente)
NODE_PATH=$(npm root -g) node tests/e2e/ver-no-onvio.e2e.cjs
```

Variáveis: `EXT` (pasta da extensão; padrão a raiz do repositório) e `SAIDA` (pasta das capturas de tela; padrão a pasta temporária).

`ver-no-onvio.e2e.cjs` confere o fluxo inteiro: Corrigir, "Ver no Onvio", a extensão na frente com o Renomear aberto durante a espera, o Onvio recarregando e abrindo o renomear com o nome novo, e o Voltar caindo na mesma linha com **uma** confirmação aberta. Falha (código de saída diferente de zero) se algo sair do esperado.
