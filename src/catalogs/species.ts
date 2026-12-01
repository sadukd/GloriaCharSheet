import { siphonBaseGeneIds, siphonOptionalGeneIds } from './genes';
import type { SpeciesDefinition } from '../domain/types';
export const species: SpeciesDefinition[] = [{
  id: 'siphon', name: 'Сифон (Пустынник)', description: 'Вид персонажа MVP.',
  baseGeneIds: [...siphonBaseGeneIds], optionalGeneIds: [...siphonOptionalGeneIds],
  optionalImplantIds: ['infrared-detector', 'thermoregulatory-stabilizer', 'environment-scanner'],
  creationChoices: { geneticAlternativeTrits: 100, implantAlternativeTrits: 75, alwaysInstall: 'atp-converter', optionalNeurocomputer: 'neurocomputer' },
  dailyBase: { calories: 2000, elementsG: 125, stabilitMg: 0 },
}];
export const catalogStatus = { complete: true, note: 'Каталоги генов и имплантов перенесены из PDF; механические правила без однозначной числовой трактовки сохранены описательно.' } as const;
