import {
  Button,
  IconButton,
  Label,
  ListItem,
  Plug,
  Popover,
  SearchAutocomplete,
  Table,
  Text,
  TextVariant,
  TextWeight,
  createDataTableColumnHelper,
  useDataTableController,
  useUiController,
  type ColumnDef,
} from '@games-alabuga/ui-kit-dev-redesign';
import { ChevronDown, ChevronUp, Copy, FunnelX, History, RefreshCw, Upload } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  createDemoFields,
  fieldColumns,
  fieldStageOptions,
  fieldStatusOptions,
  fieldTypeOptions,
  groupLibraryFields,
  type FieldStatus,
  type LibraryField,
} from '../demo-data/fields';
import type { AccessibleProgram, ArchivedProgram } from '../demo-data/programs';
import { downloadCsv } from './downloadCsv';
import { FieldsHistoryModal } from './FieldsHistoryModal';

function readFieldsStub() {
  const stub = new URLSearchParams(window.location.search).get('fieldsStub');
  return stub === 'error' || stub === 'empty' ? stub : null;
}

const column = createDataTableColumnHelper<LibraryField>();
const statusColor: Record<FieldStatus, 'positive' | 'danger'> = {
  Новое: 'positive',
  Удаленное: 'danger',
};

function KeyCell({ value }: { value: string }) {
  const { showAlert } = useUiController();
  if (!value) return null;

  return (
    <div className="field-key">
      <span className="field-value" title={value}>{value}</span>
      <IconButton
        size="xs"
        type="ghost"
        color="inverse"
        icon={Copy}
        aria-label="Скопировать ключ"
        onClick={async (event) => {
          event.stopPropagation();
          try {
            await navigator.clipboard.writeText(value);
            showAlert({ type: 'success', message: 'Ключ скопирован' });
          } catch {
            showAlert({ type: 'error', message: 'Не удалось скопировать ключ' });
          }
        }}
      />
    </div>
  );
}

function FieldName({ field }: { field: LibraryField }) {
  const { name, displayName, status, catalogKey } = field;
  const label = displayName ?? name;
  return (
    <div className="field-name">
      <span className="field-value" title={label}>{label}</span>
      {status && !catalogKey && (
        <Label className="field-status" size="xs" type="flat" color={statusColor[status]} rounded>
          {status}
        </Label>
      )}
    </div>
  );
}

function FieldsActions({ canExport, onExport, onHistory }: {
  canExport: boolean;
  onExport: () => void;
  onHistory: () => void;
}) {
  const [open, setOpen] = useState(false);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Popover.Trigger>
        <Button size="sm" type="flat" color="inverse" iconRight={open ? ChevronUp : ChevronDown}>Действия</Button>
      </Popover.Trigger>
      <Popover.Content align="end" aria-label="Действия с полями" matchTriggerWidth={false}>
        <Popover.Surface className="program-actions-menu">
          <ListItem
            size="xs"
            iconLeft={Upload}
            title="Выгрузить данные"
            wrapText={false}
            disabled={!canExport}
            onClick={() => {
              setOpen(false);
              onExport();
            }}
          />
          <ListItem
            size="xs"
            iconLeft={History}
            title="История полей"
            wrapText={false}
            onClick={() => {
              setOpen(false);
              onHistory();
            }}
          />
        </Popover.Surface>
      </Popover.Content>
    </Popover>
  );
}

const fieldColumnWidth = { size: 156, minSize: 128 };
const dateColumn = { ...fieldColumnWidth, minSize: 156, sortDescFirst: false, sortUndefined: 'last' } as const;

const columns = [
  column.list('status', {
    header: 'Поле',
    ...fieldColumnWidth,
    enableSorting: false,
    filter: {
      options: [...fieldStatusOptions],
      selectAll: false,
      searchable: false,
      popoverWidth: 300,
      className: 'fields-status-filter',
    },
    cell: ({ row }) => <FieldName field={row.original} />,
  }),
  column.accessor('description', {
    header: 'Описание',
    ...fieldColumnWidth,
    enableSorting: false,
    cell: ({ getValue }) => <span className="field-value" title={getValue()}>{getValue()}</span>,
  }),
  column.list('type', {
    header: 'Тип',
    ...fieldColumnWidth,
    enableSorting: false,
    filter: {
      options: fieldTypeOptions,
      selectAll: false,
      searchable: false,
      popoverWidth: 300,
      className: 'fields-type-filter',
    },
    cell: ({ getValue }) => <span className="field-value" title={getValue()}>{getValue()}</span>,
  }),
  column.list('stage', {
    header: 'Этап 1С',
    ...fieldColumnWidth,
    enableSorting: false,
    filter: {
      options: [...fieldStageOptions],
      selectAll: false,
      searchable: false,
      popoverWidth: 300,
      className: 'fields-type-filter',
    },
    cell: ({ getValue }) => <span className="field-value" title={getValue()}>{getValue()}</span>,
  }),
  column.dateRange((field) => field.createdAt || undefined, {
    id: 'createdAt',
    header: 'Добавлено',
    ...dateColumn,
    filter: {
      placeholderStart: 'Дата начала',
      placeholderEnd: 'Дата конца',
      popoverWidth: 313,
      className: 'fields-date-filter',
      dateRangeProps: { size: 'md' },
    },
    cell: ({ getValue }) => <span className="field-value" title={getValue()}>{getValue()}</span>,
  }),
  column.dateRange((field) => field.updatedAt || undefined, {
    id: 'updatedAt',
    header: 'Обновлено',
    ...dateColumn,
    filter: {
      placeholderStart: 'Дата начала',
      placeholderEnd: 'Дата конца',
      popoverWidth: 313,
      className: 'fields-date-filter',
      dateRangeProps: { size: 'md' },
    },
    cell: ({ getValue }) => <span className="field-value" title={getValue()}>{getValue()}</span>,
  }),
  column.accessor('key', {
    header: 'Ключ',
    ...fieldColumnWidth,
    enableSorting: false,
    cell: ({ getValue }) => <KeyCell value={getValue()} />,
  }),
] as ColumnDef<LibraryField>[];

function getFieldRowId({ id }: LibraryField) { return id; }

const nestedColumnWidths = {
  name: 140,
  description: 176,
  type: 84,
  stage: 110,
  createdAt: 106,
  updatedAt: 106,
  key: 224,
};

function NestedFields({ fields, name }: { fields: LibraryField[]; name: string }) {
  const hasOwnMetadata = fields.some(({ catalogKey, key }) => !catalogKey && key);
  const hasDescription = fields.some(({ description }) => description);
  const nestedColumns = fieldColumns.filter(({ key }) => {
    if (key === 'description') return hasDescription;
    return hasOwnMetadata || (key !== 'stage' && key !== 'createdAt' && key !== 'updatedAt');
  }).map(({ key, title }) => column.accessor(key, {
    id: key,
    header: title,
    size: key === 'name' && !hasOwnMetadata ? 332 : nestedColumnWidths[key],
    enableSorting: false,
    cell: ({ row, getValue }) => {
      if (key === 'name') return <FieldName field={row.original} />;
      if (key === 'key') return <KeyCell value={getValue()} />;
      return <span className={`field-value nested-field-${key}`}>{getValue()}</span>;
    },
  }));
  return (
    <Table
      aria-label={`Поля группы «${name}»`}
      className="fields-nested-table"
      data={fields}
      columns={nestedColumns as ColumnDef<LibraryField>[]}
      getRowId={getFieldRowId}
      enableColumnFilters={false}
      enableColumnResizing={false}
      bordered
      compact
      embedded
      {...(fields.some(({ children }) => children?.length) ? fieldExpansion : undefined)}
    />
  );
}

const fieldExpansion = {
  getRowCanExpandContent: ({ original }: { original: LibraryField }) => Boolean(original.children?.length),
  renderExpandedContent: ({ row: { original } }: { row: { original: LibraryField } }) => (
    <NestedFields fields={original.children ?? []} name={original.displayName ?? original.name} />
  ),
  expandedContentClassName: 'fields-expanded-content',
};

const filterDefaults = {
  status: [] as string[],
  type: [] as string[],
  stage: [] as string[],
  createdAt: { start: undefined, end: undefined } as { start?: Date; end?: Date },
  updatedAt: { start: undefined, end: undefined } as { start?: Date; end?: Date },
};

function matchesDateRange(value: string, range?: { start?: Date; end?: Date }) {
  if (!range?.start && !range?.end) return true;
  if (!value) return false;
  const day = new Date(`${value}T12:00:00`);
  if (Number.isNaN(day.getTime())) return false;
  if (range.start) {
    const start = new Date(range.start);
    start.setHours(0, 0, 0, 0);
    if (day < start) return false;
  }
  if (range.end) {
    const end = new Date(range.end);
    end.setHours(23, 59, 59, 999);
    if (day > end) return false;
  }
  return true;
}

export function ProgramFields({ program }: { program: AccessibleProgram | ArchivedProgram }) {
  const [fieldsStub, setFieldsStub] = useState(readFieldsStub);
  const fields = useMemo(() => {
    if (fieldsStub === 'error' || fieldsStub === 'empty' || !program.accessible) return [];
    return createDemoFields(program.id);
  }, [fieldsStub, program.accessible, program.id]);
  const groupedFields = useMemo(() => groupLibraryFields(fields), [fields]);
  const controller = useDataTableController({ columns, defaultValues: filterDefaults });
  const query = controller.searchValue.trim().toLocaleLowerCase('ru');
  const statusFilter = controller.filters.getValue('status');
  const typeFilter = controller.filters.getValue('type');
  const stageFilter = controller.filters.getValue('stage');
  const createdAtFilter = controller.filters.getValue('createdAt');
  const updatedAtFilter = controller.filters.getValue('updatedAt');
  const { rows, visibleFields, matchingGroups } = useMemo(() => {
    const matchingKeys = new Set<string>();
    const matchingGroups: Record<string, boolean> = {};
    function matchesFilters(field: LibraryField) {
      return (!statusFilter.length || Boolean(field.status && statusFilter.includes(field.status)))
        && (!typeFilter.length || typeFilter.includes(field.type))
        && (!stageFilter.length || stageFilter.includes(field.stage))
        && matchesDateRange(field.createdAt, createdAtFilter)
        && matchesDateRange(field.updatedAt, updatedAtFilter);
    }

    function filterRows(rows: LibraryField[], parentMatches = false): LibraryField[] {
      return rows.flatMap((field) => {
        const matchesText = parentMatches || !query || field.displayName?.toLocaleLowerCase('ru').includes(query)
          || fieldColumns.some(({ key }) => field[key].toLocaleLowerCase('ru').includes(query));
        const children = field.children && filterRows(field.children, matchesText);
        const matches = matchesText && Boolean(field.key) && matchesFilters(field);
        if (matches) matchingKeys.add(field.catalogKey ?? field.key);
        if (children?.length) matchingGroups[field.id] = true;
        return matches || children?.length ? [{ ...field, children }] : [];
      });
    }

    const rows = filterRows(groupedFields);
    return { rows, visibleFields: fields.filter(({ key }) => matchingKeys.has(key)), matchingGroups };
  }, [fields, groupedFields, query, statusFilter, typeFilter, stageFilter, createdAtFilter, updatedAtFilter]);
  const hasQueryOrFilters = Boolean(controller.searchValue || controller.filters.activeCount);
  const revealMatches = Boolean(query || controller.filters.activeCount);
  const [expansion, setExpansion] = useState<{ signature: string; expanded: true | Record<string, boolean> }>();
  const signature = revealMatches ? JSON.stringify([query, statusFilter, typeFilter, stageFilter, createdAtFilter, updatedAtFilter]) : '';
  const expanded = expansion?.signature === signature ? expansion.expanded : revealMatches ? matchingGroups : {};
  const emptyState = fieldsStub === 'error' ? (
    <Plug
      className="fields-empty"
      title={(
        <Text as="h2" variant={TextVariant.B1} weight={TextWeight.Semibold}>
          Не удалось загрузить библиотеку полей
        </Text>
      )}
      subtitle="Попробуйте загрузить список ещё раз. Если ошибка повторится, вернитесь к библиотеке позже."
      actionSlot={(
        <Button
          size="sm"
          type="flat"
          color="inverse"
          iconLeft={RefreshCw}
          onClick={() => setFieldsStub(null)}
        >
          Обновить
        </Button>
      )}
    />
  ) : fields.length === 0 ? (
    <Plug
      className="fields-empty"
      title={(
        <Text as="h2" variant={TextVariant.B1} weight={TextWeight.Semibold}>
          В библиотеке пока нет полей
        </Text>
      )}
      subtitle="Здесь появятся поля, полученные из 1С для этой программы."
    />
  ) : (
    <Plug
      className="fields-empty"
      title={(
        <Text as="h2" variant={TextVariant.B1} weight={TextWeight.Semibold}>
          По вашему запросу ничего не найдено
        </Text>
      )}
      actionSlot={hasQueryOrFilters ? (
        <Button
          size="sm"
          type="flat"
          color="inverse"
          iconLeft={FunnelX}
          onClick={controller.clearAll}
        >
          Сбросить
        </Button>
      ) : undefined}
    />
  );

  const [historyOpen, setHistoryOpen] = useState(false);

  function exportFields() {
    downloadCsv(`${program.id}-fields.csv`, [
      fieldColumns.map(({ title }) => title),
      ...visibleFields.map((field) => fieldColumns.map(({ key }) => field[key])),
    ]);
  }

  return (
    <>
      <Table
        aria-label={`Библиотека полей программы «${program.title}»`}
        className="fields-table"
        tableClassName="fields-grid"
        cellClassName="fields-cell"
        data={rows}
        columns={columns}
        getRowId={getFieldRowId}
        {...fieldExpansion}
        expanded={expanded}
        onExpandedChange={(update) => setExpansion({
          signature, expanded: typeof update === 'function' ? update(expanded) : update,
        })}
        onRowClick={(row) => { if (row.getCanExpand()) row.toggleExpanded(); }}
        rowClassName={(row) => row.getCanExpand() ? 'field-group-row' : 'field-leaf-row'}
        filters={controller.filters}
        manualFiltering
        bordered
        stickyHeader
        showToolbar
        emptyState={emptyState}
        toolbarProps={{
          className: 'fields-table-toolbar',
          showSearch: false,
          showResetFilters: false,
          middleSlot: (
            <>
              <div className="programs-toolbar">
                <div className="programs-search">
                  <SearchAutocomplete
                    aria-label="Поиск полей"
                    placeholder="Поиск"
                    value={controller.searchValue}
                    onValueChange={controller.setSearchValue}
                    clearable
                    onClear={() => controller.setSearchValue('')}
                  />
                </div>
                <span className="programs-count" aria-live="polite">
                  Кол-во полей: <strong>{fieldsStub === 'error' || !program.accessible ? 0 : visibleFields.length}</strong>
                </span>
                <Button
                  className="programs-reset"
                  size="sm"
                  type="flat"
                  color="inverse"
                  iconLeft={FunnelX}
                  disabled={!controller.searchValue && !controller.filters.activeCount}
                  onClick={controller.clearAll}
                >
                  Сбросить
                </Button>
              </div>
              <FieldsActions
                canExport={visibleFields.length > 0}
                onExport={exportFields}
                onHistory={() => setHistoryOpen(true)}
              />
            </>
          ),
        }}
      />
      <FieldsHistoryModal
        programId={program.id}
        open={historyOpen}
        onOpenChange={setHistoryOpen}
      />
    </>
  );
}
