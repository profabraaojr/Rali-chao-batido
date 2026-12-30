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

## Medidas do Tiziu (etapa 1)
Simulação sem tela, em piso plano, com antitravamento e controle de tração ligados.

| Superfície | 0 a 100 km/h | Frenagem de 100 km/h |
|---|---|---|
| Asfalto seco | 9,0 s | 43 m |
| Terra batida seca | 10,1 s | 52 m |
| Cascalho solto | 11,9 s | 64 m |
| Terra molhada | 13,8 s | 76 m |
| Areia | 17,6 s | 76 m |
| Neve compactada | 19,9 s | 107 m |
| Gelo | 48,6 s | 243 m |

Velocidade máxima em terra batida seca: 183 km/h. As faixas aprovadas estão em `tests/unit/vehicle.test.ts`.

## Medidas da Olaria (etapa 2)
| Medida | Valor |
|---|---|
| Distância entre largada e chegada | 3,23 km |
| Piloto de teste, sentido direto | 2min17,9s |
| Piloto de teste, sentido inverso | 2min17,3s |
| Chamadas de desenho por quadro, na largada | 106 a 120 (limite do GDD na qualidade baixa: 300) |
| Triângulos por quadro, na largada | 79 mil a 95 mil |

O piloto de teste é cauteloso e serve só para conferir a pista. Não é o piloto virtual da etapa 5 nem referência de tempo.

## Cobertura atual (etapa 2)
- Carga em repouso com erro de até 2%; carro parado não treme nem escorrega, inclusive no gelo.
- Freio segura o carro em rampa de 20 graus.
- Transferência de peso na frenagem e na curva; simetria entre esquerda e direita.
- Freio de mão gira o carro, e o contraesterço o recupera.
- Trocas de marcha, ré, limitador, rampas, salto e batida no muro a 90 km/h.
- Pneu: limite de aderência combinado e simetria.
- Dados inválidos de veículo são recusados com a lista de problemas.
- Teclado, gamepad, câmeras, painéis e todos os locais do campo de provas.
- Mesmo número de passos e resultado físico idêntico a 30, 60 e 144 quadros por segundo.
- Computador lento: a simulação desacelera, sem passos maiores.
- Aba suspensa: o intervalo é ignorado.
- Pista: dados inválidos, distâncias, raio de curva, subidas de até 13% e objetos afastados da estrada.
- Chão da colisão igual ao da imagem, com tolerância de 1 cm, em 3.000 pontos da Olaria.
- Piloto de teste completa a Olaria nos dois sentidos, sem penalidade.
- Tempo de parcial idêntico a 30, 60 e 144 quadros por segundo.
- Contagem, parciais, chegada, corte, reposicionamento e melhor tempo.
- Perfil: gravação, duas abas, cópia de segurança, dados danificados, navegador que recusa gravar, exportação, importação e exclusão.
- No navegador: contagem, pausa sem alterar o tempo, repetição, resultado por setor e comparação entre tentativas.
- Notas: grau por raio, uma nota por curva, espelhamento entre sentidos, salto, e correspondência com as curvas da Olaria.
- Editor: desenhar, mover, desfazer, exportar, recuperar o rascunho, recusar arquivo inválido, percorrer com o piloto de teste e abrir no jogo.
- Textos com as mesmas chaves nos dois idiomas.
- Página acompanha o tamanho da janela e explica a falta de WebGL 2.

## O que os testes não provam
- **Desempenho.** Os servidores não têm placa de vídeo. As metas de FPS do GDD precisam de medição em computadores reais.
- **Outros navegadores.** A automação usa só o Chromium; Firefox e Edge exigem conferência manual por enquanto.
- **Dirigibilidade, imagem e som.** Dependem da avaliação do criador.

## Medição de desempenho
Anote computador, placa de vídeo, navegador, resolução, qualidade, pista e taxa de quadros. Use a versão compilada
(`npm run build` e `npm run preview`), com o notebook ligado à tomada.
