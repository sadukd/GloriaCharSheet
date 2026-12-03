import { describe, expect, it } from 'vitest';
import { idRegistryIssues } from './catalog-id-registry.mjs';

describe('catalog ID registry', () => {
  it('rejects removed and unregistered IDs with the affected catalog path', () => {
    expect(idRegistryIssues({ genes: ['gene-a', 'gene-b'] }, { genes: ['gene-a', 'gene-c'] })).toEqual([
      'catalog ID registry.genes: ID "gene-b" was removed; deprecate and retain its definition',
      'catalog ID registry.genes: ID "gene-c" is new; update the reviewed ID registry',
    ]);
  });

  it('checks nested species creation options and registry shape', () => {
    expect(
      idRegistryIssues(
        { creationOptions: { species: { rule: ['old-option'] } } },
        { creationOptions: { species: { rule: [] } } },
      ),
    ).toContain(
      'catalog ID registry.creationOptions.species.rule: ID "old-option" was removed; deprecate and retain its definition',
    );
    expect(idRegistryIssues(['one'], { one: true })).toContain(
      'catalog ID registry: registry shape changed; review and update it explicitly',
    );
  });
});
