# Chão Batido: registro de decisões

Decisões aprovadas pelo criador na entrevista de concepção, concluída em 29/12/2026.
Mudanças futuras devem citar o número da decisão, o motivo e as consequências.

## A. Identidade

1. Experiência híbrida: física coerente com assistências ajustáveis.
2. Referência de dirigibilidade: Colin McRae Rally 2.0 e DiRT 3.
3. Universo: rali brasileiro atual, com carros compactos e picapes. Neve em etapas internacionais.
4. Nome: Chão Batido.
5. Público principal: jogador casual de PC.
6. Visual: realismo com direção de arte e qualidade gráfica ajustável.
7. Experiência central: superar o cronômetro. É o critério de desempate entre recursos.

## B. Plataforma e tecnologia

8. Navegador primeiro, Windows depois. Salvamento e carregamento de arquivos isolados desde o início.
9. Máquina mínima: notebook comum com vídeo integrado e 8 GB de RAM (meta: 30 FPS, qualidade baixa).
   Alvo da qualidade alta: placa na faixa da GTX 1650 e 16 GB de RAM (meta: 60 FPS em 1080p).
10. Fantasmas e ranking em duas fases: local primeiro, online depois. Sem multiplayer em tempo real.
11. TypeScript, Three.js e WebGL 2, com shaders isolados no módulo de renderização.

## C. Física e dirigibilidade

12. Modelo próprio de suspensão, pneus, motor, câmbio e diferencial sobre o Rapier (carroceria e colisões). Passo fixo.
13. Trações dianteira, integral e traseira, calibradas nessa ordem.
14. Três perfis de assistência (Iniciante, Intermediário, Piloto), com ajuste fino. Recordes guardam as assistências usadas.
15. Dano visual e mecânico leve. Carro inteiro a cada tentativa no contrarrelógio; dano acumulado no campeonato; opção só visual.
16. Câmeras: perseguição próxima (padrão) e distante, capô, para-choque e cockpit. Replay no roadmap.

## D. Veículos

17. Três veículos originais, sem marcas reais: hatch compacto (dianteira), hatch de competição (integral), picape leve (traseira).
18. Modelagem por scripts no Blender. O hatch compacto é o teste de qualidade antes dos demais.
19. Personalização estética e acerto básico: pneus, suspensão, altura, freio e câmbio.

## E. Pistas e ambientes

20. Quatro ambientes, nesta ordem: interior de terra vermelha, serra e mata, sertão, Patagônia.
21. Duas pistas por ambiente, também no sentido inverso: 8 traçados, 16 percursos.
22. Clima e horário escolhidos antes da largada e constantes até a chegada. Quatro horários; climas próprios de cada ambiente.
23. Editor de pistas para desenvolvedores, em página separada. Editor para jogadores no roadmap.

## F. Modos de jogo

24. Contrarrelógio, treinamento, campeonato e carreira, nessa ordem. Desafios no roadmap.
25. Rivais com tempos e fantasmas gerados por piloto virtual durante o desenvolvimento, em três dificuldades.

## G. Interface

26. HUD enxuto, com elementos opcionais, tamanho ajustável e informação que não depende só da cor.
27. Teclado e gamepad, com remapeamento. Volante no roadmap.
28. Garagem 3D como menu principal, mapa na escolha das pistas, botão para repetir a última corrida.
29. Português (original) e inglês. Textos fora do código; idioma da voz independente do idioma dos menus.

## H. Áudio

30. Copiloto com voz sintética gerada durante o desenvolvimento; voz humana pode substituí-la depois.
31. Motor e câmbio sintetizados a partir da física; demais efeitos a partir de gravações livres. Motor sujeito a amostra e aprovação.
32. Música em menus e resultados, desligada por padrão na corrida.

## I. Progressão

33. Economia leve, só na carreira, sem dinheiro real. Contrarrelógio com tudo liberado e desempenho padrão.
34. Licenças, medalhas (bronze, prata, ouro e Tempo do Criador) e recompensas apenas estéticas.

## J. Infraestrutura

35. Código sob MIT; arte, som e pistas sob CC BY 4.0. Material de terceiros em registro separado.
36. Código, comentários e commits em inglês; documentos em português; README e guia de contribuição nos dois idiomas.
37. Repositório público desde o início.

## K. Aprovação do GDD (29/12/2026)

38. GDD 1.0 aprovado, incluindo as propostas marcadas com [P]. Metas numéricas seguem sujeitas a calibração e medição.
39. Veículos: Tiziu, Acauã e Seriema. Pistas: Olaria, Canavial, Mata Fechada, Mirante, Leito Seco, Lajedo, Estepe e Passo Branco.
40. Carreira com um veículo por campeonato (Tiziu, Seriema, Acauã); licença seguinte para os três primeiros colocados.
41. Tempo do Criador em 16 voltas de referência, uma por percurso.
42. Reposicionamento soma 5 segundos; recordes apenas para tentativas limpas.
43. Dirigibilidade aprovada antes da arte definitiva.
44. Instalação autorizada das bibliotecas listadas em `TOOLING.md`, seção 5. Blender e ferramentas de voz exigem nova aprovação.

## L. Etapa 0 (29/12/2026)
45. Repositório público `Rali-chao-batido`. O nome do jogo continua Chão Batido (4).
46. Autoria pública como `profabraaojr`, com o endereço anônimo do GitHub.
47. Etapa 0 concluída e aprovada em 29/12/2026, versão 0.1.0.

## M. Etapa 1 (29/12/2026)
48. Etapa 1 aprovada como proposta, com a publicação no GitHub Pages antecipada da etapa 2 para a 1.
49. Publicação pelo GitHub Actions, depois das verificações. O ramo `gh-pages` foi criado como alternativa enquanto o Pages não ativava; não é usado.
50. Dirigibilidade do Tiziu aprovada em 29/12/2026, com os valores de `content/vehicles/tiziu.json`. Etapa 1 concluída, versão 0.2.0. Mudança nesses valores exige nova aprovação.

## N. Etapa 2 (29/12/2026)
51. Etapa 2 aprovada em duas partes, cada uma com aprovação própria: primeiro a pista Olaria, depois o editor.
52. Cenário definitivo do interior adiado para a etapa 4. Até lá, árvores, cercas e construções são formas provisórias.
53. Campo de provas mantido como opção da tela inicial.
54. Pista Olaria aprovada em 29/12/2026, com o traçado de `content/tracks/olaria.json`. Mudança no traçado exige nova aprovação.
55. Editor de pistas aprovado em 29/12/2026, publicado em `/editor/`, com a escala de notas por raio descrita em `ARCHITECTURE.md`. Etapa 2 concluída, versão 0.3.0.

## O. Etapa 3 (30/12/2026)
56. Etapa 3 aprovada em três partes, cada uma com aprovação própria: exterior, interior e som. A forma do exterior é avaliada sem pintura, antes do acabamento.
57. Instalação autorizada do Blender 5.3.1 (pacote `bpy`, GPL-3.0) no ambiente de desenvolvimento. Ele não entra no jogo; o repositório guarda os scripts e os modelos prontos.
58. Forma externa do Tiziu aprovada. Hatch de duas portas, com quatro faróis redondos e para-lamas alargados.
59. Exterior do Tiziu aprovado, com a pintura azul e marfim e o número 27.
60. Interior em dois níveis: um simples, visto de fora, e uma cabine detalhada em arquivo próprio, carregada apenas na câmera interna.
61. A imagem "Rali Chão Batido", fornecida pelo responsável do projeto, é o adesivo do vidro traseiro de todos os veículos.

## P. RX-01 (30/12/2026)
62. RX-01 pedido pelo responsável do projeto, com ficha própria. Os números são parâmetros de balanceamento e foram atingidos na simulação.
63. Garagem, tração integral, faróis e efeitos de terra antecipados das etapas 4, 5 e 6, no que o RX-01 exige.
64. A ficha da garagem mostra resultados da simulação. Um teste impede que ela prometa o que o carro não faz.
65. Efeitos de terra restritos ao RX-01, porque o Tiziu já está aprovado. Estendê-los exige autorização.
66. Melhor tempo separado por carro.

## Q. Evolução do jogo (30/12/2026)
67. Plano de 11 módulos aprovado, descrito em `AUDIT.md`, com início pelo perfil e salvamento. Ele substitui a ordem das etapas 3 a 8 do roadmap.
68. Adversários por tempo e fantasmas visíveis. Carros disputando aparecem só na abertura.
69. Serra, sertão e Patagônia adiados para depois da versão 1.0. As pistas da 1.0 se concentram em Mato Grosso.
70. O RX-01 ocupa o lugar do Acauã.
71. Melhores tempos separados entre carro original e carro preparado.
72. Efeitos de terra estendidos ao Tiziu, o que encerra a restrição da decisão 65.
73. Começar o jogo leva direto à corrida; a garagem deixa de ser o menu principal. O dinheiro compra carros, peças e aparência. Tração, diferenciais e peças entram no acerto.
74. O perfil fica só no navegador do jogador, sem conta nem envio de dados.

## R. Missão visual (30/12/2026)
75. Peças e pneus entram primeiro no campo de provas; as corridas usam o carro original até a garagem.
76. Técnicas de acabamento 1 a 4 aprovadas: vegetação variada, neblina, chão molhado e partículas.
77. Identidade visual da logo oficial aprovada (fase 2). A logo tem licença própria.
78. Autorizadas mudanças na física recomendadas pela missão, o que encerra a restrição das técnicas.
79. Olaria com curvas mais abertas e bermas mais altas, a pedido do responsável; substitui o traçado da decisão 54.
80. Sem exportação nem importação do perfil em arquivo, a pedido do responsável. O progresso fica só no navegador.
81. O perfil guarda o nome do piloto. A cor do carro é escolhida na garagem, ao editar o veículo.
82. Terceiro veículo, o buggy XT-01, com piloto visível, pedido pelo responsável.
83. O mapa da corrida, com o percurso feito e os quilômetros percorridos, substitui a faixa de distância e a barra de progresso.
84. Campeonato contra pilotos do computador visíveis na pista, com colisão, a pedido do responsável; substitui a parte da decisão 68 que previa só tempos e fantasmas.
85. Três pistas fictícias inspiradas em regiões de Mato Grosso, no lugar de Canavial e Mata Fechada como próximas pistas.
86. Som inteiramente sintetizado no jogo, sem arquivos de áudio.

