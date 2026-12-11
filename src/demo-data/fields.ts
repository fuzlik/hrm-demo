import fieldsSchema from './fields.schema.json';

export const fieldColumns = [
  { key: 'name', title: 'Поле' },
  { key: 'description', title: 'Описание' },
  { key: 'type', title: 'Тип' },
  { key: 'stage', title: 'Этап 1С' },
  { key: 'createdAt', title: 'Добавлено' },
  { key: 'updatedAt', title: 'Обновлено' },
  { key: 'key', title: 'Ключ' },
] as const;

export type FieldColumn = typeof fieldColumns[number]['key'];
export type FieldStatus = 'Новое' | 'Удаленное';
export type ProgramField = Record<FieldColumn, string> & { id: string; status: FieldStatus };
export type LibraryField = Omit<ProgramField, 'status'> & {
  status?: FieldStatus;
  displayName?: string;
  catalogKey?: string;
  children?: LibraryField[];
};

export type SchemaFieldType =
  | 'text' | 'digits' | 'number' | 'phone' | 'email' | 'date' | 'datetime'
  | 'select' | 'radio' | 'multiselect' | 'checkbox' | 'file' | 'address' | 'list' | 'stage'
  | 'boolean' | 'url' | 'integer';

export type SchemaField = {
  id: string;
  type: SchemaFieldType;
  label: string;
  required?: boolean;
  helperText?: string;
  placeholder?: string;
  multiline?: boolean;
  mask?: string;
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  min?: number | string;
  max?: number | string;
  accept?: string[];
  maxSizeMB?: number;
  maxFiles?: number;
  maxItems?: number;
  options?: { value: string | number | boolean; label: string }[];
  itemFields?: SchemaField[];
};

const typeLabels: Record<string, string> = {
  text: 'Текст',
  digits: 'Цифры',
  number: 'Число',
  phone: 'Телефон',
  email: 'Email',
  date: 'Дата',
  datetime: 'Дата и время',
  select: 'Список',
  radio: 'Переключатель',
  multiselect: 'Множественный выбор',
  checkbox: 'Флаг',
  file: 'Файл',
  address: 'Адрес',
  list: 'Список записей',
  boolean: 'Логическое значение',
  url: 'Ссылка',
  integer: 'Целое число',
};

export const fieldStatusOptions = [
  { value: 'Новое' as const, label: 'Новое' },
  { value: 'Удаленное' as const, label: 'Удаленное' },
];

const stages = ['Анкета', 'Собеседование', 'Проверка', 'Решение', 'Онборд', 'Документы'] as const;

function demoDate(offsetDays: number) {
  const date = new Date(2025, 8, 12);
  date.setDate(date.getDate() + offsetDays);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export const schemaFields = Object.values(fieldsSchema.examples[0]) as SchemaField[];

const additionalFields: (SchemaField & { stage: typeof stages[number]; stages?: string[]; deleted?: boolean })[] = [
  { id: 'name', type: 'text', label: 'ФИО', stage: 'Онборд', stages: ['Онборд', 'Анкета'] },
  { id: 'city', type: 'text', label: 'Город', stage: 'Онборд', required: false },
  { id: 'comment', type: 'text', label: 'Комментарий', stage: 'Анкета', multiline: true, required: false },
  { id: 'portfolio', type: 'url', label: 'Ссылка на портфолио', stage: 'Собеседование', required: false },
  { id: 'changedName', type: 'boolean', label: 'Меняли ли вы ФИО?', stage: 'Документы' },
  { id: 'passport-series', type: 'digits', label: 'Серия паспорта', mask: 'XXXX', stage: 'Документы' },
  { id: 'passport-number', type: 'digits', label: 'Номер паспорта', mask: 'XXXXXX', stage: 'Документы' },
  { id: 'passport-issuer', type: 'text', label: 'Кем выдан паспорт', multiline: true, maxLength: 150, stage: 'Документы' },
  { id: 'issue-date', type: 'date', label: 'Дата выдачи паспорта', max: 'today', stage: 'Документы' },
  { id: 'passport-scan', type: 'file', label: 'Скан паспорта', helperText: 'Загрузите разворот с фотографией.', maxSizeMB: 12, stage: 'Документы' },
  { id: 'nameChangeProof', type: 'file', label: 'Документ о смене ФИО', helperText: 'Например, свидетельство о перемене имени.', maxSizeMB: 12, stage: 'Документы' },
  { id: 'otherDocuments', type: 'file', label: 'Дополнительные документы', maxFiles: 5, stage: 'Документы', required: false },
  { id: 'resume', type: 'file', label: 'Резюме', stage: 'Анкета', required: false },
  { id: 'personalDataConsentAnswer', type: 'checkbox', label: 'Согласие + файл → Ответ', stage: 'Анкета' },
  { id: 'workYears', type: 'number', label: 'Опыт работы в годах', min: 0, stage: 'Собеседование', required: false },
  { id: 'issue-year', type: 'integer', label: 'Год выдачи', stage: 'Документы', required: false },
  { id: 'file-2', type: 'file', label: 'Поле', stage: 'Документы' },
  { id: 'file-3', type: 'file', label: 'Поле', stage: 'Документы' },
  { id: 'file-4', type: 'file', label: 'Поле', stage: 'Документы' },
  { id: 'file-5', type: 'file', label: 'Поле', stage: 'Документы', deleted: true },
  { id: 'file-6', type: 'file', label: 'Поле', stage: 'Документы', deleted: true },
  { id: 'hasInternationalPassport', type: 'boolean', label: 'Есть ли загранпаспорт?', stage: 'Документы', required: false },
];

export const demoProgramFieldDefinitions = [
  ...schemaFields.map((field, index) => ({
    ...field,
    maxItems: field.id === 'education' ? 2 : field.maxItems,
    stage: field.type === 'list' || field.type === 'file' || field.type === 'address' ? 'Документы' as const
      : field.id === 'phone' ? 'Онборд' as const : field.type === 'datetime' ? 'Собеседование' as const : stages[index % 4],
  })),
  ...additionalFields,
];

const catalog: ProgramField[] = demoProgramFieldDefinitions.map((field, index) => ({
  id: field.id,
  name: field.label,
  description: field.helperText ?? '',
  type: typeLabels[field.type] ?? field.type,
  stage: field.stage,
  createdAt: demoDate(index * 3),
  updatedAt: demoDate(index * 3 + (index % 5)),
  key: field.id,
  status: 'deleted' in field && field.deleted ? 'Удаленное' : 'Новое',
}));

export const fieldTypeOptions = [...new Set(catalog.map(({ type }) => type))]
  .sort((left, right) => left.localeCompare(right, 'ru'))
  .map((value) => ({ value, label: value }));

export const fieldStageOptions = stages.map((value) => ({ value, label: value }));

export function createDemoFields(programId: string): ProgramField[] {
  if (!programId) return [];
  return catalog.map((field) => ({ ...field, id: `${programId}-${field.key}` }));
}

const fieldDefinitionsById = new Map(demoProgramFieldDefinitions.map((field) => [field.id, field]));
const consentParts = [
  { key: 'personalDataConsentAnswer', name: 'Ответ' },
  { key: 'personalDataConsent', name: 'Файл' },
];

function libraryItemFields(items: SchemaField[], source: ProgramField, parentId: string): LibraryField[] {
  return items.map((item) => {
    const id = `${parentId}/${item.id}`;
    return {
      ...source,
      id,
      name: item.label,
      key: item.id,
      type: typeLabels[item.type] ?? item.type,
      description: item.helperText ?? '',
      catalogKey: source.key,
      children: item.itemFields?.length ? libraryItemFields(item.itemFields, source, id) : undefined,
    };
  });
}

export function groupLibraryFields(fields: ProgramField[]): LibraryField[] {
  const consent = consentParts.flatMap(({ key, name }) => {
    const field = fields.find((entry) => entry.key === key);
    return field ? [{ ...field, displayName: name }] : [];
  });
  const consentIds = new Set(consent.map(({ id }) => id));
  const groupAnchor = consent.length > 1 ? consent[0].id : undefined;

  return fields.flatMap((field): LibraryField[] => {
    if (groupAnchor && consentIds.has(field.id)) {
      if (field.id !== groupAnchor) return [];
      return [{
        id: `${groupAnchor}/group`,
        name: 'Согласие + файл',
        type: 'Составное поле',
        description: '',
        stage: '',
        createdAt: '',
        updatedAt: '',
        key: '',
        children: consent,
      }];
    }

    const items = fieldDefinitionsById.get(field.key)?.itemFields;
    return [items?.length ? { ...field, children: libraryItemFields(items, field, field.id) } : field];
  });
}
