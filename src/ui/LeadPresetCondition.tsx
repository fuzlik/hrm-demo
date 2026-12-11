import { IconButton, Input, InputPhone, Select } from '@games-alabuga/ui-kit-dev-redesign';
import { CalendarDays, Trash2 } from 'lucide-react';
import { useRef } from 'react';
import type { SchemaField } from '../demo-data/fields';
import { presetFieldOptions, resolvePresetField } from '../demo-data/lead-preset-fields';
import { comparisonLabels, type PresetComparison, type PresetCondition } from '../demo-data/lead-presets';
import { conditionComparisons, conditionOptions, isMultiCondition, parsePresetDate, type ConditionErrors } from '../scenario/lead-preset-selection';
import { LeadPresetMultiSelect } from './LeadPresetMultiSelect';
import { LeadSearchSelect } from './LeadSearchSelect';

function DateInput({ label, value, error, onChange }: {
  label: string; value: string; error?: string; onChange: (value: string) => void;
}) {
  const calendar = useRef<HTMLInputElement>(null);
  const iso = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(value);
  return (
    <div className="preset-calendar-field">
      <Input size="md" label={label} aria-label={label} placeholder="ДД.ММ.ГГГГ" required value={value}
        error={Boolean(error)} hintError={error} onChange={(event) => onChange(event.target.value)}
        suffix={<button type="button" className="preset-calendar-button" aria-label={`Открыть календарь · ${label}`}
          onClick={() => {
            if (calendar.current?.showPicker) calendar.current.showPicker();
            else calendar.current?.click();
          }}><CalendarDays size={16} /></button>} />
      <input type="date" ref={calendar} tabIndex={-1} aria-hidden="true"
        value={iso && Number.isFinite(parsePresetDate(value, false)) ? `${iso[3]}-${iso[2]}-${iso[1]}` : ''}
        onChange={(event) => onChange(event.target.value.split('-').reverse().join('.'))} />
    </div>
  );
}

function ConditionValue({ condition, field, comparison, errors, onChange }: {
  condition: PresetCondition; field: SchemaField; comparison: PresetComparison;
  errors?: ConditionErrors['values']; onChange: (query: PresetCondition['query']) => void;
}) {
  const options = conditionOptions(field, comparison)?.map(({ value, label }) => ({ value: String(value), label }));
  const values = Array.isArray(condition.query) ? condition.query : [condition.query];
  if (options) {
    if (isMultiCondition(field, comparison)) {
      return <LeadPresetMultiSelect label="Значение" options={options} value={values.filter(Boolean)} required
        error={errors?.[0]} onChange={onChange} />;
    }
    return <LeadSearchSelect label="Значение" searchLabel="Поиск значения" emptyMessage="Ничего не найдено" required
      options={options} value={values[0] || null} hintError={errors?.[0]} onValueChange={(value) => onChange(value ?? '')} />;
  }

  const withTime = field.type === 'datetime';
  const date = withTime || field.type === 'date';
  const range = comparison === 'range';
  const exactPhone = field.type === 'phone' && (comparison === 'equals' || comparison === 'not-equals');
  const valueLabel = field.type === 'text' || field.type === 'email' || field.type === 'address' ? 'Текст для поиска' : 'Значение';
  function setValue(index: number, value: string) {
    if (!range && !withTime) onChange(value);
    else onChange(Array.from({ length: (range ? 2 : 1) * (withTime ? 2 : 1) }, (_, item) => item === index ? value : values[item] ?? ''));
  }

  if (exactPhone) {
    return <InputPhone size="md" label="Значение" aria-label="Значение" required value={values[0]} defaultCountry="RU"
      showFlagIsland error={Boolean(errors?.[0])} hintError={errors?.[0]} onValueChange={onChange} />;
  }

  return (
    <div className="preset-condition-values">
      {(range ? ['От', 'До'] : [valueLabel]).map((label, bound) => {
        const index = bound * (withTime ? 2 : 1);
        const props = { label, value: values[index] ?? '', error: errors?.[index] };
        return (
          <div className={withTime ? 'preset-datetime-fields' : undefined} key={label}>
            {date ? <DateInput {...props} onChange={(value) => setValue(index, value)} /> : (
              <Input size="md" label={label} aria-label={label} required value={props.value} error={Boolean(props.error)}
                inputMode={field.type === 'number' ? 'decimal' : field.type === 'digits' || field.type === 'phone' ? 'numeric' : 'text'}
                hintError={props.error} onChange={(event) => setValue(index, field.type === 'digits' || field.type === 'phone'
                  ? event.target.value.replace(/\D/g, '') : event.target.value)} />
            )}
            {withTime && <Input size="md" label="Время" aria-label={range ? `Время · ${label}` : 'Время'} required
              placeholder="ЧЧ:ММ" value={values[index + 1] ?? ''} error={Boolean(errors?.[index + 1])}
              hintError={errors?.[index + 1]} onChange={(event) => setValue(index + 1, event.target.value)} />}
          </div>
        );
      })}
    </div>
  );
}

export function LeadPresetCondition({ condition, fields, fieldIds, errors, index, onChange, onDelete }: {
  condition: PresetCondition; fields: ReadonlyMap<string, SchemaField>; errors?: ConditionErrors; index: number;
  fieldIds?: string[];
  onChange: (patch: Partial<PresetCondition>) => void;
  onDelete: () => void;
}) {
  const resolved = resolvePresetField(fields, condition.field);
  const options = resolved ? conditionComparisons(resolved.field) : [];
  const comparison = options.find((value) => value === condition.comparison) ?? null;
  return (
    <div className="lead-preset-condition" role="group" aria-label={`Условие ${index + 1}`}>
      <div className="preset-condition-heading">
        <h3>Условие</h3>
        <IconButton className="preset-editor-remove" size="xs" type="ghost" color="danger" icon={Trash2} iconSize={16}
          aria-label="Удалить условие" onClick={onDelete} />
      </div>
      <div className="lead-preset-form-row">
        <LeadSearchSelect label="Поле" searchLabel="Поиск поля" emptyMessage="Ничего не найдено" required
          options={presetFieldOptions(fields).filter(({ value }) => !fieldIds?.length || fieldIds.includes(value))}
          value={resolved ? condition.field : null} hintError={errors?.field}
          onValueChange={(field) => onChange({ field, comparison: null, query: '' })} />
        <div className={!resolved ? 'preset-required-pending' : undefined}>
          {!resolved && <span className="preset-required-marker" aria-hidden="true">*</span>}
          <Select size="md" label="Сравнение" placeholder="Выбрать из списка" required disabled={!resolved}
            options={options.map((value) => ({ value, label: comparisonLabels[value] }))}
            value={comparison} error={Boolean(errors?.comparison)} hintError={errors?.comparison}
            onValueChange={(comparison) => onChange({ comparison, query: '' })} />
        </div>
      </div>
      {resolved && comparison ? <ConditionValue key={`${condition.field}-${comparison}`} condition={condition} field={resolved.field}
        comparison={comparison} errors={errors?.values} onChange={(query) => onChange({ query })} />
        : <div className="preset-required-pending">
          <span className="preset-required-marker" aria-hidden="true">*</span>
          <Input size="md" label="Текст для поиска" aria-label="Текст для поиска" required disabled />
        </div>}
    </div>
  );
}
