# Chão Batido: documento de concepção do jogo (GDD)

Versão 1.0. Situação: **aprovado pelo criador em 29/12/2026**, incluindo as propostas marcadas com [P].

**Como ler.** Um número entre parênteses, como (12), indica uma decisão aprovada em `DECISIONS.md`. A marca **[P]** indica
proposta deste documento, aprovada junto com ele. Números de física, orçamento e tempo são pontos de partida para
calibração, não medições.

---

> Alterado em 30/12/2026 pelas decisões 67 a 74 de [DECISIONS](DECISIONS.md): entrada direta na corrida, compra com dinheiro virtual, foco em
> Mato Grosso, RX-01 no lugar do Acauã e acerto ampliado. Onde houver diferença, valem as decisões.

## 1. Visão geral

Chão Batido é um jogo de rali em 3D para navegador, gratuito e de código aberto. O jogador percorre sozinho um trecho fechado
de estrada, contra o relógio, em cenários inspirados no interior do Brasil e, mais adiante, na Patagônia.

| Item                          | Definição                                                 |
| ----------------------------- | --------------------------------------------------------- |
| Gênero                        | Corrida de rali, um jogador por vez na pista              |
| Público                       | Jogador casual de PC (5)                                  |
| Plataforma                    | Navegador de computador; Windows depois (8)               |
| Referências de dirigibilidade | Colin McRae Rally 2.0 e DiRT 3 (2)                        |
| Duração de uma corrida        | 2 a 4 minutos, em percursos de 3 a 6 km                   |
| Idiomas                       | Português e inglês (29)                                   |
| Licenças                      | MIT para o código; CC BY 4.0 para arte, som e pistas (35) |

## 2. Conceito central

**Superar o cronômetro (7).** O jogador larga, erra uma curva, perde quatro décimos e sabe exatamente onde os perdeu. Repete.

O ciclo é este:

1. Escolher percurso, veículo e condição.
2. Correr, ouvindo o copiloto e vendo as parciais.
3. Descobrir em que setor o tempo foi perdido.
4. Repetir com um botão, ou mudar o acerto do carro.

Consequências para o projeto:

- Reiniciar precisa ser quase instantâneo. A meta é voltar à largada em até 2 segundos **[P]**.
- A mesma entrada, na mesma condição, precisa produzir resposta equivalente do carro.
- Um recurso que atrase o recomeço ou esconda a causa do erro perde prioridade.

### Identidade visual

Realismo com direção de arte (6): materiais críveis, com cor e luz escolhidas para dar caráter a cada região. A poeira é a assinatura
do jogo. Ela informa velocidade, superfície e derrapagem, além de compor a imagem.

## 3. Mecânicas

### 3.1 Condução

Acelerar, frear, esterçar, freio de mão e troca de marcha (automática ou manual). O jogador controla o carro também pela
transferência de peso: aliviar o acelerador carrega o eixo dianteiro e ajuda a traseira a girar.

### 3.2 Largada, parciais e chegada **[P]**

- Contagem de cinco segundos. O carro fica preso até o sinal, portanto não existe largada queimada.
- Três parciais dividem o percurso em quatro setores. Cada uma mostra a diferença para a referência escolhida.
- O carro atravessa a chegada em velocidade, e a freada seguinte não conta.

### 3.3 Saída de pista **[P]**

- Sair da estrada custa tempo pela própria física: menos aderência, vegetação, valetas.
- Reposicionar o carro no eixo da pista soma 5 segundos. O jogo oferece a opção após 3 segundos de carro imóvel ou capotado.
- Cortar trecho além do limite da pista soma o tempo estimado do atalho mais 2 segundos, com aviso na tela.
- Voltas com reposicionamento ou corte valem como tempo, com marcação própria. Só tentativas limpas concorrem ao recorde.

### 3.4 Copiloto

Avisa a próxima curva com antecedência proporcional à velocidade. As notas usam escala de 1 (muito fechada) a 6 (quase reta), com
direção e complementos: "esquerda três, fecha", "salto", "não corta" **[P]**. O jogador ajusta antecedência e volume. Os ícones
aparecem no HUD e podem ser desligados.

### 3.5 Fantasma

Reproduz a trajetória do melhor tempo local, de um rival ou de nenhum. Não colide com o jogador.

### 3.6 Perfis de assistência (14)

Composição proposta **[P]**:

| Assistência                       | Iniciante  | Intermediário | Piloto    |
| --------------------------------- | ---------- | ------------- | --------- |
| Câmbio                            | Automático | Automático    | Manual    |
| Antitravamento dos freios         | Ligado     | Ligado        | Desligado |
| Controle de tração                | Alto       | Baixo         | Desligado |
| Controle de estabilidade          | Alto       | Baixo         | Desligado |
| Ajuda de direção no contraesterço | Alta       | Baixa         | Desligada |
| Freada assistida antes das curvas | Ligada     | Desligada     | Desligada |

Cada item pode ser mudado separadamente; o perfil passa então a "Personalizado". Todas atuam sobre os comandos do carro.
Nenhuma aumenta a aderência dos pneus.

### 3.7 Dano (15)

| Sistema             | Efeito máximo **[P]**                           |
| ------------------- | ----------------------------------------------- |
| Carroceria          | Peças amassadas, soltas ou perdidas             |
| Suspensão e direção | Carro puxa para um lado; perda de precisão      |
| Motor               | Até 15% menos potência                          |
| Radiador            | Superaquecimento gradual, com perda de potência |
| Pneu                | Furo em impacto forte                           |
| Faróis              | Quebram e reduzem a iluminação à noite          |

O dano nunca impede a conclusão do percurso **[P]**. No contrarrelógio o carro volta inteiro a cada tentativa. No campeonato
o dano se acumula, e o reparo entre etapas é limitado por tempo.

## 4. Física

### 4.1 Fundamentos (12)

O Rapier calcula carroceria, colisões e contato com objetos. Suspensão, pneus, motor, câmbio, diferencial e freios são próprios.

- Passo fixo de 120 Hz **[P]**, separado da renderização, com interpolação da imagem. O resultado não depende da taxa de quadros.
- Unidades do SI em todo o módulo.
- Se o computador não acompanhar, o jogo desacelera em vez de alterar a física, e avisa o jogador.

### 4.2 O que acontece em cada passo

1. **Contato:** um ou mais raios por roda encontram a altura do terreno, a inclinação e a superfície.
2. **Suspensão:** mola, amortecedor (compressão e extensão separadas), barra estabilizadora e batente produzem a carga de cada roda.
3. **Transferência de peso:** resulta das forças aplicadas na carroceria e da altura do centro de massa. Não é uma animação.
4. **Motor e câmbio:** curva de torque, inércia, embreagem, relações de marcha e tempo de troca.
5. **Diferencial:** divide o torque entre as rodas; aberto, de deslizamento limitado ou bloqueado, conforme o veículo.
6. **Pneu:** a força nasce do escorregamento longitudinal e lateral combinados, limitada pela carga e pela superfície.
7. **Direção e freios:** esterço com limite por velocidade, distribuição entre eixos e freio de mão na traseira.
8. **Integração:** as forças entram no Rapier, que resolve carroceria e colisões.

### 4.3 Superfícies

Ponto de partida **[P]**. "Escorregamento de pico" indica a tendência: quanto maior, mais o carro precisa andar de lado para render.

| Superfície        | Aderência relativa | Escorregamento de pico | Resistência ao rolamento | Sinal para o jogador      |
| ----------------- | ------------------ | ---------------------- | ------------------------ | ------------------------- |
| Asfalto seco      | 1,00               | Baixo                  | Baixa                    | Pneu canta                |
| Terra batida seca | 0,75               | Médio                  | Baixa                    | Poeira densa              |
| Cascalho solto    | 0,60               | Alto                   | Média                    | Pedras na carroceria      |
| Terra molhada     | 0,50               | Alto                   | Média                    | Lama e sulcos escuros     |
| Areia             | 0,50               | Alto                   | Alta                     | Som abafado, carro afunda |
| Neve compactada   | 0,35               | Alto                   | Média                    | Rastro branco             |
| Gelo              | 0,15               | Baixo                  | Baixa                    | Brilho e silêncio         |

O asfalto aparece em trechos curtos de ligação, não como etapa própria **[P]**.

### 4.4 Critérios de aceitação

- Parado em piso plano, o carro não treme nem escorrega.
- A distribuição de carga em repouso difere do valor calculado em no máximo 2%.
- Com os mesmos comandos, a diferença de tempo entre 30, 60 e 144 quadros por segundo é de no máximo 0,01 s por percurso.
- Frenagem, aceleração e raio de curva ficam na faixa definida para cada veículo e superfície.
- As três trações são reconhecíveis ao volante, em teste sem identificação do carro.
- O criador aprova a dirigibilidade antes da produção em série de pistas.

## 5. Veículos

Três modelos originais (17). Nomes de aves brasileiras **[P]**; uma busca rápida na web não encontrou carros com esses nomes,
e o registro de marcas ainda precisa ser consultado.

|                  | **Tiziu**                         | **Acauã**                       | **Seriema**                           |
| ---------------- | --------------------------------- | ------------------------------- | ------------------------------------- |
| Categoria        | Hatch compacto                    | Hatch de competição             | Picape leve                           |
| Tração           | Dianteira                         | Integral                        | Traseira                              |
| Massa **[P]**    | 980 kg                            | 1.230 kg                        | 1.150 kg                              |
| Potência **[P]** | 120 cv                            | 300 cv                          | 160 cv                                |
| Câmbio **[P]**   | 5 marchas                         | 6 marchas, sequencial           | 5 marchas                             |
| Painel **[P]**   | Analógico                         | Digital                         | Analógico                             |
| Caráter          | Leve e previsível; ensina a frear | Muito rápido; exige antecipação | Traseira solta; exige acelerador fino |

Ordem de produção e calibração: Tiziu, Acauã, Seriema (13).

**Construção (18).** Scripts no Blender geram carroceria, portas, vidros, rodas, suspensão visível, cockpit, volante animado, painel
funcional, faróis e lanternas. O Tiziu é o teste de qualidade: se não atingir o nível esperado, a forma de produção volta à discussão antes
dos outros dois.

**Orçamento por veículo [P]:** até 60 mil triângulos no nível mais próximo, três níveis de detalhe e quatro materiais principais.

**Personalização estética (19):** cor, faixas, número, rodas e adesivos do próprio jogo.

**Acerto (19):** pneu (terra, cascalho, neve), rigidez da suspensão, altura, distribuição de freio e relação final do câmbio. Cada opção
descreve o efeito em uma frase. Há sempre um acerto recomendado.

## 6. Pistas

Oito traçados, cada um nos dois sentidos: 16 percursos (21). Nomes, extensão e desenho são propostas **[P]**.

| Ambiente     | Traçado          | Extensão | Superfície principal | O que a pista exige                                    |
| ------------ | ---------------- | -------- | -------------------- | ------------------------------------------------------ |
| Interior     | **Olaria**       | 3,2 km   | Terra batida         | Curvas abertas; é a primeira pista do jogo             |
| Interior     | **Canavial**     | 4,6 km   | Terra e cascalho     | Retas longas, cruzamentos em ângulo reto, freada forte |
| Serra e mata | **Mata Fechada** | 3,8 km   | Terra úmida e pedra  | Estrada estreita, pouca visão, sequências curtas       |
| Serra e mata | **Mirante**      | 5,2 km   | Cascalho e asfalto   | Subida em zigue-zague e barranco de um dos lados       |
| Sertão       | **Leito Seco**   | 4,4 km   | Areia e terra        | Manter velocidade na areia; lombas e saltos            |
| Sertão       | **Lajedo**       | 5,6 km   | Pedra e cascalho     | Piso irregular; poupar o carro                         |
| Patagônia    | **Estepe**       | 6,0 km   | Cascalho e neve      | Alta velocidade, vento, curvas de raio longo           |
| Patagônia    | **Passo Branco** | 5,0 km   | Neve e gelo          | Pouca aderência; frear muito antes                     |

**Formato.** Cada pista é um arquivo de dados: eixo, largura, inclinação lateral, superfície por trecho, parciais, vegetação, objetos e notas
do copiloto. O terreno é gerado a partir dele. O sentido inverso tem notas e parciais próprias.

**Editor (23).** Página separada para desenvolvedores: desenhar o eixo, ajustar largura e superfície, posicionar objetos, gerar um
rascunho das notas, testar na hora e exportar.

**Critérios de aceitação de uma pista:** o piloto virtual completa os dois sentidos com os três veículos em todos os climas; não há ponto em que
o carro fique preso; as notas correspondem às curvas; o desempenho cabe no orçamento.

## 7. Ambientes

| Ambiente                   | Paisagem e luz                                           | Climas (22)             |
| -------------------------- | -------------------------------------------------------- | ----------------------- |
| Interior de terra vermelha | Canavial, pasto, cercas, casas isoladas, céu amplo       | Limpo, chuva            |
| Serra e mata               | Mata densa, barrancos, pontes, luz filtrada pelas copas  | Limpo, neblina, chuva   |
| Sertão                     | Vegetação baixa e seca, lajedos, leitos de rio, sol duro | Limpo, poeira com vento |
| Patagônia                  | Estepe, montanhas nevadas, luz baixa e fria              | Limpo, neve             |

Quatro horários: amanhecer, dia, fim de tarde e noite. Clima e horário são escolhidos antes da largada e não mudam durante a corrida.
O horário altera visão e luz, sem efeito sobre a aderência **[P]**. O clima altera a superfície: a chuva transforma terra batida em terra
molhada e cria poças.

Ordem de produção: interior, serra, sertão, Patagônia (20).

## 8. Interface

### 8.1 Telas

```
Abertura → Garagem (menu principal)
             ├─ Correr: modo → ambiente e pista (mapa) → condição → veículo e acerto → corrida
             ├─ Carreira
             ├─ Veículos: pintura, acerto, melhorias da carreira
             ├─ Piloto: nome, país, estatísticas, medalhas e recordes
             └─ Opções: vídeo, áudio, controles, jogo, acessibilidade
Corrida → Pausa → Continuar / Repetir / Opções / Sair
Corrida → Resultado → Repetir / Alterar acerto / Próxima / Garagem
```
"Repetir a última corrida" aparece logo na garagem (28).

### 8.2 HUD (26)

| Elemento                          | Padrão                |
| --------------------------------- | --------------------- |
| Cronômetro e diferença na parcial | Sempre visível        |
| Velocidade, marcha e rotação      | Visível               |
| Próximas notas do copiloto        | Visível               |
| Progresso no percurso             | Visível               |
| Dano                              | Aparece quando muda   |
| Mapa, pedais e força nas rodas    | Opcionais, desligados |

### 8.3 Controles padrão **[P]**

| Ação                  | Teclado       | Gamepad                |
| --------------------- | ------------- | ---------------------- |
| Acelerar / frear e ré | W, S ou setas | Gatilhos               |
| Esterçar              | A, D ou setas | Analógico esquerdo     |
| Freio de mão          | Espaço        | A ou Cruz              |
| Subir / descer marcha | E / Q         | RB / LB                |
| Câmera                | C             | Y ou Triângulo         |
| Reposicionar          | R             | B ou Círculo (segurar) |
| Pausa                 | Esc           | Menu                   |

Todos podem ser remapeados. O teclado recebe esterço progressivo.

### 8.4 Câmeras (16)

Perseguição próxima (padrão), perseguição distante, capô, para-choque e cockpit. Tremor e campo de visão são ajustáveis.

### 8.5 Acessibilidade **[P]**

Tamanho do HUD e dos textos, contraste, legenda do copiloto, redução de tremor e de desfoque, formas e textos junto às cores, navegação
completa por teclado e gamepad.

## 9. Áudio

| Fonte                       | Produção                                                                                      |
| --------------------------- | --------------------------------------------------------------------------------------------- |
| Motor e câmbio              | Síntese a partir de rotação, carga e marcha (31). Uma amostra será apresentada para aprovação |
| Pneus                       | Gravações livres por superfície, moduladas pelo escorregamento                                |
| Suspensão, impactos, pedras | Gravações livres, com intensidade vinda da física                                             |
| Ambiente                    | Vento, chuva, aves e insetos, por região e horário                                            |
| Copiloto                    | Frases curtas montadas em sequência, com voz sintética gravada antes (30)                     |
| Música                      | Menus e resultados; desligada por padrão na corrida (32)                                      |

Volumes separados para geral, motor, efeitos, ambiente, copiloto e música. A voz do copiloto tem prioridade: os demais sons baixam
enquanto ele fala. Os sons externos são posicionados no espaço e abafados na câmera do cockpit.

A escolha da ferramenta de voz depende de confirmar a licença das vozes para redistribuição.

## 10. Progressão

### 10.1 Medalhas (34)

Cada combinação de percurso, veículo e clima tem tempos de bronze, prata e ouro, criados pelo piloto virtual. O horário não separa
tabelas **[P]**. São 36 combinações de percurso e clima, 108 com os três veículos.

O **Tempo do Criador** é uma volta gravada pelo próprio criador do jogo. Para que o trabalho seja viável, proponho um tempo por percurso, 16 no total, sempre com veículo
e clima de referência **[P]**.

Recompensas são apenas estéticas: pinturas, rodas, adesivos e capacetes.

### 10.2 Carreira e licenças (33, 34)

| Campeonato    | Licença exigida | Veículo **[P]** | Etapas **[P]** | Ambientes **[P]**       |
| ------------- | --------------- | --------------- | -------------- | ----------------------- |
| Regional      | Nenhuma         | Tiziu           | 4              | Interior, serra         |
| Nacional      | Nacional        | Seriema         | 6              | Interior, serra, sertão |
| Sul-americano | Internacional   | Acauã           | 8              | Os quatro               |

- São sete rivais e o jogador. A pontuação por etapa é 10, 8, 6, 5, 4, 3, 2 e 1 **[P]**.
- Terminar um campeonato **entre os três primeiros** concede a licença seguinte **[P]**. Ele pode ser repetido sem custo.
- A licença entrega o veículo do campeonato, sem compra **[P]**.
- O dinheiro virtual paga melhorias de motor, câmbio, freios, suspensão e peso, em três níveis. O reparo básico é gratuito.
- Os rivais acompanham o nível do campeonato, não as melhorias do jogador **[P]**.

Fora da carreira, tudo está liberado, com desempenho padrão. Melhorias não valem para medalhas nem recordes.

## 11. Modos de jogo (24)

| Modo               | Descrição                                                                                                         |
| ------------------ | ----------------------------------------------------------------------------------------------------------------- |
| **Contrarrelógio** | Qualquer combinação; fantasma, parciais e repetição imediata. É o modo principal                                  |
| **Treinamento**    | Seis lições **[P]**: controles, frenagem, transferência de peso, freio de mão, notas do copiloto, pouca aderência |
| **Campeonato**     | Sequência avulsa de 3 a 8 etapas, com pontos, dano acumulado e três dificuldades                                  |
| **Carreira**       | Os três campeonatos, com licenças, dinheiro virtual e melhorias                                                   |

**Rivais (25).** O piloto virtual percorre cada pista durante o desenvolvimento e gera tempos e fantasmas em três dificuldades. Ele obedece à
mesma física do jogador. Variações pequenas e registradas distinguem os sete rivais **[P]**.

**Ranking (10).** Primeiro local. A fase online fica para depois da versão 1.0 e exigirá um projeto próprio de servidor, privacidade e
combate a fraudes.

## 12. Arquitetura técnica

### 12.1 Tecnologias

TypeScript, Three.js, WebGL 2 e Rapier. Lista completa, versões e licenças em `TOOLING.md`. A aprovação deste documento autorizou a instalação
das dependências da seção 5 daquele relatório, exceto Blender e voz, que serão pedidos à parte.

### 12.2 Módulos

```
src/
  core/         ciclo principal, passo fixo, eventos, estados do jogo
  physics/      mundo Rapier, colisões, consultas ao terreno
  vehicle/      suspensão, pneus, motor, câmbio, diferencial, freios, dano, assistências
  track/        leitura e validação das pistas, parciais, limites, notas
  terrain/      malha do terreno, superfícies, vegetação, objetos
  render/       cena, luz, materiais, shaders, partículas, efeitos, qualidade
  camera/       câmeras e transições
  input/        teclado, gamepad, remapeamento
  audio/        motor, efeitos, ambiente, copiloto, mixagem
  ai/           piloto virtual
  game/         regras, modos, carreira, medalhas, fantasmas
  ui/           telas, HUD, textos
  storage/      salvamento e versões dos dados
  assets/       carregamento e cache
  settings/     opções do jogador
content/        veículos, pistas, campeonatos e textos, em arquivos de dados
editor/         editor de pistas, fora do pacote do jogo
tools/          scripts do Blender, geração de tempos, validações
tests/
```

### 12.3 Regras

- `vehicle`, `track`, `game` e `ai` não importam `render`, `ui` ou `audio`. Podem rodar sem tela, o que permite testar a física e gerar tempos
  em lote.
- Imagem e som leem um retrato do estado a cada quadro e não alteram a simulação.
- O jogador e o piloto virtual enviam o mesmo tipo de comando ao carro.
- Shaders ficam somente em `render/`, para permitir uma futura migração ao WebGPU.
- Veículos e pistas são dados validados na carga. Criar uma pista não exige mexer no código.
- `storage` e `assets` escondem a plataforma, para que a versão Windows troque apenas esses pontos (8).
- O salvamento tem número de versão e conversão entre versões, com exportação e importação em arquivo **[P]**.
- Fantasmas gravam a trajetória, não os comandos; assim continuam válidos mesmo com pequenas diferenças entre computadores.

O detalhamento virá em `ARCHITECTURE.md`, na etapa 0.

### 12.4 Pipeline gráfico

Doze recursos, feitos um por vez, com apresentação e aprovação entre eles.

| Nº  | Recurso                  | Aplicação                             | Baixa      | Média        | Alta     |
| --- | ------------------------ | ------------------------------------- | ---------- | ------------ | -------- |
| 1   | Ruído procedural         | Variação do solo e da vegetação       | Sim        | Sim          | Sim      |
| 2   | Mapa de normais          | Relevo fino de solo e carros          | Sim        | Sim          | Sim      |
| 3   | Mapa de rugosidade       | Terra seca, lama, pintura, desgaste   | Sim        | Sim          | Sim      |
| 4   | Oclusão de ambiente      | Contato entre objetos e chão          | Não        | Reduzida     | Sim      |
| 5   | Céu HDRI                 | Iluminação e reflexos de cada horário | Sim        | Sim          | Sim      |
| 6   | Sombras suaves           | Carro, árvores, relevo                | Só o carro | Reduzidas    | Sim      |
| 7   | Reflexo planar           | Poças e trechos de água               | Não        | Não          | Sim      |
| 8   | Dispersão de luz na neve | Patagônia                             | Não        | Simplificada | Sim      |
| 9   | Partículas               | Poeira, lama, pedras, neve, chuva     | Reduzidas  | Sim          | Sim      |
| 10  | Luz volumétrica          | Mata, neblina, faróis à noite         | Não        | Reduzida     | Sim      |
| 11  | Desfoque de movimento    | Sensação de velocidade                | Não        | Opcional     | Opcional |
| 12  | Correção de cor          | Identidade de cada região             | Sim        | Sim          | Sim      |

A distribuição por nível é proposta **[P]** e pode mudar com as medições. Cada efeito terá opção própria.

## 13. Requisitos funcionais

| Código | O jogo deve...                                                             | Etapa |
| ------ | -------------------------------------------------------------------------- | ----- |
| RF01   | Simular suspensão, pneus, motor, câmbio, diferencial e freios em cada roda | 1     |
| RF02   | Permitir as três trações, com comportamento distinto                       | 1, 5  |
| RF03   | Alterar aderência e resistência conforme a superfície sob cada roda        | 1     |
| RF04   | Aceitar teclado e gamepad, com remapeamento                                | 1, 6  |
| RF05   | Oferecer cinco câmeras                                                     | 1, 3  |
| RF06   | Gerar terreno e estrada a partir do arquivo de pista                       | 2     |
| RF07   | Oferecer editor de pistas para desenvolvedores                             | 2     |
| RF08   | Medir tempo total e três parciais, com penalidades                         | 2     |
| RF09   | Gravar e reproduzir fantasmas                                              | 6     |
| RF10   | Repetir a corrida com um comando                                           | 2     |
| RF11   | Aplicar três perfis de assistência e ajuste individual                     | 6     |
| RF12   | Aplicar dano visual e mecânico, com opção só visual                        | 6     |
| RF13   | Narrar as notas do copiloto, com ícones e legenda                          | 6     |
| RF14   | Permitir a escolha de clima e horário por ambiente                         | 4, 7  |
| RF15   | Oferecer garagem, personalização estética e acerto                         | 6     |
| RF16   | Sintetizar o som do motor a partir da simulação                            | 3     |
| RF17   | Registrar recordes com veículo, clima e assistências usadas                | 6     |
| RF18   | Conceder medalhas e recompensas estéticas                                  | 6     |
| RF19   | Oferecer treinamento, campeonato e carreira                                | 8     |
| RF20   | Gerar tempos e fantasmas com o piloto virtual                              | 5     |
| RF21   | Salvar progresso, exportar e importar                                      | 6     |
| RF22   | Funcionar em português e inglês                                            | 6     |
| RF23   | Pausar e retomar sem alterar o resultado                                   | 2     |

## 14. Requisitos não funcionais

| Código | Requisito             | Meta **[P]**, salvo indicação                                               |
| ------ | --------------------- | --------------------------------------------------------------------------- |
| RNF01  | Desempenho mínimo (9) | 30 FPS na qualidade baixa, em notebook com vídeo integrado e 8 GB           |
| RNF02  | Desempenho alvo (9)   | 60 FPS em 1080p, na qualidade alta, em placa na faixa da GTX 1650           |
| RNF03  | Constância            | 99% dos quadros em até 50 ms na máquina mínima e 25 ms na máquina alvo      |
| RNF04  | Carga gráfica         | Até 300 chamadas de desenho na baixa e 1.000 na alta                        |
| RNF05  | Download              | Até 25 MB para chegar à garagem; até 40 MB por ambiente                     |
| RNF06  | Memória               | Até 1,5 GB na aba do navegador                                              |
| RNF07  | Compatibilidade       | Versões atuais de Chrome, Edge e Firefox em computador                      |
| RNF08  | Estabilidade          | Uma hora de corridas repetidas sem erro nem crescimento contínuo de memória |
| RNF09  | Confiabilidade        | Salvamento corrompido não impede a abertura; a cópia anterior é recuperada  |
| RNF10  | Privacidade           | Sem conta, rastreamento ou envio de dados na versão 1.0                     |
| RNF11  | Segurança             | Sem segredos no repositório; dependências fixadas e verificadas             |
| RNF12  | Qualidade do código   | Tipagem estrita; simulação e regras com testes automáticos                  |
| RNF13  | Extensibilidade       | Nova pista ou veículo entra por dados, sem alterar o núcleo                 |
| RNF14  | Licenciamento         | Todo material de terceiros com autor, origem e licença registrados          |

Este ambiente não possui placa de vídeo real. **RNF01, RNF02 e RNF03 só poderão ser confirmados nos computadores do criador ou de voluntários.**
O Safari fica fora da garantia inicial.

## 15. Testes e infraestrutura

- **Física:** testes numéricos sem tela, executados a cada mudança.
- **Regressão:** o piloto virtual refaz percursos de referência; variação de tempo acima de 1% exige explicação **[P]**.
- **Navegador:** abrir, correr, pausar, repetir e salvar, sem erros no console.
- **Imagem:** comparação de capturas em pontos fixos, com revisão humana.
- **GitHub Actions:** tipos, estilo, testes, compilação, licenças e busca por segredos.
- **Versões:** semânticas. Cada etapa aprovada gera uma versão 0.x; a 1.0 corresponde ao jogo completo **[P]**.
- **Contribuições:** ramificação própria, verificação automática aprovada e revisão do mantenedor. Autores de arte declaram origem e licença.
- **Segurança:** relatos de falha em canal privado do GitHub, sem abertura de tópico público.
- **Publicação:** página do jogo no GitHub Pages a partir da etapa 1 (antecipada pela decisão 48).

## 16. Roadmap

Cada etapa segue: proposta, aprovação, implementação, testes, desempenho, apresentação e nova aprovação. O jogo permanece executável
em todas.

| Etapa                                     | Entrega                                                                                                        | Aprovação necessária          |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| **0. Fundação** (0.1)                     | Repositório público, documentos, verificações automáticas, página inicial que abre a cena vazia                | Estrutura e documentos        |
| **1. Física** (0.2)                       | Tração dianteira, superfícies e comandos em campo de provas com formas simples, identificadas como provisórias | **Dirigibilidade**            |
| **2. Primeira pista** (0.3)               | Formato de pista, terreno, editor, cronômetro, repetição; Olaria nos dois sentidos                             | Traçado e editor              |
| **3. Tiziu** (0.4)                        | Modelo definitivo, cockpit, luzes, câmeras internas e som do motor                                             | **Qualidade do modelo** e som |
| **4. Pipeline gráfico** (0.5)             | Os 12 recursos, com clima e horário do interior                                                                | Uma por recurso: 12 no total  |
| **5. Frota e rivais** (0.6)               | Acauã, Seriema, piloto virtual e Canavial                                                                      | Veículos e tempos             |
| **6. Jogo completo em um ambiente** (0.7) | Garagem, HUD, assistências, dano, copiloto, medalhas, fantasmas, salvamento, dois idiomas                      | Experiência completa          |
| **7. Ambientes** (0.8)                    | Serra, sertão e Patagônia, um por vez                                                                          | Uma por ambiente              |
| **8. Modos** (0.9)                        | Treinamento, campeonato e carreira, um por vez                                                                 | Uma por modo                  |
| **9. Lançamento** (1.0)                   | Ajuste, testes com jogadores, correção e documentação final                                                    | Publicação                    |

A dispersão de luz na neve (recurso 8) será aprovada na etapa 4 em um trecho de teste nevado e aplicada à Patagônia na etapa 7.

**Depois da 1.0:** ranking online, versão Windows, replay, volante, editor para jogadores, desafios, voz humana do copiloto.

Não apresento prazos. Eles dependem do ritmo das aprovações e do tempo de calibração, que ainda não medimos.

## 17. Riscos

| Risco                                     | Sinal                        | Resposta                                                         |
| ----------------------------------------- | ---------------------------- | ---------------------------------------------------------------- |
| Física correta, porém sem graça           | Aprovação da etapa 1 não vem | Permanecer na etapa 1; não compensar com gráficos                |
| Modelos por script abaixo do nível visual | Tiziu reprovado na etapa 3   | Rever a forma de produção antes dos outros veículos              |
| Notebook mínimo não alcança 30 FPS        | Medições a partir da etapa 2 | Reduzir vegetação, sombras e resolução interna                   |
| Muito conteúdo para poucas pessoas        | Etapa 7 se estende           | Lançar versões 0.x com menos ambientes, com aprovação do criador |
| Bibliotecas incompatíveis entre si        | Falha nas verificações       | Versões fixas e atualização isolada                              |
| Nome já registrado                        | Consulta ao INPI             | Trocar antes da divulgação ampla                                 |

## 18. O que a aprovação decidiu

A aprovação confirmou as marcas **[P]**. As de maior consequência são:

1. Nomes Tiziu, Acauã e Seriema, e os nomes das oito pistas.
2. Carreira com um veículo por campeonato, na ordem Tiziu, Seriema e Acauã.
3. Licença seguinte para quem terminar entre os três primeiros.
4. Tempo do Criador limitado a 16 voltas de referência.
5. Penalidade de 5 segundos no reposicionamento e recorde só para tentativa limpa.
6. Física aprovada antes da arte definitiva.
7. Instalação das bibliotecas listadas em `TOOLING.md`, seção 5.
