# Chão Batido: relatório de Skills e ferramentas

Pesquisa de 29/12/2026. Situação: 14 Skills instaladas e cinco agentes configurados, com aprovação do criador.
Blender e ferramentas de voz ainda não foram instalados. A situação das bibliotecas está na seção 10.
A verificação cobriu estrutura, licença, arquivos executáveis, chamadas de rede, texto invisível e ganchos automáticos.
Os arquivos das Skills escolhidas foram lidos por inteiro antes da cópia. Nenhum script delas foi executado.

## 1. Skills já disponíveis

| Skill                                        | Uso no projeto                   |
| -------------------------------------------- | -------------------------------- |
| `ui-ux-pro`                                  | Menus, garagem e HUD             |
| `code-review`, `simplify`, `security-review` | Revisão de cada etapa            |
| `run`                                        | Abrir o jogo e conferir mudanças |
| `anthropic-skills:skill-creator`             | Criar Skills próprias do projeto |

As Skills SpriteCook tratam de arte 2D, e o servidor delas não conectou nesta sessão. Não são necessárias.

## 2. Skills instaladas (14)

**EL4CTEO/blender-skills**, MIT, voltada ao Blender 5.2 LTS e 5.3. Oito de 28:
`blender-core`, `blender-hardsurface-modeling`, `blender-pbr-materials`, `blender-texture-baking`,
`blender-retopology-uv`, `blender-game-optimization`, `blender-export-pipelines`, `blender-asset-qa`.

**gamedev-skills/awesome-gamedev-agent-skills**, Apache 2.0. Seis de 82 anunciadas:
`threejs-scene-setup`, `threejs-materials-lighting`, `threejs-gltf-loading`, `web-game-playtest`,
`shader-programming`, `audio-design`. A última usa exemplos em Godot; aproveita-se a técnica, não o código.

Todas são gratuitas. Estão em `.claude/skills/`, em versão fixa. Origem, commits e licenças: `docs/third-party/README.md`.

## 3. Skills avaliadas e não recomendadas

| Recurso                                      | Motivo                                                                                                       |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| arjun988/blender-skills (MIT)                | Sobreposição com a escolhida; parte do material leva a serviços externos com chave de API                    |
| marginsystems/threejs-game-rendering (MIT)   | Baseada no Three.js 0.180; divulga o serviço em nuvem do autor. Útil como leitura sobre colisão entre carros |
| Three.js Games and 3D Sites by Mint (plugin) | Depende de servidor externo; conteúdo não examinado                                                          |
| mcp-for-blender (GPL-3.0)                    | Pensado para controlar um Blender aberto; aqui o trabalho é por scripts                                      |

## 4. Lacuna

Não encontrei Skill voltada a física veicular ou rali. Proposta: criar três Skills próprias, revisadas com o projeto:
`vehicle-physics`, `rally-track-authoring` e `vehicle-asset-spec`.

## 5. Dependências propostas (aprovadas em 29/12/2026; situação na seção 10)

| Pacote                    | Versão  | Licença           | Função                        |
| ------------------------- | ------- | ----------------- | ----------------------------- |
| three                     | 0.187.0 | MIT               | Renderização                  |
| @dimforge/rapier3d-compat | 0.21.0  | Apache-2.0        | Corpos rígidos e colisões     |
| postprocessing            | 6.39.6  | Zlib              | Cadeia de efeitos             |
| n8ao                      | 2.1.2   | CC0-1.0           | Oclusão de ambiente           |
| typescript                | 7.1.2   | Apache-2.0        | Linguagem                     |
| vite                      | 8.4.6   | MIT               | Servidor local e compilação   |
| vitest                    | 5.1.2   | MIT               | Testes de unidade e de física |
| @playwright/test          | 1.66.1  | Apache-2.0        | Testes no navegador           |
| @biomejs/biome            | 2.6.12  | MIT ou Apache-2.0 | Estilo e análise do código    |
| @gltf-transform/cli       | 4.5.1   | MIT               | Compressão dos modelos        |

**Conflito encontrado:** o Three.js mais novo é o 0.188.0, mas `postprocessing` 6.39.6 declara suporte apenas a versões
anteriores a ela. Por isso a proposta fixa a linha 0.187. As Skills de Three.js escolhidas miram a r188; as diferenças serão conferidas.

## 6. Ferramentas de produção

| Ferramenta         | Licença             | Situação                                                                                                                                                     |
| ------------------ | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Blender 5.3.1      | GPL-3.0             | Disponível como módulo Python (`bpy`). Os scripts das Skills esperam o programa completo: exige adaptação ou acesso a `download.blender.org`, hoje bloqueado |
| Kokoro 0.9.4 (voz) | Apache-2.0 (pacote) | Exige Python anterior ao 3.13; aqui há o 3.13. Licença e origem das vozes a confirmar                                                                        |
| Piper 1.9.3 (voz)  | GPL-3.0             | Alternativa; a licença precisa ser conferida voz a voz                                                                                                       |

A GPL dessas ferramentas não se estende, por si só, aos modelos e áudios que elas geram. Elas não vão dentro do jogo.

Sites bloqueados pela rede deste ambiente: `polyhaven.com`, `ambientcg.com`, `freesound.org`, `huggingface.co`, `download.blender.org`.
A liberação será pedida quando cada um for necessário.

## 7. Agentes

Os 11 papéis, agrupados em cinco agentes para reduzir custo e conflito entre alterações:

| Agente              | Papéis cobertos                                               |
| ------------------- | ------------------------------------------------------------- |
| Sessão principal    | 01 Game Director, 02 Game Designer, 11 Open Source Maintainer |
| `vehicle-engineer`  | 03 Vehicle Engineer                                           |
| `graphics-engineer` | 04 Three.js Engineer, 09 Performance Engineer                 |
| `artist-3d`         | 05 Blender Artist, 06 Environment Artist                      |
| `interface-audio`   | 07 UI/UX Designer, 08 Audio Engineer                          |
| `qa-engineer`       | 10 QA Engineer; verifica e relata, sem alterar o código       |

Todos leem `DECISIONS.md` antes de agir. Cada agente parte sem o contexto da conversa e consome uso adicional; por isso,
só entram em tarefas delimitadas.

## 8. Riscos e controles

| Risco                                     | Controle                                                            |
| ----------------------------------------- | ------------------------------------------------------------------- |
| Skill alterada na origem                  | Cópia em versão fixa; atualização só após nova leitura              |
| Script de terceiros com efeito indesejado | Leitura prévia; sem instaladores automáticos nem ganchos            |
| Dependência vulnerável                    | Arquivo de travamento de versões e verificação automática no GitHub |
| Credencial publicada por engano           | Busca automática por segredos e `.gitignore`                        |
| Arte de terceiros sem licença adequada    | Registro com autor, origem e licença antes da entrada               |
| Desempenho sem placa de vídeo real        | Medição nos computadores do criador e de voluntários                |

## 9. Nome

Duas buscas na web não encontraram jogo, estúdio ou equipe de rali chamados "Chão Batido". A pesquisa não cobre
o registro de marcas do INPI, que precisa ser consultado à parte.

## 10. Situação das dependências
Na etapa 0 foram instalados `three`, `@dimforge/rapier3d-compat`, `typescript`, `vite`, `vitest`, `@playwright/test` e
`@biomejs/biome`. Entraram também `@types/three` e `@types/node` (MIT), que descrevem os tipos para o TypeScript.
`postprocessing`, `n8ao` e `@gltf-transform/cli` já estão autorizados e entram quando houver código que os use.

## 11. Como utilizar

**Skills.** O Claude Code as carrega quando a sessão é aberta na pasta do projeto. Ele escolhe a Skill pela tarefa; também é possível
chamá-la pelo nome, por exemplo `/threejs-scene-setup`.

**Agentes.** Ficam em `.claude/agents/`. Peça pelo nome: "use o `qa-engineer` para verificar a suspensão". O pedido deve trazer
o objetivo, os módulos envolvidos e o critério de conclusão, porque o agente não conhece a conversa.

**Limites encontrados na leitura:**

- Os scripts de Blender precisam do executável; o módulo `bpy` sozinho não basta sem adaptação.
- `run_in_blender.py --expr` executa qualquer código Python recebido. Use somente com código escrito no projeto.
- `check_export.py` apaga a cena da própria sessão; por isso só funciona em processo separado, e o script já impõe essa regra.
- `web-game-playtest` só abre endereços locais.
- As Skills citam outras que não foram instaladas, como `game-feel` e `blender-rendering`. As menções podem ser ignoradas.
- `threejs-scene-setup` sugere `npx playwright install`. Neste ambiente o navegador já existe e o comando não deve ser usado.
- O `qa-engineer` não tem ferramenta de edição, mas usa o terminal. A proibição de alterar arquivos é instrução, não bloqueio técnico.
