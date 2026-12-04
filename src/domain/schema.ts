import { z } from 'zod';

const finite = z.number().finite();
const id = z.string().min(1);
const deprecated = z.boolean().optional();
const effect = z
  .object({
    id,
    statId: id,
    operation: z.enum(['add', 'multiply', 'override']),
    value: finite,
    itemId: id.optional(),
    conditions: z.array(z.enum(['fullSun', 'hibernation', 'notHibernation'])).optional(),
  })
  .strict()
  .superRefine((value, context) => {
    if (value.conditions?.includes('hibernation') && value.conditions.includes('notHibernation'))
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['conditions'],
        message: 'Условия «гибернация» и «бодрствование» взаимоисключающие.',
      });
  });
const resources = z.object({ calories: finite, elementsG: finite, stabilitMg: finite }).strict();
const consumableResources = z
  .object({
    calories: finite.nonnegative(),
    elementsG: finite.nonnegative(),
    stabilitMg: finite.nonnegative(),
  })
  .strict();
const capacity = z
  .object({
    S: z.number().int().nonnegative(),
    M: z.number().int().nonnegative(),
    L: z.number().int().nonnegative(),
  })
  .strict();
const baseItem = {
  id,
  name: z.string(),
  description: z.string(),
  size: z.enum(['S', 'M', 'L']).nullable(),
  location: z.enum(['stored', 'equipped', 'slotless']),
  quantity: z.number().int().nonnegative().optional(),
  traits: z
    .array(
      z.object({ id, name: z.string(), description: z.string(), deprecated, type: z.literal('descriptive') }).strict(),
    )
    .optional(),
  notes: z.string().optional(),
};
const item = z.discriminatedUnion('type', [
  z
    .object({
      ...baseItem,
      type: z.literal('weapon'),
      armorPenetration: finite.nonnegative(),
      ammo: z
        .object({
          current: z.number().int().nonnegative(),
          max: z.number().int().nonnegative(),
          type: z.string().optional(),
        })
        .strict()
        .optional(),
      ranges: z.array(finite.nonnegative()).optional(),
    })
    .strict(),
  z
    .object({
      ...baseItem,
      type: z.literal('armor'),
      armorLevel: finite.nonnegative(),
      durability: finite.nonnegative(),
      maxDurability: finite.nonnegative(),
      providedSlots: capacity.optional(),
    })
    .strict(),
  z.object({ ...baseItem, type: z.literal('equipment'), providedSlots: capacity }).strict(),
  z
    .object({
      ...baseItem,
      type: z.literal('consumable'),
      resources: consumableResources,
      ammunitionType: z.string().optional(),
    })
    .strict(),
  z.object({ ...baseItem, type: z.literal('misc') }).strict(),
]);
const skillBase = {
  id,
  name: z.string(),
  description: z.string(),
  maxUses: z.number().int().nonnegative(),
  remainingUses: z.number().int().nonnegative(),
  resetTrigger: z.enum(['combat', 'day']),
};
const skill = z
  .union([
    z.object({ ...skillBase, type: z.literal('descriptive') }).strict(),
    z.object({ ...skillBase, type: z.literal('computational'), effects: z.array(effect).min(1) }).strict(),
    // Schema v2 saves created before skill kinds were introduced remain importable.
    z.object(skillBase).strict(),
  ])
  .transform((value) => {
    if ('effects' in value) {
      const { effects, ...descriptive } = value;
      const preservedEffects = `\n\nСохранённые данные старых эффектов (только описание): ${JSON.stringify(effects)}`;
      return {
        ...descriptive,
        type: 'descriptive' as const,
        description: `${descriptive.description}${preservedEffects}`,
      };
    }
    return 'type' in value ? value : { ...value, type: 'descriptive' as const };
  });

export const characterSchema = z
  .object({
    schemaVersion: z.literal(2),
    id,
    profile: z
      .object({
        name: z.string(),
        age: finite.nonnegative().nullable(),
        speciesId: id,
        role: z.string(),
        combatStyle: z.string(),
        personality: z.array(z.string()),
        backstory: z.string(),
      })
      .strict(),
    trits: finite,
    day: z.number().int().positive(),
    armorLevel: finite.nonnegative().default(0),
    naturalArmorMaxDurability: finite.nonnegative().default(0),
    armorPoolCurrent: finite.nonnegative().default(0),
    resources,
    inspiration: z
      .object({ general: z.number().int().min(0).max(20), aspect: z.number().int().min(0).max(2) })
      .strict(),
    health: z
      .object({
        currentHp: finite.nonnegative(),
        maxHp: finite.nonnegative(),
        critical: z.boolean(),
        status: z.string(),
        notes: z.string(),
      })
      .strict(),
    geneIds: z.array(id),
    implants: z.array(z.object({ id, definitionId: id, disabled: z.boolean() }).strict()),
    symbiotes: z
      .array(
        z
          .object({
            id,
            name: z.string(),
            description: z.string(),
            dailyCalories: finite.nonnegative(),
            dailyElementsG: finite.nonnegative(),
          })
          .strict(),
      )
      .default([]),
    items: z.array(item),
    aspects: z.array(z.object({ id, name: z.string(), description: z.string() }).strict()),
    skills: z.array(skill),
    environment: z.object({ fullSun: z.boolean(), hibernation: z.boolean() }).strict(),
    speciesState: z.record(id, finite),
  })
  .strict()
  .superRefine((character, context) => {
    const collections = [
      ['implants', character.implants.map((entry) => entry.id)],
      ['symbiotes', character.symbiotes.map((entry) => entry.id)],
      ['items', character.items.map((entry) => entry.id)],
      ['aspects', character.aspects.map((entry) => entry.id)],
      ['skills', character.skills.map((entry) => entry.id)],
    ] as const;
    for (const [path, values] of collections)
      if (new Set(values).size !== values.length)
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: [path],
          message: 'ID должны быть уникальными внутри списка.',
        });
    if (new Set(character.geneIds).size !== character.geneIds.length)
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['geneIds'],
        message: 'Один и тот же ген нельзя установить повторно.',
      });
    if (new Set(character.implants.map((entry) => entry.definitionId)).size !== character.implants.length)
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['implants'],
        message: 'Один и тот же имплант нельзя установить повторно.',
      });
    character.skills.forEach((skill, index) => {
      if (skill.remainingUses > skill.maxUses)
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['skills', index, 'remainingUses'],
          message: 'Остаток применений больше лимита.',
        });
    });
    character.items.forEach((entry, index) => {
      if (
        (entry.type === 'armor' || entry.type === 'equipment') &&
        (entry.size !== null || !['slotless', 'equipped'].includes(entry.location))
      )
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['items', index],
          message: 'Броня и экипировка должны быть бесслотовыми.',
        });
      if (
        entry.type !== 'armor' &&
        entry.type !== 'equipment' &&
        (entry.location === 'equipped' ||
          (entry.location === 'stored' && entry.size === null) ||
          (entry.location === 'slotless' && entry.size !== null))
      )
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['items', index],
          message: 'Недопустимое размещение предмета для его типа и размера.',
        });
      if (entry.type === 'weapon' && entry.ammo && entry.ammo.current > entry.ammo.max)
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['items', index, 'ammo', 'current'],
          message: 'Текущие боеприпасы превышают вместимость.',
        });
      if (entry.type === 'armor' && entry.durability > entry.maxDurability)
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['items', index, 'durability'],
          message: 'Текущая прочность превышает максимальную.',
        });
    });
    if (character.health.currentHp > character.health.maxHp)
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['health', 'currentHp'],
        message: 'Текущие HP не могут превышать максимум.',
      });
    const armorMaximum =
      character.naturalArmorMaxDurability +
      character.items.reduce(
        (sum, entry) => sum + (entry.type === 'armor' && entry.location === 'equipped' ? entry.maxDurability : 0),
        0,
      );
    if (character.armorPoolCurrent > armorMaximum)
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['armorPoolCurrent'],
        message: 'Текущая прочность превышает общий максимум брони.',
      });
    if (character.health.critical !== (character.health.currentHp === 0))
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['health', 'critical'],
        message: 'Критическое состояние должно соответствовать нулевым HP.',
      });
  });

export const statDefinitionSchema = z
  .object({
    id,
    name: z.string(),
    category: z.string(),
    unit: z.string(),
    keywords: z.array(z.string()),
    allowedOperations: z.array(z.enum(['add', 'multiply', 'override'])),
    target: z.enum(['character', 'item']),
  })
  .strict();
export const geneDefinitionSchema = z
  .object({
    id,
    name: z.string(),
    description: z.string(),
    deprecated,
    category: z.string(),
    effects: z.array(effect),
  })
  .strict();
export const implantDefinitionSchema = z
  .object({
    id,
    name: z.string(),
    description: z.string(),
    deprecated,
    category: z.string(),
    dailyStabilitMg: finite.nonnegative().nullable(),
    effects: z.array(effect),
    dependencies: z.array(id),
  })
  .strict();
export const geneCombinationSchema = z
  .object({
    id,
    name: z.string(),
    description: z.string(),
    deprecated,
    requiredAll: z.array(id),
    requiredAny: z.array(id).optional(),
    effects: z.array(effect),
    replacesEffectIds: z.array(id).optional(),
  })
  .strict();
const creationGrant = z.discriminatedUnion('type', [
  z.object({ type: z.literal('gene'), id }).strict(),
  z.object({ type: z.literal('implant'), id }).strict(),
  z.object({ type: z.literal('trits'), amount: finite }).strict(),
  z
    .object({
      type: z.literal('resource'),
      values: z
        .object({ calories: finite.optional(), elementsG: finite.optional(), stabilitMg: finite.optional() })
        .strict(),
    })
    .strict(),
  z.object({ type: z.literal('speciesState'), id, amount: finite }).strict(),
]);
export const speciesDefinitionSchema = z
  .object({
    id,
    name: z.string(),
    description: z.string(),
    deprecated,
    innateGeneIds: z.array(id),
    innateImplantIds: z.array(id),
    personalityTraits: z.array(z.string()),
    creationRules: z.array(
      z
        .object({
          id,
          title: z.string(),
          description: z.string().optional(),
          count: z.number().int().nonnegative(),
          minSelections: z.number().int().nonnegative().optional(),
          maxSelections: z.number().int().nonnegative().optional(),
          wholeSetCompensationOptionId: id.optional(),
          options: z.array(
            z
              .object({
                id,
                label: z.string(),
                description: z.string().optional(),
                deprecated,
                grants: z.array(creationGrant),
              })
              .strict(),
          ),
          legacyChoice: z.enum(['genetic', 'implant', 'neurocomputer']).optional(),
        })
        .strict(),
    ),
    abilityIds: z.array(id),
    initialSpeciesState: z.record(id, finite),
    unresolvedRules: z.array(z.object({ id, text: z.string(), questionId: z.string() }).strict()),
    geneExchange: z
      .object({
        maxRemovals: z.number().int().positive(),
        removalMultiple: z.number().int().positive(),
        grantsPerMultiple: z.number().int().positive(),
      })
      .strict()
      .optional(),
  })
  .strict()
  .superRefine((species, context) => {
    species.creationRules.forEach((rule, index) => {
      const min = rule.minSelections ?? rule.count;
      const max = rule.maxSelections ?? rule.count;
      if (min > max || rule.count < min || rule.count > max)
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['creationRules', index],
          message: 'Границы выбора не содержат исходное количество.',
        });
      const optionIds = rule.options.map((option) => option.id);
      if (new Set(optionIds).size !== optionIds.length)
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['creationRules', index, 'options'],
          message: 'ID вариантов должны быть уникальны.',
        });
      if (
        rule.wholeSetCompensationOptionId &&
        !rule.options.some(
          (option) =>
            option.id === rule.wholeSetCompensationOptionId && option.grants.some((grant) => grant.type === 'trits'),
        )
      )
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['creationRules', index, 'wholeSetCompensationOptionId'],
          message: 'Компенсация за весь набор должна ссылаться на вариант, начисляющий триты.',
        });
    });
  });
export const abilityDefinitionSchema = z
  .object({
    id,
    name: z.string(),
    description: z.string(),
    deprecated,
    category: z.string(),
    speciesId: id,
    resources: z.array(z.object({ id, name: z.string() }).strict()).optional(),
    stabilitDiscount: z
      .object({
        fraction: z.number().finite().min(0).max(1),
        maxInstalledImplantsExclusive: z.number().int().positive(),
        requiresNoGenes: z.boolean(),
      })
      .strict()
      .optional(),
  })
  .strict();

export function validateCharacter(input: unknown) {
  return characterSchema.safeParse(input);
}
