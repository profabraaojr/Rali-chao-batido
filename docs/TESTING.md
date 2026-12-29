# Testes

| Comando | O que verifica |
|---|---|
| `npm test` | Lógica e física, sem tela |
| `npm run test:browser` | Página compilada, no Chromium (execute `npm run build` antes) |
| `npm run typecheck` | Tipos |
| `npm run lint` | Estilo e erros comuns |
| `npm run licenses` | Licenças aceitas e lista atualizada |
| `npm run verify` | Tudo acima, em sequência |

Para usar um Chromium já instalado, informe o caminho em `CHROMIUM_PATH`.

## Cobertura atual (etapa 0)
- Mesmo número de passos e resultado físico idêntico a 30, 60 e 144 quadros por segundo.
- Computador lento: a simulação desacelera, sem passos maiores.
- Aba suspensa: o intervalo é ignorado.
- Textos com as mesmas chaves nos dois idiomas.
- Página abre sem erros, acompanha o tamanho da janela e explica a falta de WebGL 2.

## O que os testes não provam
- **Desempenho.** Os servidores não têm placa de vídeo. As metas de FPS do GDD precisam de medição em computadores reais.
- **Outros navegadores.** A automação usa só o Chromium; Firefox e Edge exigem conferência manual por enquanto.
- **Dirigibilidade, imagem e som.** Dependem da avaliação do criador.

## Medição de desempenho
Anote computador, placa de vídeo, navegador, resolução, qualidade, pista e taxa de quadros. Use a versão compilada
(`npm run build` e `npm run preview`), com o notebook ligado à tomada.
