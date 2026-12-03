import fs from 'node:fs';
import path from 'node:path';

const directory = path.resolve('src/catalogs');
const read = (file) => JSON.parse(fs.readFileSync(path.join(directory, file), 'utf8'));
const sortedIds = (entries) => entries.map((entry) => entry.id).sort();
const genes = read('genes.json');
const implants = read('implants.json');
const combinations = read('combinations.json');
const species = read('species.json');
const registry = {
  species: sortedIds(species),
  genes: sortedIds(genes),
  geneEffects: sortedIds(genes.flatMap((entry) => entry.effects ?? [])),
  combinations: sortedIds(combinations),
  combinationEffects: sortedIds(combinations.flatMap((entry) => entry.effects ?? [])),
  implants: sortedIds(implants),
  implantEffects: sortedIds(implants.flatMap((entry) => entry.effects ?? [])),
  stats: sortedIds(read('stats.json')),
  abilities: sortedIds(read('abilities.json')),
  creationRules: Object.fromEntries(
    species.map((entry) => [entry.id, sortedIds(entry.creationRules ?? [])]).sort(([a], [b]) => a.localeCompare(b)),
  ),
  creationOptions: Object.fromEntries(
    species
      .map((entry) => [
        entry.id,
        Object.fromEntries(
          (entry.creationRules ?? [])
            .map((rule) => [rule.id, sortedIds(rule.options ?? [])])
            .sort(([a], [b]) => a.localeCompare(b)),
        ),
      ])
      .sort(([a], [b]) => a.localeCompare(b)),
  ),
};
fs.writeFileSync(path.join(directory, 'id-registry.json'), `${JSON.stringify(registry, null, 2)}\n`);
console.log('Catalog ID registry updated. Review the diff and retain deprecated records instead of removing IDs.');
