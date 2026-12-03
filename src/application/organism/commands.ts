import type { Character, GeneDefinition, ImplantDefinition, Symbiote } from '../../domain/types';
import { DomainError } from '../../domain/errors';
import { makeId } from '../shared/id';

export function addGene(character: Character, geneId: string, genes: readonly GeneDefinition[]): Character {
  const definition = genes.find((gene) => gene.id === geneId);
  if (!definition || definition.deprecated)
    throw new DomainError('UNAVAILABLE_GENE', `Ген «${geneId}» отсутствует или недоступен для установки.`);
  if (character.geneIds.includes(geneId))
    throw new DomainError('DUPLICATE_GENE', `Ген «${definition.name}» уже установлен.`);
  return { ...character, geneIds: [...character.geneIds, geneId] };
}

export function removeGeneAt(character: Character, index: number): Character {
  if (!Number.isInteger(index) || index < 0 || index >= character.geneIds.length)
    throw new DomainError('INVALID_GENE_INDEX', 'Не удалось найти выбранный экземпляр гена.');
  return { ...character, geneIds: character.geneIds.filter((_, currentIndex) => currentIndex !== index) };
}

export function addImplant(
  character: Character,
  definitionId: string,
  implants: readonly ImplantDefinition[],
): Character {
  const definition = implants.find((implant) => implant.id === definitionId);
  if (!definition || definition.deprecated)
    throw new DomainError('UNAVAILABLE_IMPLANT', `Имплант «${definitionId}» отсутствует или недоступен для установки.`);
  if (character.implants.some((implant) => implant.definitionId === definitionId))
    throw new DomainError('DUPLICATE_IMPLANT', `Имплант «${definition.name}» уже установлен.`);
  return { ...character, implants: [...character.implants, { id: makeId(), definitionId, disabled: false }] };
}

export function setImplantDisabled(character: Character, instanceId: string, disabled: boolean): Character {
  if (!character.implants.some((implant) => implant.id === instanceId))
    throw new DomainError('UNKNOWN_IMPLANT_INSTANCE', `Установленный имплант «${instanceId}» не найден.`);
  return {
    ...character,
    implants: character.implants.map((implant) => (implant.id === instanceId ? { ...implant, disabled } : implant)),
  };
}

export function removeImplant(character: Character, instanceId: string): Character {
  return { ...character, implants: character.implants.filter((implant) => implant.id !== instanceId) };
}

export type SymbioteInput = Omit<Symbiote, 'id'>;

function validateSymbiote(input: SymbioteInput): SymbioteInput {
  const name = input.name.trim();
  if (!name) throw new DomainError('INVALID_SYMBIOTE', 'Укажите название симбиота.');
  if (
    !Number.isFinite(input.dailyCalories) ||
    input.dailyCalories < 0 ||
    !Number.isFinite(input.dailyElementsG) ||
    input.dailyElementsG < 0
  )
    throw new DomainError(
      'INVALID_SYMBIOTE_COST',
      'Расход калорий и элементов должен быть конечным неотрицательным числом.',
    );
  return { ...input, name };
}

export function addSymbiote(character: Character, input: SymbioteInput): Character {
  const value = validateSymbiote(input);
  return { ...character, symbiotes: [...character.symbiotes, { ...value, id: makeId() }] };
}

export function updateSymbiote(character: Character, instanceId: string, input: SymbioteInput): Character {
  if (!character.symbiotes.some((entry) => entry.id === instanceId))
    throw new DomainError('UNKNOWN_SYMBIOTE', `Симбиот «${instanceId}» не найден.`);
  const value = validateSymbiote(input);
  return {
    ...character,
    symbiotes: character.symbiotes.map((entry) => (entry.id === instanceId ? { ...value, id: instanceId } : entry)),
  };
}

export function removeSymbiote(character: Character, instanceId: string): Character {
  if (!character.symbiotes.some((entry) => entry.id === instanceId))
    throw new DomainError('UNKNOWN_SYMBIOTE', `Симбиот «${instanceId}» не найден.`);
  return { ...character, symbiotes: character.symbiotes.filter((entry) => entry.id !== instanceId) };
}
