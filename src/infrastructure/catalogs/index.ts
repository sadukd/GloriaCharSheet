import geneData from '../../catalogs/genes.json';
import combinationData from '../../catalogs/combinations.json';
import implantData from '../../catalogs/implants.json';
import speciesData from '../../catalogs/species.json';
import statData from '../../catalogs/stats.json';
import abilityData from '../../catalogs/abilities.json';
import type {
  AbilityDefinition,
  GeneCombination,
  GeneDefinition,
  ImplantDefinition,
  SpeciesDefinition,
  StatDefinition,
} from '../../domain/types';
import {
  abilityDefinitionSchema,
  geneCombinationSchema,
  geneDefinitionSchema,
  implantDefinitionSchema,
  speciesDefinitionSchema,
  statDefinitionSchema,
} from '../../domain/schema';

export const genes: GeneDefinition[] = geneDefinitionSchema.array().parse(geneData);
export const geneCombinations: GeneCombination[] = geneCombinationSchema.array().parse(combinationData);
export const implants: ImplantDefinition[] = implantDefinitionSchema.array().parse(implantData);
export const species: SpeciesDefinition[] = speciesDefinitionSchema.array().parse(speciesData);
export const statRegistry: readonly StatDefinition[] = statDefinitionSchema.array().parse(statData);
export const abilities: AbilityDefinition[] = abilityDefinitionSchema.array().parse(abilityData);
export const catalogImplantIds = implants.map((entry) => entry.id);
export const catalogSet = { genes, combinations: geneCombinations, implants, species, stats: statRegistry, abilities };
