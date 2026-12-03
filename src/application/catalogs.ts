import type {
  AbilityDefinition,
  GeneCombination,
  GeneDefinition,
  ImplantDefinition,
  SpeciesDefinition,
  StatDefinition,
} from '../domain/types';

export interface CatalogSet {
  genes: readonly GeneDefinition[];
  combinations: readonly GeneCombination[];
  implants: readonly ImplantDefinition[];
  species: readonly SpeciesDefinition[];
  stats: readonly StatDefinition[];
  abilities: readonly AbilityDefinition[];
}
