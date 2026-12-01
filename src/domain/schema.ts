import { z } from 'zod';

const finite = z.number().finite();
const id = z.string().min(1);
const effect = z.object({ id, statId: id, operation: z.enum(['add', 'multiply', 'override']), value: finite, itemId: id.optional(), condition: z.enum(['fullSun', 'hibernation', 'notHibernation']).optional() });
const resources = z.object({ calories: finite, elementsG: finite, stabilitMg: finite });
const consumableResources = z.object({ calories: finite.nonnegative(), elementsG: finite.nonnegative(), stabilitMg: finite.nonnegative() });
const capacity = z.object({ S: z.number().int().nonnegative(), M: z.number().int().nonnegative(), L: z.number().int().nonnegative() });
const baseItem = { id, name: z.string(), description: z.string(), size: z.enum(['S', 'M', 'L']).nullable(), location: z.enum(['stored', 'equipped', 'slotless']), quantity: z.number().int().positive().optional(), notes: z.string().optional(), traits: z.array(z.object({ id, name: z.string(), description: z.string() })).optional() };
const item = z.discriminatedUnion('type', [
  z.object({ ...baseItem, type: z.literal('weapon'), armorPenetration: finite.nonnegative(), ammo: z.object({ current: z.number().int().nonnegative(), max: z.number().int().nonnegative() }).optional(), ranges: z.array(finite.nonnegative()).optional() }),
  z.object({ ...baseItem, type: z.literal('armor'), armorLevel: finite.nonnegative(), durability: finite.nonnegative(), maxDurability: finite.nonnegative(), providedSlots: capacity.optional() }),
  z.object({ ...baseItem, type: z.literal('equipment'), providedSlots: capacity }),
  z.object({ ...baseItem, type: z.literal('consumable'), resources: consumableResources }),
  z.object({ ...baseItem, type: z.literal('misc'), details: z.string().optional() }),
]);
const skill = z.object({ id, name: z.string(), description: z.string(), maxUses: z.number().int().nonnegative(), remainingUses: z.number().int().nonnegative(), resetTrigger: z.enum(['combat', 'day']) }).strict();

export const characterSchema = z.object({
  schemaVersion: z.literal(2), id,
  profile: z.object({ name: z.string(), age: finite.nonnegative().nullable(), speciesId: id, role: z.string(), combatStyle: z.string(), personality: z.array(z.string()), backstory: z.string() }),
  trits: finite, day: z.number().int().positive(), armorLevel: finite.nonnegative().default(0), resources,
  inspiration: z.object({ general: z.number().int().min(0).max(20), aspect: z.number().int().min(0).max(2) }),
  health: z.object({ currentHp: finite.nonnegative(), maxHp: finite.nonnegative(), critical: z.boolean(), status: z.string(), notes: z.string() }),
  geneIds: z.array(id), implants: z.array(z.object({ id, definitionId: id, disabled: z.boolean() })),
  items: z.array(item), aspects: z.array(z.object({ id, name: z.string(), description: z.string() })), skills: z.array(skill),
  environment: z.object({ fullSun: z.boolean(), hibernation: z.boolean() }),
}).superRefine((character, context) => {
  const collections = [
    ['geneIds', character.geneIds],
    ['implants', character.implants.map((entry) => entry.id)],
    ['items', character.items.map((entry) => entry.id)],
    ['aspects', character.aspects.map((entry) => entry.id)],
    ['skills', character.skills.map((entry) => entry.id)],
  ] as const;
  for (const [path, values] of collections) if (new Set(values).size !== values.length) context.addIssue({ code: z.ZodIssueCode.custom, path: [path], message: 'ID должны быть уникальными внутри списка.' });
  character.skills.forEach((skill, index) => {
    if (skill.remainingUses > skill.maxUses) context.addIssue({ code: z.ZodIssueCode.custom, path: ['skills', index, 'remainingUses'], message: 'Остаток применений больше лимита.' });
  });
  character.items.forEach((entry, index) => {
    if ((entry.type === 'armor' || entry.type === 'equipment') && (entry.size !== null || !['slotless', 'equipped'].includes(entry.location))) context.addIssue({ code: z.ZodIssueCode.custom, path: ['items', index], message: 'Броня и экипировка должны быть бесслотовыми.' });
    if (entry.type !== 'armor' && entry.type !== 'equipment' && (entry.location === 'equipped' || (entry.location === 'stored' && entry.size === null) || (entry.location === 'slotless' && entry.size !== null))) context.addIssue({ code: z.ZodIssueCode.custom, path: ['items', index], message: 'Недопустимое размещение предмета для его типа и размера.' });
    if (entry.type === 'weapon' && entry.ammo && entry.ammo.current > entry.ammo.max) context.addIssue({ code: z.ZodIssueCode.custom, path: ['items', index, 'ammo', 'current'], message: 'Текущие боеприпасы превышают вместимость.' });
    if (entry.type === 'armor' && entry.durability > entry.maxDurability) context.addIssue({ code: z.ZodIssueCode.custom, path: ['items', index, 'durability'], message: 'Текущая прочность превышает максимальную.' });
  });
  if (character.health.currentHp > character.health.maxHp) context.addIssue({ code: z.ZodIssueCode.custom, path: ['health', 'currentHp'], message: 'Текущие HP не могут превышать максимум.' });
});

export const statDefinitionSchema = z.object({ id, name: z.string(), category: z.string(), unit: z.string(), keywords: z.array(z.string()), allowedOperations: z.array(z.enum(['add', 'multiply', 'override'])), target: z.enum(['character', 'item']) });
export const geneDefinitionSchema = z.object({ id, name: z.string(), description: z.string(), category: z.string(), effects: z.array(effect) });
export const implantDefinitionSchema = z.object({ id, name: z.string(), description: z.string(), category: z.string(), dailyStabilitMg: finite.nonnegative().nullable(), effects: z.array(effect), dependencies: z.array(id) });

export function validateCharacter(input: unknown) { return characterSchema.safeParse(input); }
