# Auditoria da missão visual, sonora e de gameplay (fase 1)

Data: 30/12/2026. Base: versão publicada `911e69a`, mais o trabalho local ainda sem commit.

## Estado por área

| Área | O que existe | O que falta |
|---|---|---|
| Identidade visual | Cores de terra nos painéis, fonte do sistema | Logo no projeto, paleta, tipografia, ícone, telas de carregamento e resultado |
| Abertura | Não existe | Sequência em tempo real, "Pressione Start", entrada direta na corrida |
| Menus | Início, pausa (retomar, reiniciar, sair), resultado, garagem, perfil | Organização por categorias, configurações, campeonatos |
| Garagem | Escolha entre Tiziu e RX-01, giro por arraste, ficha | Zoom, vistas prontas, cockpit, categorias, edição |
| Pintura e adesivos | Não existe | Sistema inteiro. Falta conferir nos modelos Blender quais peças têm material próprio |
| Upgrades | 18 peças, conversão de tração, pneus e regulagens, com efeito testado na física. Só no campo de provas, sem salvar | Interface na garagem, custo, descrição, gravação no perfil |
| Câmeras | Próxima, distante, capô, para-choque e cockpit | Aérea, dinâmica, ajustes, preferência salva, proteção contra obstáculos |
| Controles | Teclado e gamepad | Toque, volante virtual, giroscópio, ajustes, perfis de assistência |
| Celular | Menus são botões comuns; não há controle para dirigir | Projeto de toque, layouts e medição em aparelho |
| Áudio | Nenhum som | Motor, pneus, ambiente, interface, música e volumes |
| HUD de corrida | Tempo, parciais, velocidade, marcha, barra de RPM, progresso, FPS | Identidade, temperatura, distância restante, opção de ocultar |
| Posição e dano | Não há adversários nem dano | Depende de fantasmas e de um modelo de dano |
| Cenário | Vegetação variada, neblina, horários, chão molhado e partículas, ainda sem commit | Ipês, rochas, chapadas, rios, pontes, rampas naturais, pistas novas |
| Qualidade gráfica | Não há opções | Níveis baixo, médio, alto e personalizado |

## Logo

Elementos: "Rali" em letras inclinadas prateadas com terra; "Chão Batido" em pincelada amarela e
laranja; contorno preto com filete amarelo; bandeiras quadriculadas; marca de pneu; ipê amarelo,
chapada, cerca e poeira. O céu azul aparece na arte e não está na paleta pedida.

## Pontos que dependem de decisão

1. O carro da logo não é o Tiziu nem o RX-01.
2. O repositório é público e `content/` está sob CC BY 4.0. Falta definir a licença da logo.
3. As técnicas de acabamento proíbem alterar física, superfícies e modos; as fases 9 e 12 pedem isso.
4. Não há multiplayer. A decisão 68 prevê adversários por tempo e fantasmas.
5. Uma página não pode fechar a própria aba: "Sair" voltaria à tela de abertura.

## Ordem proposta

Fases na ordem da missão. A técnica 6 (veículo em peças) entra antes da fase 5, porque a pintura por
peça depende dela. A técnica 5 (efeito de lente) entra com as opções gráficas.

## Fase 2, identidade visual (30/12/2026)

**Feito:** logo no início, no carregamento, nas demais janelas, na garagem, no resultado e na corrida;
ícone da aba; paleta preto, amarelo, laranja, branco e cinza; letras inclinadas com fontes do sistema;
faixa quadriculada; entrada animada das janelas, desligada quando o sistema pede menos movimento.

**Testado:** `tests/browser/brand.spec.ts` confere que a logo não é distorcida e aparece inteira em
1280x720, 640x400 e 390x844, e na garagem, na corrida e na pausa. Passaram 243 testes de lógica e 22
de navegador. O pacote cresceu cerca de 410 KB.

**Parcial:** marcas de pneu e textura de terra aparecem pouco além da própria logo. O editor de
pistas não mudou. Não houve teste em celular real.

**Aprovada** em 30/12/2026, com licença própria para a logo (`content/brand/LICENSE.md`).

## Fase 3, menus e painel (30/12/2026)

**Feito:** início por categorias (correr, escolher corrida, garagem, configurações, perfil, campo de
provas); escolha de sentido, horário e clima; pausa com retomar, reiniciar, configurações, controles e
abandonar; preferências salvas; conta-giros circular, distância restante, aviso de motor quente e
painel essencial.

**Adiantado, por pedido do responsável:** trepidação e inclinação da câmera, barro, poeira e gotas na
lente (o centro fica limpo), e lama na física quando chove, com melhores tempos separados. Três níveis
de assistência (câmbio, antitravamento e controle de tração).

**Testado:** 254 testes de lógica e 23 de navegador. Sem queda de desempenho perceptível neste ambiente
sem placa de vídeo. Sem teste em celular nem com gamepad físico.

**Pendente:** poças ainda não mudam a aderência no ponto em que aparecem; campeonatos,
personalização, melhorias na garagem, áudio e toque pertencem às próximas fases. Os tempos não são
separados por nível de assistência.

## Celular e campo de provas (30/12/2026)

Pedido depois do primeiro teste em celular, antes da fase 4. O responsável mediu 60 quadros por
segundo no campo de provas, no aparelho dele.

**Feito:** botões translúcidos (esquerda, direita, acelerar, frear, freio de mão, pausa, câmera, voltar
à pista e marchas no nível profissional), que contam cada dedo e aceitam deslizar entre vizinhos;
painel de instrumentos acima das setas, com conta-giros, marcha, mapa do percurso, velocidade,
distância e temperatura; opção para mostrar ou ocultar os botões; tela presa à janela e uso das bordas
do aparelho. No campo de provas: céu com nuvens, chapadas, árvores com tronco sólido, capim, chão com
marcas, placas, oficina e painel fechado por padrão no celular.

**Testado:** 256 testes de lógica e 29 de navegador, com toques simultâneos simulados em 844x390,
640x360 e 390x844. Não testado aqui em iPhone: este ambiente só tem o Chromium.

**Falta da fase 7:** volante virtual, giroscópio, ajuste de tamanho e posição e vibração.

## Fase 4, garagem e edição (30/12/2026)

**Feito:** garagem com vistas de frente, traseira, lados, roda e cockpit, aproximação por botão, roda do
mouse ou pinça, iluminação de oficina; categorias de motor, transmissão, tração e diferenciais,
suspensão, freios e pneus, com descrição, nível, efeito do próximo nível e regulagens; desempenho do
carro original e do atual medido na simulação; preparação salva no perfil, usada nas corridas, com
tempos separados. O campo de provas parte do que está na garagem.

**Testado:** 263 testes de lógica e 32 de navegador, em computador e em celular simulado.

**Parcial:** as peças não têm custo até existir a economia (campeonatos). No modelo 3D só a altura da
carroceria muda de forma visível. Os tempos de carros preparados não são separados entre preparações
diferentes. Capô e portas não abrem.

**Fica para a fase 5:** pintura, rodas, carroceria, adesivos e luzes.

## Ajustes do celular (30/12/2026)

A pedido do responsável, depois de jogar: aviso de fora da pista pequeno, no canto superior; botões
que não mudam nem levantam ao serem tocados; FPS escondido, com opção para mostrar; mostrador único
do lado esquerdo, com conta-giros, marcha e velocidade, inspirado numa referência enviada, com desenho
próprio; volante entre as setas, que acompanha o carro; pedais com formato de pedal; tempo e distância
em faixas nos cantos; mapa pequeno à direita. Posição e pontos não aparecem porque o jogo ainda não
tem adversários nem pontuação.

## Fase 5, pintura (30/12/2026)

**Feito:** dez cores e cor livre; acabamentos brilhante, metálico, fosco e perolizado; carroceria,
capô, teto, rodas e pinças nos dois carros; para-choques, retrovisores e aerofólio no RX-01; pintura
de corrida ou lisa; pré-visualização, aplicar ou descartar; gravação no perfil e uso nas corridas.
Os modelos do Blender não mudaram.

**Testado:** testes de lógica e de navegador nos dois carros.

**Pendente:** adesivos, modelos de roda, para-choques e aerofólios diferentes e luzes pedem
modelagem. No Tiziu, para-choques e retrovisores não são separados. Sem custo até existir a economia.

## Menu novo (30/12/2026)

Aplicado o conceito enviado pelo responsável, com a paisagem do Cerrado ao pôr do sol como fundo,
botões com desenho e seta, brilho na opção escolhida, moldura metálica e frase de rodapé. O carro da
arte continua não sendo um dos carros do jogo.


## Garagem em tela cheia (30/12/2026)

A pedido do responsável: a janela lateral saiu, porque cortava o carro. O carro ocupa a tela, a
ficha fica ao lado (acima, em tela em pé) e carros, categorias, peças e cores correm em faixas que
rolam para os lados. O facho do farol não é desenhado na garagem. Testado em 844x390, 1280x720 e
390x844; não testado em iPhone.

## Som e abertura (30/12/2026)

Som sintetizado, com volumes por categoria (`SOM.md`). Abertura com carros dirigidos pelo computador,
quatro tomadas de câmera, logo e "Pressione Start", aceitando Enter, espaço, clique, toque e os botões
A e Start do controle; pode ser desligada nas configurações. Não há saltos nem filme gravado: é a
própria simulação.


## Controles do celular (30/12/2026)

Em Configurações, Celular: direção por setas, volante arrastável ou inclinação do aparelho; botões
pequenos, médios ou grandes; vibração nas pancadas (o iPhone não permite vibração a páginas).
Testado com toque simulado. A inclinação foi testada só no cálculo, sem sensor real. Falta mudar a
posição dos botões.

## Câmeras (30/12/2026)

Câmera cinematográfica (vai para fora na curva e na derrapagem, afasta na aceleração e no salto,
aproxima na freada) e ajustes de distância e altura das câmeras externas. Não há proteção contra
obstáculos além do terreno.

## Geografia, bloco 1: céu, horários e árvores (31/12/2026)

Seis horários (amanhecer, manhã, meio-dia, tarde, pôr do sol, crepúsculo) com céu pintado, sol e
nuvens em todas as pistas; ipê amarelo e roxo, buriti e pedras. As árvores são formas simples
geradas no código, não modelos do Blender.

## Geografia, bloco 2: água, pontes e duas pistas (31/12/2026)

Pistas Serra de São Vicente e Jaciara; rios com ponte de madeira e guarda-corpo (Jaciara e
Pantanal) e lagoas no Pantanal; campeonato com seis etapas. São fictícias e inspiradas nas regiões,
sem reproduzir estrada ou relevo real. A ponte é uma faixa de terra pintada como madeira: não há
vão por baixo. Sem cachoeiras. A água não tem ondas nem efeito sobre o carro, que não a alcança por
causa do guarda-corpo (as lagoas ficam longe da pista).

## Geografia, bloco 3: chuva que muda (31/12/2026)

Opção de tempo "muda durante a prova": seca até um quarto do percurso, depois o céu fecha, a chuva
cai, o chão molha, a terra vira barro (menos aderência) e há relâmpago e trovão. O tempo não volta a
abrir e não há neblina depois da chuva nem escolha de estação seca ou chuvosa. Visto apenas em
imagens do navegador sem placa de vídeo; o custo em celular não foi medido.

## Personalização dos carros (31/12/2026)

Três modelos de roda (cinco raios, multirraios, fechada) nos três carros; faixas no topo ou na
lateral no Tiziu e no RX-01, com cor própria; cor das luzes no RX-01 e no XT-01. As rodas novas são
faces geradas no código sobre a roda original, e não modelos do Blender. Não há preços nem economia:
as peças são livres. Os melhoramentos de desempenho já existiam na oficina.

## Visual dos menus (31/12/2026)

Proposta do autor aplicada a todos os menus: painéis grafite, azul no que está escolhido, laranja no
caminho de volta, ícones nas vistas, nos painéis e nas opções, e oficina 3D com luz azul, anel,
armários, prateleiras, pneus e piso que reflete o carro. A tela de corrida e os botões de dirigir não
mudaram. O nome continua "Rali", como na logo. O cenário é feito de formas simples, sem o realismo
da imagem de referência. O reflexo desenha o carro duas vezes na garagem; custo em celular não
medido.

## Qualidade gráfica (31/12/2026)

Configurações, Gráficos: níveis baixa, média e alta (padrão) e ajuste por item: resolução, sombras,
distância visível (nunca menos de 200 m), vegetação de cenário, poeira, barro e chuva, e reflexo da
garagem. Nada em que o carro bate é retirado. Medido sem placa de vídeo, Jaciara com chuva: 4,4
quadros por segundo na alta e 9,9 na baixa; serve só como comparação. O efeito de lente continua na
sua própria opção. Sem escolha automática pelo aparelho.

## Borrão de velocidade (31/12/2026)

As bordas da imagem borram em direção ao centro a partir de cerca de 80 km/h, no máximo aos 160.
Desligado no nível baixo, com opção própria em Gráficos, e nunca usado quando o sistema pede menos
movimento. Custa uma cópia da imagem e um desenho a mais só quando o carro está rápido; custo em
celular não medido. Limite da conferência no GitHub ampliado de 50 para 75 minutos.

## Dano leve (31/12/2026)

Batidas amassam e riscam o carro do jogador no ponto atingido; no RX-01, para-choques, aerofólio e
capô se soltam parcialmente; batidas fortes na frente apagam os faróis; aviso "Avaria" sob o
cronômetro. Só visual: não muda a dirigibilidade nem os tempos. Some ao reiniciar. Adversários não
são marcados. Sem troca de peças quebradas por novas na garagem. Opção "Avarias" nas configurações.
