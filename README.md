# Chão Batido

[English](README.en.md)

Jogo de rali em 3D para navegador, gratuito e de código aberto, com estradas de terra inspiradas no interior do Brasil.
O adversário é o cronômetro.

**Situação: fundação concluída (versão 0.1).** O projeto abre uma cena vazia com a base da simulação. Ainda não há carro,
pista nem jogo. O caminho até a versão 1.0 está em [ROADMAP](docs/ROADMAP.md).

## Executar no computador

É necessário ter o [Node.js](https://nodejs.org) 22.12 ou mais novo e um navegador atual com WebGL 2.

```bash
git clone https://github.com/profabraaojr/Rali-chao-batido.git
cd Rali-chao-batido
npm ci
npm run dev
```

Abra o endereço mostrado no terminal, normalmente `http://localhost:5173`.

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
- Dependências: [lista completa](docs/DEPENDENCIES.md). Skills de terceiros: [registro](docs/third-party/README.md).

O desenvolvimento conta com assistência de inteligência artificial (Claude Code), sob direção e aprovação do criador.
