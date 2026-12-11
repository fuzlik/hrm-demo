import type { CardSection } from './card-sections';
import { schemaFields, type SchemaField } from './fields';
import { leadFields, leadStages, type Lead } from './leads';
import { demoPresetUsers, getPresetAccess } from './lead-presets';

const fieldAliases: Record<string, string> = {
  'full-name': 'name',
  'birth-date': 'birthDate',
  snils: 'snilsNumber',
};

export function leadCardFieldId(catalogId: string) {
  return fieldAliases[catalogId] ?? catalogId;
}

const programFields: SchemaField[] = [
  { id: 'source', label: 'Источник', type: 'select', options: [
    { value: 'form', label: 'Анкета' }, { value: 'referral', label: 'Рекомендация' }, { value: 'manual', label: 'Вручную' },
  ] },
  { id: 'tags', label: 'Теги', type: 'multiselect', options: [
    { value: 'priority', label: 'Приоритет' }, { value: 'documents', label: 'Документы' },
    ...Array.from({ length: 20 }, (_, index) => ({ value: `group-${index + 1}`, label: `Группа ${index + 1}` })),
  ] },
];

export const demoCardFields: SchemaField[] = [
  ...schemaFields.filter(({ id }) => id !== 'phone' && id !== 'email').map((field) => {
    if (field.id === 'salary') return { ...field, label: 'Зарплата → Сумма' };
    if (field.id === 'personalDataConsent') return { ...field, label: 'Согласие + файл → Файл' };
    if (field.id === 'education') return {
      ...field,
      itemFields: field.itemFields?.map((item) => ({
        ...item,
        label: item.id === 'institutionName' ? 'Учебное заведение' : item.id === 'graduationYear' ? 'Год выпуска' : item.label,
      })),
    };
    return field;
  }),
  { id: 'personalDataConsentAnswer', label: 'Согласие + файл → Ответ', type: 'checkbox' },
  { id: 'resume', label: 'Резюме', type: 'file' },
  { id: 'comment', label: 'Комментарий', type: 'text' },
];

export function getLeadPresetFields(sections: CardSection[], programId: string) {
  const stages = leadStages(programId);
  const owners = demoPresetUsers.filter((user) => getPresetAccess(user, programId).canRead);
  const fields = new Map<string, SchemaField>();
  for (const { key, title } of leadFields) {
    let field: SchemaField = { id: key, label: title, type: 'text' };
    if (key === 'stage') field = { ...field, type: 'stage', options: stages.map((value) => ({ value, label: value })) };
    if (key === 'owner') field = { ...field, label: 'Ответственный HR', type: 'select', options: owners.map(({ id, name }) => ({ value: id, label: name })) };
    if (key === 'phone' || key === 'email') field = { ...field, type: key };
    fields.set(key, field);
  }
  for (const { fields: sectionFields, hidden: sectionHidden } of sections) {
    if (sectionHidden) continue;
    for (const { catalogId, name, type, hidden } of sectionFields) {
      const id = leadCardFieldId(catalogId);
      if (hidden || fields.has(id)) continue;
      const schema = demoCardFields.find((entry) => entry.id === id);
      const fieldType = type === 'sim' ? 'text' : type;
      fields.set(id, schema
        ? { ...schema, label: name, type: catalogId === id ? fieldType : schema.type }
        : { id, label: name, type: fieldType });
    }
  }
  for (const field of programFields) fields.set(field.id, field);
  return fields;
}

export type LeadPresetColumn = SchemaField & { parentId?: string; shortLabel?: string };

export function getLeadPresetColumns(fields: ReadonlyMap<string, SchemaField>) {
  const columns = new Map<string, LeadPresetColumn>();
  for (const field of fields.values()) {
    columns.set(field.id, field);
    if (field.type !== 'list') continue;
    for (const item of field.itemFields ?? []) {
      const id = `${field.id}/${item.id}`;
      columns.set(id, { ...item, id, label: `${field.label} → ${item.label}`, shortLabel: item.label, parentId: field.id });
    }
  }
  return columns;
}

export function orderLeadPresetColumns(savedOrder: string[], columns: ReadonlyMap<string, LeadPresetColumn>) {
  const order = [...new Set([...savedOrder, ...columns.keys()])];
  const children = new Map<string, string[]>();
  for (const id of order) {
    const parentId = columns.get(id)?.parentId;
    if (!parentId) continue;
    const siblings = children.get(parentId) ?? [];
    siblings.push(id);
    children.set(parentId, siblings);
  }
  return order.filter((id) => !columns.get(id)?.parentId).flatMap((id) => [id, ...children.get(id) ?? []]);
}

export function getLeadPresetColumnValue(lead: Lead, column: LeadPresetColumn): unknown {
  if (!column.parentId) return getLeadFieldValue(lead, column.id);
  const records = getLeadFieldValue(lead, column.parentId);
  const itemId = column.id.slice(column.parentId.length + 1);
  return Array.isArray(records) ? records.flatMap((record) => (
    record && typeof record === 'object' && record[itemId] != null ? [record[itemId]] : []
  )) : [];
}

export function presetFieldOptions(fields: ReadonlyMap<string, SchemaField>) {
  return [...fields.values()].flatMap((field): PresetFieldOption[] => {
    if (field.type === 'list' && field.itemFields?.length) {
      const group = { id: `list/${field.id}`, label: field.label };
      return [
        { value: field.id, label: field.label, menuLabel: 'Весь список', group },
        ...field.itemFields.map((item) => ({
          value: `${field.id}/${item.id}`,
          label: `${field.label} → ${item.label}`,
          menuLabel: item.label,
          group,
        })),
      ];
    }

    const option = { value: field.id, label: field.label };
    const groupId = compositePresetFields.get(field.id);
    if (!groupId) return [option];
    const [parent, child] = field.label.split(' → ', 2);
    if (!child) return [option];
    return [{ ...option, menuLabel: child, group: { id: `composite/${groupId}`, label: parent } }];
  });
}

type PresetFieldOption = {
  value: string;
  label: string;
  menuLabel?: string;
  group?: { id: string; label: string };
};

const compositePresetFields = new Map([
  ['salary', 'compensation'],
  ['personalDataConsent', 'consent'],
  ['personalDataConsentAnswer', 'consent'],
]);

export function resolvePresetField(fields: ReadonlyMap<string, SchemaField>, path: string | null) {
  if (!path) return undefined;
  const [id, itemId, extra] = path.split('/');
  if (extra !== undefined) return undefined;
  const field = fields.get(id);
  if (!field) return undefined;
  if (!itemId) return { field, label: field.label, listId: undefined };
  if (field.type !== 'list') return undefined;
  const item = field.itemFields?.find((entry) => entry.id === itemId);
  if (item) return { field: item, label: `${field.label} → ${item.label}`, listId: id };
}

export function getLeadFieldValue(lead: Lead, fieldId: string): unknown {
  const cardId = leadCardFieldId(fieldId);
  if (lead.cardValues && Object.hasOwn(lead.cardValues, cardId)) return lead.cardValues[cardId];
  const systemField = leadFields.find(({ key }) => key === fieldId);
  if (systemField) return lead[systemField.key];
  if (fieldId === 'source' || fieldId === 'tags') return lead[fieldId];
  if (fieldId === 'telegram' && lead.telegram !== undefined) return lead.telegram;
  return lead.formValues?.find(({ id }) => leadCardFieldId(id) === fieldId)?.value;
}
