import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve('src');
const files = [];
function collect(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) collect(fullPath);
    else if (/\.[cm]?[jt]sx?$/.test(entry.name)) files.push(fullPath);
  }
}
collect(root);

const errors = [];
const layerOf = (file) => {
  const relative = path.relative(root, file).split(path.sep);
  return relative.length === 1 ? 'app' : relative[0] === 'domain' ? 'domain' : relative[0];
};
const allowed = {
  domain: new Set(['domain']),
  application: new Set(['application', 'domain']),
  infrastructure: new Set(['infrastructure', 'domain', 'catalogs', 'application']),
  store: new Set(['store', 'domain', 'application']),
  features: new Set(['features', 'shared', 'domain', 'application', 'store']),
  shared: new Set(['shared']),
  components: new Set(['components', 'shared', 'domain']),
  app: new Set(['app', 'features', 'shared', 'domain', 'application', 'store', 'infrastructure']),
  catalogs: new Set(['catalogs']),
};
const sourceByPath = new Map(files.map((file) => [path.resolve(file), file]));
const graph = new Map();

for (const file of files) {
  const source = fs.readFileSync(file, 'utf8');
  const layer = layerOf(file);
  const relative = path.relative(root, file);
  if (/\.(test|spec)\.[cm]?[jt]sx?$/.test(relative)) continue;
  if (layer === 'domain') {
    if (/\b(localStorage|sessionStorage|window|document|navigator)\b/.test(source)) errors.push(`${relative}: browser or storage global in domain`);
    if (/from\s+["'](?:react|zustand|react-router|vite)(?:\/[^"']*)?["']/.test(source)) errors.push(`${relative}: UI/framework dependency in domain`);
  }
  if (/localStorage/.test(source) && !relative.startsWith(`infrastructure${path.sep}storage`)) errors.push(`${relative}: LocalStorage access outside infrastructure/storage`);
  const importPattern = /(?:from\s*|import\s*)["'](\.[^"']+)["']/g;
  const dependencies = [];
  for (const match of source.matchAll(importPattern)) {
    const base = path.resolve(path.dirname(file), match[1]);
    const target = [base, ...['.ts', '.tsx', '.js', '.jsx', '/index.ts', '/index.tsx'].map((suffix) => `${base}${suffix}`)].find((candidate) => sourceByPath.has(candidate));
    if (!target) continue;
    dependencies.push(target);
    const targetLayer = layerOf(target);
    if (targetLayer && allowed[layer] && !allowed[layer].has(targetLayer)) errors.push(`${relative}: ${layer} may not import ${targetLayer} (${match[1]})`);
    if (layer === 'features' && targetLayer === 'features') {
      const owner = path.relative(root, file).split(path.sep)[1];
      const importedOwner = path.relative(root, target).split(path.sep)[1];
      if (owner !== importedOwner) errors.push(`${relative}: cross-feature import into ${importedOwner}`);
    }
  }
  graph.set(path.resolve(file), dependencies);
}

const visit = new Set();
const active = new Set();
const cycleKeys = new Set();
function walk(node, route) {
  if (active.has(node)) {
    const cycle = route.slice(route.indexOf(node)).concat(node);
    const key = [...new Set(cycle)].sort().join('|');
    if (!cycleKeys.has(key)) {
      cycleKeys.add(key);
      errors.push(`dependency cycle: ${cycle.map((entry) => path.relative(root, entry)).join(' -> ')}`);
    }
    return;
  }
  if (visit.has(node)) return;
  active.add(node);
  for (const dependency of graph.get(node) ?? []) walk(dependency, [...route, node]);
  active.delete(node);
  visit.add(node);
}
for (const file of graph.keys()) walk(file, []);

if (errors.length) {
  console.error(`Architecture check failed (${errors.length}):\n${errors.map((error) => `- ${error}`).join('\n')}`);
  process.exitCode = 1;
} else {
  console.log(`Architecture check passed (${files.length} source files).`);
}
