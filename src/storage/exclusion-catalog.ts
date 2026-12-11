import { OTHER_EXCLUSION_REASON } from '../demo-data/exclusion-reasons';
import { demoPrograms } from '../demo-data/programs';
import { demoSettingsExclusionReasons } from '../demo-data/settings-exclusion-reasons';
import { readLeadChanges, type LeadExclusion } from './lead-changes';

type CatalogReason = { id: string; name: string; blacklist: boolean; programIds: string[] };
type Catalog = { reasons: CatalogReason[]; retired: Record<string, string> };

export const exclusionCatalogKey = 'hrm.exclusion-catalog.v1';
const otherReason: CatalogReason = { id: OTHER_EXCLUSION_REASON, name: 'Другое', blacklist: false, programIds: [] };

export function readExclusionCatalog(): Catalog {
  try {
    const saved = JSON.parse(localStorage.getItem(exclusionCatalogKey) ?? 'null') as Catalog | null;
    if (saved && Array.isArray(saved.reasons) && saved.retired && saved.reasons.every(
      (reason) => typeof reason?.id === 'string' && typeof reason.name === 'string'
        && typeof reason.blacklist === 'boolean' && Array.isArray(reason.programIds),
    )) return saved;
  } catch { /* Restore the seeded catalog when it cannot be read. */ }
  return {
    reasons: [otherReason, ...demoSettingsExclusionReasons.map(({ id, name, blacklist, programs }) => ({
      id, name, blacklist, programIds: demoPrograms.filter(({ title }) => programs.some((item) => item.name === title))
        .map((program) => program.id),
    }))],
    retired: {},
  };
}

export function writeExclusionCatalog(update: (current: Catalog) => Catalog) {
  const next = update(readExclusionCatalog());
  localStorage.setItem(exclusionCatalogKey, JSON.stringify(next));
  return next;
}

export function programExclusionReasons(catalog: Catalog, programId: string) {
  return catalog.reasons.filter(({ id, programIds }) => id === OTHER_EXCLUSION_REASON || programIds.includes(programId));
}

export function resolveLeadExclusion(exclusion: LeadExclusion, catalog: Catalog) {
  const reason = catalog.reasons.find(({ id, name }) => exclusion.reasonId ? id === exclusion.reasonId : name === exclusion.reason);
  if (reason) return { ...exclusion, reasonId: reason.id, reason: reason.name, blacklist: reason.blacklist };
  const previous = exclusion.reasonId ? catalog.retired[exclusion.reasonId] ?? exclusion.reason : exclusion.reason;
  return {
    ...exclusion, reasonId: otherReason.id, reason: otherReason.name, blacklist: false,
    comment: [exclusion.comment, previous === otherReason.name ? '' : previous].filter(Boolean).join(' · '),
  };
}

export function exclusionSettingsRows(catalog: Catalog, programId?: string) {
  const counts = new Map<string, Map<string, number>>();
  for (const program of demoPrograms) {
    const changes = Object.values(readLeadChanges(program.id));
    const byReason = new Map<string, number>();
    for (const { exclusion } of changes) {
      if (!exclusion) continue;
      const { reasonId } = resolveLeadExclusion(exclusion, catalog);
      byReason.set(reasonId, (byReason.get(reasonId) ?? 0) + 1);
    }
    counts.set(program.id, byReason);
  }
  const reasons = programId ? programExclusionReasons(catalog, programId) : catalog.reasons;
  return reasons.map(({ id, name, blacklist, programIds }) => ({
    id, name, blacklist,
    programs: demoPrograms.filter((program) => programIds.includes(program.id) || counts.get(program.id)?.has(id))
      .map((program) => ({ name: program.title, excludedCount: counts.get(program.id)?.get(id) ?? 0 })),
    excludedCount: programId ? counts.get(programId)?.get(id) ?? 0
      : [...counts.values()].reduce((total, byReason) => total + (byReason.get(id) ?? 0), 0),
  }));
}
