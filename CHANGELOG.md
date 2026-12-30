# Histórico de mudanças

O formato segue [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e as versões são semânticas.

## [Não lançado]

### Adicionado
- Exterior do Tiziu, com três níveis de detalhe, suspensão visível e luzes de freio e de ré.
- Interior do Tiziu visto pelos vidros e cabine detalhada, com volante, conta-giros e velocímetro em movimento.
- Câmeras distante, de para-choque e de cabine.
- Adesivo "Rali Chão Batido" no vidro traseiro.
- Scripts do Blender que geram o carro (`tools/blender/`).
- Chão Batido RX-01: modelo próprio com cabine e painel digital, 320 cv, seis marchas e tração integral. Detalhes em `docs/RX-01.md`.
- Garagem com o carro em 3D, ficha técnica, indicadores e escolha lembrada entre visitas.
- Poeira, torrões, marcas de pneu e sujeira na carroceria nos dois carros. Faróis com liga e desliga no RX-01.
- Perfil salvo no navegador: carro escolhido, corridas concluídas e melhores tempos, com cópia de segurança, exportação, importação
  e recuperação de dados danificados.

### Alterado
- O carro provisório deu lugar ao Tiziu. A física não mudou.
- O melhor tempo passou a ser separado por carro e a durar entre visitas.

## [0.3.0] - 2026-12-29

### Adicionado
- Pista Olaria, em terra batida, nos dois sentidos, com relevo, acostamento e valetas.
- Corrida contra o relógio: contagem de cinco segundos, três parciais, chegada e resultado por setor.
- Penalidades por corte de caminho e por reposicionamento.
- Repetição com um botão, pausa e comparação com o melhor tempo desde a abertura da página.
- Editor de pistas em página própria: eixo, largura, superfícies, relevo, cercas, construções, parciais, notas, conferência, teste e exportação.
- Notas do copiloto no formato da pista, com gerador de rascunho. O jogo ainda não as fala.
- Tela inicial com escolha de sentido e do campo de provas, por teclado, mouse ou gamepad.

### Alterado
- No campo de provas, Backspace volta à largada. No gamepad, reposicionar exige segurar o botão.

### Provisório
- Carro e cenário em formas simples, até as etapas 3 e 4. Os tempos se perdem ao fechar a página, até a etapa 6.

## [0.2.0] - 2026-12-29

### Adicionado
- Física do Tiziu: suspensão, pneus, motor, câmbio, diferencial, direção, freios e freio de mão.
- Sete superfícies, percebidas por cada roda separadamente.
- Campo de provas com faixas, círculo, slalom, rampas, lombadas, salto e muro.
- Teclado com esterço progressivo e gamepad.
- Câmeras de perseguição próxima e de capô.
- Painéis de medição e de ajuste, com cópia dos valores.
- Versões básicas do antitravamento e do controle de tração.
- Publicação automática da página no GitHub Pages.

### Provisório
- Carro e cenário em formas simples, até as etapas 2 e 3.

## [0.1.0] - 2026-12-29

### Adicionado
- Base do projeto em TypeScript, com Three.js e Rapier em versões fixas.
- Ciclo de simulação em passo fixo de 120 Hz, independente da taxa de quadros.
- Página inicial com cena vazia, taxa de quadros, tempo simulado e aviso de lentidão, em português e inglês.
- Testes automáticos, controle de licenças e verificações no GitHub.
- Documentos de concepção, arquitetura, testes, contribuição e segurança.
- Quatorze Skills de terceiros e cinco agentes para o Claude Code.
