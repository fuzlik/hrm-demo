import {
  cardFieldGuid, programCardLibrary, removedProgramCardFields,
  type CardRecordFieldLayout, type CardRule, type CardSection, type CardSectionField, type CardTemplate,
} from '../demo-data/card-sections';
import { demoCardFields } from '../demo-data/lead-preset-fields';
import { leadsDemoProgramId } from '../demo-data/programs';
import { availableCardStages, trimCardStages } from '../scenario/card-template';
import { cardHistoryKinds, cardTemplateChanges, type CardTemplateChange, type CardTemplateSave } from '../scenario/card-template-history';

export const cardSectionsStorageKey = (programId: string) => `hrm.card-sections.v3.${programId}`;
type RemovedCardField = { id: string; name: string };
type CardSnapshot = { template: CardTemplate; removed: RemovedCardField[]; history: CardTemplateSave[] };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function readRule(value: unknown): CardRule | undefined {
  if (!isRecord(value) || typeof value.source !== 'string' || !Array.isArray(value.answers)) return;
  const answers = value.answers.filter((answer) => answer === 'yes' || answer === 'no');
  if (answers.length) return { source: cardFieldGuid(value.source), answers };
}

function readRecordLayout(value: unknown): CardRecordFieldLayout[] | undefined {
  if (!Array.isArray(value)) return;
  const seen = new Set<string>();
  const layout = value.flatMap((item) => {
    if (!isRecord(item) || typeof item.id !== 'string' || seen.has(item.id)) return [];
    seen.add(item.id);
    return [{ id: item.id, hidden: item.hidden === true || undefined }];
  });
  return layout.length ? layout : undefined;
}

export function readSections(value: unknown): CardSection[] | undefined {
  if (!Array.isArray(value)) return;
  const guids = new Set<string>();
  const sectionIds = new Set<string>();
  return value.flatMap((section) => {
    if (!isRecord(section) || typeof section.id !== 'string' || typeof section.name !== 'string'
      || !Array.isArray(section.fields) || sectionIds.has(section.id)) return [];
    sectionIds.add(section.id);
    const entries = section.fields;
    const positions = new Set<number>();
    const nextInColumn = [0, 1];
    const countInColumn = (column: string) => entries.filter((field) =>
      isRecord(field) && field.column === column && field.fullWidth !== true).length;
    let wideRow = Math.max(countInColumn('left'), countInColumn('right'));
    const fields = entries.flatMap((field, index): CardSectionField[] => {
      if (!isRecord(field) || typeof field.id !== 'string' || typeof field.catalogId !== 'string'
        || typeof field.name !== 'string' || typeof field.type !== 'string') return [];
      const catalogId = cardFieldGuid(field.catalogId);
      if (guids.has(catalogId)) return [];
      guids.add(catalogId);
      const savedPosition = typeof field.position === 'number' && Number.isSafeInteger(field.position) && field.position >= 0
        ? field.position : undefined;
      const column = field.column === 'left' ? 0 : field.column === 'right' ? 1 : undefined;
      let position = savedPosition ?? index;
      // Some templates may have been saved while columns were stored separately.
      if (savedPosition === undefined && column !== undefined) {
        position = field.fullWidth === true ? wideRow++ * 2 + column : nextInColumn[column];
        while (positions.has(position)) position += 2;
        if (field.fullWidth !== true) nextInColumn[column] = position + 2;
      } else {
        while (positions.has(position)) position++;
      }
      positions.add(position);
      return [{
        id: field.id, catalogId, name: field.name, type: field.type as CardSectionField['type'],
        position, fullWidth: field.fullWidth === true || undefined,
        required: typeof field.required === 'boolean' ? field.required : undefined,
        hidden: field.hidden === true, rule: readRule(field.rule),
        recordLayout: field.type === 'list' ? readRecordLayout(field.recordLayout) : undefined,
      }];
    });
    const repeatable = section.repeatable === true && fields.length === 1 && fields[0].type === 'list';
    return [{ id: section.id, name: section.name, hidden: section.hidden === true, rule: readRule(section.rule), fields,
      repeatable: repeatable || undefined }];
  });
}

function initialSections(programId: string): CardSection[] {
  if (programId !== 'polytech' && programId !== leadsDemoProgramId) return [];
  const library = programCardLibrary(programId);
  const passport = ['passport-series', 'passport-scan', 'passport-number', 'nameChangeProof', 'passport-issuer',
    '', 'issue-date', '', 'changedName'];
  const contact = ['name', 'phone', 'email', 'city', 'registrationAddress'];
  const other = demoCardFields.filter(({ id }) => !passport.includes(id) && !contact.includes(id));
  function section(id: string, name: string, fields: string[]): CardSection {
    return {
      id, name, fields: fields.flatMap((guid, position) => {
        const definition = library.get(guid);
        if (!definition) return [];
        const label = demoCardFields.find((field) => field.id === guid)?.label ?? definition.label;
        return [{
          id: guid, catalogId: guid, position, name: label, type: definition.type,
          rule: guid === 'nameChangeProof' ? { source: 'changedName', answers: ['yes'] } : undefined,
        }];
      }),
    };
  }
  return [
    section('passport', 'Паспортные данные', passport),
    section('contact', 'Контакты', contact),
    section('candidate-card', 'Данные кандидата', other.map(({ id }) => id)),
  ];
}

function defaultTemplate(programId: string, sections: CardSection[]): CardTemplate {
  return { sections, visibleStages: availableCardStages(sections, programCardLibrary(programId)) };
}

function isCardTemplateChange(value: unknown): value is CardTemplateChange {
  return isRecord(value) && cardHistoryKinds.some((kind) => kind === value.kind)
    && typeof value.title === 'string' && (value.detail === undefined || typeof value.detail === 'string');
}

function readCardHistory(value: unknown): CardTemplateSave[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    if (!isRecord(entry) || typeof entry.author !== 'string'
      || typeof entry.savedAt !== 'string' || !Number.isFinite(Date.parse(entry.savedAt))) return [];
    return [{
      author: entry.author,
      savedAt: entry.savedAt,
      changes: Array.isArray(entry.changes) ? entry.changes.filter(isCardTemplateChange) : [],
      source: entry.source === '1c' ? '1c' as const : undefined,
    }];
  });
}

function readStoredCardSnapshot(programId: string): CardSnapshot {
  const parse = (key: string): unknown => {
    try { return JSON.parse(localStorage.getItem(key) ?? 'null'); }
    catch { return undefined; }
  };
  const saved = parse(cardSectionsStorageKey(programId));
  if (isRecord(saved) && isRecord(saved.template)) {
    const sections = readSections(saved.template.sections);
    if (sections && Array.isArray(saved.template.visibleStages)) {
      return {
        template: { sections, visibleStages: saved.template.visibleStages.filter((stage) => typeof stage === 'string') },
        removed: Array.isArray(saved.removed) ? saved.removed.filter((entry) => (
          isRecord(entry) && typeof entry.id === 'string' && typeof entry.name === 'string'
        )) : [],
        history: readCardHistory(saved.history),
      };
    }
  }

  const v2 = readSections(parse(`hrm.card-sections.v2.${programId}`));
  if (v2) return { template: defaultTemplate(programId, v2), removed: [], history: [] };
  const v1 = parse(`hrm.card-sections.v1.${programId}`);
  const initial = initialSections(programId);
  const sections = Array.isArray(v1) ? readSections([...initial, ...v1]) ?? initial : initial;
  return { template: defaultTemplate(programId, sections), removed: [], history: [] };
}

function reconcileCardSnapshot(programId: string, snapshot: CardSnapshot, library = programCardLibrary(programId)): CardSnapshot {
  const removedIds = removedProgramCardFields(programId);
  const removed = new Map(snapshot.removed.map((entry) => [entry.id, entry]));
  const sections = snapshot.template.sections.map((section) => ({
    ...section,
    fields: section.fields.filter(({ catalogId, name }) => {
      if (!removedIds.has(catalogId)) return true;
      if (!removed.has(catalogId)) removed.set(catalogId, { id: catalogId, name });
      return false;
    }),
  })).filter((section) => !section.repeatable || section.fields.length);
  return {
    ...snapshot,
    removed: [...removed.values()],
    template: trimCardStages({ ...snapshot.template, sections }, library),
  };
}

function reconcileStoredCardSnapshot(programId: string, stored: CardSnapshot, library = programCardLibrary(programId)) {
  const next = reconcileCardSnapshot(programId, stored, library);
  const retained = new Set(next.template.sections.flatMap(({ fields }) => fields.map(({ catalogId }) => catalogId)));
  const changes: CardTemplateChange[] = stored.template.sections.flatMap((section) => section.fields
    .filter(({ catalogId }) => !retained.has(catalogId))
    .map((field) => ({
      kind: 'remove' as const,
      title: `Поле «${field.name}» удалено в 1С`,
      detail: `Исключено из раздела «${section.name}»`,
    })));
  if (!changes.length) return next;

  const event: CardTemplateSave = { savedAt: new Date().toISOString(), author: '1С', source: '1c', changes };
  return { ...next, history: [event, ...next.history] };
}

export function readCardTemplate(programId: string) {
  return reconcileCardSnapshot(programId, readStoredCardSnapshot(programId)).template;
}

export function readCardSections(programId: string) {
  return readCardTemplate(programId).sections;
}

export function readCardTemplateHistory(programId: string) {
  return readStoredCardSnapshot(programId).history;
}

export function writeCardTemplate(
  programId: string, template: CardTemplate, author: string, clearedSections?: ReadonlyMap<string, ReadonlySet<string>>,
) {
  const library = programCardLibrary(programId);
  const current = reconcileStoredCardSnapshot(programId, readStoredCardSnapshot(programId), library);
  const next = reconcileCardSnapshot(programId, { ...current, template }, library);
  const changes = cardTemplateChanges(current.template, next.template, library, clearedSections);
  const history = [{ savedAt: new Date().toISOString(), author, changes }, ...current.history];
  localStorage.setItem(cardSectionsStorageKey(programId), JSON.stringify({ ...next, history }));
  return next.template;
}

export function unreadCardDeletions(programId: string, userId: string) {
  const current = readStoredCardSnapshot(programId);
  const next = reconcileStoredCardSnapshot(programId, current);
  if (current.history !== next.history) {
    localStorage.setItem(cardSectionsStorageKey(programId), JSON.stringify(next));
  }
  const key = `hrm.card-section-notices.v1.${JSON.stringify([programId, userId])}`;
  let known: string[] = [];
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) ?? 'null');
    if (Array.isArray(saved)) known = saved.filter((id) => typeof id === 'string');
  } catch {
    // A corrupt acknowledgement does not suppress notifications.
  }
  const unread = next.removed.filter(({ id }) => !known.includes(id));
  if (unread.length) localStorage.setItem(key, JSON.stringify(next.removed.map(({ id }) => id)));
  return unread;
}
