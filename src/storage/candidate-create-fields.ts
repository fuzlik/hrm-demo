import { demoCandidateCreateFields, type CandidateCreateCatalogItem, type CandidateCreateField } from '../demo-data/candidate-create-fields';
import { programCardLibrary, resolveCardField } from '../demo-data/card-sections';
import { leadCardFieldId } from '../demo-data/lead-preset-fields';
import { leadsDemoProgramId } from '../demo-data/programs';
import { readCardSections } from './card-sections';

const storageKey = (programId: string) => `hrm.candidate-create-fields.v1.${programId}`;

function isCandidateCreateField(value: unknown): value is CandidateCreateField {
  if (typeof value !== 'object' || value === null) return false;
  const field = value as Record<string, unknown>;
  return typeof field.id === 'string' && typeof field.name === 'string' && typeof field.required === 'boolean';
}

export function readCandidateCreateFields(programId: string): CandidateCreateField[] {
  const catalog = candidateCreateCatalog(programId);
  const byId = new Map(catalog.map((field) => [field.id, field]));
  let saved: CandidateCreateField[] = programId === 'polytech' || programId === leadsDemoProgramId ? demoCandidateCreateFields : [];
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(storageKey(programId)) ?? 'null');
    if (Array.isArray(stored) && stored.every(isCandidateCreateField)) saved = stored;
  } catch {
    // Use the program's defaults when there is no readable configuration.
  }
  const unique = new Set<string>();
  return saved.flatMap((field) => {
    const id = leadCardFieldId(field.id);
    const entry = byId.get(id);
    if (!entry || unique.has(id)) return [];
    unique.add(id);
    return [{ ...entry, required: field.required }];
  });
}

export function candidateCreateCatalog(programId: string): CandidateCreateCatalogItem[] {
  const library = programCardLibrary(programId);
  return readCardSections(programId).flatMap(({ fields }) => [...fields]
    .sort((left, right) => left.position - right.position)
    .flatMap((field) => {
      const { id, label, type } = resolveCardField(field, library);
      return type === 'sim' || type === 'list' ? [] : [{ id: leadCardFieldId(id), name: label }];
    }));
}

export function writeCandidateCreateFields(programId: string, fields: CandidateCreateField[]) {
  const available = new Set(candidateCreateCatalog(programId).map(({ id }) => id));
  const current = fields.filter(({ id }) => available.has(id));
  if (!current.some(({ required }) => required)) return false;
  localStorage.setItem(storageKey(programId), JSON.stringify(current));
  return true;
}
