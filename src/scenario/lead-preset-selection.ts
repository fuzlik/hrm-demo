import { parsePhoneNumberFromString } from 'libphonenumber-js';
import type { SchemaField } from '../demo-data/fields';
import { getLeadFieldValue, resolvePresetField } from '../demo-data/lead-preset-fields';
import type { PresetComparison, PresetCondition } from '../demo-data/lead-presets';
import type { Lead } from '../demo-data/leads';

type LeadRecord = Record<string, unknown>;

type ResolvedCondition = {
  field: SchemaField;
  comparison: PresetComparison;
  value: string | number | string[];
};

export type ConditionErrors = {
  field?: string;
  comparison?: string;
  values?: (string | undefined)[];
};

const textComparisons = ['equals', 'not-equals', 'contains', 'not-contains'] as const;
const dateComparisons = ['equals', 'not-equals', 'before', 'after', 'range'] as const;
const booleanOptions = [{ value: true, label: 'Да' }, { value: false, label: 'Нет' }];

function isRecord(value: unknown): value is LeadRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isSavedValue(value: unknown): boolean {
  if (typeof value === 'string') return value.trim().length > 0;
  if (typeof value === 'number') return Number.isFinite(value);
  if (typeof value === 'boolean') return true;
  if (Array.isArray(value)) return value.some(isSavedValue);
  return isRecord(value) && Object.keys(value).length > 0;
}

export function optionMatches(option: string | number | boolean, value: unknown) {
  return value === option || (typeof value === 'string' && value === String(option));
}

export function isBooleanField(field: SchemaField) {
  return field.type === 'checkbox'
    || (field.type === 'radio' && Boolean(field.options?.length && field.options.every(({ value }) => typeof value === 'boolean')));
}

export function conditionComparisons(field: SchemaField): PresetComparison[] {
  let comparisons: readonly PresetComparison[];
  switch (field.type) {
    case 'file':
    case 'list': comparisons = []; break;
    case 'number': comparisons = ['equals', 'not-equals', 'greater', 'less', 'range']; break;
    case 'date':
    case 'datetime': comparisons = dateComparisons; break;
    case 'checkbox': comparisons = ['equals', 'not-equals']; break;
    case 'radio':
    case 'select':
    case 'stage': comparisons = isBooleanField(field) ? ['equals', 'not-equals'] : ['equals', 'not-equals', 'one-of']; break;
    case 'multiselect': comparisons = ['equals', 'not-equals', 'any', 'none']; break;
    default: comparisons = textComparisons;
  }
  return [...comparisons, 'filled'];
}

export function conditionOptions(field: SchemaField, comparison: PresetComparison) {
  if (comparison === 'filled' || isBooleanField(field)) return booleanOptions;
  if (['select', 'multiselect', 'radio', 'stage'].includes(field.type)) return field.options ?? [];
}

export function isMultiCondition(field: SchemaField, comparison: PresetComparison) {
  return comparison !== 'filled' && (comparison === 'one-of' || field.type === 'multiselect');
}

export function parsePresetNumber(value: unknown): number {
  if (typeof value === 'number') return Number.isFinite(value) ? value : NaN;
  if (typeof value !== 'string' || !/^[+-]?(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(value.trim())) return NaN;
  return Number(value.trim().replace(',', '.'));
}

export function parsePresetDate(value: unknown, withTime: boolean) {
  if (typeof value !== 'string') return NaN;
  const text = value.trim();
  const localized = /^(\d{2})\.(\d{2})\.(\d{4})(?:[, ]+(.*))?$/.exec(text);
  const iso = localized ? `${localized[3]}-${localized[2]}-${localized[1]}${localized[4] ? `T${localized[4]}` : ''}` : text.replace(' ', 'T');
  const date = iso.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return NaN;
  const day = Date.parse(date);
  if (!Number.isFinite(day) || new Date(day).toISOString().slice(0, 10) !== date || date.startsWith('0000')) return NaN;
  if (!withTime) return day;
  if (!/^T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?$/.test(iso.slice(10))) return NaN;
  return Math.floor(Date.parse(/(?:Z|[+-]\d{2}:?\d{2})$/i.test(iso) ? iso : `${iso}+03:00`) / 60000) * 60000;
}

export function isPresetTime(value: string) {
  return /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
}

export function normalizePhone(value: string) {
  const phone = parsePhoneNumberFromString(value, 'RU');
  return phone?.isPossible() ? phone.number : undefined;
}

function displayText(value: unknown) {
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  if (isRecord(value)) {
    const display = value.label ?? value.displayText ?? value.value;
    if (typeof display === 'string') return display;
  }
  return '';
}

function normalizeText(value: unknown, field: SchemaField, comparison: PresetComparison) {
  const text = displayText(value).trim();
  if (field.type === 'digits') return text.replace(/\D/g, '');
  if (field.type === 'phone') {
    return comparison === 'contains' || comparison === 'not-contains' ? text.replace(/\D/g, '') : normalizePhone(text) ?? '';
  }
  return text.toLocaleLowerCase('ru');
}

function resolveCondition(condition: PresetCondition, field: SchemaField): ResolvedCondition | ConditionErrors {
  const { comparison, query } = condition;
  if (!comparison || !conditionComparisons(field).some((item) => item === comparison)) {
    return { comparison: comparison ? 'Выберите подходящее сравнение' : 'Выберите сравнение' };
  }
  const operation = comparison as PresetComparison;
  const options = conditionOptions(field, operation);
  if (options) {
    const values = Array.isArray(query) ? query : query ? [query] : [];
    if (!values.length || (!isMultiCondition(field, operation) && values.length !== 1)) return { values: ['Укажите значение'] };
    if (values.some((value) => !options.some((option) => String(option.value) === value))) {
      return { values: ['Выберите доступное значение'] };
    }
    const value = isMultiCondition(field, operation) ? [...new Set(values)] : values[0];
    return { field, comparison: operation, value };
  }
  const bounds = operation === 'range' ? 2 : 1;
  const withTime = field.type === 'datetime';
  const date = withTime || field.type === 'date';
  const input = Array.isArray(query) ? query : [query];
  const errors: (string | undefined)[] = [];
  const values: (string | number)[] = [];
  for (let bound = 0; bound < bounds; bound++) {
    const index = bound * (withTime ? 2 : 1);
    const raw = input[index]?.trim() ?? '';
    if (!raw) errors[index] = 'Укажите значение';
    if (date && raw && !Number.isFinite(parsePresetDate(raw, false))) errors[index] = 'Введите корректную дату';
    if (withTime) {
      const time = input[index + 1]?.trim() ?? '';
      if (!time) errors[index + 1] = 'Укажите значение';
      else if (!isPresetTime(time)) errors[index + 1] = 'Введите время в формате ЧЧ:ММ';
      values.push(parsePresetDate(`${raw} ${time}`, true));
    } else if (date || field.type === 'number') {
      const number = date ? parsePresetDate(raw, false) : parsePresetNumber(raw);
      if (raw && !Number.isFinite(number)) errors[index] = date ? 'Введите корректную дату' : 'Введите число';
      values.push(number);
    } else {
      const text = normalizeText(raw, field, operation);
      if (raw && !text) errors[index] = field.type === 'phone' ? 'Введите корректный номер' : 'Введите цифры';
      values.push(text);
    }
  }
  if (errors.some(Boolean)) return { values: errors };
  if (bounds === 2 && Number(values[0]) > Number(values[1])) {
    return { values: Array.from({ length: withTime ? 4 : 2 }, () => 'Значение „От“ должно быть меньше или равно значению „До“') };
  }
  return { field, comparison: operation, value: bounds === 2 ? values.map(String) : values[0] };
}

export function validatePresetCondition(
  condition: PresetCondition, fields: ReadonlyMap<string, SchemaField>, fieldIds?: string[],
): ConditionErrors | undefined {
  const resolved = resolvePresetField(fields, condition.field);
  if (!resolved) return {
    field: condition.field ? 'Условие использует недоступное поле' : 'Выберите поле',
    comparison: condition.comparison ? undefined : 'Выберите сравнение',
  };
  if (fieldIds?.length && condition.field && !fieldIds.includes(condition.field)) return { field: 'Выберите поле из настроек фильтра' };
  const result = resolveCondition(condition, resolved.field);
  if (!('value' in result)) return result;
}

function savedRecords(lead: Lead, blockId: string): LeadRecord[] {
  const value = getLeadFieldValue(lead, blockId);
  return Array.isArray(value) ? value.filter(isRecord) : [];
}

function conditionMatches(value: unknown, condition: ResolvedCondition) {
  const { field, comparison, value: expected } = condition;
  const saved = field.type === 'list' ? Array.isArray(value) && value.some(isRecord) : isSavedValue(value);
  if (comparison === 'filled') return saved === (expected === 'true');
  if (!saved) return false;

  if (conditionOptions(field, comparison)) {
    const actual = [...new Set((Array.isArray(value) ? value : [value]).map(String))];
    const wanted = Array.isArray(expected) ? expected : [String(expected)];
    const common = wanted.some((entry) => actual.includes(entry));
    const equal = wanted.length === actual.length && wanted.every((entry) => actual.includes(entry));
    switch (comparison) {
      case 'one-of':
      case 'any': return common;
      case 'none': return !common;
      case 'not-equals': return !equal;
      default: return equal;
    }
  }

  if (field.type === 'number' || field.type === 'date' || field.type === 'datetime') {
    const actual = field.type === 'number' ? parsePresetNumber(value) : parsePresetDate(value, field.type === 'datetime');
    if (!Number.isFinite(actual)) return false;
    switch (comparison) {
      case 'range': return Array.isArray(expected) && actual >= Number(expected[0]) && actual <= Number(expected[1]);
      case 'greater':
      case 'after': return actual > Number(expected);
      case 'less':
      case 'before': return actual < Number(expected);
      case 'not-equals': return actual !== expected;
      default: return actual === expected;
    }
  }

  const actual = normalizeText(value, field, comparison);
  if (!actual) return false;
  switch (comparison) {
    case 'contains': return actual.includes(String(expected));
    case 'not-contains': return !actual.includes(String(expected));
    case 'not-equals': return actual !== expected;
    default: return actual === expected;
  }
}

export function selectPresetCandidates(leads: Lead[], conditions: PresetCondition[], fields: ReadonlyMap<string, SchemaField>) {
  const scalarConditions: ResolvedCondition[] = [];
  const blockConditions = new Map<string, ResolvedCondition[]>();
  for (const condition of conditions) {
    const resolved = resolvePresetField(fields, condition.field);
    if (!resolved) return { error: 'Условие использует недоступное поле' } as const;
    const parsed = resolveCondition(condition, resolved.field);
    if (!('value' in parsed)) return { error: 'Проверьте условия пресета' } as const;
    if (resolved.listId) {
      const group = blockConditions.get(resolved.listId) ?? [];
      group.push(parsed);
      blockConditions.set(resolved.listId, group);
    } else {
      scalarConditions.push(parsed);
    }
  }

  const groupedConditions = [...blockConditions];
  const candidates = leads.filter((lead) =>
    !lead.excluded
    && scalarConditions.every((condition) => conditionMatches(getLeadFieldValue(lead, condition.field.id), condition))
    && groupedConditions.every(([blockId, group]) => savedRecords(lead, blockId).some((record) =>
      group.every((condition) => conditionMatches(record[condition.field.id], condition))
    ))
  );
  return { candidates } as const;
}
