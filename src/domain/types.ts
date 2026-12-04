export type Id = string;
export type Size = 'S' | 'M' | 'L';
export type Resources = { calories: number; elementsG: number; stabilitMg: number };
export type Operation = 'add' | 'multiply' | 'override';
export type ResetTrigger = 'combat' | 'day';
export type EffectCondition = 'fullSun' | 'hibernation' | 'notHibernation';

export interface Effect {
  id: Id;
  statId: Id;
  operation: Operation;
  value: number;
  itemId?: Id;
  conditions?: readonly EffectCondition[];
}

export type Computable = { type: 'descriptive' };
export type Trait = { id: Id; name: string; description: string } & Computable;
export type Aspect = { id: Id; name: string; description: string };
type SkillBase = {
  id: Id;
  name: string;
  description: string;
  maxUses: number;
  remainingUses: number;
  resetTrigger: ResetTrigger;
};
export type Skill = SkillBase & { type: 'descriptive' };
export type SkillDefinition = Omit<SkillBase, 'id' | 'remainingUses'> & { type?: 'descriptive' };
export type SlotCapacity = Record<Size, number>;
export type ItemBase = {
  id: Id;
  name: string;
  description: string;
  size: Size | null;
  location: 'stored' | 'equipped' | 'slotless';
  quantity?: number;
  traits?: Trait[];
  notes?: string;
};
export type Item = ItemBase &
  (
    | {
        type: 'weapon';
        armorPenetration: number;
        ammo?: { current: number; max: number; type?: string };
        ranges?: number[];
      }
    | { type: 'armor'; armorLevel: number; durability: number; maxDurability: number; providedSlots?: SlotCapacity }
    | { type: 'equipment'; providedSlots: SlotCapacity }
    | { type: 'consumable'; resources: Resources; ammunitionType?: string }
    | { type: 'misc' }
  );

export interface InstalledImplant {
  id: Id;
  definitionId: Id;
  disabled: boolean;
}
export interface Symbiote {
  id: Id;
  name: string;
  description: string;
  dailyCalories: number;
  dailyElementsG: number;
}
export interface Character {
  schemaVersion: 2;
  id: Id;
  profile: {
    name: string;
    age: number | null;
    speciesId: Id;
    role: string;
    combatStyle: string;
    personality: string[];
    backstory: string;
  };
  trits: number;
  day: number;
  armorLevel: number;
  naturalArmorMaxDurability: number;
  armorPoolCurrent: number;
  resources: Resources;
  inspiration: { general: number; aspect: number };
  health: { currentHp: number; maxHp: number; critical: boolean; status: string; notes: string };
  geneIds: Id[];
  implants: InstalledImplant[];
  symbiotes: Symbiote[];
  items: Item[];
  aspects: Aspect[];
  skills: Skill[];
  environment: { fullSun: boolean; hibernation: boolean };
  speciesState: Record<string, number>;
}

export interface NamedDefinition {
  id: Id;
  name: string;
  description: string;
  deprecated?: boolean;
}
export interface SpeciesDefinition extends NamedDefinition {
  innateGeneIds: Id[];
  innateImplantIds: Id[];
  personalityTraits: string[];
  creationRules: CreationSelectionRule[];
  abilityIds: Id[];
  initialSpeciesState: Record<string, number>;
  unresolvedRules: { id: Id; text: string; questionId: string }[];
  geneExchange?: { maxRemovals: number; removalMultiple: number; grantsPerMultiple: number };
}
export type CreationGrant =
  | { type: 'gene'; id: Id }
  | { type: 'implant'; id: Id }
  | { type: 'trits'; amount: number }
  | { type: 'resource'; values: Partial<Resources> }
  | { type: 'speciesState'; id: Id; amount: number };
export interface CreationOption {
  id: Id;
  label: string;
  description?: string;
  deprecated?: boolean;
  grants: CreationGrant[];
}
export interface CreationSelectionRule {
  id: Id;
  title: string;
  description?: string;
  count: number;
  minSelections?: number;
  maxSelections?: number;
  wholeSetCompensationOptionId?: Id;
  options: CreationOption[];
  legacyChoice?: 'genetic' | 'implant' | 'neurocomputer';
}
export interface AbilityDefinition extends NamedDefinition {
  category: string;
  speciesId: Id;
  resources?: { id: Id; name: string }[];
  stabilitDiscount?: {
    fraction: number;
    maxInstalledImplantsExclusive: number;
    requiresNoGenes: boolean;
  };
}
export interface GeneDefinition extends NamedDefinition {
  category: string;
  effects: Effect[];
}
export interface ImplantDefinition extends NamedDefinition {
  category: string;
  dailyStabilitMg: number | null;
  effects: Effect[];
  dependencies: Id[];
}
export interface GeneCombination extends NamedDefinition {
  requiredAll: Id[];
  requiredAny?: Id[];
  effects: Effect[];
  replacesEffectIds?: Id[];
}
export interface StatDefinition {
  id: Id;
  name: string;
  category: string;
  unit: string;
  keywords: string[];
  allowedOperations: Operation[];
  target: 'character' | 'item';
}
