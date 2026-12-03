import type { Character, Resources, SpeciesDefinition } from '../../domain/types';
import { DomainError } from '../../domain/errors';
import { validateCharacter } from '../../domain/schema';
import { makeId } from '../shared/id';

export function validateCharacterState(character: Character): Character {
  const parsed = validateCharacter(character);
  if (!parsed.success)
    throw new DomainError(
      'INVALID_CHARACTER_STATE',
      parsed.error.issues.map((issue) => `${issue.path.join('.') || 'лист'}: ${issue.message}`).join('; '),
    );
  return parsed.data as Character;
}

export function setGameDay(character: Character, day: number): Character {
  if (!Number.isInteger(day) || day <= 0)
    throw new DomainError('INVALID_DAY', 'Игровой день должен быть целым числом больше нуля.');
  return { ...character, day };
}

export function updateProfile(character: Character, changes: Partial<Character['profile']>): Character {
  const speciesChanged = changes.speciesId !== undefined && changes.speciesId !== character.profile.speciesId;
  return {
    ...character,
    profile: { ...character.profile, ...changes },
    ...(speciesChanged ? { speciesState: {} } : {}),
  };
}

export function changeSpecies(
  character: Character,
  species: SpeciesDefinition,
  previous?: SpeciesDefinition,
): Character {
  if (species.id === character.profile.speciesId) return character;
  const previousGenes = new Set(previous?.innateGeneIds ?? []);
  const previousImplants = new Set(previous?.innateImplantIds ?? []);
  const geneIds = character.geneIds.filter((id) => !previousGenes.has(id));
  for (const id of species.innateGeneIds) if (!geneIds.includes(id)) geneIds.push(id);
  const implants = character.implants.filter((entry) => !previousImplants.has(entry.definitionId));
  for (const definitionId of species.innateImplantIds)
    if (!implants.some((entry) => entry.definitionId === definitionId))
      implants.push({ id: makeId(), definitionId, disabled: false });
  return {
    ...character,
    profile: { ...character.profile, speciesId: species.id },
    geneIds,
    implants,
    speciesState: { ...species.initialSpeciesState },
  };
}

export function setTritBalance(character: Character, trits: number): Character {
  if (!Number.isFinite(trits)) throw new DomainError('INVALID_TRITS', 'Баланс TR должен быть конечным числом.');
  return { ...character, trits };
}

export function adjustTritBalance(character: Character, delta: number): Character {
  if (!Number.isFinite(delta)) throw new DomainError('INVALID_TRITS', 'Изменение TR должно быть конечным числом.');
  return { ...character, trits: character.trits + delta };
}

export function setResource(character: Character, resource: keyof Resources, value: number): Character {
  if (!Number.isFinite(value))
    throw new DomainError('INVALID_RESOURCE_VALUE', 'Запас ресурса должен быть конечным числом.');
  return { ...character, resources: { ...character.resources, [resource]: value } };
}

export function setEnvironment(character: Character, changes: Partial<Character['environment']>): Character {
  return { ...character, environment: { ...character.environment, ...changes } };
}

export function updateHealth(character: Character, changes: Partial<Character['health']>): Character {
  const next = { ...character.health, ...changes };
  if (
    !Number.isFinite(next.currentHp) ||
    !Number.isFinite(next.maxHp) ||
    next.currentHp < 0 ||
    next.maxHp < 0 ||
    next.currentHp > next.maxHp
  )
    throw new DomainError(
      'INVALID_HEALTH',
      'HP должны быть конечными числами, неотрицательными и текущие не выше максимума.',
    );
  next.critical = next.currentHp === 0;
  return { ...character, health: next };
}

export function setMaximumHp(character: Character, maxHp: number): Character {
  if (!Number.isFinite(maxHp) || maxHp < 0)
    throw new DomainError('INVALID_HEALTH', 'Максимум HP должен быть конечным неотрицательным числом.');
  return updateHealth(character, { maxHp, currentHp: Math.min(character.health.currentHp, maxHp) });
}

export function fullyHeal(character: Character): Character {
  return updateHealth(character, { currentHp: character.health.maxHp, status: '' });
}

export function replaceImportedCharacter(current: Character, imported: Character): Character {
  return { ...imported, id: current.id };
}
