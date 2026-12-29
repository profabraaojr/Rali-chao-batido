/**
 * Compares external data with a complete example, so that missing or misspelt fields are reported.
 * Numbers must be positive, except those whose path is in `freeNumbers`. Every item of a list is
 * compared with the first item of the example list; list items share the path `list[]`.
 */
export function compareWithExample(
  data: unknown,
  example: unknown,
  freeNumbers: ReadonlySet<string>,
  problems: string[],
  path = '',
  label = path,
): void {
  if (Array.isArray(example)) {
    if (!Array.isArray(data)) {
      problems.push(`${label}: expected a list`);
      return;
    }
    if (example.length === 0) return;
    data.forEach((item, index) => {
      compareWithExample(
        item,
        example[0],
        freeNumbers,
        problems,
        `${path}[]`,
        `${label}[${index}]`,
      );
    });
  } else if (typeof example === 'object' && example !== null) {
    if (typeof data !== 'object' || data === null) {
      problems.push(`${label}: expected an object`);
      return;
    }
    const join = (base: string, key: string) => (base ? `${base}.${key}` : key);
    for (const [key, value] of Object.entries(example)) {
      const child = (data as Record<string, unknown>)[key];
      compareWithExample(child, value, freeNumbers, problems, join(path, key), join(label, key));
    }
  } else if (typeof data !== typeof example) {
    problems.push(`${label}: expected a ${typeof example}`);
  } else if (typeof data === 'number') {
    if (!Number.isFinite(data)) problems.push(`${label}: expected a finite number`);
    else if (data <= 0 && !freeNumbers.has(path)) problems.push(`${label}: expected more than 0`);
  }
}
