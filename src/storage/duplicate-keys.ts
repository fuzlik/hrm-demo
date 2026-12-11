export type DuplicateKeyField = { id: string; label: string };

export type DuplicateKey = {
  id: string;
  name: string;
  fields: DuplicateKeyField[];
};

export const duplicateKeysStorageKey = (programId: string) => `hrm.duplicate-keys.v1.${programId}`;

function isDuplicateKeyField(value: unknown): value is DuplicateKeyField {
  if (!value || typeof value !== 'object') return false;
  const field = value as Partial<DuplicateKeyField>;
  return typeof field.id === 'string' && typeof field.label === 'string';
}

function isDuplicateKey(value: unknown): value is DuplicateKey {
  if (!value || typeof value !== 'object') return false;
  const key = value as Partial<DuplicateKey>;
  return typeof key.id === 'string' && typeof key.name === 'string'
    && Array.isArray(key.fields) && key.fields.length > 0 && key.fields.every(isDuplicateKeyField);
}

export function readDuplicateKeys(programId: string): DuplicateKey[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(duplicateKeysStorageKey(programId)) ?? 'null');
    return Array.isArray(saved) ? saved.filter(isDuplicateKey) : [];
  } catch {
    return [];
  }
}

export function updateDuplicateKeys(programId: string, update: (keys: DuplicateKey[]) => DuplicateKey[]) {
  const next = update(readDuplicateKeys(programId));
  localStorage.setItem(duplicateKeysStorageKey(programId), JSON.stringify(next));
  return next;
}
