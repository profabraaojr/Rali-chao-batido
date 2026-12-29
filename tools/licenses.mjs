// Lists npm dependencies and licences in docs/DEPENDENCIES.md, or checks that the list is current.
// Usage: node tools/licenses.mjs --write | --check
import { readFile, writeFile } from 'node:fs/promises';

const OUTPUT = 'docs/DEPENDENCIES.md';

/** Licences accepted without further discussion. Anything else needs a decision by the maintainer. */
const ACCEPTED = new Set([
  'MIT',
  'MIT OR Apache-2.0',
  'Apache-2.0',
  'BSD-3-Clause',
  'ISC',
  'MPL-2.0',
  'Zlib',
  'CC0-1.0',
]);

const mode = process.argv[2];
if (mode !== '--write' && mode !== '--check') {
  console.error('Usage: node tools/licenses.mjs --write | --check');
  process.exit(2);
}

const { packages } = JSON.parse(await readFile('package-lock.json', 'utf8'));
const direct = new Set([
  ...Object.keys(packages[''].dependencies ?? {}),
  ...Object.keys(packages[''].devDependencies ?? {}),
]);

const rows = Object.entries(packages)
  .filter(([path]) => path !== '')
  .map(([path, info]) => ({
    name: path.slice(path.lastIndexOf('node_modules/') + 'node_modules/'.length),
    version: info.version,
    license: info.license ?? 'UNKNOWN',
    use: info.dev || info.devOptional ? 'Desenvolvimento' : 'Jogo',
    direct: direct.has(path.replace('node_modules/', '')),
  }))
  .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));

const rejected = rows.filter((row) => !ACCEPTED.has(row.license));
if (rejected.length > 0) {
  for (const { name, version, license } of rejected) {
    console.error(`Licence not accepted: ${name}@${version} (${license})`);
  }
  process.exit(1);
}

const table = (items) =>
  [
    '| Pacote | Versão | Licença | Uso |',
    '|---|---|---|---|',
    ...items.map((r) => `| ${r.name} | ${r.version} | ${r.license} | ${r.use} |`),
  ].join('\n');

const document = `# Dependências e licenças

Arquivo gerado por \`npm run licenses:write\` a partir de \`package-lock.json\`. Não edite à mão.
Skills de terceiros estão registradas em \`docs/third-party/README.md\`.

## Diretas

${table(rows.filter((r) => r.direct))}

## Indiretas

${table(rows.filter((r) => !r.direct))}
`;

if (mode === '--write') {
  await writeFile(OUTPUT, document);
} else if ((await readFile(OUTPUT, 'utf8').catch(() => '')) !== document) {
  console.error(`${OUTPUT} is outdated. Run: npm run licenses:write`);
  process.exit(1);
}
console.log(`${rows.length} packages, all licences accepted.`);
