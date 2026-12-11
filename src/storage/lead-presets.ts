import {
  comparisonLabels, defaultLeadPreset, demoPresetUsers, leadColumnOrder, leadsDemoCityFilterId, leadsDemoInterviewPresetId,
  leadsDemoLeaderPreset, leadsDemoLeaderPresetId, leadsDemoPresets, presetRoles,
  type LeadPreset, type LeadPresetFilter, type PresetCondition, type PresetDisplay, type PresetVisibility,
} from '../demo-data/lead-presets';
import { leadsDemoProgramId } from '../demo-data/programs';

export const leadPresetsStorageKey = (programId: string) => `hrm.lead-presets.v2.${programId}`;

type PresetSnapshot = {
  presets: LeadPreset[];
  display: Record<string, PresetDisplay[]>;
};

function initialPresetSnapshot(programId: string): PresetSnapshot {
  if (programId !== leadsDemoProgramId) return { presets: [defaultLeadPreset], display: {} };
  const display = leadsDemoPresets.map(({ id }): PresetDisplay => ({
    id,
    hidden: id !== leadsDemoLeaderPresetId,
    disabledFilters: id === leadsDemoInterviewPresetId ? [leadsDemoCityFilterId] : undefined,
  }));
  return {
    presets: leadsDemoPresets,
    display: Object.fromEntries(demoPresetUsers.map(({ id }) => [id, display])),
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isStringList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function rolesFrom(value: unknown) {
  if (!isStringList(value)) return undefined;
  return presetRoles.map(({ value: role }) => role).filter((role) => value.includes(role));
}

function conditionFrom(value: unknown): PresetCondition[] {
  if (!isRecord(value) || typeof value.id !== 'string'
    || (value.field !== null && typeof value.field !== 'string')
    || (typeof value.query !== 'string' && !isStringList(value.query))) return [];
  const comparison = value.comparison;
  if (comparison !== null && (typeof comparison !== 'string' || (
    !Object.hasOwn(comparisonLabels, comparison) && comparison !== 'starts-with' && comparison !== 'ends-with'
  ))) return [];
  return [{
    id: value.id,
    field: value.field && typeof value.itemField === 'string' ? `${value.field}/${value.itemField}` : value.field,
    comparison: comparison as PresetCondition['comparison'],
    query: value.query,
  }];
}

function visibilityFrom(value: Record<string, unknown>): PresetVisibility {
  const visibility = value.visibility;
  if (isRecord(visibility) && visibility.kind === 'personal') return { kind: 'personal' };
  if (isRecord(visibility) && visibility.kind === 'shared' && (visibility.audience === 'all' || visibility.audience === 'selected')
    && isStringList(visibility.recipients)) {
    return { kind: 'shared', audience: visibility.audience, recipients: visibility.recipients,
      roles: rolesFrom(visibility.roles) ?? [] };
  }
  return isStringList(value.users) && value.users.length
    ? { kind: 'shared', audience: 'selected', recipients: value.users }
    : { kind: 'personal' };
}

function conditionsFrom(values: unknown): PresetCondition[] | undefined {
  if (!Array.isArray(values)) return undefined;
  const conditions = values.flatMap(conditionFrom);
  if (conditions.length === values.length) return conditions;
}

function filterFrom(value: unknown): LeadPresetFilter | undefined {
  if (!isRecord(value) || typeof value.id !== 'string' || typeof value.name !== 'string') return undefined;
  const conditions = conditionsFrom(value.conditions);
  if (conditions) return {
    id: value.id,
    name: value.name,
    fieldIds: isStringList(value.fieldIds) ? value.fieldIds : undefined,
    roles: rolesFrom(value.roles),
    conditions,
  };
}

function presetsFrom(stored: unknown[]): LeadPreset[] {
  return stored.flatMap((value): LeadPreset[] => {
    if (!isRecord(value) || typeof value.id !== 'string' || typeof value.name !== 'string'
      || !isStringList(value.columns) || !isStringList(value.columnOrder)) return [];
    const storedFilters = Array.isArray(value.filters) ? value.filters : [{
      id: 'default', name: typeof value.filterName === 'string' ? value.filterName : '', conditions: value.conditions,
    }];
    const filters = storedFilters.map(filterFrom);
    const selectionConditions = conditionsFrom(value.selectionConditions);
    if (filters.some((filter) => !filter) || (value.selectionConditions !== undefined && !selectionConditions)) return [];
    return [{
      id: value.id,
      name: value.name,
      author: typeof value.author === 'string' ? value.author : defaultLeadPreset.author,
      visibility: visibilityFrom(value),
      columns: value.columns,
      columnOrder: [...new Set([...value.columnOrder, ...leadColumnOrder])],
      selectionConditions,
      filters: filters.filter((filter): filter is LeadPresetFilter => Boolean(filter?.conditions.length)),
    }];
  });
}

function addLeaderToDemo({ presets, display }: PresetSnapshot): PresetSnapshot {
  if (presets.some(({ id, name }) => id === leadsDemoLeaderPresetId || name.trim().toLocaleLowerCase('ru') === 'лидер')) {
    return { presets, display };
  }
  const previousExamples = leadsDemoPresets.filter(({ id }) => id !== leadsDemoLeaderPresetId);
  const hasOnlyExamples = presets.length === previousExamples.length
    && previousExamples.every((example) => presets.some(({ id, name }) => id === example.id && name === example.name));
  if (!hasOnlyExamples) return { presets, display };

  const nextDisplay = { ...display };
  for (const { id } of demoPresetUsers) {
    const saved = display[id] ?? [];
    nextDisplay[id] = [{ id: leadsDemoLeaderPresetId, hidden: false },
      ...presetDisplayFor(presets, saved).map((entry) => ({ ...entry, hidden: true }))];
  }
  return { presets: [leadsDemoLeaderPreset, ...presets], display: nextDisplay };
}

function readSnapshot(programId: string): PresetSnapshot {
  const stored = JSON.parse(localStorage.getItem(leadPresetsStorageKey(programId)) ?? 'null') as unknown;
  if (isRecord(stored) && Array.isArray(stored.presets) && isRecord(stored.display)) {
    const display = Object.fromEntries(Object.entries(stored.display).flatMap(([userId, entries]) => (
      Array.isArray(entries) ? [[userId, entries.flatMap((entry): PresetDisplay[] => {
        if (!isRecord(entry) || typeof entry.id !== 'string' || typeof entry.hidden !== 'boolean') return [];
        return [{
          id: entry.id,
          hidden: entry.hidden,
          disabledFilters: isStringList(entry.disabledFilters) ? entry.disabledFilters : undefined,
          disabledConditions: isStringList(entry.disabledConditions) ? entry.disabledConditions : undefined,
        }];
      })]] : []
    )));
    const snapshot = { presets: presetsFrom(stored.presets), display };
    return programId === leadsDemoProgramId && stored.demoLeaderInitialized !== true ? addLeaderToDemo(snapshot) : snapshot;
  }
  const legacy: unknown = JSON.parse(localStorage.getItem(`hrm.lead-presets.v1.${programId}`) ?? 'null');
  return Array.isArray(legacy) ? { presets: presetsFrom(legacy), display: {} } : initialPresetSnapshot(programId);
}

export function readPresetSnapshot(programId: string): PresetSnapshot {
  try {
    return readSnapshot(programId);
  } catch {
    return initialPresetSnapshot(programId);
  }
}

export function presetDisplayFor(presets: LeadPreset[], saved: PresetDisplay[]): PresetDisplay[] {
  const ids = new Set(presets.map(({ id }) => id));
  const order = saved.filter(({ id }) => ids.has(id));
  const ordered = new Set(order.map(({ id }) => id));
  return [...order, ...presets.filter(({ id }) => !ordered.has(id)).map(({ id }) => ({ id, hidden: false }))];
}

export function replacePresetFilter(snapshot: PresetSnapshot, preset: LeadPreset, filter: LeadPresetFilter, replacement: LeadPresetFilter | null): PresetSnapshot {
  const retainedConditions = new Set(replacement?.conditions.map(({ id }) => id));
  const removedConditions = new Set(filter.conditions.map(({ id }) => id).filter((id) => !retainedConditions.has(id)));
  const filters = replacement ? preset.filters.map((item) => item.id === filter.id ? replacement : item)
    : preset.filters.filter(({ id }) => id !== filter.id);
  const updatedPreset = { ...preset, filters };
  const presets = snapshot.presets.map((item) => item.id === preset.id ? updatedPreset : item);
  if (replacement && !removedConditions.size) return { ...snapshot, presets };

  const display = Object.fromEntries(Object.entries(snapshot.display).map(([employee, entries]) => [employee, entries.map((entry) => {
    if (entry.id !== preset.id) return entry;
    return {
      ...entry,
      disabledFilters: replacement ? entry.disabledFilters : entry.disabledFilters?.filter((id) => id !== filter.id),
      disabledConditions: entry.disabledConditions?.filter((id) => !removedConditions.has(id)),
    };
  })]));
  return { presets, display };
}

export async function updatePresetSnapshot(programId: string, update: (snapshot: PresetSnapshot) => PresetSnapshot) {
  const key = leadPresetsStorageKey(programId);
  function commit() {
    const next = update(readSnapshot(programId));
    const stored = programId === leadsDemoProgramId ? { ...next, demoLeaderInitialized: true } : next;
    localStorage.setItem(key, JSON.stringify(stored));
    return next;
  }
  return navigator.locks ? navigator.locks.request(key, commit) : commit();
}
