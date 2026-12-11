import {
  Button, CheckBox, Input, Modal, ModalType, SearchAutocomplete, TabsOverflow, Text, TextVariant, TextWeight,
} from '@games-alabuga/ui-kit-dev-redesign';
import { Minus, Plus } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import type { SchemaField } from '../demo-data/fields';
import { orderLeadPresetColumns, type LeadPresetColumn } from '../demo-data/lead-preset-fields';
import { leadColumnOrder, presetFilterNameError, presetRoles, type LeadPreset, type LeadPresetDraft, type LeadPresetFilter, type PresetRole } from '../demo-data/lead-presets';
import { validatePresetCondition } from '../scenario/lead-preset-selection';
import { createPresetCondition, createPresetFilter, LeadPresetConditions, LeadPresetFilterFields } from './LeadPresetFilterFields';
import { LeadPresetMultiSelect } from './LeadPresetMultiSelect';
import { LeadPresetOrderList } from './LeadPresetOrderList';
import { normalizeSearch, PresetListRetry, usePresetListPage } from './LeadSearchSelect';

const selectionStep = 0;
const columnsStep = 1;
const visibilityStep = 2;
const filtersStep = 3;
const tabItems = [
  { value: selectionStep, label: 'Условия отбора' },
  { value: columnsStep, label: 'Столбцы и порядок' },
  { value: visibilityStep, label: 'Видимость' },
  { value: filtersStep, label: 'Фильтры' },
];

function PresetColumns({ columns, order, checked, error, onChange, onReorder }: {
  columns: ReadonlyMap<string, LeadPresetColumn>;
  order: string[];
  checked: string[];
  error: boolean;
  onChange: (columns: string[]) => void;
  onReorder: (order: string[]) => void;
}) {
  const page = usePresetListPage();
  const fieldId = useId();
  const search = normalizeSearch(page.query);
  const matches = order.flatMap((id) => {
    const column = columns.get(id);
    return column && normalizeSearch(column.label).includes(search) ? [column] : [];
  });
  const visible = matches.slice(0, page.limit);
  const selected = new Set(checked);
  const checkedCount = [...columns.keys()].filter((id) => selected.has(id)).length;
  const allChecked = columns.size > 0 && checkedCount === columns.size;
  const partiallyChecked = checkedCount > 0 && !allChecked;

  return (
    <div className="lead-preset-columns">
      <SearchAutocomplete className="preset-columns-search" aria-label="Поиск по столбцам" placeholder="Поиск по столбцам"
        value={page.query} onValueChange={page.search} />
      <div className="preset-select-all-columns">
        <div className="preset-select-all-check" data-partial={partiallyChecked}>
          <CheckBox id={`${fieldId}-all`} size="xs" checked={allChecked} indeterminate={partiallyChecked}
            disabled={!columns.size} onChange={() => {
              const unavailable = checked.filter((id) => !columns.has(id));
              onChange(allChecked ? unavailable : [...unavailable, ...columns.keys()]);
            }} />
          {partiallyChecked && <Minus size={14} aria-hidden="true" />}
        </div>
        <label htmlFor={`${fieldId}-all`}>Выбрать все столбцы</label>
      </div>
      {error && <p className="preset-form-error" role="alert">Выберите хотя бы один доступный столбец</p>}
      {visible.length > 0 && <LeadPresetOrderList label="Столбцы пресета" items={visible} name={({ label }) => label} parent={({ parentId }) => parentId}
        onChange={(reordered) => {
          const visibleIds = new Set(visible.map(({ id }) => id));
          let index = 0;
          onReorder(order.map((id) => visibleIds.has(id) ? reordered[index++].id : id));
        }}
        onScroll={(event) => {
          const list = event.currentTarget;
          if (!page.failed && page.limit < matches.length && list.scrollTop + list.clientHeight >= list.scrollHeight - 48) {
            void page.more(matches);
          }
        }}
        content={({ id, label, shortLabel }) => <div className="preset-column-checkbox">
          <CheckBox id={`${fieldId}-${id}`} size="xs" aria-label={`Показывать столбец «${label}»`} checked={selected.has(id)}
            onChange={() => onChange(selected.has(id) ? checked.filter((item) => item !== id) : [...checked, id])} />
          <label htmlFor={`${fieldId}-${id}`}>{shortLabel ?? label}</label>
        </div>} />}
      {!matches.length && <p className="lead-preset-columns-empty">Ничего не найдено</p>}
      {page.failed && <PresetListRetry onRetry={() => { void page.more(matches); }} />}
    </div>
  );
}

export function LeadPresetModal({ preset, fields, columns, canManage, recipients, onClose, onSave }: {
  preset: LeadPreset | null;
  fields: ReadonlyMap<string, SchemaField>;
  columns: ReadonlyMap<string, LeadPresetColumn>;
  canManage: boolean;
  recipients: { value: string; label: string }[];
  onClose: () => void;
  onSave: (draft: LeadPresetDraft) => Promise<string | undefined>;
}) {
  const editing = preset !== null;
  const [step, setStep] = useState(selectionStep);
  const [lastVisitedStep, setLastVisitedStep] = useState(selectionStep);
  const [name, setName] = useState(preset?.name ?? '');
  const [selectionConditions, setSelectionConditions] = useState(() => preset
    ? preset.selectionConditions ?? []
    : [createPresetCondition()]);
  const [filters, setFilters] = useState(() => (preset?.filters ?? []).map((filter, index) => ({
    ...filter, name: filter.name.trim() || `Фильтр ${index + 1}`,
  })));
  const [filterFocus, setFilterFocus] = useState<{ id?: string }>({});
  const filterInputs = useRef(new Map<string, HTMLInputElement>());
  const tabsRef = useRef<HTMLDivElement>(null);
  const [selectedColumns, setSelectedColumns] = useState<string[]>(preset?.columns ?? leadColumnOrder);
  const [savedOrder, setSavedOrder] = useState<string[]>(preset?.columnOrder ?? leadColumnOrder);
  const [selectedRoles, setSelectedRoles] = useState<PresetRole[]>(() => {
    if (preset?.visibility.kind !== 'shared') return [];
    return preset.visibility.audience === 'all' ? presetRoles.map(({ value }) => value) : preset.visibility.roles ?? [];
  });
  const [selectedRecipients, setSelectedRecipients] = useState(preset?.visibility.kind === 'shared' ? preset.visibility.recipients : []);
  const [invalidStep, setInvalidStep] = useState<number>();
  const [nameError, setNameError] = useState<string>();
  const [saving, setSaving] = useState(false);

  const order = orderLeadPresetColumns(savedOrder, columns);
  const noColumns = !selectedColumns.some((id) => columns.has(id));
  const advancing = !editing && step < filtersStep;
  const emptyFilters = step === filtersStep && !filters.length;
  const canSubmit = editing || !emptyFilters;

  useEffect(() => {
    if (step === filtersStep && filterFocus.id) filterInputs.current.get(filterFocus.id)?.focus();
  }, [filterFocus, step]);

  useEffect(() => {
    const tabs = tabsRef.current;
    if (!tabs) return;
    if (step === filtersStep) tabs.scrollLeft = tabs.scrollWidth - tabs.clientWidth;
    else tabs.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [step]);

  function updateFilter(filterId: string, update: (current: LeadPresetFilter) => LeadPresetFilter) {
    setFilters((current) => current.map((item) => item.id === filterId ? update(item) : item));
  }

  function addFilter() {
    const filter = createPresetFilter();
    setFilters((current) => [...current, filter]);
    setFilterFocus({ id: filter.id });
  }

  function validateSelectionStep() {
    const trimmed = name.trim();
    const error = !trimmed ? 'Введите название пресета' : [...trimmed].length > 100
      ? 'Название пресета должно быть не длиннее 100 символов' : undefined;
    setNameError(error);
    return !error && selectionConditions.every((condition) => !validatePresetCondition(condition, fields));
  }

  function selectStep(next: number) {
    if (!editing && next > step) {
      if (!validateSelectionStep()) {
        setInvalidStep(selectionStep);
        setStep(selectionStep);
        return;
      }
      if (next > columnsStep && noColumns) {
        setInvalidStep(columnsStep);
        setStep(columnsStep);
        return;
      }
      setInvalidStep(undefined);
    }
    setStep(next);
    setLastVisitedStep((previous) => Math.max(previous, next));
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (saving || !canSubmit) return;
    if (advancing) return selectStep(step + 1);
    if (!validateSelectionStep()) {
      setInvalidStep(selectionStep);
      setStep(selectionStep);
      return;
    }
    if (noColumns) {
      setInvalidStep(columnsStep);
      setStep(columnsStep);
      return;
    }
    const invalidFilter = filters.find(({ name, conditions, fieldIds }) => presetFilterNameError(name) || !conditions.length
      || conditions.some((condition) => validatePresetCondition(condition, fields, fieldIds)));
    if (invalidFilter) {
      setFilterFocus({ id: invalidFilter.id });
      setInvalidStep(filtersStep);
      setStep(filtersStep);
      return;
    }
    setSaving(true);
    try {
      const savedSelection = editing && !preset.selectionConditions && !selectionConditions.length ? undefined : selectionConditions;
      const error = await onSave({
        name: name.trim(), selectionConditions: savedSelection, filters: filters.map((filter) => ({ ...filter, name: filter.name.trim() })),
        columns: order.filter((id) => selectedColumns.includes(id)), columnOrder: order,
        visibility: selectedRoles.length || selectedRecipients.length
          ? { kind: 'shared', audience: 'selected', roles: selectedRoles, recipients: selectedRecipients }
          : { kind: 'personal' },
      });
      if (error) {
        setNameError(error);
        setStep(selectionStep);
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open onOpenChange={(open) => { if (!open && !saving) onClose(); }}
      type={ModalType.modal} size="sm" withBodyPadding={false} className="lead-preset-create-modal preset-editor"
      title={<Text as="h2" variant={TextVariant.H3} weight={TextWeight.Semibold} className="lead-preset-create-title">
        {editing ? 'Редактирование пресета' : 'Создание пресета'}
      </Text>}
      slotHead={<div className="preset-editor-tab-scroll" ref={tabsRef}>
        <TabsOverflow aria-label="Разделы пресета" className="lead-preset-create-tabs" size="sm" value={step}
          onValueChange={selectStep} disabled={saving}
          items={tabItems.map((item) => ({ ...item, disabled: !editing && item.value > lastVisitedStep }))} />
      </div>}
      bottomSlot={<div className="lead-preset-create-actions">
        {editing || step === filtersStep ? <Button size="sm" type="flat" color="inverse" disabled={saving} onClick={onClose}>Отмена</Button>
          : <Button size="sm" type="flat" color="inverse" disabled={saving || step === selectionStep}
            onClick={() => selectStep(step - 1)}>Назад</Button>}
        <Button size="sm" color="brand" type="fill" htmlType="submit" form="lead-preset-form" loading={saving} disabled={saving || !canSubmit}>
          {editing ? 'Сохранить' : advancing ? 'Далее' : 'Создать'}
        </Button>
      </div>}
    >
      <form className={`lead-preset-create-body${step === columnsStep ? ' is-columns-step' : emptyFilters ? ' is-empty-filters-step' : ''}`}
        id="lead-preset-form" noValidate onSubmit={submit}>
        <fieldset className={`preset-form-fields${emptyFilters ? ' preset-form-empty' : ''}`} disabled={saving}>
          {step === selectionStep && <>
            <Input size="md" label="Название пресета" aria-label="Название пресета" required clearable={false} value={name}
              error={Boolean(nameError)} hintError={nameError}
              onChange={(event) => { setName(event.target.value); setNameError(undefined); }} />
            <section className="preset-selection-settings" aria-label="Условия отбора">
              <LeadPresetConditions conditions={selectionConditions} fields={fields} showErrors={invalidStep === selectionStep}
                onChange={setSelectionConditions} />
            </section>
          </>}
          {step === columnsStep && <PresetColumns columns={columns} order={order} checked={selectedColumns} error={invalidStep === columnsStep && noColumns}
            onChange={setSelectedColumns} onReorder={setSavedOrder} />}
          {step === visibilityStep && <div className="lead-preset-visibility">
            <LeadPresetMultiSelect label="Выбранные роли" options={presetRoles} value={selectedRoles}
              disabled={!canManage} onChange={setSelectedRoles} />
            <LeadPresetMultiSelect label="Выбранные пользователи" options={recipients} value={selectedRecipients}
              disabled={!canManage} onChange={setSelectedRecipients} />
            {(!selectedRoles.length && !selectedRecipients.length) && <p className="lead-preset-private-hint">Пресет доступен только вам</p>}
          </div>}
          {emptyFilters && <div className="preset-filters-empty">
            <h3>Фильтров пока нет</h3>
            <p>Нажмите на кнопку ниже, чтобы добавить первый</p>
            <Button size="sm" type="flat" color="inverse" iconLeft={Plus} aria-label="Добавить фильтр"
              onClick={addFilter}>Фильтр</Button>
          </div>}
          {step === filtersStep && filters.length > 0 && <div className="lead-preset-filters">
            {filters.map((filter, index) => <LeadPresetFilterFields key={filter.id} filter={filter} fields={fields}
              label={`Фильтр ${index + 1}`} showErrors={invalidStep === filtersStep}
              nameRef={(input) => {
                if (input) filterInputs.current.set(filter.id, input);
                else filterInputs.current.delete(filter.id);
              }}
              onChange={(update) => updateFilter(filter.id, update)}
              onDelete={() => setFilters((current) => current.filter(({ id }) => id !== filter.id))} />)}
            <div className="preset-add-filter">
              <Button className="preset-editor-add" size="sm" type="flat" color="inverse" iconLeft={Plus} aria-label="Добавить фильтр"
                onClick={addFilter}>Фильтр</Button>
            </div>
          </div>}
        </fieldset>
      </form>
    </Modal>
  );
}
