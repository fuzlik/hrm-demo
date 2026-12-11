import { leadFields, type Lead } from '../demo-data/leads';
import type { CandidateFieldValue } from '../demo-data/candidate-create-fields';

const storageKey = (programId: string) => `hrm.created-candidates.v1.${programId}`;

function isFieldValue(value: unknown): value is CandidateFieldValue {
  if (typeof value !== 'object' || value === null) return false;
  const field = value as Record<string, unknown>;
  return typeof field.id === 'string' && typeof field.name === 'string' && typeof field.value === 'string';
}

function isLead(value: unknown): value is Lead {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  return typeof record.id === 'string'
    && typeof record.excluded === 'boolean'
    && (record.telegram === undefined || typeof record.telegram === 'string')
    && (record.formValues === undefined || (Array.isArray(record.formValues) && record.formValues.every(isFieldValue)))
    && (record.cardValues === undefined || (
      typeof record.cardValues === 'object' && record.cardValues !== null && !Array.isArray(record.cardValues)
    ))
    && leadFields.every(({ key }) => typeof record[key] === 'string');
}

export function readCreatedCandidates(programId: string): Lead[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(storageKey(programId)) ?? 'null');
    return Array.isArray(stored) ? stored.filter(isLead) : [];
  } catch {
    return [];
  }
}

export function writeCreatedCandidates(programId: string, candidates: Lead[]) {
  localStorage.setItem(storageKey(programId), JSON.stringify(candidates));
}
