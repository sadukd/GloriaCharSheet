import type { Character, Effect, GeneCombination, ImplantDefinition, Resources, StatDefinition } from '../types';

export interface EffectSource { id: string; label: string; effect: Effect }
export interface StatResult { statId: string; value: number; sources: { id: string; label: string; operation: Effect['operation']; amount: number }[]; warnings: string[] }

function conditionApplies(condition: Effect['condition'], context: { fullSun: boolean; hibernation: boolean }) {
  if (!condition) return true;
  if (condition === 'notHibernation') return !context.hibernation;
  return context[condition];
}

export function resolveEffects(base: Record<string, number>, sources: EffectSource[], registry: StatDefinition[], context: { fullSun: boolean; hibernation: boolean }): Record<string, StatResult> {
  const output: Record<string, StatResult> = {};
  const seenSourceIds = new Set<string>();
  const distinctSources = sources.filter((source) => {
    if (seenSourceIds.has(source.id)) return false;
    seenSourceIds.add(source.id);
    return true;
  });
  for (const stat of registry) {
    let value = base[stat.id] ?? 0;
    const candidates = distinctSources.filter(({ effect }) => effect.statId === stat.id && conditionApplies(effect.condition, context));
    const contributions: StatResult['sources'] = [];
    const warnings: string[] = [];
    const unsupported = candidates.filter(({ effect }) => !stat.allowedOperations.includes(effect.operation));
    for (const source of unsupported) warnings.push(`Операция «${source.effect.operation}» не разрешена для «${stat.name}» (источник: ${source.label}); эффект пропущен.`);
    const matching = candidates.filter(({ effect }) => stat.allowedOperations.includes(effect.operation));
    for (const source of matching.filter((entry) => entry.effect.operation === 'add')) {
      value += source.effect.value;
      contributions.push({ id: source.id, label: source.label, operation: 'add', amount: source.effect.value });
    }
    for (const source of matching.filter((entry) => entry.effect.operation === 'multiply')) {
      value *= source.effect.value;
      contributions.push({ id: source.id, label: source.label, operation: 'multiply', amount: source.effect.value });
    }
    const overrides = matching.filter((entry) => entry.effect.operation === 'override');
    if (overrides.length > 1) warnings.push(`Несколько эффектов переопределяют «${stat.name}». Применено последнее значение.`);
    for (const source of overrides) {
      value = source.effect.value;
      contributions.push({ id: source.id, label: source.label, operation: 'override', amount: source.effect.value });
    }
    if (!Number.isFinite(value)) warnings.push('Результат не является конечным числом.');
    if (stat.id.startsWith('slots') && (!Number.isInteger(value) || value < 0)) warnings.push('Вместимость должна быть целым неотрицательным числом.');
    if (stat.id.startsWith('daily') && value < 0) warnings.push(`Суточная потребность «${stat.name}» рассчитана отрицательной; требуется проверка правила.`);
    output[stat.id] = { statId: stat.id, value, sources: contributions, warnings };
  }
  return output;
}

export function geneEffectSources(geneIds: string[], geneCatalog: { id: string; name: string; effects: Effect[] }[], combinations: GeneCombination[], context: { fullSun: boolean; hibernation: boolean }): EffectSource[] {
  const present = new Set(geneIds);
  const combinationEffects: EffectSource[] = [];
  const replaced = new Set<string>();
  for (const combo of combinations) {
    if (combo.requiredAll.every((id) => present.has(id)) && (!combo.requiredAny || combo.requiredAny.some((id) => present.has(id)))) {
      const activeEffects = combo.effects.filter((effect) => conditionApplies(effect.condition, context));
      if (activeEffects.length === 0) continue;
      combo.replacesEffectIds?.forEach((id) => replaced.add(id));
      combinationEffects.push(...activeEffects.map((effect) => ({ id: `${combo.id}:${effect.id}`, label: combo.name, effect })));
    }
  }
  const regular = geneCatalog.filter((gene) => present.has(gene.id)).flatMap((gene) => gene.effects.filter((effect) => !replaced.has(effect.id) && conditionApplies(effect.condition, context)).map((effect) => ({ id: effect.id, label: gene.name, effect })));
  return [...regular, ...combinationEffects];
}

export function resolveImplantActivity(character: Character, definitions: ImplantDefinition[]) {
  const installed = new Map(character.implants.map((implant) => [implant.definitionId, implant]));
  return character.implants.map((instance) => {
    const definition = definitions.find((entry) => entry.id === instance.definitionId);
    const implicitAtpDependency = instance.definitionId !== 'atp-converter' && instance.definitionId !== 'neurocomputer' ? ['atp-converter'] : [];
    const dependencies = [...new Set([...(definition?.dependencies ?? []), ...implicitAtpDependency])];
    const missing = dependencies.filter((dependency) => !installed.has(dependency) || installed.get(dependency)?.disabled);
    return { instanceId: instance.id, definitionId: instance.definitionId, active: !instance.disabled && missing.length === 0, disabled: instance.disabled, missingDependencies: missing };
  });
}

export function dailyNeeds(args: {
  base: Resources;
  character: Character;
  genes: { id: string; name: string; effects: Effect[] }[];
  combinations: GeneCombination[];
  implants: ImplantDefinition[];
  registry: StatDefinition[];
}) {
  const implantStates = resolveImplantActivity(args.character, args.implants);
  const activeIds = new Set(implantStates.filter((entry) => entry.active).map((entry) => entry.instanceId));
  const sources: EffectSource[] = geneEffectSources(args.character.geneIds, args.genes, args.combinations, args.character.environment);
  // Aspects are narrative only in the current MVP.
  const installed = new Map(args.character.implants.map((item) => [item.id, item]));
  for (const state of implantStates) {
    const definition = args.implants.find((entry) => entry.id === state.definitionId);
    const instance = installed.get(state.instanceId);
    if (!definition || !instance || !activeIds.has(instance.id)) continue;
    sources.push(...definition.effects.map((effect) => ({ id: `${instance.id}:${effect.id}`, label: definition.name, effect })));
  }
  if (args.character.geneIds.includes('pure-steel')) sources.push({ id: 'pure-steel:stabilit-immunity', label: 'Чистая сталь', effect: { id: 'pure-steel-stabilit-immunity', statId: 'dailyStabilit', operation: 'override', value: 0 } });
  const activeInstances = args.character.implants.filter((item) => activeIds.has(item.id));
  const unknownStabilit = activeInstances.filter((item) => args.implants.some((definition) => definition.id === item.definitionId && definition.dailyStabilitMg === null));
  const stabilit = activeInstances.reduce((sum, item) => sum + (args.implants.find((definition) => definition.id === item.definitionId)?.dailyStabilitMg ?? 0), 0);
  const base = { dailyCalories: args.base.calories, dailyElements: args.base.elementsG, dailyStabilit: stabilit, movementSpeed: 6, naturalArmorLevel: args.character.armorLevel };
  const resolved = resolveEffects(base, sources, args.registry.filter((stat) => stat.target === 'character'), args.character.environment);
  return {
    needs: { calories: resolved.dailyCalories?.value ?? args.base.calories, elementsG: resolved.dailyElements?.value ?? args.base.elementsG, stabilitMg: resolved.dailyStabilit?.value ?? stabilit },
    breakdown: resolved,
    warnings: [...Object.values(resolved).flatMap((entry) => entry.warnings), ...(unknownStabilit.length ? [`Не указана суточная стоимость Стабилита для: ${unknownStabilit.map((item) => args.implants.find((definition) => definition.id === item.definitionId)?.name ?? item.definitionId).join(', ')}.`] : [])],
    implantStates,
  };
}

export function deriveItemStats(character: Character, itemId: string, registry: StatDefinition[]) {
  const item = character.items.find((entry) => entry.id === itemId);
  if (!item) return {};
  const base: Record<string, number> = {};
  if (item.type === 'armor') {
    base.armorLevel = item.armorLevel; base.armorDurability = item.durability;
    base.slotsS = item.providedSlots?.S ?? 0; base.slotsM = item.providedSlots?.M ?? 0; base.slotsL = item.providedSlots?.L ?? 0;
  } else if (item.type === 'weapon') {
    base.armorPenetration = item.armorPenetration;
    if (item.ranges?.length === 2) { base.optimalRange = item.ranges[0]; base.maxRange = item.ranges[1]; }
  }
  else if (item.type === 'equipment') {
    base.slotsS = item.providedSlots.S; base.slotsM = item.providedSlots.M; base.slotsL = item.providedSlots.L;
  }
  const sources: EffectSource[] = [];
  // Item traits and aspect effects were removed from the MVP model.
  return resolveEffects(base, sources, registry.filter((stat) => stat.target === 'item'), character.environment);
}
