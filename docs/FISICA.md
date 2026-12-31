# Estabilidade e bermas (30/12/2026)

## Módulos responsáveis

| Assunto | Arquivo |
|---|---|
| Veículo, esterço, suspensão, forças | `src/vehicle/vehicle.ts` |
| Pneu e superfícies | `src/vehicle/tire.ts`, `src/terrain/surfaces.ts` |
| Motor e diferenciais | `src/vehicle/drivetrain.ts` |
| Comandos de teclado, gamepad e toque | `src/input/driver-input.ts` |
| Traçado e terreno | `src/track/path.ts`, `terrain.ts`, `berm.ts`, `stage.ts` |

## Diagnóstico

Um motorista simulado que só tem botões (esquerda, nada, direita) não terminava a prova: ficava de
30% a 89% do tempo fora da pista e rodava de 12 a 44 vezes. O piloto que esterça por graus terminava
limpo. A causa era o esterço: o botão chegava a 60% do curso em 0,2 s, e o ângulo máximo em
velocidade (13° a 14°) pedia muito mais do que o piso segura. Um toque de 0,2 s deslocava o RX-01 em
6 m em dois segundos.

Atrito dos pneus, centro de gravidade, massa, suspensão e colisão não precisaram mudar.

## Parâmetros

| Parâmetro | Antes | Depois |
|---|---|---|
| Ângulo máximo do esterço em velocidade | 13° (Tiziu) e 14° (RX-01), fixos | O da curva que o piso segura mais 55% do deslizamento de pico; o antigo continua como teto |
| Controle de estabilidade | Não havia | Ativo em iniciante e intermediário: age acima de 0,08 rad/s além do pedido, com ganho 5 por segundo; o freio de mão o solta |
| Curvas sustentadas na ficha, Tiziu e RX-01 | 0,59 g e 0,70 g | 0,68 g e 0,76 g |
| Bermas | Não havia | Curvas de raio menor que 150 m, completas abaixo de 70 m |
| Crista da berma | — | 0,5 m, a 3 m da borda, terminando a 8 m |
| Inclinação transversal na curva | 0° | até 3° |
| Acostamento que conta como pista na berma | 0 m | até 1,8 m |
| Aderências das superfícies | cascalho 80% e lama 67% da terra batida seca | sem mudança; já cabem nas faixas pedidas |

A inclinação do terreno e a distribuição de peso continuam agindo pela própria física (suspensão e
carga de cada roda); o controle de estabilidade lê a aderência das rodas que tocam o chão.

## Resultados com botões

A 22 m/s de alvo, os dois carros completam a Olaria limpos, no seco e na chuva, sem rodar. Toque de
0,2 s: de 6,0 para 2,9 m no RX-01 e de 2,0 para 0,9 m no Tiziu, em dois segundos a 80 km/h. A 30 m/s na
chuva, o motorista simulado ainda sai cerca de 30% do tempo, por excesso de velocidade.

## Testes

`tests/unit/handling.test.ts` (reta, curvas em terra, cascalho e lama, saída de curva rápida, freio de
mão) e `tests/unit/berm.test.ts` (rampa sem degrau, lado de fora, pista contínua, carro parado sobre a
berma).

## Consequências

- Os melhores tempos anteriores ficam guardados e marcados como "física anterior".
- O traçado da Olaria não mudou. O terreno ao lado das curvas fechadas, sim.
- Não testado com volante ou gamepad físico. A sensação precisa da sua avaliação no celular.

## Curvas mais abertas e bermas mais altas (30/12/2026)

A pedido do responsável, depois de jogar. **Muda o traçado aprovado da Olaria.**

| Parâmetro | Antes | Depois |
|---|---|---|
| Raio mínimo | 52 m | 76 m |
| Largura nas curvas | 6,6 m | até 9,2 m |
| Comprimento entre largada e chegada | 3,23 km | 3,07 km |
| Crista da berma | 0,5 m, a 3 m da borda, até 8 m | 1,1 m, a 4,5 m, até 10 m |
| Inclinação transversal | 3° | 4,5° |
| Acostamento que conta como pista | 1,8 m | 2,4 m |
| Raio a partir do qual há berma | 150 m (completa em 70 m) | 220 m (completa em 100 m) |

Parciais, cercas e avisos do navegador foram recalculados. Os melhores tempos feitos no traçado
anterior continuam guardados, mas não são comparáveis.


## Estabilidade e largura (31/12/2026)

Pedido do autor: pistas mais largas e menos derrapagem. As seis pistas ficaram 30% mais largas. Nos
níveis iniciante e intermediário, além do controle de rotação (folga de 0,05 rad/s, ganho 7), uma
força lateral contém o deslizamento acima de 4 graus (ganho 4, até 0,3 g). O freio de mão libera a
traseira e o nível profissional não mudou. Ângulo máximo em curva no cascalho a 100 km/h, medido no
teste: Tiziu de 12 para 6 graus, RX-01 de 16 para 7, XT-01 de 14 para 7. Versão da física 4: tempos
anteriores ficam marcados como da física antiga.
