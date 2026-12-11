import { Button, IconButton, Input } from '@games-alabuga/ui-kit-dev-redesign';
import { Plus, Trash2 } from 'lucide-react';
import type { Ref } from 'react';
import type { SchemaField } from '../demo-data/fields';
import { presetFieldOptions } from '../demo-data/lead-preset-fields';
import { presetFilterNameError, presetRoles, type LeadPresetFilter, type PresetCondition } from '../demo-data/lead-presets';
import { validatePresetCondition } from '../scenario/lead-preset-selection';
import { LeadPresetCondition } from './LeadPresetCondition';
import { LeadPresetMultiSelect } from './LeadPresetMultiSelect';

export function createPresetCondition(): PresetCondition {
  return { id: crypto.randomUUID(), field: null, comparison: null, query: '' };
}

export function createPresetFilter(): LeadPresetFilter {
  return { id: crypto.randomUUID(), name: '', fieldIds: [], conditions: [createPresetCondition()] };
}

export function LeadPresetConditions({ conditions, fields, fieldIds, showErrors, requireOne, onChange }: {
  conditions: PresetCondition[];
  fields: ReadonlyMap<string, SchemaField>;
  fieldIds?: string[];
  showErrors: boolean;
  requireOne?: boolean;
  onChange: (conditions: PresetCondition[]) => void;
}) {
  return <div className="preset-condition-list">
    {conditions.map((condition, index) => (
      <LeadPresetCondition key={condition.id} condition={condition} fields={fields} fieldIds={fieldIds} index={index}
        errors={showErrors ? validatePresetCondition(condition, fields, fieldIds) : undefined}
        onChange={(patch) => onChange(conditions.map((entry) => entry.id === condition.id ? { ...entry, ...patch } : entry))}
        onDelete={() => onChange(conditions.filter(({ id }) => id !== condition.id))} />
    ))}
    {showErrors && requireOne && !conditions.length && <p className="preset-form-error" role="alert">Добавьте условие</p>}
    <div className="preset-condition-add">
      <Button className="preset-editor-add" size="sm" type="flat" color="inverse" iconLeft={Plus} aria-label="Добавить условие"
        onClick={() => onChange([...conditions, createPresetCondition()])}>Условие</Button>
    </div>
  </div>;
}

export function LeadPresetFilterFields({ filter, fields, label, nameRef, showErrors,
  showFieldPicker = true, showRolePicker = false, onChange, onDelete }: {
  filter: LeadPresetFilter;
  fields: ReadonlyMap<string, SchemaField>;
  label: string;
  nameRef?: Ref<HTMLInputElement>;
  showErrors: boolean;
  showFieldPicker?: boolean;
  showRolePicker?: boolean;
  onChange: (update: (current: LeadPresetFilter) => LeadPresetFilter) => void;
  onDelete?: () => void;
}) {
  const nameError = showErrors ? presetFilterNameError(filter.name) : undefined;
  const fieldIds = filter.fieldIds ?? [];
  const roles = filter.roles ?? presetRoles.map(({ value }) => value);

  return <section className="lead-preset-filter" aria-label={label}>
    <div className="preset-condition-heading preset-filter-heading">
      <h3>Фильтр</h3>
      {onDelete && <IconButton className="preset-editor-remove" size="xs" type="ghost" color="danger" icon={Trash2} iconSize={16}
        aria-label="Удалить фильтр" onClick={onDelete} />}
    </div>
    <Input size="md" label="Название" aria-label="Название фильтра" required clearable={false} value={filter.name}
      ref={nameRef} error={Boolean(nameError)} hintError={nameError}
      onChange={({ target: { value } }) => onChange((current) => ({ ...current, name: value }))} />
    {showFieldPicker && <div className="lead-preset-visibility">
      <LeadPresetMultiSelect label="Поля для фильтра" options={presetFieldOptions(fields)} value={fieldIds}
        onChange={(selection) => onChange((current) => ({ ...current, fieldIds: selection }))} />
    </div>}
    {showRolePicker && (
      <div className="lead-preset-filter-roles" data-selected={roles.length > 0}>
        <LeadPresetMultiSelect label="Выбранные роли" options={presetRoles} value={roles}
          onChange={(roles) => onChange((current) => ({ ...current, roles }))} />
      </div>
    )}
    <LeadPresetConditions conditions={filter.conditions} fields={fields} fieldIds={fieldIds} showErrors={showErrors} requireOne
      onChange={(conditions) => onChange((current) => ({ ...current, conditions }))} />
  </section>;
}
