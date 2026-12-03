# Hub de Monitoramento do Portal

Extensão Chrome (Manifest V3) para a ControlTax acompanhar o uso do Portal do Cliente.
Plano por fases em `docs/ROADMAP.md`.

## Testar
`chrome://extensions` → Modo do desenvolvedor → **Carregar sem compactação** → escolha esta pasta → clique no ícone da extensão.

**Para atualizar sem perder o que já foi lido:** troque os arquivos **dentro da mesma pasta** e clique em **Recarregar** (↻) no cartão da extensão em `chrome://extensions`; depois recarregue (F5) as abas do Onvio. Remover a extensão ou carregar outra pasta conta como instalação nova: o Chrome apaga o que ela guardou (lista de treinados do Hub, notificações, solicitações, endereços aprendidos) e tudo é lido de novo.

## Visual
Segue o design system do Control Hub (`inovacao-controltax/control-hub`): `hub/tokens.css` é cópia de `tokens.css` de lá, e todo CSS usa só `var(--...)`. Ao mudar o design lá, atualize a cópia aqui.

## Por cima do Onvio
Com o Onvio aberto (https://onvio.com.br, usuário do **escritório**) aparece uma **bolinha vermelha "C"** no canto da página. Clique nela, no ícone da extensão ou use **Alt+Shift+M** para abrir o hub por cima da tela inteira. **Esc** ou **×** fecha; a coleta continua por trás se estiver rodando. A bolinha se arrasta.
Regras: nunca abre sozinha, só abre com clique de verdade (um script da página não consegue abrir), não existe na visão do cliente (`/clientcenter`), não lê a página. Fora do Onvio, o ícone abre o hub numa guia.

## Leitura ao vivo (sem clicar em nada)
Assim que uma página do Onvio (visão do escritório) abre, a extensão começa a ler o portal em segundo plano. Você usa o Onvio normalmente e o painel **cresce ao vivo**:
- **Primeiro dado real em poucos segundos** (depois da 1ª empresa lida); enquanto lê, o painel nunca mostra os números de exemplo.
- **4 empresas ao mesmo tempo** (e as páginas da lista de empresas também em paralelo); as **empresas treinadas são lidas primeiro**.
- **Atualização contínua:** depois da leitura completa, as empresas treinadas são relidas a cada 10 min (poucas chamadas); a leitura completa se repete a cada 6 h.
- O andamento aparece na dica da bolinha ("Lendo o Onvio: 12 de 1056") e no painel; o número no ícone atualiza sozinho.
- Só leitura (GET, lista fechada), com pausa. Só desce nos projetos Pessoal, Fiscal, Contabilidade e Financeiro; os demais entram só pelo nome. Se o Onvio pedir calma (429), espera e segue. Para sozinha com acesso de cliente ou sessão caída (tenta de novo em 30 min). Uma trava impede duas abas lendo ao mesmo tempo.
- Para desligar: Coleta do Onvio › desmarcar "Ler o Onvio sozinho".
- **Avisos do Chrome com o painel fechado (0.44.0):** em Configurações › **Avisos do Chrome**, clique em *Ligar os avisos* (o Chrome pede a permissão de notificações). A extensão avisa quando surge uma pendência **nova**: cliente treinado que passou do prazo sem usar o portal, permissão indevida no Gestta, arquivo fora do padrão, pasta fora da estrutura, funcionário fora do padrão de notificações e leitura do Onvio parada há mais de 12 h. Sem insistência: cada pendência avisa uma vez, no máximo um aviso por intervalo (30 min a 4 h), só em dia útil das 8h às 18h (ajustável), e o que já existia ao ligar não vira aviso. Resumo do dia opcional. Clicar no aviso abre o painel. *Enviar um aviso de teste* mostra como fica.
- **Ver aqui, sem sair da extensão (0.45.0):** o olho de cada linha abre uma gaveta dentro da extensão com o detalhe do item (arquivos da pasta, conteúdo da pasta, diferenças de notificação, últimos envios) e os mesmos botões de correção; *Ver o arquivo aqui* abre o PDF ou a imagem na própria gaveta (leitura só, nada é guardado). Esc fecha só a gaveta. Na janela de digitar a competência há *Ver no Onvio* (abre o arquivo ali mesmo) e a lista de *Modificações feitas* naquela empresa (0.45.1). O anel de carregamento do topo saiu. O olho existe em todas as abas com itens, inclusive Permissões e os próximos passos do Hoje (0.45.2). *Ver no Onvio* (0.45.3), nas confirmações, na janela de digitar e na gaveta, leva a página do Onvio por baixo até o item, com a barra do que vai mudar.
- **Quem enviou o arquivo:** o Onvio só informa o identificador do autor. É do escritório quem envia para muitas empresas diferentes (ou o usuário logado); cliente quem aparece em poucas. Heurística; o identificador não é guardado.
- **Não altera nada** no Onvio nem no Control Onvio: só lê, e a bolinha vive num elemento próprio (Shadow DOM). Se ela cobrir algo, arraste-a.

## Ler o Onvio (Fase 4c)
1. Abra https://onvio.com.br numa aba e entre com o usuário do **escritório**.
2. Abra o hub por cima (bolinha) e vá em **Coleta do Onvio** (ou o botão **Coletar do Onvio**), clique em **Testar leitura**. O relatório mostra só nomes de campos e contagens (sem nomes de empresas).
3. Clique em **Coletar agora** (comece com 20 empresas; 0 lê todas). O painel passa a mostrar "Dados do Onvio" e o ícone da extensão mostra o número de pendências.
   Opcional: **Coletar sozinho ao abrir** (desligado de fábrica) coleta ao abrir por cima do Onvio quando os dados têm mais de 6 h.

Regras de segurança: só leitura (GET), lista fechada de rotas (`src/onvio-reader.js`), nada de token ou cookie passa pela extensão, uma empresa por vez com pausa, recusa acesso de cliente. Os dados ficam só no navegador; "Apagar dados coletados" remove tudo.

### A conferir no Onvio real
- Qual campo diz quem enviou o arquivo (hoje há uma heurística; se nada for reconhecido o painel avisa).
- Se os projetos do cliente são mesmo os departamentos (Pessoal, Fiscal...) e se o id da folha serve nos documentos.
- Se a lista de CND traz todas as empresas e o CNPJ.

## Gestta · notificações desativadas (Fase 5)
Com uma aba do **Gestta** aberta e logada, a extensão lê os funcionários sozinha (na abertura e a cada 60 min) e o monitor **Notificações** lista quem tem tarefas ativas mas está com o aviso de tarefa nova desligado.
- **Só leitura** e lista fechada: perfil, lista de funcionários, cadastro de um funcionário e a busca de tarefas (só o total, para contar). 
- **Única escrita no Gestta (0.42.0): tirar e devolver a permissão de anexar documentos não reconhecidos**, só pelo `PUT admin/v2/company/user/{id}/permission` (lista fechada em `src/gestta-permissao.js`), com confirmação na tela, um por vez, relendo o cadastro antes, só essa permissão e nunca em administrador.
- **O token do Gestta nunca sai da página** (a leitura roda dentro dela). Do cadastro do funcionário, tentativas e último login **nunca** são lidos nem guardados; ficam só nome, e-mail interno, setor, quantas tarefas ativas, o sim/não da notificação e o sim/não da permissão de **anexar documentos não reconhecidos** (0.41.0). Das outras permissões, só os nomes das que existem no Gestta, sem dizer de quem.
- **Campo da notificação:** o mapeamento do Control Onvio não diz onde o Gestta guarda esse aviso. A extensão procura sozinha campos verdadeiro/falso de notificação no cadastro e só decide se houver um candidato claro; senão avisa e nunca chuta. Em **Coleta do Onvio › Gestta**: **Testar leitura do Gestta** (relatório só com nomes de campos), campo manual e **Aprender chamadas (2 h)**, que registra, enquanto você navega no Gestta, só o método, a rota sem ids e os **nomes** dos campos das chamadas da própria tela (nunca valores, cabeçalhos ou token).
- Para achar o campo: ligue "Aprender chamadas", abra no Gestta Configure › Funcionários › um funcionário › notificações (sem salvar nada) e use "Ver chamadas observadas".
- A bolinha da extensão também aparece no Gestta (canto inferior direito, arrastável) e abre o painel por cima dele. A leitura do Onvio só roda em página do Onvio.
- **Usuário sem departamento:** se o seu usuário no Gestta não tem departamento vinculado, a busca de tarefas pode vir zerada para todos. O diagnóstico e o painel avisam ("Nenhum funcionário aparece com tarefas ativas"); entre com um gestor/administrador ou peça para vincular um departamento.
- Se o Gestta recusar o cadastro de funcionários (403), o painel diz que falta acesso; a extensão não pré-julga o papel da pessoa.

## Notificações do escritório (Onvio)
O liga/desliga de notificação de cada funcionário fica no **Onvio** (Configurações › Notificações dos usuários do escritório): "A cada nova Solicitação de Serviço › via e-mail / via sistema". Detalhes em `docs/onvio-notificacoes.md`.
Para a extensão aprender a ler essa tela: **Coleta do Onvio › Aprender chamadas do Onvio (2 h)**, abra a tela e o lápis de um funcionário (sem salvar), e use **Ver chamadas observadas do Onvio**. O modo aprender registra só método, rota sem ids e **nomes** de campos (nunca valores, token ou cabeçalhos), só roda enquanto ligado e não toca em `fetch`/XHR da página antes disso.

**Testar leitura das notificações** (Coleta do Onvio › Notificações do escritório): lê a equipe ativa e, de uma amostra, a configuração de notificação de cada funcionário (só GET, 2 rotas observadas no portal) e mostra códigos, nomes de campos e contagens sim/não por campo, nunca valores por pessoa. É o passo que descobre o formato da resposta para o monitor.

## Clientes treinados direto do Hub
Veja `docs/hub-ligacao.md`: em Configurações › Puxar do Control Hub, a extensão traz as empresas 100% treinadas e com contato.

- **Sem tela vazia entre o preto e a tela certa, e busca mais rápida (0.45.8, Josué 02/12/2026: "fica preta, aparece o Hoje e depois a tela que eu estava"; "ele demora muito para achar o arquivo"):** o painel avisava a camada de que estava pronto logo ao nascer, antes de ler os dados; a cortina saía e aparecia o Hoje vazio por segundos. Agora ele já nasce na tela de origem (`?origem=`) e só avisa depois do 1º desenho de verdade (`__cabLiberar`). A busca do arquivo olha a tela ~8x por segundo (antes 2 a 4x), espera 100 ms (antes 300 ms) por olhada e pela troca de página, e 120 ms (antes 400 ms) depois de trocar.
- **Botões da confirmação dentro do bloco (0.45.9, Josué 02/12/2026: "o ver arquivo aqui está saindo pra fora do bloco"):** com 4 botões a fileira passava da janela de 440 px; agora a janela com 4 botões tem até 560 px e a fileira quebra a linha se faltar espaço.
- **Voltar já com o "Renomear" aberto (0.45.10, Josué 02/12/2026: "quero que ele volte para a tela e para o arquivo que eu cliquei em renomear com o bloco aberto"):** quem foi conferir o rascunho do renomear no Onvio e aperta Voltar cai na mesma aba, na linha do arquivo, com a confirmação "Renomear?" aberta; só falta apertar Renomear (continua pedindo a confirmação de sempre).
- **Ver aqui / Ver no Onvio em todas as confirmações (0.45.11, Josué 02/12/2026: "a função ver onvio em todas as abas com os mesmos funcionamentos"):** a confirmação de enviar UMA pasta para a lixeira ganhou "Ver aqui" (gaveta com o conteúdo) e "Ver no Onvio" (a tela do Onvio por baixo vai até a pasta, com a extensão na frente até estar pronto); a de tirar a permissão no Gestta ganhou "Ver aqui" (o Gestta não tem tela de "Ver no Onvio").
- **Leitura sem identificador volta a ser lida inteira (0.45.12, Josué 02/12/2026: "você tirou o botão de renomear"):** a leitura incremental reaproveitava os arquivos da leitura anterior; uma leitura guardada antes de os identificadores existirem (`docId`, `pastaId`) ficava assim para sempre e o painel dizia "Sem identificador do arquivo (leia de novo)" em todas as linhas, sem o botão Corrigir. Agora uma leitura guardada com algum arquivo sem identificador não é reaproveitada: a próxima leitura (sozinha ou pelo Coletar do Onvio) lê tudo de novo e os botões voltam.
- **Voltar fica no arquivo que você escolheu (0.45.13, Josué 02/12/2026: "não ta abrindo no arquivo que eu selecionei… já falei 3 vezes"):** com a leitura ao vivo andando, os redesenhos seguintes devolviam a lista ao alto e a linha mudava de lugar; e, se os dados ainda chegavam, a linha não era achada. Depois de voltar do Onvio, a linha do arquivo é recentrada a cada redesenho por 12 s (até você rolar ou clicar) e a busca da linha espera até 8 s os dados chegarem, abrindo então a confirmação do renomear.
- **Voltar à extensão por qualquer caminho (0.45.14, Josué 02/12/2026: "ainda não ta fazendo o que pedi"):** depois de conferir o item no Onvio, quem volta pela bolinha, pelo ícone ou por Alt+Shift+O (e não só pelo botão Voltar da barra) cai na mesma tela e no mesmo arquivo, com a confirmação do renomear aberta quando veio do rascunho. Vale por 20 min, uma vez, também depois de o Onvio recarregar.
- **Voltar acha o arquivo pelo nome também (0.45.15, Josué 02/12/2026: "ainda não"; voltava para a lista no alto):** além do identificador, o Voltar leva o nome e a pasta do arquivo; se o identificador não casar com a leitura atual, a linha é achada pelo nome e pela pasta. Se os dados ainda estão chegando, espera até ~7 s em vez de ficar no alto.
- **Quadro novo já nasce na linha do arquivo (0.45.16, Josué 02/12/2026: "ainda não"):** depois de o Onvio recarregar, o painel é recriado e dependia de uma mensagem do Voltar que podia chegar antes de ele estar pronto (e o primeiro desenho dele devolvia a lista ao alto). Agora o endereço do quadro já leva a tela, o identificador, o nome e a pasta do arquivo (`volta`, `linha`, `arq`, `pasta`), e o painel se posiciona na linha ao terminar de ler os dados.
- **Durante a espera, a extensão fica na lista com o Renomear aberto (0.45.17, Josué 03/12/2026: "quando eu clicar em ver onvio, durante a espera, a extensão ficar nessa tela do meio"):** ao mandar ver o arquivo no Onvio, a confirmação do renomear volta a abrir na lista, na linha do arquivo (e o quadro recriado depois do reload do Onvio já nasce assim, `corrigir=1`); a extensão fica na frente assim até o Onvio estar pronto e, ao voltar, é só apertar Renomear. Nunca abre uma segunda confirmação por cima da aberta.
- **Pastas e Notificações no mesmo jeito da Nomenclatura (0.45.18, Josué 03/12/2026: "quero que faça isso agora para as outras abas"):** em "Ver no Onvio" da confirmação de enviar a pasta para a lixeira e da de colocar o funcionário no padrão de notificações, a extensão fica na lista, na linha, com a confirmação aberta durante a espera, e ao voltar (Voltar, bolinha, ícone ou atalho) cai na mesma linha com a confirmação aberta. Permissões do Gestta só tem o "Ver aqui" (não há tela do Onvio).
