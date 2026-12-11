import type { Lead } from '../demo-data/leads';
import type { CandidateAction } from './candidate-card-values';

export type LeadExclusion = {
  reason: string;
  reasonId?: string;
  comment: string;
};

type LeadChange = {
  owner?: string;
  exclusion?: LeadExclusion | null;
  history?: CandidateAction[];
};

type LeadChanges = Record<string, LeadChange>;

const storageKey = (programId: string) => `hrm.lead-changes.v1.${programId}`;

function isLeadChange(value: unknown): value is LeadChange {
  if (typeof value !== 'object' || value === null) return false;
  const { owner, exclusion } = value as Record<string, unknown>;
  if (owner !== undefined && typeof owner !== 'string') return false;
  const { history } = value as LeadChange;
  if (history !== undefined && (!Array.isArray(history) || !history.every((action) => (
    typeof action?.id === 'string' && typeof action.actor === 'string' && typeof action.title === 'string'
    && typeof action.at === 'string' && Number.isFinite(Date.parse(action.at))
  )))) return false;
  if (exclusion == null) return true;
  return typeof exclusion === 'object'
    && 'reason' in exclusion && typeof exclusion.reason === 'string'
    && 'comment' in exclusion && typeof exclusion.comment === 'string';
}

export function readLeadChanges(programId: string): LeadChanges {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(storageKey(programId)) ?? 'null');
    if (stored && typeof stored === 'object' && !Array.isArray(stored)) {
      return Object.fromEntries(Object.entries(stored).filter((entry): entry is [string, LeadChange] => isLeadChange(entry[1])));
    }
  } catch {
    // Keep the original candidate records when there is no readable change history.
  }
  return {};
}

export function writeLeadChanges(programId: string, ids: string[], change: LeadChange, action?: CandidateAction): LeadChanges {
  const changes = readLeadChanges(programId);
  for (const id of ids) changes[id] = {
    ...changes[id], ...change, ...(action && { history: [action, ...changes[id]?.history ?? []] }),
  };
  localStorage.setItem(storageKey(programId), JSON.stringify(changes));
  return changes;
}

export function applyLeadChange(lead: Lead, change: LeadChange | undefined): Lead {
  if (!change) return lead;
  return {
    ...lead,
    owner: change.owner ?? lead.owner,
    excluded: change.exclusion === undefined ? lead.excluded : change.exclusion !== null,
  };
}
