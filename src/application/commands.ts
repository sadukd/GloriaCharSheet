import type { Character } from '../domain/types';
import type { CatalogSet } from './catalogs';
import * as creation from './creation/commands';
import * as metabolism from './metabolism/commands';
import * as character from './character/commands';
import * as inventory from './inventory/commands';
import * as combat from './combat/commands';
import * as abilities from './abilities/commands';
import * as organism from './organism/commands';

export type { CatalogSet } from './catalogs';
export type { CharacterCreation } from './creation/commands';
export type { ConsumeResult } from './inventory/commands';
export type { ReloadResult } from './inventory/commands';
export type { NeedsReport } from './metabolism/commands';
export { createCharacter, createSiphon } from './creation/commands';
export { advanceDay, getNeeds, previewAdvanceDay } from './metabolism/commands';
export {
  adjustTritBalance,
  changeSpecies,
  replaceImportedCharacter,
  setEnvironment,
  setGameDay,
  setMaximumHp,
  setResource,
  setTritBalance,
  updateHealth,
  fullyHeal,
  updateProfile,
  validateCharacterState,
} from './character/commands';
export {
  adjustStackQuantity,
  fireWeapon,
  reloadWeapon,
  consumeItem,
  removeItem,
  saveItem,
  setArmorPool,
  repairArmor,
  setItemEquipped,
} from './inventory/commands';
export { applyDamage } from './combat/commands';
export {
  addAspect,
  addSkill,
  adjustInspiration,
  adjustSpeciesResource,
  endCombat,
  removeAspect,
  removeSkill,
  startSession,
  updateAspect,
  updateSkill,
  useSkill,
} from './abilities/commands';
export {
  addGene,
  addImplant,
  removeGeneAt,
  removeImplant,
  setImplantDisabled,
  addSymbiote,
  updateSymbiote,
  removeSymbiote,
} from './organism/commands';

export function createCommands(catalogs: CatalogSet) {
  return {
    createCharacter: (input: creation.CharacterCreation) => creation.createCharacter(input, catalogs),
    createSiphon: (input: creation.CharacterCreation) => creation.createSiphon(input, catalogs),
    getNeeds: (value: Character) => metabolism.getNeeds(value, catalogs),
    previewAdvanceDay: (value: Character) => metabolism.previewAdvanceDay(value, catalogs),
    advanceDay: (value: Character) => metabolism.advanceDay(value, catalogs),
    applyDamage: (value: Character, armorPenetration: number) => {
      const naturalArmorLevel =
        metabolism.getNeeds(value, catalogs).breakdown.naturalArmorLevel?.value ?? value.armorLevel;
      return combat.applyDamage(value, armorPenetration, naturalArmorLevel);
    },
    ...character,
    ...inventory,
    ...abilities,
    ...organism,
  };
}
