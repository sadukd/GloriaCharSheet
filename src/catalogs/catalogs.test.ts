import { describe, expect, it } from 'vitest';
import { genes, geneCombinations } from './genes';
import { implants } from './implants';
import { statRegistry } from './stats';

const unique = (ids: string[]) => new Set(ids).size === ids.length;

describe('built-in catalogs', () => {
  it('contains every genetic modification and implant entry with stable unique IDs', () => {
    expect(genes).toHaveLength(53);
    expect(implants).toHaveLength(45);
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
});
