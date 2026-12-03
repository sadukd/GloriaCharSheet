import fs from 'node:fs';
import path from 'node:path';
import genes from '../src/catalogs/genes.json' with { type: 'json' };
import implants from '../src/catalogs/implants.json' with { type: 'json' };
import species from '../src/catalogs/species.json' with { type: 'json' };
import abilities from '../src/catalogs/abilities.json' with { type: 'json' };

const normalize = (value) =>
  value
    .replace(/\*\*/g, '')
    .replace(/[`"“”«»]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLocaleLowerCase('ru');
const errors = [];
const creationSourceExceptions = {
  'mechanic:hidden-shin-compartment': 'Инструментальный отсек в голени',
  ...Object.fromEntries(species.filter((entry) => entry.id !== 'siphon').map((entry) => [`${entry.id}:neurocomputer`, null])),
  'siphon:neurocomputer': null,
};
const speciesSourceDirectory = 'docs/races';
for (let index = 1; index <= species.length; index += 1) {
  const sourcePath = path.join(speciesSourceDirectory, `${index}.md`);
  if (!fs.existsSync(sourcePath)) {
    errors.push(`species[${index - 1}]: missing source card ${sourcePath}`);
    continue;
  }
  const source = fs.readFileSync(sourcePath, 'utf8');
  const name = species[index - 1].name;
  const start = source.search(/(?:\*\*)?Базовые генетические модификации:(?:\*\*)?/u);
  let innateGenes = [];
  if (start >= 0) {
    const marker = source.match(/(?:\*\*)?Базовые генетические модификации:(?:\*\*)?/u)?.[0] ?? '';
    const tail = source.slice(start + marker.length);
    const end = tail.search(/\n\s*[-*]\s+\*{0,2}Пища|\n# Условия/u);
    const list = end < 0 ? tail : tail.slice(0, end);
    innateGenes = [...list.matchAll(/^\s*[-*]\s+(.+)$/gmu)]
      .map((match) => match[1].replace(/\*\*/g, '').trim())
      .filter((value) => !/отсутствуют/i.test(value));
  }
  const matches = innateGenes.map((label) => ({
    label,
    id:
      genes.find((entry) => normalize(entry.name).replace(/ё/g, 'е') === normalize(label).replace(/ё/g, 'е'))?.id ??
      null,
  }));
  const definition = species[index - 1];
  for (const abilityId of definition?.abilityIds ?? []) {
    const ability = abilities.find((entry) => entry.id === abilityId);
    if (!ability) {
      errors.push(`${name}: unknown ability ID ${abilityId}`);
      continue;
    }
    if (ability.speciesId !== definition.id)
      errors.push(`${name}: ability ${abilityId} belongs to ${ability.speciesId}, not ${definition.id}`);
    if (!normalize(source).replace(/ё/g, 'е').includes(normalize(ability.name).replace(/ё/g, 'е')))
      errors.push(`${name}: ability "${ability.name}" (${abilityId}) is missing from source card`);
  }
  const creationSource = source.split(/^# При создании персонажа\s*$/mu)[1] ?? '';
  const normalizedCreationSource = normalize(creationSource).replace(/ё/g, 'е');
  for (const rule of definition?.creationRules ?? []) {
    if (
      rule.wholeSetCompensationOptionId &&
      normalizedCreationSource.includes('за каждый отказ')
    )
      errors.push(`${name}: whole-set compensation on "${rule.id}" conflicts with per-refusal source wording`);
    for (const option of rule.options) {
      if (option.deprecated) continue;
      for (const grant of option.grants) {
        if (grant.type === 'trits') {
          const amountPattern = new RegExp(`${grant.amount}\\s*(?:tr|трит(?:а|ов)?)(?![\\p{L}])`, 'u');
          if (!amountPattern.test(normalizedCreationSource))
            errors.push(`${name}: compensation ${grant.amount} TR in option "${option.id}" is missing from source card`);
        }
        if (grant.type !== 'gene' && grant.type !== 'implant') continue;
        const catalogEntry = (grant.type === 'gene' ? genes : implants).find((entry) => entry.id === grant.id);
        if (!catalogEntry) continue;
        const key = `${definition.id}:${grant.id}`;
        const expectedSourceName = Object.hasOwn(creationSourceExceptions, key)
          ? creationSourceExceptions[key]
          : catalogEntry.name;
        if (expectedSourceName === null) continue;
        if (!normalizedCreationSource.includes(normalize(expectedSourceName).replace(/ё/g, 'е')))
          errors.push(`${name}: creation option "${option.label}" (${grant.id}) does not match source wording`);
      }
    }
  }
  const sourceGeneIds = matches.map((entry) => entry.id).filter(Boolean);
  const sourceOnlyGenes = sourceGeneIds.filter((id) => !definition?.innateGeneIds.includes(id));
  const catalogOnlyGenes = (definition?.innateGeneIds ?? []).filter((id) => !sourceGeneIds.includes(id));
  const implantLines = [...source.matchAll(/^\s*[-*]\s+(.+)$/gmu)]
    .map((match) => match[1].replace(/\*\*/g, '').trim())
    .filter((line) => implants.some((entry) => normalize(entry.name) === normalize(line)));
  const sourceImplantIds = [...new Set(implantLines)]
    .map((line) => implants.find((entry) => normalize(entry.name) === normalize(line))?.id)
    .filter(Boolean);
  const sourceOnlyImplants = sourceImplantIds.filter((id) => !definition?.innateImplantIds.includes(id));
  const catalogOnlyImplants = (definition?.innateImplantIds ?? []).filter((id) => !sourceImplantIds.includes(id));
  const unmatchedGenes = matches.filter((entry) => entry.id === null);
  if (unmatchedGenes.length)
    errors.push(`${name}: gene names missing from catalog: ${unmatchedGenes.map((entry) => entry.label).join(', ')}`);
  if (definition.id === 'umbr') {
    const catalogIndex = catalogOnlyGenes.indexOf('radiotrophic-metabolism');
    if (catalogIndex >= 0) catalogOnlyGenes.splice(catalogIndex, 1);
  }
  if (sourceOnlyGenes.length || catalogOnlyGenes.length)
    errors.push(
      `${name}: source/catalog innate gene mismatch (${sourceOnlyGenes.join(', ')} / ${catalogOnlyGenes.join(', ')})`,
    );
  if (!process.argv.includes('--check'))
    console.log(
      JSON.stringify({
        index,
        name,
        genes: matches,
        sourceOnlyGenes,
        catalogOnlyGenes,
        sourceOnlyImplants,
        catalogOnlyImplants,
      }),
    );
}
for (const filename of fs.readdirSync(speciesSourceDirectory)) {
  const match = /^(\d+)\.md$/u.exec(filename);
  if (match && Number(match[1]) > species.length)
    errors.push(`${speciesSourceDirectory}/${filename}: no corresponding species definition`);
}
if (errors.length) {
  console.error(`Race catalog audit failed (${errors.length}):\n${errors.map((error) => `- ${error}`).join('\n')}`);
  process.exitCode = 1;
} else if (process.argv.includes('--check'))
  console.log(
    `Race catalog audit passed (${species.length} species; source cards, innate genes, creation choices, and abilities match documented wording or tracked exceptions).`,
  );
