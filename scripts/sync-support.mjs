/**
 * Synkar det delade Stöd-avsnittet till alla tillägg i repot.
 *
 * Hittar automatiskt roten och alla undermappar som innehåller manifest.json,
 * kopierar templates/support.js till varje src/lib/ och uppdaterar
 * README-avsnittet mellan markörerna. Idempotent: kör igen efter ändringar.
 *
 *   npm run support:sync
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TEMPLATES = path.join(ROOT, 'templates');
const START = '<!-- STOD:START -->';
const END = '<!-- STOD:END -->';
const CARD_START = '<!-- STOD:KORT:START -->';

const supportJs = fs.readFileSync(path.join(TEMPLATES, 'support.js'), 'utf8');
const section = fs.readFileSync(path.join(TEMPLATES, 'STOD-AVSNITT.md'), 'utf8').trimEnd();

/** Roten + alla direkta undermappar med ett eget manifest.json. */
function findExtensions() {
  const found = [];
  if (fs.existsSync(path.join(ROOT, 'manifest.json'))) found.push({ name: '(roten)', dir: ROOT });
  for (const entry of fs.readdirSync(ROOT, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name.startsWith('.') || entry.name === 'node_modules') continue;
    const dir = path.join(ROOT, entry.name);
    if (fs.existsSync(path.join(dir, 'manifest.json'))) found.push({ name: entry.name, dir });
  }
  return found;
}

function updateReadme(file) {
  if (!fs.existsSync(file)) return { status: 'saknar README' };
  const before = fs.readFileSync(file, 'utf8');
  const block = `${START}\n${section}\n${END}`;
  const startIndex = before.indexOf(START);
  const endIndex = before.indexOf(END);
  let after;
  if (startIndex !== -1 && endIndex > startIndex) {
    after = before.slice(0, startIndex) + block + before.slice(endIndex + END.length);
  } else {
    after = `${before.trimEnd()}\n\n${block}\n`;
  }
  if (after === before) return { status: 'oförändrad' };
  fs.writeFileSync(file, after);
  return { status: 'uppdaterad' };
}

function updateSupportModule(dir) {
  const libDir = path.join(dir, 'src', 'lib');
  if (!fs.existsSync(libDir)) return { status: 'saknar src/lib' };
  const file = path.join(libDir, 'support.js');
  if (fs.existsSync(file) && fs.readFileSync(file, 'utf8') === supportJs) {
    return { status: 'oförändrad' };
  }
  fs.writeFileSync(file, supportJs);
  return { status: 'uppdaterad' };
}

function checkCard(dir) {
  const file = path.join(dir, 'src', 'options.html');
  if (!fs.existsSync(file)) return 'saknar options.html';
  return fs.readFileSync(file, 'utf8').includes(CARD_START) ? '' : 'Stöd-kort saknas i options.html';
}

const extensions = findExtensions();
const warnings = [];
for (const ext of extensions) {
  const readme = updateReadme(path.join(ext.dir, 'README.md'));
  const module = updateSupportModule(ext.dir);
  const warning = checkCard(ext.dir);
  if (warning) warnings.push(`${ext.name}: ${warning}`);
  console.log(
    `${ext.name.padEnd(14)} README ${readme.status.padEnd(12)} support.js ${module.status}`
  );
}

console.log(`\n${extensions.length} tillägg synkade.`);
if (warnings.length) {
  console.log('\nAtt åtgärda manuellt:');
  for (const warning of warnings) console.log(`  - ${warning}`);
  process.exitCode = 1;
}
