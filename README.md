# Chão Batido

[English](README.en.md)

## [Testar o jogo no navegador](https://profabraaojr.github.io/Rali-chao-batido/)

Abre no computador, sem instalar nada. É preciso teclado ou gamepad; os [comandos](#comandos) estão abaixo.

Jogo de rali em 3D para navegador, gratuito e de código aberto, com estradas de terra inspiradas no interior do Brasil.
O adversário é o cronômetro.

**Situação: etapa 2, primeira pista, concluída (versão 0.3).** Já é possível correr contra o relógio na pista Olaria, nos dois
sentidos, com cenário provisório. O caminho até a versão 1.0 está em [ROADMAP](docs/ROADMAP.md).

## Executar no computador

É necessário ter o [Node.js](https://nodejs.org) 22.12 ou mais novo e um navegador atual com WebGL 2.

```bash
git clone https://github.com/profabraaojr/Rali-chao-batido.git
cd Rali-chao-batido
npm ci
npm run dev
```

Abra o endereço mostrado no terminal, normalmente `http://localhost:5173`.

## Comandos

| Ação | Teclado | Gamepad |
|---|---|---|
| Acelerar, frear e ré | W e S, ou setas | Gatilhos |
| Esterçar | A e D, ou setas | Analógico esquerdo |
| Freio de mão | Espaço | A ou Cruz |
| Subir e descer marcha (manual) | E e Q | RB e LB |
| Trocar câmera | C | Y ou Triângulo |
| Ligar ou desligar faróis (RX-01) | L | Direcional para cima |
| Desvirar ou voltar à pista (+5 s) | R | B ou Círculo (segurar) |
| Repetir a corrida | Backspace | View |
| Pausar | Esc | Menu |
| Painéis do campo de provas | T | |

## Editor de pistas

O [editor](https://profabraaojr.github.io/Rali-chao-batido/editor/) desenha uma pista, confere, abre no jogo e exporta o arquivo. No
projeto local, fica em `/editor/`.

## Verificar

```bash
npx playwright install chromium
npm run verify
```

O primeiro comando baixa o navegador dos testes e só é necessário uma vez. O segundo confere estilo, licenças, testes,
tipos, compilação e abertura no navegador.

## Documentos

| Documento | Conteúdo |
|---|---|
| [RX-01](docs/RX-01.md) | Ficha, arquivos e orçamento do RX-01 |
| [XT-01](docs/XT-01.md) | Ficha e limites do buggy |
| [Auditoria](docs/AUDIT.md) | Situação dos sistemas e plano dos próximos módulos |
| [GDD](docs/GDD.md) | Concepção do jogo |
| [Decisões](docs/DECISIONS.md) | O que foi aprovado e quando |
| [Arquitetura](docs/ARCHITECTURE.md) | Módulos e regras do código |
| [Testes](docs/TESTING.md) | O que é verificado e como |
| [Ferramentas](docs/TOOLING.md) | Skills, agentes e dependências |
| [Como contribuir](CONTRIBUTING.md) | Regras para participar |
| [Histórico](CHANGELOG.md) | Mudanças por versão |
| [Segurança](SECURITY.md) | Como relatar uma falha |

## Licenças

- Código: [MIT](LICENSE).
- Arte, som, textos e dados de pistas, em `content/`: [CC BY 4.0](LICENSE-CC-BY-4.0.txt), com crédito a "Chão Batido".
- Logo, em `content/brand/`: [licença própria](content/brand/LICENSE.md).
- Dependências: [lista completa](docs/DEPENDENCIES.md). Skills de terceiros: [registro](docs/third-party/README.md).

O desenvolvimento conta com assistência de inteligência artificial (Claude Code), sob direção e aprovação do criador.
