import fs from 'node:fs';
import path from 'node:path';
import { idRegistryIssues } from './catalog-id-registry.mjs';

const directory = path.resolve('src/catalogs');
const read = (file) => JSON.parse(fs.readFileSync(path.join(directory, file), 'utf8'));
const catalogs = {
  species: read('species.json'),
  genes: read('genes.json'),
  combinations: read('combinations.json'),
  implants: read('implants.json'),
  stats: read('stats.json'),
  abilities: read('abilities.json'),
};
const errors = [];
const stableId = (id) => typeof id === 'string' && id.trim().length > 0 && !/^\d+$/.test(id);
const ids = (name, entries) => {
  const found = new Set();
  for (const [index, entry] of entries.entries()) {
    if (!entry || !stableId(entry.id)) errors.push(`${name}[${index}].id: required descriptive stable string ID`);
    else if (found.has(entry.id)) errors.push(`${name}[${index}].id: duplicate ID "${entry.id}"`);
    else found.add(entry.id);
  }
  return found;
};
const speciesIds = ids('species', catalogs.species);
const geneIds = ids('genes', catalogs.genes);
const combinationIds = ids('combinations', catalogs.combinations);
const implantIds = ids('implants', catalogs.implants);
const statIds = ids('stats', catalogs.stats);
const abilityIds = ids('abilities', catalogs.abilities);
const geneEffectIds = new Set();
for (const [geneIndex, gene] of catalogs.genes.entries()) {
  for (const [effectIndex, effect] of (gene.effects ?? []).entries()) {
    if (!stableId(effect.id))
      errors.push(`genes[${geneIndex}].effects[${effectIndex}].id: required descriptive stable ID`);
    if (geneEffectIds.has(effect.id))
      errors.push(`genes[${geneIndex}].effects[${effectIndex}].id: duplicate gene effect ID "${effect.id}"`);
    geneEffectIds.add(effect.id);
  }
}
function finiteTree(value, location) {
  if (typeof value === 'number' && !Number.isFinite(value)) errors.push(`${location}: number must be finite`);
  else if (Array.isArray(value)) value.forEach((child, index) => finiteTree(child, `${location}[${index}]`));
  else if (value && typeof value === 'object')
    Object.entries(value).forEach(([key, child]) => finiteTree(child, `${location}.${key}`));
}
function validateEffects(entry, location, target) {
  const effectIds = new Set();
  for (const [index, effect] of (entry.effects ?? []).entries()) {
    const at = `${location}.effects[${index}]`;
    if (!stableId(effect.id)) errors.push(`${at}.id: required descriptive stable string ID`);
    if (effectIds.has(effect.id)) errors.push(`${at}.id: duplicate effect ID "${effect.id}" within definition`);
    effectIds.add(effect.id);
    const stat = catalogs.stats.find((candidate) => candidate.id === effect.statId);
    if (!stat) errors.push(`${at}.statId: unknown stat "${effect.statId}"`);
    else if (stat.target !== target)
      errors.push(`${at}.statId: expected a ${target}-target stat, received "${stat.target}" stat "${effect.statId}"`);
    if (!['add', 'multiply', 'override'].includes(effect.operation))
      errors.push(`${at}.operation: unsupported operation`);
    else if (stat && !stat.allowedOperations.includes(effect.operation))
      errors.push(`${at}.operation: "${effect.operation}" is not allowed for stat "${effect.statId}"`);
    if (typeof effect.value !== 'number' || !Number.isFinite(effect.value))
      errors.push(`${at}.value: expected finite number`);
    const conditions = effect.conditions ?? [];
    if (!Array.isArray(conditions)) errors.push(`${at}.conditions: expected an array`);
    else {
      const allowed = new Set(['fullSun', 'hibernation', 'notHibernation']);
      if (conditions.some((condition) => !allowed.has(condition)))
        errors.push(`${at}.conditions: unsupported condition`);
      if (new Set(conditions).size !== conditions.length) errors.push(`${at}.conditions: duplicate condition`);
      if (conditions.includes('hibernation') && conditions.includes('notHibernation'))
        errors.push(`${at}.conditions: hibernation and notHibernation are mutually exclusive`);
    }
  }
}
for (const [file, entries] of Object.entries(catalogs)) finiteTree(entries, file);
for (const [index, entry] of catalogs.genes.entries()) validateEffects(entry, `genes[${index}]`, 'character');
for (const [index, entry] of catalogs.implants.entries()) {
  validateEffects(entry, `implants[${index}]`, 'character');
  for (const dependency of entry.dependencies ?? [])
    if (!implantIds.has(dependency)) errors.push(`implants[${index}].dependencies: unknown implant "${dependency}"`);
}
for (const [index, entry] of catalogs.combinations.entries()) {
  validateEffects(entry, `combinations[${index}]`, 'character');
  for (const geneId of [...(entry.requiredAll ?? []), ...(entry.requiredAny ?? [])])
    if (!geneIds.has(geneId)) errors.push(`combinations[${index}]: unknown gene "${geneId}"`);
  for (const effectId of entry.replacesEffectIds ?? []) {
    const exists = catalogs.genes.some((gene) => gene.effects?.some((effect) => effect.id === effectId));
    if (!exists) errors.push(`combinations[${index}].replacesEffectIds: unknown effect "${effectId}"`);
  }
}
for (const [index, entry] of catalogs.species.entries()) {
  if (!entry.id || /^\d+$/.test(entry.id)) errors.push(`species[${index}].id: use a stable descriptive string ID`);
  for (const geneId of entry.innateGeneIds ?? [])
    if (!geneIds.has(geneId)) errors.push(`species[${index}].innateGeneIds: unknown gene "${geneId}"`);
  for (const implantId of entry.innateImplantIds ?? [])
    if (!implantIds.has(implantId)) errors.push(`species[${index}].innateImplantIds: unknown implant "${implantId}"`);
  for (const abilityId of entry.abilityIds ?? [])
    if (!abilityIds.has(abilityId)) errors.push(`species[${index}].abilityIds: unknown ability "${abilityId}"`);
  for (const [ruleIndex, rule] of (entry.creationRules ?? []).entries()) {
    if (!stableId(rule.id))
      errors.push(`species[${index}].creationRules[${ruleIndex}].id: required descriptive stable ID`);
    const min = rule.minSelections ?? rule.count;
    const max = rule.maxSelections ?? rule.count;
    if (min > max || rule.count < min || rule.count > max)
      errors.push(`species[${index}].creationRules[${ruleIndex}]: invalid selection bounds`);
    if (rule.wholeSetCompensationOptionId) {
      const compensationOption = rule.options.find((option) => option.id === rule.wholeSetCompensationOptionId);
      if (!compensationOption?.grants.some((grant) => grant.type === 'trits'))
        errors.push(
          `species[${index}].creationRules[${ruleIndex}].wholeSetCompensationOptionId: unknown or non-compensation option`,
        );
    }
    const optionIds = rule.options.map((option) => option.id);
    for (const option of rule.options)
      if (!stableId(option.id))
        errors.push(`species[${index}].creationRules[${ruleIndex}].options: option ID must be descriptive and stable`);
    if (new Set(optionIds).size !== optionIds.length)
      errors.push(`species[${index}].creationRules[${ruleIndex}].options: duplicate option ID`);
    for (const [optionIndex, option] of rule.options.entries())
      for (const [grantIndex, grant] of option.grants.entries()) {
        const location = `species[${index}].creationRules[${ruleIndex}].options[${optionIndex}].grants[${grantIndex}]`;
        if (grant.type === 'gene' && !geneIds.has(grant.id)) errors.push(`${location}: unknown gene "${grant.id}"`);
        if (grant.type === 'implant' && !implantIds.has(grant.id))
          errors.push(`${location}: unknown implant "${grant.id}"`);
        if (grant.type === 'speciesState' && !stableId(grant.id))
          errors.push(`${location}.id: required stable species resource ID`);
      }
    const availableOptions = rule.options.filter(
      (option) =>
        !option.deprecated &&
        !option.grants.some(
          (grant) =>
            (grant.type === 'gene' && catalogs.genes.find((gene) => gene.id === grant.id)?.deprecated) ||
            (grant.type === 'implant' && catalogs.implants.find((implant) => implant.id === grant.id)?.deprecated),
        ),
    );
    if (availableOptions.length < min)
      errors.push(
        `species[${index}].creationRules[${ruleIndex}]: deprecated definitions leave too few selectable options`,
      );
  }
}
for (const [index, ability] of catalogs.abilities.entries())
  if (!speciesIds.has(ability.speciesId))
    errors.push(`abilities[${index}].speciesId: unknown species "${ability.speciesId}"`);

const visitState = new Map();
function visitImplant(id, trail = []) {
  if (visitState.get(id) === 1) {
    errors.push(`implants.dependencies: cycle ${[...trail, id].join(' -> ')}`);
    return;
  }
  if (visitState.get(id) === 2) return;
  visitState.set(id, 1);
  const current = catalogs.implants.find((entry) => entry.id === id);
  for (const dependency of current?.dependencies ?? []) visitImplant(dependency, [...trail, id]);
  visitState.set(id, 2);
}
for (const implantId of implantIds) visitImplant(implantId);

const sortedIds = (entries) => entries.map((entry) => entry.id).sort();
const currentIdRegistry = {
  species: sortedIds(catalogs.species),
  genes: sortedIds(catalogs.genes),
  geneEffects: sortedIds(catalogs.genes.flatMap((entry) => entry.effects ?? [])),
  combinations: sortedIds(catalogs.combinations),
  combinationEffects: sortedIds(catalogs.combinations.flatMap((entry) => entry.effects ?? [])),
  implants: sortedIds(catalogs.implants),
  implantEffects: sortedIds(catalogs.implants.flatMap((entry) => entry.effects ?? [])),
  stats: sortedIds(catalogs.stats),
  abilities: sortedIds(catalogs.abilities),
  creationRules: Object.fromEntries(
    catalogs.species
      .map((entry) => [entry.id, sortedIds(entry.creationRules ?? [])])
      .sort(([a], [b]) => a.localeCompare(b)),
  ),
  creationOptions: Object.fromEntries(
    catalogs.species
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

try {
  errors.push(...idRegistryIssues(read('id-registry.json'), currentIdRegistry));
} catch (error) {
  errors.push(`id-registry.json: ${error.message}`);
}

if (errors.length) {
  console.error(`Catalog check failed (${errors.length}):\n${errors.map((error) => `- ${error}`).join('\n')}`);
  process.exitCode = 1;
} else {
  console.log(
    `Catalog check passed (${Object.values(catalogs).reduce((sum, entries) => sum + entries.length, 0)} definitions).`,
  );
}
