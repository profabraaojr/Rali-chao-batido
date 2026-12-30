# Arquitetura

## Princípio
A simulação não conhece a imagem, o som nem a interface. Ela recebe comandos e produz estado. Isso permite testar a física e
gerar tempos do piloto virtual sem abrir o jogo.

```
comandos → simulação (120 Hz) → estado → imagem, som e interface (a cada quadro)
```

## O que existe hoje (etapa 2)

| Arquivo | Função |
|---|---|
| `src/main.ts` | Ciclo principal e passagem entre telas |
| `src/app/` | Une simulação, imagem e painéis em cada atividade: corrida ou campo de provas |
| `src/core/fixed-step.ts` | Converte tempo de quadro em passos regulares |
| `src/core/frame-rate.ts` | Média da taxa de quadros |
| `src/core/vec.ts` | Vetores, rotações e funções numéricas |
| `src/core/validate.ts` | Conferência de dados externos |
| `src/core/random.ts` | Números e relevo repetíveis a partir de uma semente |
| `src/physics/world.ts` | Mundo Rapier, chão, relevo e sólidos fixos |
| `src/terrain/` | Superfícies e descrição do campo de provas |
| `src/track/track.ts` | Formato e validação dos dados da pista |
| `src/track/path.ts` | Eixo da estrada: posição, curvatura e ponto mais próximo |
| `src/track/terrain.ts` | Relevo, corte da estrada, acostamento e valetas |
| `src/track/scenery.ts` | Posição de árvores, arbustos e cercas |
| `src/track/stage.ts` | Pista em um dos sentidos |
| `src/track/notes.ts` | Rascunho das notas do copiloto a partir da geometria |
| `src/game/race.ts` | Contagem, parciais, penalidades e chegada |
| `src/game/stage-run.ts` | Corrida completa sem imagem: mundo, carro e regras |
| `src/game/profile.ts` | Formato e conferência do perfil do jogador |
| `src/game/stage-log.ts` | Corridas concluídas e melhor tempo de um carro em um percurso |
| `src/storage/profile-store.ts` | Gravação do perfil no navegador, com cópia de segurança |
| `src/app/profile-file.ts`, `src/ui/profile-panel.ts` | Exportação, importação e tela do perfil |
| `src/vehicle/spec.ts` | Formato e validação dos dados do veículo |
| `src/vehicle/tire.ts` | Força do pneu |
| `src/vehicle/drivetrain.ts` | Motor, embreagem, câmbio e diferencial |
| `src/vehicle/vehicle.ts` | Suspensão, direção, freios e união das forças |
| `src/vehicle/interpolate.ts` | Estado entre dois passos, para a imagem |
| `src/input/driver-input.ts` | Teclado e gamepad |
| `src/camera/car-camera.ts` | Câmeras |
| `src/assets/` | Leitura do carro e, só na câmera interna, da cabine |
| `src/app/car-catalog.ts` | Carros disponíveis |
| `src/app/garage.ts`, `src/ui/garage-panel.ts` | Garagem: carro em exposição e ficha |
| `src/game/car-sheet.ts` | Potência, torque e indicadores, conferidos por teste contra a simulação |
| `src/render/driving-effects.ts`, `body-dirt.ts` | Poeira, torrões, marcas de pneu e sujeira |
| `src/render/digital-dash.ts` | Painel digital |
| `src/render/` | Renderizador, carro e, ainda provisórios, pista e campo de provas |
| `src/ui/` | Menus, painel da corrida, resultado, medição, textos e estilo |
| `src/app/draft.ts` | Passagem do rascunho do editor para o jogo |
| `editor/` | Editor de pistas: página própria, que o jogo não carrega |
| `content/vehicles/` | Dados e modelos dos veículos |
| `content/tracks/` | Dados das pistas |
| `content/art/` | Imagens de origem, usadas pelos scripts de modelagem |
| `content/text/` | Textos em português e inglês |
| `tools/licenses.mjs` | Lista e controle de licenças |

## Módulos planejados
Cada pasta é criada quando recebe código. Não há módulos vazios no repositório.

| Pasta | Responsabilidade | Etapa |
|---|---|---|
| `audio/` | Som | 3 |
| `render/` | Luz, materiais, partículas e os 12 recursos gráficos | 4 |
| `ai/` | Piloto virtual | 5 |
| `settings/` | Opções | 6 |

O multiplayer em tempo real está fora do projeto (decisão 10).

## Dependências entre módulos

| Módulo | Pode importar |
|---|---|
| `core` | Nenhum outro |
| `physics` | `core` |
| `terrain`, `track` | `core`, `physics` |
| `vehicle` | `core`, `physics`, `terrain` |
| `input` | `core` e o tipo dos comandos em `vehicle` |
| `ai` | `vehicle`, `track` e os anteriores |
| `game` | Módulos de simulação e `storage` |
| `assets`, `render`, `audio`, `camera`, `ui` | Leem o estado; nunca o alteram |
| `app` | Todos, menos `main.ts` |
| `main.ts` | Todos |
| `editor/` | Módulos de `src`; nenhum módulo de `src` importa o editor |

O campo de provas é descrito uma vez, em `terrain/proving-ground.ts`; colisão e imagem usam os mesmos dados.

## Pista
O arquivo traz poucos pontos do eixo, com largura, elevação e inclinação lateral. Na carga, `buildCourse` calcula:

1. Uma curva suave pelos pontos, amostrada a cada 2 m.
2. O relevo em malha de 2 m: colinas geradas por semente, estrada apoiada na média delas, acostamento e valeta.
3. Os objetos, também por semente, sempre afastados da estrada.

O mesmo cálculo serve aos dois sentidos; `Stage` só espelha as distâncias. A colisão e a imagem próxima usam a mesma malha. Ao
longe, a imagem usa uma versão simplificada.

A malha é deslocada alguns centímetros de propósito. O Rapier pode não acertar o chão quando um raio cai exatamente sobre a
linha entre duas células, e coordenadas redondas são comuns nos dados.

### Notas do copiloto
Cada sentido tem sua lista. Uma nota guarda a distância após a largada, o lado, o grau e os complementos `tightens` (fecha), `jump`
(salto) e `dontCut` (não corta). O gerador usa o menor raio da curva:

| Grau | 1 | 2 | 3 | 4 | 5 | 6 |
|---|---|---|---|---|---|---|
| Raio até | 15 m | 25 m | 40 m | 65 m | 100 m | 180 m |

O gerador marca "fecha" quando o fim da curva é bem mais fechado que o começo, e "salto" quando a crista tiraria o carro do chão a
100 km/h. "Não corta" depende de quem revisa. O jogo só fala as notas a partir da etapa 6.

### Editor
O documento guarda a pista e o histórico; mapa e formulários só leem e pedem mudanças. O terreno é refeito 250 ms depois da
última mudança, e o rascunho válido fica no `localStorage`. O jogo o abre em `?track=draft&direction=forward` (ou `reverse`).

## Corrida
- O tempo conta passos da simulação, e o instante exato da linha é interpolado dentro do passo.
- O carro saiu da pista quando o centro passa 1,5 m da borda. Na volta, a distância ganha no eixo é comparada com a percorrida.
  Diferença acima de 8 m é corte: soma o tempo do trecho poupado, pela velocidade média da tentativa, mais 2 s.
- Reposicionar devolve o carro ao ponto de saída, nunca adiante. A mais de 45 m da estrada isso é automático.
- Parciais e chegada só valem com o carro na pista.
- Com um menu aberto a simulação para. Trocar de aba abre a pausa.

## Tempo
- O passo é sempre 1/120 s. O quadro executa quantos passos couberem no tempo decorrido.
- A sobra vira `alpha`, de 0 a 1, para interpolar a imagem entre dois passos.
- No máximo 8 passos por quadro. Abaixo de 15 quadros por segundo o jogo desacelera e avisa.
- Intervalo acima de 1 segundo indica aba suspensa e é descartado.

## Modelo do veículo
A frente do carro aponta para +Z e a esquerda para +X. A cada passo:

1. Três raios por roda acham o ponto de contato, a inclinação e a superfície.
2. Mola, amortecedor, batente e barra estabilizadora definem a carga de cada roda.
3. Em oito subpassos, motor, embreagem, câmbio, diferencial e freios giram as rodas, e os pneus produzem força.
4. As forças entram no Rapier, no ponto de contato. A transferência de peso é consequência.

O pneu guarda um escorregamento com memória. Rodando, ele equivale às curvas usuais; parado, funciona como mola e segura o
carro. Longitudinal e lateral dividem o mesmo limite de aderência.

**Simplificações assumidas:** roda sem massa vertical própria; sem efeito giroscópico; torque da roda no ar não inclina a
carroceria; temperatura e desgaste do pneu ausentes; relevo fino das superfícies não simulado.

## Regras permanentes
- Unidades do SI. Eixo Y para cima, uma unidade equivale a um metro.
- Shaders somente em `render/`.
- Pistas, veículos e campeonatos são dados validados na carga.
- Salvamento e carregamento isolam a plataforma, para permitir a versão Windows (decisão 8).
- Textos fora do código, nos dois idiomas.

## Limitação conhecida
O Rapier vem embutido no pacote principal, que tem cerca de 1,8 MB comprimidos. O valor cabe na meta de 25 MB até a garagem.

## Perfil do jogador

O perfil guarda só o que pertence ao jogador e se refere aos carros pelo nome. Os dados originais ficam em `content/vehicles/` e nunca
são gravados nem alterados; a corrida recebe uma cópia deles.

- Cada gravação relê o perfil antes, para não apagar o que outra aba salvou, e guarda a versão anterior como cópia de segurança.
- Um perfil que não pode ser lido, por dano ou por ser de um jogo mais novo, é guardado à parte. O jogo abre com a cópia anterior.
- Se o navegador recusa a gravação, o progresso continua na memória e o jogador é avisado.
- Pistas em teste no editor usam um perfil temporário.
- O campo `version` cresce quando o formato muda, e `parseProfile` converte os arquivos anteriores. Dinheiro, peças e ajustes entram
  assim, junto com os módulos que os usam.

## Modelagem dos veículos

`tools/blender/surface.py` descreve a carroceria como uma superfície contínua e recorta dela os painéis; as normais vêm da
própria superfície. `tools/blender/tiziu.py` guarda a forma do Tiziu, e `preview.py` gera imagens de conferência:
`python tools/blender/preview.py PASTA front34 side`. `livery.py` desenha a pintura e `export.py` grava
`content/vehicles/tiziu.glb` e `tiziu-cabin.glb`, que o jogo lê em `src/assets/car-model.ts` e movimenta em `src/render/vehicle-view.ts`. Exige Python 3.13 com `bpy` 5.3.1. Os scripts não vão para o jogo.

Um carro novo exige dados em `content/vehicles/`, modelo com os mesmos nomes de peças e uma entrada em `src/app/car-catalog.ts`.
A tração vem de `transmission`: `frontShare` divide o torque entre os eixos, e `centerPreload` e `centerLock` descrevem o diferencial
central, que o freio de mão desacopla. O RX-01 está descrito em [`RX-01.md`](RX-01.md).
