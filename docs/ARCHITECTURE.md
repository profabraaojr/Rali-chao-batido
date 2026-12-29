# Arquitetura

## Princípio
A simulação não conhece a imagem, o som nem a interface. Ela recebe comandos e produz estado. Isso permite testar a física e
gerar tempos do piloto virtual sem abrir o jogo.

```
comandos → simulação (120 Hz) → estado → imagem, som e interface (a cada quadro)
```

## O que existe hoje (etapa 1)

| Arquivo | Função |
|---|---|
| `src/main.ts` | Monta as partes e executa o ciclo principal |
| `src/core/fixed-step.ts` | Converte tempo de quadro em passos regulares |
| `src/core/frame-rate.ts` | Média da taxa de quadros |
| `src/core/vec.ts` | Vetores, rotações e funções numéricas |
| `src/physics/world.ts` | Mundo Rapier, chão e sólidos fixos |
| `src/terrain/` | Superfícies e descrição do campo de provas |
| `src/vehicle/spec.ts` | Formato e validação dos dados do veículo |
| `src/vehicle/tire.ts` | Força do pneu |
| `src/vehicle/drivetrain.ts` | Motor, embreagem, câmbio e diferencial |
| `src/vehicle/vehicle.ts` | Suspensão, direção, freios e união das forças |
| `src/vehicle/interpolate.ts` | Estado entre dois passos, para a imagem |
| `src/input/driver-input.ts` | Teclado e gamepad |
| `src/camera/car-camera.ts` | Câmeras |
| `src/render/` | Renderizador, campo de provas e carro provisórios |
| `src/ui/` | Painéis, textos e estilo |
| `content/vehicles/` | Dados dos veículos |
| `content/text/` | Textos em português e inglês |
| `tools/licenses.mjs` | Lista e controle de licenças |

## Módulos planejados
Cada pasta é criada quando recebe código. Não há módulos vazios no repositório.

| Pasta | Responsabilidade | Etapa |
|---|---|---|
| `track/` | Dados da pista, parciais e notas | 2 |
| `editor/` (na raiz) | Editor de pistas, fora do pacote do jogo | 2 |
| `assets/`, `audio/` | Carregamento de arquivos e som | 3 |
| `render/` | Luz, materiais, partículas e os 12 recursos gráficos | 4 |
| `ai/` | Piloto virtual | 5 |
| `game/`, `storage/`, `settings/` | Regras, salvamento e opções | 2, 6 |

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
| `render`, `audio`, `camera`, `ui` | Leem o estado; nunca o alteram |
| `main.ts` | Todos |

O campo de provas é descrito uma vez, em `terrain/proving-ground.ts`; colisão e imagem usam os mesmos dados.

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
