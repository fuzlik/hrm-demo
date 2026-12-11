import { createDemoFields, demoProgramFieldDefinitions, type SchemaField, type SchemaFieldType } from './fields';

export type CardFieldType = SchemaFieldType | 'sim';
export type CardAnswer = 'yes' | 'no';
export type CardRule = { source: string; answers: CardAnswer[] };
export type CardRecordFieldLayout = { id: string; hidden?: boolean };
export type CardRecordField = SchemaField & { hidden?: boolean };

export type CardLibraryField = Omit<SchemaField, 'type' | 'itemFields'> & {
  type: CardFieldType;
  stages: string[];
  itemFields?: CardRecordField[];
};

export type CardSectionField = {
  id: string;
  catalogId: string;
  position: number;
  fullWidth?: boolean;
  hidden?: boolean;
  required?: boolean;
  name: string;
  type: CardFieldType;
  rule?: CardRule;
  recordLayout?: CardRecordFieldLayout[];
};

export type CardSection = {
  id: string;
  name: string;
  fields: CardSectionField[];
  repeatable?: boolean;
  hidden?: boolean;
  rule?: CardRule;
};

export type CardTemplate = {
  sections: CardSection[];
  visibleStages: string[];
};

export const CARD_SECTION_NAME_MAX = 150;

export const cardFieldTabs = [
  { value: 'file', label: 'Файл' },
  { value: 'text', label: 'Текст' },
  { value: 'number', label: 'Номер' },
  { value: 'date', label: 'Дата' },
  { value: 'sim', label: 'Симуляции' },
  { value: 'datetime', label: 'Дата и время' },
  { value: 'boolean', label: 'Логическое значение' },
  { value: 'select', label: 'Одиночный выбор' },
  { value: 'multiselect', label: 'Множественный выбор' },
  { value: 'files', label: 'Множественная загрузка файлов' },
  { value: 'list', label: 'Повторяемый блок' },
] as const;

export type CardFieldTab = typeof cardFieldTabs[number]['value'];

export function cardFieldTab(field: CardLibraryField): CardFieldTab {
  switch (field.type) {
    case 'digits':
    case 'integer': return 'number';
    case 'radio': return 'select';
    case 'checkbox': return 'boolean';
    case 'file': return (field.maxFiles ?? 1) > 1 ? 'files' : 'file';
    case 'phone':
    case 'email':
    case 'url':
    case 'address':
    case 'stage': return 'text';
    default: return field.type;
  }
}

const demoSimulations: CardLibraryField[] = [
  { id: 'hrp:analyst', type: 'sim', label: 'Оценочная симуляция', stages: ['Собеседование'] },
  { id: 'hrp:teamwork', type: 'sim', label: 'Командная работа', stages: ['Собеседование'] },
];

const fieldDefinitions = new Map(demoProgramFieldDefinitions.map((field) => [field.id, field]));
const legacyIds: Record<string, string> = { 'full-name': 'name', 'birth-date': 'birthDate', snils: 'snilsNumber' };
export const cardFieldGuid = (id: string) => legacyIds[id] ?? id;

export function programCardLibrary(programId: string) {
  const rows = createDemoFields(programId);
  const fields: CardLibraryField[] = rows.filter(({ status }) => status !== 'Удаленное').map(({ key, stage }) => {
    const field = fieldDefinitions.get(key)!;
    const { stage: _, ...definition } = field;
    return { ...definition, stages: 'stages' in field ? field.stages ?? [stage] : [stage] };
  });
  return new Map((programId ? [...fields, ...demoSimulations] : fields).map((field) => [field.id, field]));
}

export function removedProgramCardFields(programId: string) {
  return new Set(createDemoFields(programId).filter(({ status }) => status === 'Удаленное').map(({ key }) => key));
}

export function resolveCardField(
  field: CardSectionField, library: ReadonlyMap<string, CardLibraryField>, recordFields: 'all' | 'visible' = 'all',
): CardLibraryField {
  const definition = library.get(field.catalogId);
  if (!definition) return { id: field.catalogId, label: field.name, type: field.type, stages: ['Анкета'], required: false };
  if (definition.type !== 'list' || !definition.itemFields || !field.recordLayout?.length) return definition;

  const remaining = new Map(definition.itemFields.map((item) => [item.id, item]));
  const ordered = field.recordLayout.flatMap(({ id, hidden }) => {
    const item = remaining.get(id);
    if (!item) return [];
    remaining.delete(id);
    return recordFields === 'visible' && hidden ? [] : [{ ...item, hidden }];
  });
  return { ...definition, itemFields: [...ordered, ...remaining.values()] };
}

export function createCardSection(name: string): CardSection {
  return { id: crypto.randomUUID(), name, fields: [] };
}

export function createCardSectionField(field: CardLibraryField, position: number): CardSectionField {
  return { id: crypto.randomUUID(), catalogId: field.id, name: field.label, type: field.type, position };
}

export function sectionCounter(section: CardSection, library: ReadonlyMap<string, CardLibraryField>) {
  if (section.repeatable) {
    const root = section.fields[0];
    const items = (root && resolveCardField(root, library).itemFields) ?? [];
    return `${items.filter(({ hidden }) => hidden).length} / ${items.length}`;
  }
  return `${section.fields.filter(({ hidden }) => hidden).length} / ${section.fields.length}`;
}
