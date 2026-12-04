import type {
  Character,
  Effect,
  EffectCondition,
  GeneCombination,
  ImplantDefinition,
  Resources,
  StatDefinition,
} from '../types';

export interface EffectSource {
  id: string;
  label: string;
  effect: Effect;
}
export interface StatResult {
  statId: string;
  value: number;
  sources: { id: string; label: string; operation: Effect['operation']; amount: number }[];
  warnings: string[];
}

function conditionApplies(conditions: Effect['conditions'], context: { fullSun: boolean; hibernation: boolean }) {
  return (conditions ?? []).every((condition: EffectCondition) => {
    if (condition === 'notHibernation') return !context.hibernation;
    return context[condition];
  });
}

export function resolveEffects(
  base: Record<string, number>,
  sources: EffectSource[],
  registry: StatDefinition[],
  context: { fullSun: boolean; hibernation: boolean },
): Record<string, StatResult> {
  const output: Record<string, StatResult> = {};
  const seenSourceIds = new Set<string>();
  const distinctSources = sources.filter((source) => {
    if (seenSourceIds.has(source.id)) return false;
    seenSourceIds.add(source.id);
    return true;
  });
  for (const stat of registry) {
    let value = base[stat.id] ?? 0;
    const candidates = distinctSources.filter(
      ({ effect }) => effect.statId === stat.id && conditionApplies(effect.conditions, context),
    );
    const contributions: StatResult['sources'] = [];
    const warnings: string[] = [];
    const unsupported = candidates.filter(({ effect }) => !stat.allowedOperations.includes(effect.operation));
    for (const source of unsupported)
      warnings.push(
        `Операция «${source.effect.operation}» не разрешена для «${stat.name}» (источник: ${source.label}); эффект пропущен.`,
      );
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
    const conflictingOverrideValues = new Set(overrides.map((source) => source.effect.value));
    if (conflictingOverrideValues.size > 1) {
      warnings.push(`Несколько эффектов переопределяют «${stat.name}». Переопределения не применены (Q08).`);
    } else {
      for (const source of overrides) {
        value = source.effect.value;
        contributions.push({ id: source.id, label: source.label, operation: 'override', amount: source.effect.value });
      }
    }
    value = Math.sign(value) * Math.round(Math.abs(value));
    if (!Number.isFinite(value)) warnings.push('Результат не является конечным числом.');
    if (stat.id.startsWith('slots') && (!Number.isInteger(value) || value < 0))
      warnings.push('Вместимость должна быть целым неотрицательным числом.');
    if (stat.id.startsWith('daily') && value < 0)
      warnings.push(`Суточная потребность «${stat.name}» рассчитана отрицательной; требуется проверка правила.`);
    output[stat.id] = { statId: stat.id, value, sources: contributions, warnings };
  }
  return output;
}

export function geneEffectSources(
  geneIds: string[],
  geneCatalog: { id: string; name: string; effects: Effect[] }[],
  combinations: GeneCombination[],
  context: { fullSun: boolean; hibernation: boolean },
): EffectSource[] {
  const present = new Set(geneIds);
  const combinationEffects: EffectSource[] = [];
  const replaced = new Set<string>();
  for (const combo of combinations) {
    if (
      combo.requiredAll.every((id) => present.has(id)) &&
      (!combo.requiredAny || combo.requiredAny.some((id) => present.has(id)))
    ) {
      const activeEffects = combo.effects.filter((effect) => conditionApplies(effect.conditions, context));
      if (activeEffects.length === 0) continue;
      combo.replacesEffectIds?.forEach((id) => replaced.add(id));
      combinationEffects.push(
        ...activeEffects.map((effect) => ({ id: `${combo.id}:${effect.id}`, label: combo.name, effect })),
      );
    }
  }
  const regular = geneCatalog
    .filter((gene) => present.has(gene.id))
    .flatMap((gene) =>
      gene.effects
        .filter((effect) => !replaced.has(effect.id) && conditionApplies(effect.conditions, context))
        .map((effect) => ({ id: effect.id, label: gene.name, effect })),
    );
  return [...regular, ...combinationEffects];
}

export function resolveImplantActivity(character: Character, definitions: ImplantDefinition[]) {
  const installedByDefinition = new Map<string, Character['implants']>();
  for (const instance of character.implants) {
    const instances = installedByDefinition.get(instance.definitionId) ?? [];
    installedByDefinition.set(instance.definitionId, [...instances, instance]);
  }
  const resolved = new Map<string, { active: boolean; missingDependencies: string[] }>();
  const evaluating = new Set<string>();

  const evaluate = (instance: Character['implants'][number]): { active: boolean; missingDependencies: string[] } => {
    const known = resolved.get(instance.id);
    if (known) return known;
    if (evaluating.has(instance.id)) {
      return { active: false, missingDependencies: [instance.definitionId] };
    }
    evaluating.add(instance.id);
    const definition = definitions.find((entry) => entry.id === instance.definitionId);
    const dependencies = definition?.dependencies ?? [];
    const missingDependencies: string[] = dependencies.filter(
      (dependency) => !(installedByDefinition.get(dependency) ?? []).some((candidate) => evaluate(candidate).active),
    );
    const result = { active: !instance.disabled && missingDependencies.length === 0, missingDependencies };
    evaluating.delete(instance.id);
    resolved.set(instance.id, result);
    return result;
  };

  return character.implants.map((instance) => {
    const state = evaluate(instance);
    return {
      instanceId: instance.id,
      definitionId: instance.definitionId,
      active: state.active,
      disabled: instance.disabled,
      missingDependencies: state.missingDependencies,
    };
  });
}

export function dailyNeeds(args: {
  base: Resources;
  character: Character;
  genes: { id: string; name: string; effects: Effect[] }[];
  combinations: GeneCombination[];
  implants: ImplantDefinition[];
  registry: StatDefinition[];
  abilities?: {
    id: string;
    name: string;
    speciesId: string;
    stabilitDiscount?: {
      fraction: number;
      maxInstalledImplantsExclusive: number;
      requiresNoGenes: boolean;
    };
  }[];
}) {
  const implantStates = resolveImplantActivity(args.character, args.implants);
  const activeIds = new Set(implantStates.filter((entry) => entry.active).map((entry) => entry.instanceId));
  const sources: EffectSource[] = geneEffectSources(
    args.character.geneIds,
    args.genes,
    args.combinations,
    args.character.environment,
  );
  for (const symbiote of args.character.symbiotes) {
    if (symbiote.dailyCalories > 0)
      sources.push({
        id: `${symbiote.id}:calories`,
        label: `Симбиот: ${symbiote.name}`,
        effect: {
          id: `${symbiote.id}:calories`,
          statId: 'dailyCalories',
          operation: 'add',
          value: symbiote.dailyCalories,
        },
      });
    if (symbiote.dailyElementsG > 0)
      sources.push({
        id: `${symbiote.id}:elements`,
        label: `Симбиот: ${symbiote.name}`,
        effect: {
          id: `${symbiote.id}:elements`,
          statId: 'dailyElements',
          operation: 'add',
          value: symbiote.dailyElementsG,
        },
      });
  }
  // Aspects are narrative only in the current MVP.
  const installed = new Map(args.character.implants.map((item) => [item.id, item]));
  for (const state of implantStates) {
    const definition = args.implants.find((entry) => entry.id === state.definitionId);
    const instance = installed.get(state.instanceId);
    if (!definition || !instance || !activeIds.has(instance.id)) continue;
    sources.push(
      ...definition.effects.map((effect) => ({ id: `${instance.id}:${effect.id}`, label: definition.name, effect })),
    );
  }
  const speciesAbilityDiscount = (args.abilities ?? []).find(
    (ability) =>
      ability.speciesId === args.character.profile.speciesId &&
      ability.stabilitDiscount &&
      args.character.implants.length < ability.stabilitDiscount.maxInstalledImplantsExclusive &&
      (!ability.stabilitDiscount.requiresNoGenes || args.character.geneIds.length === 0),
  );
  if (speciesAbilityDiscount?.stabilitDiscount) {
    sources.push({
      id: `${speciesAbilityDiscount.id}:stabilit-discount`,
      label: speciesAbilityDiscount.name,
      effect: {
        id: `${speciesAbilityDiscount.id}:stabilit-discount`,
        statId: 'dailyStabilit',
        operation: 'multiply',
        value: 1 - speciesAbilityDiscount.stabilitDiscount.fraction,
      },
    });
  }
  const hasPureSteel = args.character.geneIds.includes('pure-steel');
  const activeInstances = args.character.implants.filter((item) => activeIds.has(item.id));
  const unknownStabilit = activeInstances.filter((item) =>
    args.implants.some((definition) => definition.id === item.definitionId && definition.dailyStabilitMg === null),
  );
  const duplicateGeneIds = args.character.geneIds.filter((id, index, list) => list.indexOf(id) !== index);
  const implantDefinitionIds = args.character.implants.map((instance) => instance.definitionId);
  const duplicateImplantIds = implantDefinitionIds.filter((id, index, list) => list.indexOf(id) !== index);
  const stabilit = activeInstances.reduce(
    (sum, item) =>
      sum + (args.implants.find((definition) => definition.id === item.definitionId)?.dailyStabilitMg ?? 0),
    0,
  );
  const base = {
    dailyCalories: args.base.calories,
    dailyElements: args.base.elementsG,
    dailyStabilit: stabilit,
    movementSpeed: 6,
    naturalArmorLevel: args.character.armorLevel,
  };
  const resolved = resolveEffects(
    base,
    sources,
    args.registry.filter((stat) => stat.target === 'character'),
    args.character.environment,
  );
  if (hasPureSteel)
    resolved.dailyStabilit = {
      statId: 'dailyStabilit',
      value: 0,
      sources: [{ id: 'pure-steel:stabilit-immunity', label: 'Чистая сталь', operation: 'override', amount: 0 }],
      warnings: [],
    };
  const overrideConflict = ['dailyCalories', 'dailyElements', 'dailyStabilit'].some((statId) =>
    resolved[statId]?.warnings.some((warning) =>
      warning.toLocaleLowerCase('ru').includes('переопределения не применены'),
    ),
  );
  const invalidDailyNeeds = ['dailyCalories', 'dailyElements', 'dailyStabilit'].some((statId) => {
    const value = resolved[statId]?.value;
    return value !== undefined && (!Number.isFinite(value) || value < 0);
  });
  const unresolvedRules = [
    ...(overrideConflict ? ['conflicting-overrides'] : []),
    ...(invalidDailyNeeds ? ['invalid-daily-needs'] : []),
    ...(!hasPureSteel && unknownStabilit.length ? ['unknown-implant-stabilit'] : []),
    ...(duplicateGeneIds.length || duplicateImplantIds.length ? ['duplicate-modification-effects'] : []),
  ];
  return {
    needs: {
      calories: resolved.dailyCalories?.value ?? args.base.calories,
      elementsG: resolved.dailyElements?.value ?? args.base.elementsG,
      stabilitMg: resolved.dailyStabilit?.value ?? stabilit,
    },
    breakdown: resolved,
    warnings: [
      ...Object.values(resolved).flatMap((entry) => entry.warnings),
      ...(invalidDailyNeeds
        ? ['Суточная потребность должна быть конечной и неотрицательной; завершение суток заблокировано.']
        : []),
      ...(!hasPureSteel && unknownStabilit.length
        ? [
            `Не указана суточная стоимость Стабилита для: ${unknownStabilit.map((item) => args.implants.find((definition) => definition.id === item.definitionId)?.name ?? item.definitionId).join(', ')}. Это блокирует завершение суток (Q03).`,
          ]
        : []),
      ...(duplicateGeneIds.length || duplicateImplantIds.length
        ? [
            `Повторяются генетические модификации или импланты (${[...new Set([...duplicateGeneIds, ...duplicateImplantIds])].join(', ')}). Их расчёт не определён (Q12); завершение суток заблокировано до уточнения.`,
          ]
        : []),
    ],
    unresolvedRules,
    implantStates,
  };
}

export function deriveItemStats(character: Character, itemId: string, registry: StatDefinition[]) {
  const item = character.items.find((entry) => entry.id === itemId);
  if (!item) return {};
  const base: Record<string, number> = {};
  if (item.type === 'armor') {
    base.armorLevel = item.armorLevel;
    base.armorDurability = item.durability;
    base.slotsS = item.providedSlots?.S ?? 0;
    base.slotsM = item.providedSlots?.M ?? 0;
    base.slotsL = item.providedSlots?.L ?? 0;
  } else if (item.type === 'weapon') {
    base.armorPenetration = item.armorPenetration;
    if (!item.ammo || item.ammo.max === 0) {
      base.optimalRange = 1;
      base.maxRange = 1;
    } else if (item.ranges?.length === 2) {
      base.optimalRange = item.ranges[0];
      base.maxRange = item.ranges[1];
    }
  } else if (item.type === 'equipment') {
    base.slotsS = item.providedSlots.S;
    base.slotsM = item.providedSlots.M;
    base.slotsL = item.providedSlots.L;
  }
  const sources: EffectSource[] = [];
  // Item traits are descriptive; they do not contribute mechanical effects.
  return resolveEffects(
    base,
    sources,
    registry.filter((stat) => stat.target === 'item'),
    character.environment,
  );
}
