# Mapear: tirar a permissão "anexar documentos não reconhecidos" no Gestta

Pedido do Josué (30/11/2026): "quero que coloque uma função na qual tire a permissão desses analistas que estão com a permissão".

Hoje a extensão só **lê** o Gestta. Tirar a permissão é escrita nova, então antes de ligar o botão é preciso saber, de uma remoção feita à mão:

1. qual é a permissão certa (o nome interno que o Gestta usa);
2. qual chamada o Gestta faz ao salvar (método, endereço com `{id}` e os nomes dos campos do corpo: se manda o cadastro inteiro ou só as permissões).

O modo "Aprender chamadas" registra só método, rota sem ids e nomes/tipos dos campos; nunca valores, cabeçalhos nem token.

## Roteiro (no Chrome, com o Gestta logado como administrador)

1. No painel da extensão: **Coleta do Onvio › Gestta › Aprender chamadas (2 h)**.
2. No Gestta, abra o cadastro de **um** analista da lista "Anexar não reconhecidos" (Funcionários › editar › permissões).
3. Desmarque **só** a permissão de anexar documentos não reconhecidos e clique em **Salvar**.
4. Volte ao painel: **Coleta do Onvio › Gestta › Ver chamadas observadas** e copie o texto.
5. Ainda em Coleta › Gestta, clique em **Testar leitura do Gestta** e copie o relatório (traz os nomes das permissões, sem dizer de quem).
6. Mande os dois textos e um print da tela de permissões do Gestta (com o nome da opção que foi desmarcada).

## Depois do mapeamento (o que será feito)

- Botão **Tirar a permissão** em cada linha e **Tirar de todos** em lote, sempre com confirmação na tela, um funcionário por vez.
- Antes de cada um, a extensão relê o cadastro e só tira essa permissão (nunca mexe em outra, nunca em administrador).
- Para na primeira recusa do Gestta (401/403); registro do que foi feito para desfazer.
- Teste com o Gestta simulado antes de ir para o uso.

## Resultado do mapeamento (30/11/2026)

Chamada observada ao salvar: `PUT /admin/v2/company/user/{id}/permission` [200], corpo `permission: lista` (lista de textos: a lista inteira de permissões da pessoa, sem a desmarcada); a resposta devolve o cadastro com `permissions`. Ligado na 0.42.0 (`src/gestta-permissao.js`, testes em `tests/gestta-permissao.test.mjs`). O nome exato da permissão ainda é o achado pelo nome (ou escolhido em Coleta): a confirmação mostra o nome antes de qualquer gravação.
