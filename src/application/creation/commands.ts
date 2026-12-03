import type { Character, CreationOption, Resources, SpeciesDefinition } from '../../domain/types';
import { DomainError } from '../../domain/errors';
import type { CatalogSet } from '../catalogs';
import { makeId } from '../shared/id';
import { getNeeds } from '../metabolism/commands';
import { isValidCreationSelection } from '../../domain/species/creation';

export interface CharacterCreation {
  speciesId?: string;
  name: string;
  age: number | null;
  personality: string[];
  backstory?: string;
  selections?: Record<string, string[]>;
  extraGene?: string | null;
  geneticCompensation?: boolean;
  selectedImplant?: string | null;
  implantCompensation?: boolean;
  neurocomputer?: boolean;
  geneExchange?: { removeGeneIds: string[]; addGeneIds: string[] };
}

export function createCharacter(input: CharacterCreation, catalogs: CatalogSet): Character {
  const selectedSpecies = catalogs.species.find((entry) => entry.id === (input.speciesId ?? 'siphon'));
  if (!selectedSpecies)
    throw new DomainError('UNKNOWN_SPECIES', `Неизвестный вид персонажа: ${input.speciesId ?? 'siphon'}`);
  if (!input.name.trim()) throw new DomainError('INVALID_NAME', 'Укажите имя персонажа.');
  if (input.age !== null && (!Number.isFinite(input.age) || input.age < 0))
    throw new DomainError('INVALID_AGE', 'Возраст не может быть отрицательным.');
  if (input.personality.map((trait) => trait.trim()).filter(Boolean).length < 2)
    throw new DomainError(
      'INSUFFICIENT_PERSONALITY_TRAITS',
      'Для создания персонажа укажите минимум две типичные черты характера.',
    );
  const selections = resolveCreationSelections(input, selectedSpecies);
  const geneIds = [...selectedSpecies.innateGeneIds];
  const installed = selectedSpecies.innateImplantIds.map((definitionId) => ({
    id: makeId(),
    definitionId,
    disabled: false,
  }));
  const initialResources: Resources = { calories: 0, elementsG: 0, stabilitMg: 0 };
  let startingTrits = 0;
  const speciesState = { ...selectedSpecies.initialSpeciesState };
  for (const rule of selectedSpecies.creationRules) {
    const chosenIds = selections[rule.id] ?? [];
    const minimum = rule.minSelections ?? rule.count;
    const maximum = rule.maxSelections ?? rule.count;
    if (!isValidCreationSelection(rule, chosenIds))
      throw new DomainError(
        'INVALID_CREATION_SELECTION_COUNT',
        rule.wholeSetCompensationOptionId
          ? `Для правила «${rule.title}» выберите ${rule.count} вариантов или одну компенсацию за весь набор.`
          : `Для правила «${rule.title}» нужно выбрать от ${minimum} до ${maximum} вариантов.`,
      );
    for (const chosenId of chosenIds) {
      const option = rule.options.find((entry) => entry.id === chosenId);
      if (!option || option.deprecated)
        throw new DomainError(
          'UNKNOWN_CREATION_OPTION',
          `Вариант «${chosenId}» для правила «${rule.title}» неизвестен или больше недоступен.`,
        );
      applyCreationGrants(
        option,
        {
          geneIds,
          installed,
          initialResources,
          speciesState,
          addTrits: (amount) => {
            startingTrits += amount;
          },
        },
        catalogs,
      );
    }
  }
  if (selectedSpecies.geneExchange) {
    const exchange = selectedSpecies.geneExchange;
    const requested = input.geneExchange ?? { removeGeneIds: [], addGeneIds: [] };
    if (
      requested.removeGeneIds.length > exchange.maxRemovals ||
      requested.removeGeneIds.length % exchange.removalMultiple !== 0 ||
      requested.addGeneIds.length !==
        (requested.removeGeneIds.length / exchange.removalMultiple) * exchange.grantsPerMultiple
    )
      throw new DomainError('INVALID_GENE_EXCHANGE', 'Проверьте чётное количество удаляемых генов и количество замен.');
    for (const geneId of requested.removeGeneIds) {
      const index = geneIds.indexOf(geneId);
      if (index < 0)
        throw new DomainError('INVALID_GENE_EXCHANGE', `Ген «${geneId}» нельзя удалить повторно или он отсутствует.`);
      geneIds.splice(index, 1);
    }
    for (const geneId of requested.addGeneIds) {
      if (!catalogs.genes.some((gene) => gene.id === geneId) || geneIds.includes(geneId))
        throw new DomainError('INVALID_GENE_EXCHANGE', `Ген «${geneId}» неизвестен или уже установлен.`);
      geneIds.push(geneId);
    }
  }
  if (installed.length > 0 && !installed.some((implant) => implant.definitionId === 'atp-converter')) {
    if (!catalogs.implants.some((entry) => entry.id === 'atp-converter'))
      throw new DomainError('UNKNOWN_IMPLANT_DEFINITION', 'В каталоге отсутствует имплант «atp-converter».');
    installed.unshift({ id: makeId(), definitionId: 'atp-converter', disabled: false });
  }
  const character: Character = {
    schemaVersion: 2,
    id: makeId(),
    armorLevel: 0,
    naturalArmorMaxDurability: 0,
    armorPoolCurrent: 0,
    profile: {
      name: input.name,
      age: input.age,
      speciesId: selectedSpecies.id,
      role: '',
      combatStyle: '',
      personality: input.personality.map((trait) => trait.trim()).filter(Boolean),
      backstory: input.backstory ?? '',
    },
    trits: startingTrits,
    day: 1,
    resources: { calories: 0, elementsG: 0, stabilitMg: 0 },
    inspiration: { general: 0, aspect: 0 },
    health: { currentHp: 1, maxHp: 1, critical: false, status: '', notes: '' },
    geneIds,
    implants: installed,
    symbiotes: [],
    items: [],
    aspects: [],
    skills: [],
    environment: { fullSun: false, hibernation: false },
    speciesState,
  };
  const needs = getNeeds(character, catalogs).needs;
  character.resources = {
    calories: needs.calories * 2 + initialResources.calories,
    elementsG: needs.elementsG * 2 + initialResources.elementsG,
    stabilitMg: needs.stabilitMg * 2 + initialResources.stabilitMg,
  };
  return character;
}

function resolveCreationSelections(input: CharacterCreation, species: SpeciesDefinition): Record<string, string[]> {
  if (input.selections) return input.selections;
  const selections: Record<string, string[]> = {};
  for (const rule of species.creationRules) {
    if (rule.legacyChoice === 'genetic') {
      const option = rule.options.find((entry) =>
        input.geneticCompensation
          ? entry.grants.some((grant) => grant.type === 'trits')
          : entry.grants.some((grant) => grant.type === 'gene' && grant.id === input.extraGene),
      );
      if (option) selections[rule.id] = [option.id];
    } else if (rule.legacyChoice === 'implant') {
      const option = rule.options.find((entry) =>
        input.implantCompensation
          ? entry.grants.some((grant) => grant.type === 'trits')
          : entry.grants.some((grant) => grant.type === 'implant' && grant.id === input.selectedImplant),
      );
      if (option)
        selections[rule.id] =
          input.implantCompensation && rule.wholeSetCompensationOptionId === option.id
            ? [option.id]
            : Array.from({ length: rule.count }, () => option.id);
    } else if (rule.legacyChoice === 'neurocomputer' && input.neurocomputer) {
      const option = rule.options.find((entry) => entry.grants.some((grant) => grant.type === 'implant'));
      if (option) selections[rule.id] = [option.id];
    }
  }
  return selections;
}

function applyCreationGrants(
  option: CreationOption,
  target: {
    geneIds: string[];
    installed: Character['implants'];
    initialResources: Resources;
    speciesState: Record<string, number>;
    addTrits: (amount: number) => void;
  },
  catalogs: CatalogSet,
) {
  for (const grant of option.grants) {
    if (grant.type === 'gene') {
      if (!catalogs.genes.some((entry) => entry.id === grant.id))
        throw new DomainError('UNKNOWN_GENE_DEFINITION', `В каталоге отсутствует ген «${grant.id}».`);
      if (target.geneIds.includes(grant.id))
        throw new DomainError('DUPLICATE_GENE', `Ген «${grant.id}» уже выбран для установки.`);
      target.geneIds.push(grant.id);
    } else if (grant.type === 'implant') {
      if (!catalogs.implants.some((entry) => entry.id === grant.id))
        throw new DomainError('UNKNOWN_IMPLANT_DEFINITION', `В каталоге отсутствует имплант «${grant.id}».`);
      if (target.installed.some((implant) => implant.definitionId === grant.id))
        throw new DomainError('DUPLICATE_IMPLANT', `Имплант «${grant.id}» уже выбран для установки.`);
      target.installed.push({ id: makeId(), definitionId: grant.id, disabled: false });
    } else if (grant.type === 'trits') {
      target.addTrits(grant.amount);
    } else if (grant.type === 'resource') {
      for (const [resource, value] of Object.entries(grant.values) as [keyof Resources, number][])
        target.initialResources[resource] += value;
    } else if (grant.type === 'speciesState') {
      target.speciesState[grant.id] = (target.speciesState[grant.id] ?? 0) + grant.amount;
    }
  }
}

export function createSiphon(input: CharacterCreation, catalogs: CatalogSet): Character {
  return createCharacter({ ...input, speciesId: 'siphon' }, catalogs);
}
