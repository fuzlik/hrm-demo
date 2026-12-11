import {
  Button, CheckBox, Input, ListItem, Modal, ModalType, MultiTag, Plug, Popover,
  SearchAutocomplete, Table, Text, TextColor, TextShade, TextVariant, TextWeight,
  createDataTableColumnHelper, useUiController, type ColumnDef,
} from '@games-alabuga/ui-kit-dev-redesign';
import { ChevronDown, ChevronUp, Plus, Search, Trash2, Upload } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { cardSectionsStorageKey, readCardSections } from '../storage/card-sections';
import {
  duplicateKeysStorageKey, readDuplicateKeys, updateDuplicateKeys,
  type DuplicateKey, type DuplicateKeyField,
} from '../storage/duplicate-keys';
import { normalizeSearch } from './LeadSearchSelect';
import { downloadExcel } from './downloadExcel';
import './duplicate-keys.css';

type FieldOption = { value: string; label: string };
type Confirmation = { kind: 'delete'; key: DuplicateKey }
  | { kind: 'bulk-delete'; keys: DuplicateKey[] }
  | { kind: 'export' };

const column = createDataTableColumnHelper<DuplicateKey>();
const heading = 'Ключи нахождения дубликатов';
const fieldsLabel = 'Поля в составе ключа';
const tableHeaders = ['Ключ', 'Поля связки'];

function cardFieldOptions(programId: string): FieldOption[] {
  return readCardSections(programId).flatMap(({ fields }) => [...fields]
    .sort((left, right) => left.position - right.position)
    .map(({ catalogId, name }) => ({ value: catalogId, label: name })));
}

function FieldPicker({ options, value, onChange }: {
  options: FieldOption[];
  value: string[];
  onChange: (value: string[]) => void;
}) {
  const [query, setQuery] = useState('');
  const checkboxId = useId();
  const search = normalizeSearch(query);
  const matches = options.filter(({ label }) => normalizeSearch(label).includes(search));
  const allSelected = matches.length > 0 && matches.every(({ value: id }) => value.includes(id));
  const someSelected = matches.some(({ value: id }) => value.includes(id));

  function toggleAll() {
    const visibleIds = new Set(matches.map(({ value: id }) => id));
    onChange(allSelected ? value.filter((id) => !visibleIds.has(id)) : [...new Set([...value, ...visibleIds])]);
  }

  return (
    <div onKeyDown={(event) => {
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;
      if (event.key === 'Escape' && (event.defaultPrevented || !event.currentTarget.contains(target)
        || target.getAttribute('aria-expanded') === 'true')) {
        event.stopPropagation();
      }
      if ((event.key === 'Enter' || event.key === ' ') && target.classList.contains('duplicate-key-fields-trigger')) {
        event.preventDefault();
        if (!event.repeat) target.click();
      }
    }}>
      <MultiTag size="md" label={fieldsLabel} placeholder="" options={options} value={value}
        clearable={false} triggerClassName="duplicate-key-fields-trigger" maxHeight="available"
        contentClassName="duplicate-key-fields-popover" matchTriggerWidth={false} onChange={onChange}>
        <div className="duplicate-key-fields-options">
          <SearchAutocomplete aria-label="Поиск по полям карточки" placeholder="Поиск" value={query} onValueChange={setQuery} />
          <div className="duplicate-key-field-option duplicate-key-select-all">
            <CheckBox id={checkboxId} size="sm" checked={allSelected} indeterminate={someSelected && !allSelected}
              disabled={!matches.length} onChange={toggleAll} />
            <label htmlFor={checkboxId}>Выбрать всё</label>
          </div>
          <Popover.ScrollArea maxHeight={228} showScrollbar>
            {matches.map(({ value: id, label }) => {
              const checked = value.includes(id);
              const inputId = checkboxId + '-' + encodeURIComponent(id);
              return (
                <div className="duplicate-key-field-option" key={id}>
                  <CheckBox id={inputId} size="sm" checked={checked}
                    onChange={() => onChange(checked ? value.filter((entry) => entry !== id) : [...value, id])} />
                  <label htmlFor={inputId}>{label}</label>
                </div>
              );
            })}
            {!matches.length && <div className="duplicate-key-field-option">
              {options.length ? 'Поля не найдены' : 'В карточке кандидата пока нет полей'}
            </div>}
          </Popover.ScrollArea>
        </div>
      </MultiTag>
    </div>
  );
}

function CreateKeyModal({ options, onClose, onSave }: {
  options: FieldOption[];
  onClose: () => void;
  onSave: (name: string, fields: DuplicateKeyField[]) => void;
}) {
  const [name, setName] = useState('');
  const [fieldIds, setFieldIds] = useState<string[]>([]);
  const formId = useId();
  const nameInput = name.trim();
  const fields = fieldIds.flatMap((id) => {
    const option = options.find(({ value }) => value === id);
    return option ? [{ id, label: option.label }] : [];
  });
  const canSave = Boolean(nameInput && fields.length);

  return (
    <Modal open onOpenChange={(open) => { if (!open) onClose(); }} type={ModalType.modal} size="sm"
      className="duplicate-key-modal duplicate-key-create-modal" withBodyPadding={false}
      title={<Text as="h2" variant={TextVariant.H3} weight={TextWeight.Semibold}>Добавление ключей</Text>}
      subtitle={<Text as="p" variant={TextVariant.B1} weight={TextWeight.Medium}
        color={TextColor.Basic} shade={TextShade.Complementary}>
        Выберите одно или несколько полей. Система найдёт совпадение по этому ключу, если значения всех выбранных полей у лидов совпадают
      </Text>}
      bottomSlot={<div className="duplicate-key-modal-actions">
        <Button size="sm" type="flat" color="inverse" onClick={onClose}>Отмена</Button>
        <Button size="sm" type="fill" color="brand" form={formId} htmlType="submit" disabled={!canSave}>Добавить</Button>
      </div>}>
      <form className="duplicate-key-modal-body" id={formId} onSubmit={(event) => {
        event.preventDefault();
        if (canSave) onSave(nameInput, fields);
      }}>
        <Input size="md" label="Название ключа" value={name} onChange={(event) => setName(event.target.value)} />
        <FieldPicker options={options} value={fieldIds} onChange={setFieldIds} />
      </form>
    </Modal>
  );
}

function KeyConfirmation({ action, onClose, onConfirm }: {
  action: Confirmation;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const exporting = action.kind === 'export';
  const titles = {
    delete: 'Вы уверены, что хотите удалить ключ?',
    'bulk-delete': 'Вы уверены, что хотите удалить выбранные ключи?',
    export: 'Вы действительно хотите выгрузить данные?',
  };
  const subtitle = action.kind === 'delete' ? 'Ключ: ' + action.key.name
    : action.kind === 'bulk-delete' ? 'Выбрано: ' + action.keys.length : null;

  return (
    <Modal open onOpenChange={(open) => { if (!open) onClose(); }} type={ModalType.dialog} size="sm"
      className="duplicate-key-modal" withBodyPadding={false}
      title={<Text as="h2" variant={TextVariant.H3} weight={TextWeight.Semibold}>{titles[action.kind]}</Text>}
      subtitle={subtitle && <Text as="p" variant={TextVariant.B1} weight={TextWeight.Medium}
        color={TextColor.Basic} shade={TextShade.Complementary}>{subtitle}</Text>}
      bottomSlot={<div className="duplicate-key-modal-actions">
        <Button size="sm" type="flat" color="inverse" onClick={onClose}>Отмена</Button>
        <Button size="sm" type="fill" color={exporting ? 'brand' : 'danger'} onClick={onConfirm}>
          {exporting ? 'Выгрузить' : 'Удалить'}
        </Button>
      </div>}
    />
  );
}

function ExportMenu({ enabled, onExport }: { enabled: boolean; onExport: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Popover.Trigger>
        <Button className="duplicate-keys-actions" size="sm" type="flat" color="inverse"
          iconRight={open ? ChevronUp : ChevronDown}>Действия</Button>
      </Popover.Trigger>
      <Popover.Content align="end" aria-label="Действия с ключами" matchTriggerWidth={false}>
        <Popover.Surface className="duplicate-keys-actions-menu">
          <ListItem size="xs" iconLeft={Upload} title="Выгрузить данные" wrapText={false} disabled={!enabled}
            onClick={() => { setOpen(false); onExport(); }} />
        </Popover.Surface>
      </Popover.Content>
    </Popover>
  );
}

export function SettingsDuplicateKeys({ programId }: { programId: string }) {
  const { showAlert } = useUiController();
  const [keys, setKeys] = useState(() => readDuplicateKeys(programId));
  const [options, setOptions] = useState(() => cardFieldOptions(programId));
  const [query, setQuery] = useState('');
  const [selection, setSelection] = useState<Record<string, boolean>>({});
  const [creating, setCreating] = useState(false);
  const [action, setAction] = useState<Confirmation | null>(null);
  const normalizedQuery = normalizeSearch(query);
  const labels = new Map(options.map(({ value, label }) => [value, label]));
  const fieldsText = (key: DuplicateKey) => key.fields.map(({ id, label }) => labels.get(id) ?? label).join(' + ');
  const visible = keys.filter((key) => normalizeSearch(key.name + ' ' + fieldsText(key)).includes(normalizedQuery));

  useEffect(() => {
    const keyStorage = duplicateKeysStorageKey(programId);
    const cardStorage = cardSectionsStorageKey(programId);
    function sync(event: StorageEvent) {
      if (!event.key || event.key === keyStorage) setKeys(readDuplicateKeys(programId));
      if (!event.key || event.key === cardStorage) setOptions(cardFieldOptions(programId));
    }
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, [programId]);

  function save(name: string, fields: DuplicateKeyField[]) {
    try {
      setKeys(updateDuplicateKeys(programId, (current) => [...current, { name, fields, id: crypto.randomUUID() }]));
      setCreating(false);
      changeQuery('');
      showAlert({ type: 'success', message: 'Ключи добавлены' });
    } catch {
      showAlert({ type: 'error', message: 'Не удалось добавить ключи' });
    }
  }

  function changeQuery(value: string) {
    setQuery(value);
    setSelection({});
  }

  function confirm() {
    if (!action) return;
    if (action.kind === 'export') {
      try {
        downloadExcel('Ключи нахождения дубликатов.xlsx',
          [tableHeaders, ...visible.map((key) => [key.name, fieldsText(key)])], 'Ключи');
        setAction(null);
        showAlert({ type: 'success', message: 'Данные выгружены' });
      } catch {
        showAlert({ type: 'error', message: 'Не удалось выгрузить данные' });
      }
      return;
    }

    const bulk = action.kind === 'bulk-delete';
    const ids = new Set((bulk ? action.keys : [action.key]).map(({ id }) => id));
    try {
      setKeys(updateDuplicateKeys(programId, (current) => current.filter(({ id }) => !ids.has(id))));
      setSelection((selected) => Object.fromEntries(Object.entries(selected).filter(([id]) => !ids.has(id))));
      setAction(null);
      showAlert({ type: 'success', message: bulk ? 'Ключи удалены' : 'Ключ удален' });
    } catch {
      showAlert({ type: 'error', message: bulk ? 'Не удалось удалить ключи' : 'Не удалось удалить ключ' });
    }
  }

  const columns = [
    column.accessor('name', {
      header: tableHeaders[0], size: 400, minSize: 160,
      cell: ({ getValue }) => <span className="lead-value" title={getValue()}>{getValue()}</span>,
    }),
    column.accessor(fieldsText, {
      id: 'fields', header: tableHeaders[1], size: 600, minSize: 180,
      cell: ({ getValue }) => <span className="lead-value" title={getValue()}>{getValue()}</span>,
    }),
    {
      ...column.display({
        id: '__row-actions', size: 50, minSize: 50, maxSize: 50,
        header: () => null, enableResizing: false,
        cell: ({ row }) => (
          <Button size="xs" type="ghost" color="danger" iconOnly={Trash2}
            aria-label={'Удалить «' + row.original.name + '»'} onClick={() => setAction({ kind: 'delete', key: row.original })} />
        ),
      }),
      sticky: 'right' as const,
    },
  ] as ColumnDef<DuplicateKey>[];

  return (
    <>
      <Table aria-label={heading} className="duplicate-keys-table" data={visible} columns={columns}
        getRowId={({ id }) => id} enableSorting={false} enableColumnFilters={false} enableRowSelection
        rowSelection={selection} onRowSelectionChange={setSelection} bordered stickyHeader showToolbar
        popoverAction={{
          selectedLabel: (count) => 'Выбрано: ' + count,
          closeAriaLabel: 'Снять выделение',
          onClose: () => setSelection({}),
          children: ({ selectedRows, hide }) => <Button size="sm" type="flat" color="danger" onClick={() => {
            hide();
            setAction({ kind: 'bulk-delete', keys: selectedRows.map(({ original }) => original) });
          }}>Удалить</Button>,
        }}
        emptyState={<Plug
          title={<Text as="h2" variant={TextVariant.B1} weight={TextWeight.Semibold}>
            {keys.length ? 'Ключи не найдены' : 'Здесь пока нет ключей'}
          </Text>}
          subtitle={keys.length ? 'Измените поисковый запрос' : 'Добавьте поле или связку полей для поиска дубликатов'}
          actionSlot={keys.length ? undefined :
            <Button size="sm" type="fill" color="brand" onClick={() => setCreating(true)}>Добавить ключ</Button>}
        />}
        toolbarProps={{
          className: 'duplicate-keys-toolbar',
          showSearch: false,
          showResetFilters: false,
          middleSlot: <div className="programs-toolbar duplicate-keys-toolbar-row">
            <div className="programs-search">
              <Input aria-label="Поиск ключей" placeholder="Поиск" size="xs" iconLeft={Search} clearable
                value={query} onChange={(event) => changeQuery(event.target.value)} onClear={() => changeQuery('')} />
            </div>
            <span className="programs-count" aria-live="polite">Кол-во полей: <strong>{visible.length}</strong></span>
            <ExportMenu enabled={visible.length > 0} onExport={() => setAction({ kind: 'export' })} />
            <Button size="sm" type="fill" color="brand" iconOnly={Plus} aria-label="Добавить ключ"
              onClick={() => setCreating(true)} />
          </div>,
        }}
      />
      {creating && <CreateKeyModal options={options} onClose={() => setCreating(false)} onSave={save} />}
      {action && <KeyConfirmation action={action} onClose={() => setAction(null)} onConfirm={confirm} />}
    </>
  );
}
