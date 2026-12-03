import { characterSchema } from '../domain/schema';
import type { Character } from '../domain/types';
import { genes, implants, species } from './catalogs';

export function exportCharacter(character: Character) {
  return JSON.stringify(character, null, 2);
}

export function validateImportedCharacter(
  input: unknown,
): { success: true; data: Character } | { success: false; error: string } {
  if (!input || typeof input !== 'object' || !('schemaVersion' in input))
    return { success: false, error: 'Файл не содержит версии схемы сохранения.' };
  const version = (input as { schemaVersion?: unknown }).schemaVersion;
  if (version !== 2)
    return {
      success: false,
      error: `Версия сохранения ${String(version)} не поддерживается. Текущий лист не изменён.`,
    };
  const raw = input as Record<string, unknown>;
  const migrated = { ...raw };
  if (!('armorPoolCurrent' in raw) && Array.isArray(raw.items)) {
    migrated.armorPoolCurrent = raw.items.reduce((sum: number, entry) => {
      if (!entry || typeof entry !== 'object') return sum;
      const armor = entry as { type?: unknown; location?: unknown; durability?: unknown };
      return armor.type === 'armor' && armor.location === 'equipped' && typeof armor.durability === 'number'
        ? sum + armor.durability
        : sum;
    }, 0);
  }
  if (!('naturalArmorMaxDurability' in raw)) migrated.naturalArmorMaxDurability = 0;
  const parsed = characterSchema.safeParse(migrated);
  if (!parsed.success)
    return {
      success: false,
      error: parsed.error.issues.map((issue) => `${issue.path.join('.') || 'лист'}: ${issue.message}`).join('; '),
    };
  const unknownGenes = parsed.data.geneIds.filter((id) => !genes.some((gene) => gene.id === id));
  const unknownImplants = parsed.data.implants
    .map((entry) => entry.definitionId)
    .filter((id) => !implants.some((item) => item.id === id));
  const unknownSpecies = species.every((entry) => entry.id !== parsed.data.profile.speciesId)
    ? [parsed.data.profile.speciesId]
    : [];
  if (unknownGenes.length || unknownImplants.length || unknownSpecies.length)
    return {
      success: false,
      error: `Неизвестные ID: ${[...unknownSpecies, ...unknownGenes, ...unknownImplants].join(', ')}`,
    };
  return { success: true, data: parsed.data as Character };
}

export function downloadCharacter(character: Character) {
  const url = URL.createObjectURL(new Blob([exportCharacter(character)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `${character.profile.name || 'character'}-sheet.json`;
  link.click();
  URL.revokeObjectURL(url);
}
