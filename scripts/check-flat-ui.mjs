import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';

const FORBIDDEN = [
  { name: 'CSS gradient', regex: /gradient\s*\(/i },
  { name: 'backdrop-filter', regex: /backdrop-filter/i },
];

const ALLOWED_EXTENSIONS = new Set(['.ts', '.tsx', '.css', '.html', '.svg']);
const TARGETS = ['src', 'index.html', 'public'];

function walk(entryPath, files = []) {
  let stats;
  try {
    stats = statSync(entryPath);
  } catch {
    return files;
  }
  if (stats.isFile()) {
    if (ALLOWED_EXTENSIONS.has(extname(entryPath))) {
      files.push(entryPath);
    }
    return files;
  }
  for (const child of readdirSync(entryPath)) {
    walk(join(entryPath, child), files);
  }
  return files;
}

const allFiles = TARGETS.flatMap((t) => walk(t));
const violations = [];

for (const file of allFiles) {
  const content = readFileSync(file, 'utf8');
  const lines = content.split(/\r?\n/);
  lines.forEach((line, idx) => {
    for (const rule of FORBIDDEN) {
      if (rule.regex.test(line)) {
        violations.push(`${file}:${idx + 1} [${rule.name}] ${line.trim()}`);
      }
    }
  });
}

if (violations.length > 0) {
  console.error('Flat UI lint failed! Forbidden visual effects detected:');
  for (const v of violations) {
    console.error('  ' + v);
  }
  process.exit(1);
}

console.log(`Flat UI lint passed (${allFiles.length} files checked, 0 gradients or blurs).`);
