# Arquitetura

## Princípio
A simulação não conhece a imagem, o som nem a interface. Ela recebe comandos e produz estado. Isso permite testar a física e
gerar tempos do piloto virtual sem abrir o jogo.

```
comandos → simulação (120 Hz) → estado → imagem, som e interface (a cada quadro)
```

## O que existe hoje (etapa 0)

| Arquivo | Função |
|---|---|
| `src/main.ts` | Monta as partes e executa o ciclo principal |
| `src/core/fixed-step.ts` | Converte tempo de quadro em passos regulares |
| `src/core/frame-rate.ts` | Média da taxa de quadros |
| `src/physics/world.ts` | Mundo Rapier com chão plano |
| `src/render/view.ts` | Renderizador e cena vazia |
| `src/ui/` | Painel de situação, textos e estilo |
| `content/text/` | Textos em português e inglês |
| `tools/licenses.mjs` | Lista e controle de licenças |

## Módulos planejados
Cada pasta é criada quando recebe código. Não há módulos vazios no repositório.

| Pasta | Responsabilidade | Etapa |
|---|---|---|
| `vehicle/` | Suspensão, pneus, motor, câmbio, diferencial, freios, dano, assistências | 1 |
| `input/`, `camera/` | Comandos e câmeras | 1 |
| `track/`, `terrain/` | Dados da pista, parciais, terreno, superfícies, vegetação | 2 |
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
| `ai` | `vehicle`, `track` e os anteriores |
| `game` | Módulos de simulação e `storage` |
| `render`, `audio`, `camera`, `ui` | Leem o estado; nunca o alteram |
| `main.ts` | Todos |

Exemplo atual: `render/view.ts` recebe o tamanho do chão como parâmetro, sem importar `physics`.

## Tempo
- O passo é sempre 1/120 s. O quadro executa quantos passos couberem no tempo decorrido.
- A sobra vira `alpha`, de 0 a 1, para interpolar a imagem entre dois passos. Ainda não é usada, pois nada se move na cena.
- No máximo 8 passos por quadro. Abaixo de 15 quadros por segundo o jogo desacelera e avisa.
- Intervalo acima de 1 segundo indica aba suspensa e é descartado.

## Regras permanentes
- Unidades do SI. Eixo Y para cima, uma unidade equivale a um metro.
- Shaders somente em `render/`.
- Pistas, veículos e campeonatos são dados validados na carga.
- Salvamento e carregamento isolam a plataforma, para permitir a versão Windows (decisão 8).
- Textos fora do código, nos dois idiomas.

## Limitação conhecida
O Rapier vem embutido no pacote principal, que tem cerca de 1,8 MB comprimidos. O valor cabe na meta de 25 MB até a garagem.
