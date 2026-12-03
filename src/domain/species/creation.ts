import type { CreationSelectionRule } from '../types';

export function isValidCreationSelection(rule: CreationSelectionRule, selected: readonly string[]): boolean {
  const wholeSetCompensation = rule.wholeSetCompensationOptionId;
  if (wholeSetCompensation && selected.length === 1 && selected[0] === wholeSetCompensation) return true;
  if (wholeSetCompensation && selected.includes(wholeSetCompensation)) return false;
  const minimum = rule.minSelections ?? rule.count;
  const maximum = rule.maxSelections ?? rule.count;
  return selected.length >= minimum && selected.length <= maximum;
}
