# Painel (hub/): mapa dos módulos

O `hub/hub.js` tinha 1.424 linhas. Desde a 0.45.28 ele é só o ponto de entrada (cerca de 115 linhas: liga os botões, a camada por cima do Onvio, o carregamento inicial e os avisos do armazenamento) e a lógica mora nos módulos ao lado. O comportamento é o mesmo.

| Módulo | O que tem |
|---|---|
| `estado.js` | **Todo o estado mutável** do painel num objeto só (`E.cfg`, `E.snap`, `E.corrigindo`…). Nenhum módulo declara `let` solto no topo. |
| `util.js` | Peças puras: escape de HTML, formatação, ícones, selos, o sinal `camada`. É folha: não importa outro módulo do painel. |
| `abas.js` | As abas (`TABS`, `KEYS`) e o estado de navegação (`state`). |
| `fontes.js` | De onde vêm os dados: leitura real ou exemplo, `recompute`, filtros (`data`), o que falta ler (`falta`), leitura de permissões. |
| `alvos.js` | Alvos do "Ver no portal": endereço no Onvio, botões de ação por linha e a volta à linha. |
| `modais.js` | Janelas da correção de nomes (modificações feitas, arquivo na janela, digitar a competência). |
| `ui.js` | Cartão de andamento, aviso rápido (`toast`), selo da barra, menu lateral. |
| `telas.js` | As telas: tabelas, Hoje, Envios, blocos de cada aba, `render` e `go`. |
| `correcoes.js` | As rodadas de correção no Onvio e no Gestta, o histórico e o desfazer. |
| `veraqui.js` | A gaveta "Ver aqui". |
| `dialogos.js` | Silenciar, aviso ao cliente, alertas, exportar CSV. |
| `ciclo.js` | O ciclo de redesenho (espera quem está mexendo, guarda rolagem). |
| `config-view.js`, `coleta-view.js`, `tema.js` | Telas de Configurações e Coleta; tema. |

## Regras para mexer

1. **Estado novo vai em `estado.js`** (`E.nome`), nunca como `let` no topo de um módulo (o teste `tests/hub-modulos.test.mjs` falha).
2. **Nada de importar o `hub.js`** a partir de outro módulo: ele é a entrada, não uma biblioteca.
3. **Só o `util.js` pode ser usado na carga** (fora de funções) por outro módulo. Os módulos se importam em ciclo (uma tela chama a outra), o que é seguro porque as chamadas só acontecem depois do carregamento; um valor calculado **na carga** a partir de outro módulo (por exemplo `const X = outro.Y.map(...)` no topo) quebra por causa da ordem de avaliação.
4. Depois de mover código, rodar: `eslint src hub` (nome indefinido), `npm test` (confere que todo `import` aponta para um nome exportado) e os testes de ponta a ponta (`tests/e2e/`).
