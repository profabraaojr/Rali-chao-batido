# Auditoria e plano da evolução do jogo

Feita em 30/12/2026, com o RX-01 já integrado, para a missão "Evolução completa do jogo Rali Chão Batido". Nenhum código do jogo foi
alterado durante a auditoria. **Plano aprovado em 30/12/2026, com as cinco recomendações da seção 6.**

## 1. Situação de cada sistema

| Nº | Sistema | Situação | O que existe hoje |
|---|---|---|---|
| 1 | Arquitetura | Concluída | 12 pastas em `src/`, com responsabilidade única. A simulação não conhece imagem nem interface |
| 2 | Tecnologia | Concluída | TypeScript, Three.js com WebGL 2, física Rapier, Vite. Roda no navegador, sem servidor |
| 3 | Veículos | Concluído para dois carros | Tiziu (dianteira, 120 cv) e RX-01 (integral, 320 cv), descritos por dados validados |
| 4 | Modelos do Blender | Concluído | Scripts geram os `.glb`; o RX-01 tem também o `.blend` |
| 5 | Garagem | Incompleta | Troca de carro, giro, ficha e indicadores. Sem oficina, zoom, vista interna, peças ou ajustes |
| 6 | Menu e interface | Incompleta | Menu, pausa e resultado simples. Sem abertura e sem opções |
| 7 | Corridas | Incompleta | Contrarrelógio com parciais, penalidades e resultado por setor. Sem eventos, prêmios ou rivais |
| 8 | Pistas | Incompleta | **Uma pista, Olaria, de 3,23 km, nos dois sentidos: dois percursos.** Há também um campo de provas e um editor |
| 9 | Terrenos | Parcial | Oito superfícies na física. A Olaria usa só terra batida e o capim da margem |
| 10 | Física | Concluída na base | Pneu, suspensão por roda, motor, câmbio, diferenciais, freios e transferência de peso |
| 11 | Câmeras | Quase concluída | Cinco câmeras. Falta a vibração proporcional ao terreno |
| 12 | Áudio | Inexistente | Nenhum som |
| 13 | Salvamento | Inexistente | Só o carro escolhido fica guardado. Tempos se perdem ao fechar a página |
| 14 | Multiplayer | Inexistente | Não há servidor. O documento de concepção prevê um jogador por vez |
| 15 | Adversários | Inexistente | Há um piloto de teste do editor, cauteloso, que serve de ponto de partida |

## 2. Problemas encontrados

1. O cenário da Olaria é provisório: árvores, cercas e casas em formas simples, céu de uma cor, sol fixo. Ainda não representa o Cerrado.
2. A pista não tem salto, cascalho, areia nem lama, embora a física e o formato de pista aceitem tudo isso.
3. O desempenho com placa de vídeo nunca foi medido. Sem ela, o jogo fica entre 5 e 10 FPS.
4. Os efeitos de terra existem só no RX-01.
5. Os pontos de fixação da suspensão são constantes compartilhadas pelos dois carros. Rodas de outro tamanho ou altura diferente
   exigem que passem a ser dados.
6. A publicação do interior do Tiziu falhou na verificação automática por lentidão da máquina de testes. Os testes foram corrigidos.

## 3. O que a física precisa ganhar antes das melhorias

A regra da missão é que nenhuma melhoria seja só visual. Parte do pedido já tem parâmetro correspondente; o restante exige modelo novo.

| Pedido | Hoje | Falta |
|---|---|---|
| Potência, torque, limitador | Curva de torque | Nada |
| Turbo e resposta do acelerador | A curva reage na hora | Atraso e pressão do turbo |
| Admissão, escape, eletrônica | Sem peça própria | Efeito de cada peça sobre curva, limitador e atraso |
| Arrefecimento | Não há temperatura | Temperatura do motor, com perda de potência |
| Marchas, relação final, tempo de troca | Existem | Nada |
| Tração 4x2 e 4x4, distribuição, diferencial central | Existem | Peça de conversão com peso, custo e eixos visíveis |
| Diferenciais dianteiro e traseiro | Um ajuste para os dois | Separar por eixo |
| Altura, curso, rigidez, amortecimento, retorno | Curso e carga comuns aos eixos | Separar altura e rigidez por eixo |
| Discos, pinças, pastilhas | Um torque máximo | Temperatura do freio, com perda de força |
| Distribuição e freio de mão | Existem | Nada |
| Cinco categorias de pneu | Um pneu | Aderência e resistência por tipo de pneu e superfície |

## 4. Módulos propostos

Cada módulo termina testado, publicado e jogável.

| Módulo | Entrega | Depende de |
|---|---|---|
| **1. Perfil e salvamento** | Perfil do jogador com versão, recuperação de dados corrompidos, tempos, carros, peças e ajustes separados do carro original | — |
| **2. Preparação mecânica** | Itens da seção 3 e níveis de melhoria, com teste que mede o efeito de cada peça | 1 |
| **3. Garagem** | Oficina iluminada, dez categorias, zoom, vistas prontas, interior e capô que abre | 2 |
| **4. Som** | Motor, turbo, trocas, pneus, impactos e ambiente. Amostra do motor antes do restante | — |
| **5. Cerrado** | Ipês, buritis, árvores retorcidas, capim, rochas, chapadas, céu, sol e placas, aplicados à Olaria sem mudar o traçado | — |
| **6. Abertura e pausa** | Trailer em tempo real, "Pressione Start", entrada direta na corrida, pausa completa e opções | 4 e 5 |
| **7. Eventos e economia** | Catálogo de corridas, moeda, prêmios, compras, desafios e desbloqueios | 1, 2 e 3 |
| **8. Personalização visual** | Pintura, acabamento, rodas, para-choques, aerofólios, adesivos e luzes, em pontos de montagem | 3 e 7 |
| **9. Pistas novas** | Percursos em cascalho, areia, lama, trilha e serra, com saltos desenhados no relevo | 5 |
| **10. Adversários** | Conforme a decisão 1, abaixo | 7 e 9 |
| **11. Fechamento** | Interface final, equilíbrio, desempenho, relatório de testes e pendências | Todos |

## 5. Arquivos que serão modificados

| Módulo | Principais arquivos |
|---|---|
| 1 | `src/storage/` (novo), `src/app/car-catalog.ts`, `src/game/session-best.ts` |
| 2 | `src/vehicle/` (`spec`, `tire`, `drivetrain`, `vehicle`), `src/vehicle/upgrades.ts` (novo), `content/vehicles/*.json` |
| 3 | `src/app/garage.ts`, `src/ui/garage-panel.ts`, `src/render/vehicle-view.ts`, `tools/blender/` |
| 4 | `src/audio/` (novo), `src/app/car-display.ts` |
| 5 | `src/render/view.ts`, `src/render/track-view.ts`, `src/track/scenery.ts`, `tools/blender/` |
| 6 | `src/main.ts`, `src/app/intro.ts` (novo), `src/ui/menu.ts`, `src/settings/` (novo) |
| 7 | `src/game/`, `content/events/` (novo), `src/ui/result.ts` |
| 8 | `tools/blender/`, `src/assets/car-model.ts`, `src/render/vehicle-view.ts` |
| 9 | `content/tracks/`, `src/track/` |
| 10 | `src/ai/` (novo), `src/game/stage-run.ts` |

Os textos em `content/text/` mudam em todos. O traçado da Olaria, os dados originais dos carros e os modelos aprovados são preservados.

## 6. O que muda em decisões já aprovadas

A nova missão altera pontos do documento de concepção (GDD). O pedido é explícito nos quatro primeiros, que serão registrados com a
aprovação do plano:

- Começar o jogo leva direto à corrida; a garagem deixa de ser o menu principal.
- Dinheiro passa a comprar carros, peças e aparência. Antes, as licenças entregavam os carros.
- Tração, diferenciais e peças entram no acerto, que era restrito a cinco ajustes.
- O interior de Mato Grosso passa a ser a identidade central do jogo.

Precisam de decisão:

1. **Adversários.** O GDD prevê rivais por tempo e fantasmas, sem outros carros na pista. A missão cita ultrapassagem e disputa entre
   carros. Recomendo rivais por tempo e fantasmas visíveis nas provas, que é o formato do rali, e carros disputando na abertura.
   Carros simultâneos com colisão exigem outro comportamento de pilotagem e estradas mais largas, e multiplicam o custo da física.
2. **Serra, sertão e Patagônia.** Recomendo adiar para depois da versão 1.0 e concentrar as pistas em Mato Grosso.
3. **Acauã.** O RX-01 ocupa o mesmo lugar: hatch de competição, integral, seis marchas, painel digital. Recomendo que o substitua.
4. **Recordes.** Recomendo separar os melhores tempos entre carro original e carro preparado.
5. **Efeitos de terra no Tiziu.** Recomendo estender, o que altera um carro já aprovado.

Multiplayer não existe e não foi pedido como criação. O bloqueio da garagem durante a corrida será feito na regra do jogo, e a validação
por servidor fica registrada como exigência caso ele venha a existir.
