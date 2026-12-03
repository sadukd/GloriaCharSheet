import type { Character, Skill, SkillDefinition } from '../../domain/types';
import { DomainError } from '../../domain/errors';
import { makeId } from '../shared/id';

export function useSkill(character: Character, skillId: string): Character {
  const target = character.skills.find((skill) => skill.id === skillId);
  if (!target) throw new DomainError('UNKNOWN_SKILL', `Навык «${skillId}» не найден.`);
  if (target.remainingUses <= 0) return character;
  return {
    ...character,
    skills: character.skills.map((skill) =>
      skill.id !== skillId ? skill : { ...skill, remainingUses: skill.remainingUses - 1 },
    ),
  };
}

export function endCombat(character: Character): Character {
  return {
    ...character,
    skills: character.skills.map((skill) =>
      skill.resetTrigger === 'combat' ? { ...skill, remainingUses: skill.maxUses } : skill,
    ),
  };
}

export function startSession(character: Character): Character {
  return { ...character, inspiration: { ...character.inspiration, aspect: 2 } };
}

export function addAspect(character: Character, name: string, description: string): Character {
  const cleanName = name.trim();
  if (!cleanName) throw new DomainError('INVALID_ASPECT_NAME', 'Укажите название аспекта.');
  return { ...character, aspects: [...character.aspects, { id: makeId(), name: cleanName, description }] };
}

export function addSkill(character: Character, input: SkillDefinition): Character {
  const name = input.name.trim();
  if (!name) throw new DomainError('INVALID_SKILL_NAME', 'Укажите название навыка.');
  if (!Number.isInteger(input.maxUses) || input.maxUses < 0)
    throw new DomainError('INVALID_SKILL_LIMIT', 'Лимит применений должен быть целым неотрицательным числом.');
  const skill: Skill = { ...input, type: 'descriptive', id: makeId(), name, remainingUses: input.maxUses };
  return {
    ...character,
    skills: [...character.skills, skill],
  };
}

export function updateAspect(
  character: Character,
  id: string,
  input: { name: string; description: string },
): Character {
  const name = input.name.trim();
  if (!name) throw new DomainError('INVALID_ASPECT_NAME', 'Укажите название аспекта.');
  if (!character.aspects.some((aspect) => aspect.id === id))
    throw new DomainError('UNKNOWN_ASPECT', `Аспект «${id}» не найден.`);
  return {
    ...character,
    aspects: character.aspects.map((aspect) => (aspect.id === id ? { ...aspect, ...input, name } : aspect)),
  };
}

export function updateSkill(character: Character, id: string, input: SkillDefinition): Character {
  const name = input.name.trim();
  if (!name) throw new DomainError('INVALID_SKILL_NAME', 'Укажите название навыка.');
  if (!Number.isInteger(input.maxUses) || input.maxUses < 0)
    throw new DomainError('INVALID_SKILL_LIMIT', 'Лимит применений должен быть целым неотрицательным числом.');
  if (!character.skills.some((skill) => skill.id === id))
    throw new DomainError('UNKNOWN_SKILL', `Навык «${id}» не найден.`);
  const updated = character.skills.map((skill) => {
    if (skill.id !== id) return skill;
    const remainingUses = Math.min(skill.remainingUses, input.maxUses);
    return { ...skill, ...input, type: 'descriptive', name, remainingUses } as Skill;
  });
  return {
    ...character,
    skills: updated,
  };
}

export function removeAspect(character: Character, id: string): Character {
  return { ...character, aspects: character.aspects.filter((aspect) => aspect.id !== id) };
}

export function removeSkill(character: Character, id: string): Character {
  return { ...character, skills: character.skills.filter((skill) => skill.id !== id) };
}

export function adjustInspiration(character: Character, kind: 'general' | 'aspect', delta: number): Character {
  if (!Number.isInteger(delta))
    throw new DomainError('INVALID_COUNTER_CHANGE', 'Изменение вдохновения должно быть целым числом.');
  const max = kind === 'general' ? 20 : 2;
  return {
    ...character,
    inspiration: { ...character.inspiration, [kind]: Math.max(0, Math.min(max, character.inspiration[kind] + delta)) },
  };
}

export function adjustSpeciesResource(character: Character, resourceId: string, delta: number): Character {
  if (!Number.isInteger(delta))
    throw new DomainError('INVALID_COUNTER_CHANGE', 'Изменение расового счётчика должно быть целым числом.');
  return {
    ...character,
    speciesState: {
      ...character.speciesState,
      [resourceId]: Math.max(0, (character.speciesState[resourceId] ?? 0) + delta),
    },
  };
}
