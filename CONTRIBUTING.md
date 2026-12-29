# Como contribuir

[English](CONTRIBUTING.en.md)

O projeto avança por etapas aprovadas pelo criador. Antes de escrever código, abra uma *issue* e combine a mudança: uma
funcionalidade fora da [etapa atual](docs/ROADMAP.md) pode ser boa e ainda assim precisar esperar.

## Passos
1. Leia as [decisões](docs/DECISIONS.md) e a [arquitetura](docs/ARCHITECTURE.md).
2. Crie uma ramificação a partir da `main`.
3. Faça uma mudança por vez, com teste.
4. Execute `npm run format` e `npm run verify`.
5. Abra o *pull request* explicando o motivo, o que foi testado e o que ficou de fora.

## Regras
- Código, comentários e commits em inglês. Documentos em português.
- Commits no padrão [Conventional Commits](https://www.conventionalcommits.org), por exemplo `feat(vehicle): add anti-roll bar`.
- Textos do jogo ficam em `content/text/`, sempre em português e inglês.
- Dependência nova exige motivo, licença aceita e aprovação. Depois, execute `npm run licenses:write`.
- Mudança que contrarie uma decisão registrada precisa citar o número dela, o motivo e as consequências.
- Não envie senhas, chaves nem dados pessoais.

## Arte e som
Informe autor, origem e licença de cada arquivo. Só entra material que possa ser redistribuído sob CC BY 4.0 ou licença
compatível. Veículos não podem reproduzir marcas nem modelos reais.

Ao contribuir, você concorda em licenciar o código sob MIT e os demais conteúdos sob CC BY 4.0.

## Glossário

| Português | No código |
|---|---|
| Pista, traçado | track |
| Percurso (traçado em um sentido) | stage |
| Parcial | split |
| Setor | sector |
| Notas do copiloto | pace notes |
| Fantasma | ghost |
| Acerto | setup |
| Terra batida | packed dirt |
| Cascalho | gravel |
| Escorregamento | slip |
| Barra estabilizadora | anti-roll bar |
| Piloto virtual | virtual driver |
