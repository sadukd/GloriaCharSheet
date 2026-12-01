export type Id = string;
export type Size = 'S' | 'M' | 'L';
export type Resources = { calories: number; elementsG: number; stabilitMg: number };
export type Operation = 'add' | 'multiply' | 'override';
export type ResetTrigger = 'combat' | 'day';

export interface Effect {
  id: Id;
  statId: Id;
  operation: Operation;
  value: number;
  itemId?: Id;
  condition?: 'fullSun' | 'hibernation' | 'notHibernation';
}

export type Computable = { type: 'descriptive' } | { type: 'computational'; effects: Effect[] };
export type Trait = { id: Id; name: string; description: string } & Computable;
export type Aspect = { id: Id; name: string; description: string };
export type ItemTrait = { id: Id; name: string; description: string };
export type Skill = { id: Id; name: string; description: string; maxUses: number; remainingUses: number; resetTrigger: ResetTrigger };
export type SlotCapacity = Record<Size, number>;
export type ItemBase = { id: Id; name: string; description: string; size: Size | null; location: 'stored' | 'equipped' | 'slotless'; quantity?: number; notes?: string; traits?: ItemTrait[] };
export type Item = ItemBase & (
  | { type: 'weapon'; armorPenetration: number; ammo?: { current: number; max: number }; ranges?: number[] }
  | { type: 'armor'; armorLevel: number; durability: number; maxDurability: number; providedSlots?: SlotCapacity }
  | { type: 'equipment'; providedSlots: SlotCapacity }
  | { type: 'consumable'; resources: Resources }
  | { type: 'misc'; details?: string }
);

export interface InstalledImplant { id: Id; definitionId: Id; disabled: boolean }
export interface Character {
  schemaVersion: 2;
  id: Id;
  profile: { name: string; age: number | null; speciesId: Id; role: string; combatStyle: string; personality: string[]; backstory: string };
  trits: number;
  day: number;
  armorLevel: number;
  resources: Resources;
  inspiration: { general: number; aspect: number };
  health: { currentHp: number; maxHp: number; critical: boolean; status: string; notes: string };
  geneIds: Id[];
  implants: InstalledImplant[];
  items: Item[];
  aspects: Aspect[];
  skills: Skill[];
  environment: { fullSun: boolean; hibernation: boolean };
}

export interface NamedDefinition { id: Id; name: string; description: string }
export interface SpeciesDefinition extends NamedDefinition {
  baseGeneIds: Id[];
  optionalGeneIds: Id[];
  optionalImplantIds: Id[];
  creationChoices: { geneticAlternativeTrits: number; implantAlternativeTrits: number; alwaysInstall: Id; optionalNeurocomputer: Id };
  dailyBase: Resources;
}
export interface GeneDefinition extends NamedDefinition { category: string; effects: Effect[] }
export interface ImplantDefinition extends NamedDefinition { category: string; dailyStabilitMg: number | null; effects: Effect[]; dependencies: Id[] }
export interface GeneCombination extends NamedDefinition { requiredAll: Id[]; requiredAny?: Id[]; effects: Effect[]; replacesEffectIds?: Id[] }
export interface StatDefinition { id: Id; name: string; category: string; unit: string; keywords: string[]; allowedOperations: Operation[]; target: 'character' | 'item' }
