import { resolveCardField, type CardSection, type CardTemplate } from '../demo-data/card-sections';
import { leadStages } from '../demo-data/leads';
import type { CandidateFieldState } from '../storage/candidate-card-values';
import type { CardLibrary, CardValues } from './card-template';

export type CandidateFieldStates = Readonly<Record<string, CandidateFieldState>>;
export const candidateCommentLimit = 500;

export function candidateProgramStages(programId: string, library: CardLibrary) {
  return [...new Set([...leadStages(programId), ...[...library.values()].flatMap(({ stages }) => stages)])];
}

export function assignedCandidateStages(saved: readonly string[] | undefined, template: CardTemplate, fallback: string) {
  return saved ?? (template.visibleStages.length ? template.visibleStages : [fallback]);
}

export function candidateTemplate(template: CardTemplate, stages: readonly string[], fields: CandidateFieldStates): CardTemplate {
  return {
    visibleStages: template.visibleStages.filter((stage) => stages.includes(stage)),
    sections: template.sections.map((section) => ({
      ...section, fields: section.fields.map((field) => fields[field.catalogId]?.hidden ? { ...field, hidden: true } : field),
    })),
  };
}

export function profileSections(template: CardTemplate, library: CardLibrary, stages: readonly string[]) {
  const seen = new Set<string>();
  return template.sections.map((section) => ({
    ...section,
    fields: section.fields.filter(({ catalogId }) => {
      if (seen.has(catalogId) || !library.get(catalogId)?.stages.some((stage) => stages.includes(stage))) return false;
      seen.add(catalogId);
      return true;
    }),
  })).filter(({ fields }) => fields.length);
}

export function profileFieldRestricted(section: CardSection, fieldId: string, fields: CandidateFieldStates) {
  return Boolean(section.hidden || fields[fieldId]?.hidden || fields[fieldId]?.locked
    || section.fields.some(({ catalogId, hidden }) => catalogId === fieldId && hidden));
}

export function moscowExportDate(date: Date) {
  return new Intl.DateTimeFormat('sv-SE', {
    year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Europe/Moscow',
  }).format(date);
}

function exportValue(value: unknown): string | null {
  if (value == null || value === '') return null;
  if (typeof value === 'boolean') return value ? 'Да' : 'Нет';
  if (value instanceof File) return value.name;
  if (Array.isArray(value)) return value.map(exportValue).filter((entry) => entry !== null).join(', ') || null;
  if (typeof value === 'object') {
    if ('name' in value && typeof value.name === 'string') return value.name;
    return Object.entries(value).filter(([id]) => id !== '$id').map(([, item]) => exportValue(item)).filter(Boolean).join(', ') || null;
  }
  return String(value);
}

export function candidateProfileRows(id: string, date: string, stages: readonly string[], sections: CardSection[], library: CardLibrary,
  values: CardValues, states: CandidateFieldStates, comments: Readonly<Record<string, string>> = {}) {
  const rows: (string | null)[][] = [
    ['ID', id], ['Дата выгрузки', date], ['Этапы', stages.join(', ')], [],
    ['Поле', 'Значение', 'Скрыто для кандидата', 'Заблокировано для кандидата', 'Комментарий HR'],
  ];
  for (const section of sections) {
    rows.push([section.name]);
    const ordered = [...section.fields].sort((a, b) => Number(Boolean(a.fullWidth)) - Number(Boolean(b.fullWidth)) || a.position - b.position);
    for (const field of ordered) {
      const { catalogId } = field;
      const state = states[catalogId];
      rows.push([resolveCardField(field, library).label, exportValue(values[catalogId]),
        section.hidden || field.hidden || state?.hidden ? 'Да' : 'Нет', state?.locked ? 'Да' : 'Нет',
        state?.comment ?? comments[catalogId] ?? null]);
    }
  }
  return rows;
}
