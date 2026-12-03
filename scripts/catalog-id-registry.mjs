export function idRegistryIssues(locked, current, location = 'catalog ID registry') {
  if (Array.isArray(locked) && Array.isArray(current)) {
    return [
      ...locked
        .filter((id) => !current.includes(id))
        .map((id) => `${location}: ID "${id}" was removed; deprecate and retain its definition`),
      ...current
        .filter((id) => !locked.includes(id))
        .map((id) => `${location}: ID "${id}" is new; update the reviewed ID registry`),
    ];
  }
  if (
    !locked ||
    !current ||
    typeof locked !== 'object' ||
    typeof current !== 'object' ||
    Array.isArray(locked) ||
    Array.isArray(current)
  )
    return [`${location}: registry shape changed; review and update it explicitly`];

  return [...new Set([...Object.keys(locked), ...Object.keys(current)])].flatMap((key) =>
    idRegistryIssues(locked[key], current[key], `${location}.${key}`),
  );
}
