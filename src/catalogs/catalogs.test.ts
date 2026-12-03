import { describe, expect, it } from 'vitest';
import { genes, geneCombinations, implants, species, statRegistry } from '../infrastructure/catalogs';

const unique = (ids: string[]) => new Set(ids).size === ids.length;

describe('built-in catalogs', () => {
  it('contains genetic modifications and implants with stable unique IDs', () => {
    expect(unique(genes.map((entry) => entry.id))).toBe(true);
    expect(unique(implants.map((entry) => entry.id))).toBe(true);
    expect(unique(statRegistry.map((entry) => entry.id))).toBe(true);
  });

  it('keeps all combination references valid', () => {
    const geneIds = new Set(genes.map((entry) => entry.id));
    for (const combination of geneCombinations) {
      expect(combination.requiredAll.every((id) => geneIds.has(id))).toBe(true);
      expect((combination.requiredAny ?? []).every((id) => geneIds.has(id))).toBe(true);
    }
  });

  it('keeps unrelated combination rules out of the Pure Steel gene description', () => {
    const pureSteel = genes.find((entry) => entry.id === 'pure-steel');
    expect(pureSteel?.description).toContain('зависимости от "Стабилита"');
    expect(pureSteel?.description).toContain('Цена: бесценно.');
    expect(pureSteel?.description).not.toContain('Комбинации');
  });

  it('uses approved singular species names without changing stable IDs', () => {
    const approvedNames = {
      alchemist: 'Алхимик',
      helion: 'Гелионий',
      gravitant: 'Гравитанец',
      ignis: 'Игнис',
      carbide: 'Карбид',
      cosmopolitan: 'Космополит',
      cryonid: 'Крионид',
      mechanic: 'Механик',
      oceanid: 'Океанид',
      gardener: 'Садовод',
      siphon: 'Сифон (Пустынник)',
      umbr: 'Умбра',
      guardian: 'Хранитель',
    };
    for (const [id, name] of Object.entries(approvedNames))
      expect(species.find((entry) => entry.id === id)?.name).toBe(name);
  });
});
