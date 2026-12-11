import {
  Button,
  Input,
  ListItem,
  ListItemVariant,
  Modal,
  Plug,
  Popover,
  Table,
  Text,
  TextVariant,
  TextWeight,
  createDataTableColumnHelper,
  useDataTableController,
  useUiController,
  type ColumnDef,
} from '@games-alabuga/ui-kit-dev-redesign';
import { ChevronDown, ChevronUp, Ellipsis, Eye, FunnelX, Plus, Search, Trash2, Upload } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { CandidateCreateCatalogItem, CandidateCreateField } from '../demo-data/candidate-create-fields';
import { candidateCreateCatalog, readCandidateCreateFields, writeCandidateCreateFields } from '../storage/candidate-create-fields';
import { AddCandidateFieldsModal } from './AddCandidateFieldsModal';
import {
  DeleteCandidateFieldModal,
  type DeleteCandidateFieldTarget,
} from './DeleteCandidateFieldModal';
import { FormViewSettingsModal } from './FormViewSettingsModal';

const column = createDataTableColumnHelper<CandidateCreateField>();
export type CandidateFormLeaveGuard = (leave: () => void) => void;

const dataColumns = [
  column.list((row) => (row.required ? 'yes' : 'no'), {
    id: 'required',
    header: 'Обязательность',
    size: 169,
    enableSorting: false,
    filter: {
      options: [
        { value: 'yes', label: 'Да' },
        { value: 'no', label: 'Нет' },
      ],
    },
    cell: ({ getValue }) => (
      getValue() === 'yes'
        ? <span className="settings-blacklist-yes">Да</span>
        : 'Нет'
    ),
  }),
  column.accessor('name', {
    header: 'Поле',
    size: 827,
    minSize: 280,
    enableSorting: false,
    enableColumnFilter: false,
    cell: ({ getValue }) => <span className="lead-value" title={getValue()}>{getValue()}</span>,
  }),
] as ColumnDef<CandidateCreateField>[];

const filterDefaults = {
  required: [] as string[],
};

function CandidateActionsMenu({
  canExport,
  onPreview,
  onExport,
}: {
  canExport: boolean;
  onPreview: () => void;
  onExport: () => void;
}) {
  const [open, setOpen] = useState(false);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Popover.Trigger>
        <Button
          className="settings-exclusions-actions"
          size="sm"
          type="flat"
          color="inverse"
          iconRight={open ? ChevronUp : ChevronDown}
        >
          Действия
        </Button>
      </Popover.Trigger>
      <Popover.Content align="end" aria-label="Действия с полями создания кандидата" matchTriggerWidth={false}>
        <Popover.Surface className="settings-candidate-actions-menu">
          <ListItem
            size="xs"
            iconLeft={Eye}
            title="Предпросмотр"
            wrapText={false}
            onClick={() => {
              setOpen(false);
              onPreview();
            }}
          />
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
        </Popover.Surface>
      </Popover.Content>
    </Popover>
  );
}

function CandidateFieldRowMenu({
  onDelete,
}: {
  onDelete: () => void;
}) {
  const [open, setOpen] = useState(false);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Popover.Trigger>
        <Button
          className="settings-reason-row-trigger"
          size="xs"
          type="ghost"
          color="inverse"
          iconOnly={Ellipsis}
          aria-label="Действия со строкой"
        />
      </Popover.Trigger>
      <Popover.Content align="end" aria-label="Действия со строкой" matchTriggerWidth={false}>
        <Popover.Surface className="settings-candidate-row-menu">
          <ListItem
            size="sm"
            variant={ListItemVariant.Danger}
            iconLeft={Trash2}
            title="Удалить"
            wrapText={false}
            onClick={() => {
              setOpen(false);
              onDelete();
            }}
          />
        </Popover.Surface>
      </Popover.Content>
    </Popover>
  );
}

export function SettingsCandidateCreate({ programId, onGuardChange }: {
  programId: string; onGuardChange: (guard: CandidateFormLeaveGuard | null) => void;
}) {
  const { showAlert } = useUiController();
  const [saved, setSaved] = useState(() => readCandidateCreateFields(programId));
  const [fields, setFields] = useState(saved);
  const [leaveTarget, setLeaveTarget] = useState<(() => void) | null>(null);
  const [selection, setSelection] = useState<Record<string, boolean>>({});
  const [addOpen, setAddOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<DeleteCandidateFieldTarget | null>(null);
  const ignoreOpenRef = useRef(false);
  const controller = useDataTableController({ columns: dataColumns, defaultValues: filterDefaults });
  const query = controller.searchValue.trim().toLocaleLowerCase('ru');
  const dirty = JSON.stringify(fields) !== JSON.stringify(saved);
  const mandatoryCount = fields.filter(({ required }) => required).length;
  const catalog = candidateCreateCatalog(programId);

  useEffect(() => {
    if (!dirty) return;
    onGuardChange((leave) => setLeaveTarget(() => leave));
    function beforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
    }
    window.addEventListener('beforeunload', beforeUnload);
    return () => {
      onGuardChange(null);
      window.removeEventListener('beforeunload', beforeUnload);
    };
  }, [dirty, onGuardChange]);

  const visibleFields = useMemo(() => fields.filter((field) => {
    if (query && !field.name.toLocaleLowerCase('ru').includes(query)) return false;
    const requiredFilter = controller.filters.getValue('required');
    if (Array.isArray(requiredFilter) && requiredFilter.length) {
      const key = field.required ? 'yes' : 'no';
      if (!requiredFilter.includes(key)) return false;
    }
    return true;
  }), [controller.filters, fields, query]);

  const selectedIds = visibleFields.filter(({ id }) => selection[id]).map(({ id }) => id);

  function openCreate() {
    if (ignoreOpenRef.current) return;
    setAddOpen(true);
  }

  function handleAddOpenChange(open: boolean) {
    if (open && ignoreOpenRef.current) return;
    setAddOpen(open);
  }

  function saveFields() {
    try {
      if (!writeCandidateCreateFields(programId, fields)) {
        showAlert({ type: 'error', message: 'Добавьте хотя бы одно поле и сделайте одно из полей обязательным' });
        return false;
      }
    } catch {
      showAlert({ type: 'error', message: 'Не удалось сохранить настройки формы. Попробуйте ещё раз' });
      return false;
    }
    const next = readCandidateCreateFields(programId);
    setSaved(next);
    setFields(next);
    showAlert({ type: 'success', message: 'Настройки формы сохранены' });
    return true;
  }

  function addFields(items: CandidateCreateCatalogItem[]) {
    setFields((current) => [
      ...current,
      ...items.filter((item) => !current.some(({ id }) => id === item.id))
        .map((item) => ({ ...item, required: false })),
    ]);
    ignoreOpenRef.current = true;
    setAddOpen(false);
    showAlert({ type: 'success', message: 'Поля добавлены' });
    window.setTimeout(() => {
      ignoreOpenRef.current = false;
    }, 300);
  }

  function setFieldRequired(id: string, required: boolean) {
    setFields((current) => current.map((field) => (
      field.id === id ? { ...field, required } : field
    )));
  }

  function openSingleDelete(id: string) {
    setDeleteTarget({ ids: [id], count: 1 });
  }

  function openBulkDelete(hidePopover?: () => void) {
    if (!selectedIds.length) {
      showAlert({ type: 'error', message: 'Не удалось удалить поля' });
      return;
    }
    hidePopover?.();
    setDeleteTarget({ ids: selectedIds, count: selectedIds.length });
  }

  function confirmDelete(target: DeleteCandidateFieldTarget) {
    const ids = new Set(target.ids);
    setFields((current) => current.filter((field) => !ids.has(field.id)));
    setSelection((current) => {
      const next = { ...current };
      target.ids.forEach((id) => {
        delete next[id];
      });
      return next;
    });
    setDeleteTarget(null);
    showAlert({
      type: 'success',
      message: target.count > 1 ? 'Поля удалены' : 'Поле удалено',
    });
  }

  function openPreview() {
    setPreviewOpen(true);
  }

  function saveFormView(next: CandidateCreateField[]) {
    if (!next.length) {
      showAlert({ type: 'error', message: 'Не удалось сохранить представление' });
      return;
    }
    const positions = new Map(next.map(({ id }, index) => [id, index]));
    setFields((current) => [...current].sort((left, right) => (
      (positions.get(left.id) ?? next.length) - (positions.get(right.id) ?? next.length)
    )));
    setPreviewOpen(false);
    showAlert({ type: 'success', message: 'Представление сохранено' });
  }

  const tableColumns = [
    ...dataColumns.map((definition) => definition.id === 'required' ? {
      ...definition,
      cell: ({ row }: { row: { original: CandidateCreateField } }) => {
        const { id, name, required } = row.original;
        return <select className="cards-input" aria-label={`Обязательность поля «${name}»`}
          value={required ? 'yes' : 'no'} onChange={(event) => setFieldRequired(id, event.target.value === 'yes')}>
          <option value="yes">Обязательное</option>
          <option value="no" disabled={required && mandatoryCount === 1}>Необязательное</option>
        </select>;
      },
    } : definition),
    {
      ...column.display({
        id: '__row-actions',
        size: 56,
        minSize: 56,
        maxSize: 56,
        enableSorting: false,
        enableResizing: false,
        header: () => null,
        cell: ({ row }) => (
          <CandidateFieldRowMenu onDelete={() => openSingleDelete(row.original.id)} />
        ),
      }),
      sticky: 'right' as const,
    },
  ] as ColumnDef<CandidateCreateField>[];

  const emptyState = (
    <Plug
      className="settings-exclusions-empty"
      title={(
        <Text as="h2" variant={TextVariant.B1} weight={TextWeight.Semibold}>
          Элементов пока нет
        </Text>
      )}
      subtitle="Нажмите на кнопку ниже, чтобы добавить первый"
      actionSlot={(
        <Button size="sm" type="fill" color="brand" iconLeft={Plus} onClick={openCreate}>
          Добавить
        </Button>
      )}
    />
  );

  return (
    <>
      <Table
        aria-label="Поля создания кандидата"
        className="settings-exclusions-table settings-candidate-table"
        cellClassName="settings-exclusions-cell"
        data={visibleFields}
        columns={tableColumns}
        getRowId={({ id }) => id}
        filters={controller.filters}
        manualFiltering
        enableRowSelection
        rowSelection={selection}
        onRowSelectionChange={setSelection}
        bordered
        stickyHeader
        showToolbar
        emptyState={emptyState}
        popoverAction={{
          selectedLabel: (count) => `Выбрано: ${count}`,
          closeAriaLabel: 'Снять выделение',
          onClose: () => setSelection({}),
          children: ({ hide }) => (
            <Button
              size="sm"
              type="flat"
              color="danger"
              iconLeft={Trash2}
              onClick={() => openBulkDelete(hide)}
            >
              Удалить
            </Button>
          ),
        }}
        toolbarProps={{
          className: 'settings-exclusions-toolbar',
          showSearch: false,
          showResetFilters: false,
          middleSlot: (
            <div className="programs-toolbar settings-exclusions-toolbar-row">
              <div className="programs-search settings-exclusions-search">
                <Input
                  aria-label="Поиск полей"
                  placeholder="Поиск"
                  size="xs"
                  iconLeft={Search}
                  value={controller.searchValue}
                  onChange={(event) => controller.setSearchValue(event.target.value)}
                  clearable
                  onClear={() => controller.setSearchValue('')}
                />
              </div>
              <span className="programs-count" aria-live="polite">
                Кол-во полей: <strong>{visibleFields.length}</strong>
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
              <CandidateActionsMenu
                canExport={visibleFields.length > 0}
                onPreview={openPreview}
                onExport={() => showAlert({ type: 'info', message: 'Выгрузка будет доступна позже' })}
              />
              <Button size="sm" type="fill" color="brand" disabled={!dirty} onClick={saveFields}>Сохранить</Button>
              <Button
                className="settings-exclusions-create"
                size="sm"
                type="fill"
                color="brand"
                iconOnly={Plus}
                aria-label="Добавить поле"
                onClick={openCreate}
              />
            </div>
          ),
        }}
      />
      {addOpen && (
        <AddCandidateFieldsModal
          open={addOpen}
          catalog={catalog}
          existingIds={fields.map((field) => field.id)}
          onOpenChange={handleAddOpenChange}
          onAdd={addFields}
        />
      )}
      {previewOpen && (
        <FormViewSettingsModal
          open={previewOpen}
          fields={fields}
          onOpenChange={setPreviewOpen}
          onSave={saveFormView}
        />
      )}
      <DeleteCandidateFieldModal
        target={deleteTarget}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        onConfirm={confirmDelete}
      />
      {leaveTarget && <Modal open size="sm" title="Сохранить изменения перед выходом?"
        subtitle="Если выйти без сохранения, изменения будут потеряны"
        onOpenChange={(open) => { if (!open) setLeaveTarget(null); }}
        bottomSlot={<div className="cards-review-actions">
          <Button size="sm" type="flat" color="inverse" onClick={() => {
            setFields(saved);
            setLeaveTarget(null);
            onGuardChange(null);
            leaveTarget();
          }}>Выйти без сохранения</Button>
          <Button size="sm" type="fill" color="brand" onClick={() => {
            if (!saveFields()) return;
            setLeaveTarget(null);
            onGuardChange(null);
            leaveTarget();
          }}>Сохранить и выйти</Button>
        </div>} />}
    </>
  );
}
