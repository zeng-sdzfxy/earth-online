import { readFile, access } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';

const root = process.cwd();
const names = ['README', 'PLAN', 'PROGRESS', 'REQUIREMENTS', 'FEATURE_LIST', 'ARCHITECTURE', 'DATABASE', 'API', 'ACCEPTANCE', 'TEST_REPORT', 'DEVELOPMENT_RULE', 'DEPLOYMENT', 'CHANGELOG'];
const errors = [];
const texts = {};
for (const name of names) {
  try { texts[name] = await readFile(resolve(root, 'docs', `${name}.md`), 'utf8'); }
  catch { errors.push(`Missing document: docs/${name}.md`); }
}
const ids = Array.from({ length: 64 }, (_, i) => `F${String(i + 1).padStart(3, '0')}`);
for (const name of ['REQUIREMENTS', 'FEATURE_LIST', 'ACCEPTANCE']) {
  const body = texts[name] ?? '';
  for (const id of ids) {
    const pattern = name === 'REQUIREMENTS' ? new RegExp(`^### ${id} `, 'm') : new RegExp(`^\\| ${id} \\|`, 'm');
    if (!pattern.test(body)) errors.push(`${name}: missing ${id}`);
  }
}
for (const [name, body] of Object.entries(texts)) {
  for (const match of body.matchAll(/\[[^\]]+\]\(([^)]+)\)/g)) {
    const target = match[1];
    if (/^(https?:|#|mailto:)/.test(target)) continue;
    try { await access(resolve(dirname(resolve(root, 'docs', `${name}.md`)), target.split('#')[0])); }
    catch { errors.push(`${name}: broken link ${target}`); }
  }
  if (/^(<<<<<<< |=======\s*$|>>>>>>> )/m.test(body)) errors.push(`${name}: conflict marker`);
}
if (errors.length) { console.error(errors.join('\n')); process.exitCode = 1; }
else console.log(`Documentation OK: ${names.length} required documents; 64 requirements matched in requirements, feature status and acceptance; local links valid.`);
