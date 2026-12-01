import { characterSchema } from '../domain/schema';
import type { Character } from '../domain/types';
import { genes } from '../catalogs/genes';
import { implants } from '../catalogs/implants';
import { species } from '../catalogs/species';

const KEY = 'gloria-character-v1';
let lastLoadError = '';
export function loadCharacter(): Character | null {
  try {
    const saved = localStorage.getItem(KEY);
    if (!saved) { lastLoadError = ''; return null; }
    const parsed: unknown = JSON.parse(saved);
    const result = validateImportedCharacter(parsed);
    if (!result.success) { lastLoadError = result.error; return null; }
    lastLoadError = '';
    return result.data;
  } catch { lastLoadError = 'Не удалось прочитать локальное сохранение. Исходные данные не удалены.'; return null; }
}
export function getCharacterLoadError() { return lastLoadError; }
export function clearCharacterLoadError() { lastLoadError = ''; }
export function saveCharacter(character: Character): boolean {
  try { localStorage.setItem(KEY, JSON.stringify(character)); return true; }
  catch { return false; }
}
export function exportCharacter(character: Character) {
  return JSON.stringify(character, null, 2);
}

export function validateImportedCharacter(input: unknown): { success: true; data: Character } | { success: false; error: string } {
  if (!input || typeof input !== 'object' || !('schemaVersion' in input)) return { success: false, error: 'Файл не содержит версии схемы сохранения.' };
  const version = (input as { schemaVersion?: unknown }).schemaVersion;
  if (version !== 2) return { success: false, error: `Версия сохранения ${String(version)} не поддерживается. Текущий лист не изменён.` };
  const parsed = characterSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: parsed.error.issues.map((issue) => `${issue.path.join('.') || 'лист'}: ${issue.message}`).join('; ') };
  const unknownGenes = parsed.data.geneIds.filter((id) => !genes.some((gene) => gene.id === id));
  const unknownImplants = parsed.data.implants.map((entry) => entry.definitionId).filter((id) => !implants.some((item) => item.id === id));
  const unknownSpecies = species.every((entry) => entry.id !== parsed.data.profile.speciesId) ? [parsed.data.profile.speciesId] : [];
  const danglingItemTargets: string[] = [];
  const missingItemTargets: string[] = [];
  const unknownStats: string[] = [];
  const misdirectedTraitEffects: string[] = [];
  if (unknownGenes.length || unknownImplants.length || unknownStats.length || unknownSpecies.length || danglingItemTargets.length || missingItemTargets.length || misdirectedTraitEffects.length) return { success: false, error: `Неизвестные или несвязанные ID: ${[...unknownSpecies, ...unknownGenes, ...unknownImplants, ...unknownStats, ...danglingItemTargets, ...missingItemTargets, ...misdirectedTraitEffects].join(', ')}` };
  return { success: true, data: parsed.data as Character };
}

export function downloadCharacter(character: Character) {
  const url = URL.createObjectURL(new Blob([exportCharacter(character)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url; link.download = `${character.profile.name || 'character'}-sheet.json`; link.click();
  URL.revokeObjectURL(url);
}

export function downloadStoredBackup(): boolean {
  try {
    const saved = localStorage.getItem(KEY);
    if (!saved) return false;
    const url = URL.createObjectURL(new Blob([saved], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url; link.download = 'gloria-local-backup.json'; link.click();
    URL.revokeObjectURL(url);
    return true;
  } catch { return false; }
}
