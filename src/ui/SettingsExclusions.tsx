import {
  Button,
  Input,
  Label,
  ListItem,
  ListItemVariant,
  Plug,
  Popover,
  Separator,
  Table,
  Text,
  TextColor,
  TextShade,
  TextVariant,
  TextWeight,
  createDataTableColumnHelper,
  useDataTableController,
  useUiController,
  type ColumnDef,
} from '@games-alabuga/ui-kit-dev-redesign';
import { ChevronDown, ChevronUp, EllipsisVertical, FunnelX, Pencil, Plus, Search, Trash2, Upload } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  ProgramExclusionCatalogItem,
  SettingsExclusionProgram,
  SettingsExclusionReason,
} from '../demo-data/settings-exclusion-reasons';
import { OTHER_EXCLUSION_REASON } from '../demo-data/exclusion-reasons';
import { exclusionCatalogKey, exclusionSettingsRows, readExclusionCatalog, writeExclusionCatalog } from '../storage/exclusion-catalog';
import { AddProgramExclusionsModal } from './AddProgramExclusionsModal';
import { DeleteExclusionReasonModal, type DeleteExclusionTarget } from './DeleteExclusionReasonModal';
import { ExclusionReasonModal, type ExclusionReasonDraft } from './ExclusionReasonModal';
import { SettingsCandidateCreate, type CandidateFormLeaveGuard } from './SettingsCandidateCreate';
import { SettingsLayout, type SettingsSection } from './SettingsLayout';
import { downloadExcel } from './downloadExcel';

const column = createDataTableColumnHelper<SettingsExclusionReason>();
const PROGRAM_VISIBLE = 2;

function ProgramsMoreMenu({
  count,
  programs,
}: {
  count: number;
  programs: SettingsExclusionProgram[];
}) {
  const [open, setOpen] = useState(false);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Popover.Trigger>
        <Button
          className="settings-programs-more"
          size="xs"
          type="flat"
          color="inverse"
          aria-label={`Ещё ${count} программ`}
        >
          {`+ ${count}`}
        </Button>
      </Popover.Trigger>
      <Popover.Content align="start" aria-label="Программы" matchTriggerWidth={false}>
        <Popover.Surface className="settings-programs-more-menu">
          {programs.map((program) => (
            <ListItem
              key={program.name}
              size="sm"
              wrapText={false}
              className="settings-programs-more-item"
            >
              <span className="settings-programs-more-copy">
                <Text as="span" variant={TextVariant.B2} weight={TextWeight.Medium}>
                  {program.name}
                </Text>
                <Text
                  as="span"
                  variant={TextVariant.B3}
                  color={TextColor.Basic}
                  shade={TextShade.Complementary}
                >
                  {`Исключено: ${program.excludedCount}`}
                </Text>
              </span>
            </ListItem>
          ))}
        </Popover.Surface>
      </Popover.Content>
    </Popover>
  );
}

function ProgramsCell({ programs }: { programs: SettingsExclusionProgram[] }) {
  if (!programs.length) return '—';
  const visible = programs.slice(0, PROGRAM_VISIBLE);
  const rest = programs.slice(PROGRAM_VISIBLE);

  return (
    <div className="settings-programs-cell">
      {visible.map((program) => (
        <Label key={program.name} size="xs" type="flat" color="inverse" rounded>
          {program.name}
        </Label>
      ))}
      {rest.length > 0 && (
        <ProgramsMoreMenu count={rest.length} programs={programs} />
      )}
    </div>
  );
}


const blacklistColumn = column.list((row) => (row.blacklist ? 'yes' : 'no'), {
  id: 'blacklist',
  header: 'ЧС',
  size: 100,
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
});

const excludedCountColumn = column.accessor('excludedCount', {
  header: 'Исключено',
  size: 160,
  enableColumnFilter: false,
  cell: ({ getValue }) => getValue(),
});

const platformColumns = [
  blacklistColumn,
  column.columnFilter('name', {
    header: 'Название',
    size: 383,
    minSize: 200,
    enableSorting: false,
    cell: ({ getValue }) => <span className="lead-value" title={getValue()}>{getValue()}</span>,
  }),
  column.columnFilter((row) => row.programs.map((program) => program.name).join(' '), {
    id: 'programs',
    header: 'В программах',
    size: 353,
    minSize: 180,
    enableSorting: false,
    cell: ({ row }) => <ProgramsCell programs={row.original.programs} />,
  }),
  excludedCountColumn,
] as ColumnDef<SettingsExclusionReason>[];

const programColumns = [
  blacklistColumn,
  column.columnFilter('name', {
    header: 'Название',
    size: 736,
    minSize: 280,
    enableSorting: false,
    cell: ({ getValue }) => <span className="lead-value" title={getValue()}>{getValue()}</span>,
  }),
  excludedCountColumn,
] as ColumnDef<SettingsExclusionReason>[];

const platformFilterDefaults = {
  blacklist: [] as string[],
  name: '',
  programs: '',
};

const programFilterDefaults = {
  blacklist: [] as string[],
  name: '',
  programs: '',
};

function SettingsActionsMenu({ canExport, onExport }: { canExport: boolean; onExport: () => void }) {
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
      <Popover.Content align="end" aria-label="Действия с причинами исключений" matchTriggerWidth={false}>
        <Popover.Surface className="settings-exclusions-actions-menu">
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

function SettingsReasonRowMenu({
  onEdit,
  onDelete,
}: {
  onEdit: () => void;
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
          iconOnly={EllipsisVertical}
          aria-label="Действия со строкой"
        />
      </Popover.Trigger>
      <Popover.Content align="end" aria-label="Действия со строкой" matchTriggerWidth={false}>
        <Popover.Surface className="settings-reason-row-menu">
          <ListItem
            size="sm"
            iconLeft={Pencil}
            title="Редактировать"
            wrapText={false}
            onClick={() => {
              setOpen(false);
              onEdit();
            }}
          />
          <Separator className="settings-reason-row-separator" />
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

export function SettingsExclusions({ programId, onGuardChange }: {
  programId?: string; onGuardChange: (guard: CandidateFormLeaveGuard | null) => void;
}) {
  const isProgram = programId !== undefined;
  const columns = isProgram ? programColumns : platformColumns;
  const filterDefaults = isProgram ? programFilterDefaults : platformFilterDefaults;
  const { showAlert } = useUiController();
  const [section, setSection] = useState<SettingsSection>(() => (
    isProgram && new URLSearchParams(window.location.search).get('settings') !== 'exclusions'
      ? 'candidate'
      : 'exclusions'
  ));
  const [catalog, setCatalog] = useState(readExclusionCatalog);
  const reasons = useMemo(() => exclusionSettingsRows(catalog, programId), [catalog, programId]);
  useEffect(() => {
    function refresh(event: StorageEvent) {
      if (!event.key || event.key === exclusionCatalogKey || event.key.startsWith('hrm.lead-changes.')) setCatalog(readExclusionCatalog());
    }
    window.addEventListener('storage', refresh);
    return () => window.removeEventListener('storage', refresh);
  }, []);
  const leaveGuard = useRef<CandidateFormLeaveGuard | null>(null);
  const registerGuard = useCallback((guard: CandidateFormLeaveGuard | null) => {
    leaveGuard.current = guard;
    onGuardChange(guard);
  }, [onGuardChange]);
  const [selection, setSelection] = useState<Record<string, boolean>>({});
  const [modalOpen, setModalOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [editingReason, setEditingReason] = useState<SettingsExclusionReason | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeleteExclusionTarget | null>(null);
  const controller = useDataTableController({ columns, defaultValues: filterDefaults });
  const query = controller.searchValue.trim().toLocaleLowerCase('ru');
  const showCandidate = isProgram && section === 'candidate';

  const visibleReasons = useMemo(() => reasons.filter((reason) => {
    const programsText = reason.programs.map((program) => program.name).join(' ');
    const searchable = isProgram ? reason.name : `${reason.name} ${programsText}`;
    if (query && !searchable.toLocaleLowerCase('ru').includes(query)) return false;
    const blacklistFilter = controller.filters.getValue('blacklist');
    if (Array.isArray(blacklistFilter) && blacklistFilter.length) {
      const key = reason.blacklist ? 'yes' : 'no';
      if (!blacklistFilter.includes(key)) return false;
    }
    const nameFilter = controller.filters.getValue('name');
    if (typeof nameFilter === 'string' && nameFilter && !reason.name.toLocaleLowerCase('ru').includes(nameFilter.trim().toLocaleLowerCase('ru'))) {
      return false;
    }
    if (!isProgram) {
      const programsFilter = controller.filters.getValue('programs');
      if (typeof programsFilter === 'string' && programsFilter && !programsText.toLocaleLowerCase('ru').includes(programsFilter.trim().toLocaleLowerCase('ru'))) {
        return false;
      }
    }
    return true;
  }), [controller.filters, isProgram, query, reasons]);

  const selectedIds = visibleReasons.filter(({ id }) => id !== OTHER_EXCLUSION_REASON && selection[id]).map(({ id }) => id);

  function changeCatalog(update: Parameters<typeof writeExclusionCatalog>[0], message: string) {
    try {
      setCatalog(writeExclusionCatalog(update));
      showAlert({ type: 'success', message });
      return true;
    } catch (error) {
      showAlert({ type: 'error', message: error instanceof RangeError ? error.message : 'Не удалось сохранить причины исключения' });
      return false;
    }
  }

  function openCreateModal() {
    if (isProgram) {
      setAddOpen(true);
      return;
    }
    setEditingReason(null);
    setModalOpen(true);
  }

  function addCatalogReasons(items: ProgramExclusionCatalogItem[]) {
    if (!programId) return;
    const ids = new Set(items.map(({ id }) => id));
    changeCatalog((current) => ({ ...current, reasons: current.reasons.map((reason) => (
      ids.has(reason.id) ? { ...reason, programIds: [...new Set([...reason.programIds, programId])] } : reason
    )) }), items.length > 1 ? 'Исключения добавлены' : 'Исключение добавлено');
  }

  function openEditModal(reason: SettingsExclusionReason) {
    setEditingReason(reason);
    setModalOpen(true);
  }

  function handleModalOpenChange(open: boolean) {
    setModalOpen(open);
    if (!open) setEditingReason(null);
  }

  function submitReason(draft: ExclusionReasonDraft) {
    return changeCatalog((current) => {
      if (current.reasons.some(({ id, name }) => id !== editingReason?.id
        && name.toLocaleLowerCase('ru') === draft.name.toLocaleLowerCase('ru'))) {
        throw new RangeError('Причина с таким названием уже есть');
      }
      const reasons = editingReason ? current.reasons.map((reason) => reason.id === editingReason.id
        ? { ...reason, ...draft } : reason) : [...current.reasons, { id: crypto.randomUUID(), ...draft, programIds: [] }];
      return { ...current, reasons };
    }, editingReason ? 'Причина исключения сохранена' : 'Причина исключения создана');
  }

  function openDeleteModal(reason: SettingsExclusionReason) {
    setDeleteTarget({ mode: 'single', reason });
  }

  function openBulkDeleteModal(hidePopover?: () => void) {
    if (!selectedIds.length) return;
    hidePopover?.();
    setDeleteTarget({ mode: 'bulk', count: selectedIds.length, ids: selectedIds });
  }

  function handleDeleteOpenChange(open: boolean) {
    if (!open) setDeleteTarget(null);
  }

  function confirmDelete(target: DeleteExclusionTarget) {
    const ids = new Set(target.mode === 'single' ? [target.reason.id] : target.ids);
    ids.delete(OTHER_EXCLUSION_REASON);
    if (!ids.size) return;
    if (changeCatalog((current) => {
      if (programId) return { ...current, reasons: current.reasons.map((reason) => ids.has(reason.id)
        ? { ...reason, programIds: reason.programIds.filter((id) => id !== programId) } : reason) };
      return {
        retired: { ...current.retired, ...Object.fromEntries(current.reasons.flatMap(({ id, name }) => ids.has(id) ? [[id, name]] : [])) },
        reasons: current.reasons.filter(({ id }) => !ids.has(id)),
      };
    }, ids.size > 1 ? 'Причины исключения удалены' : 'Причина исключения удалена')) setSelection({});
  }

  const tableColumns = [
    ...columns,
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
          row.original.id === OTHER_EXCLUSION_REASON ? null : isProgram ? (
            <Button
              className="settings-reason-row-trigger"
              size="xs"
              type="ghost"
              color="danger"
              iconOnly={Trash2}
              aria-label={`Удалить «${row.original.name}»`}
              onClick={() => openDeleteModal(row.original)}
            />
          ) : (
            <SettingsReasonRowMenu
              onEdit={() => openEditModal(row.original)}
              onDelete={() => openDeleteModal(row.original)}
            />
          )
        ),
      }),
      sticky: 'right' as const,
    },
  ] as ColumnDef<SettingsExclusionReason>[];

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
        <Button size="sm" type="fill" color="brand" iconLeft={Plus} onClick={openCreateModal}>
          Создать
        </Button>
      )}
    />
  );

  return (
    <SettingsLayout
      section={isProgram ? section : 'exclusions'}
      showCandidateNav={isProgram}
      onSectionChange={(target) => {
        if (target === section) return;
        if (leaveGuard.current) leaveGuard.current(() => setSection(target));
        else setSection(target);
      }}
    >
      {showCandidate && programId ? (
        <SettingsCandidateCreate programId={programId} onGuardChange={registerGuard} />
      ) : (
        <>
          <Table
            aria-label="Причины исключений"
            className="settings-exclusions-table"
            cellClassName="settings-exclusions-cell"
            data={visibleReasons}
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
                  onClick={() => openBulkDeleteModal(hide)}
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
                      aria-label="Поиск причин исключений"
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
                    Строк: <strong>{visibleReasons.length}</strong>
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
                  <SettingsActionsMenu
                    canExport={visibleReasons.length > 0}
                    onExport={() => downloadExcel('exclusions.xlsx', [
                      ['Причина исключения', 'Добавить в ЧС', 'Кол-во исключённых'],
                      ...visibleReasons.map(({ name, blacklist, excludedCount }) => [name, blacklist ? 'Да' : 'Нет', excludedCount]),
                    ])}
                  />
                  <Button
                    className="settings-exclusions-create"
                    size="sm"
                    type="fill"
                    color="brand"
                    iconOnly={Plus}
                    aria-label={isProgram ? 'Добавить исключение' : 'Создать причину исключения'}
                    onClick={openCreateModal}
                  />
                </div>
              ),
            }}
          />
          {!isProgram && (
            <ExclusionReasonModal
              open={modalOpen}
              reason={editingReason}
              onOpenChange={handleModalOpenChange}
              onSubmit={submitReason}
            />
          )}
          {isProgram && (
            <AddProgramExclusionsModal
              open={addOpen}
              catalog={catalog.reasons}
              existingIds={reasons.map((reason) => reason.id)}
              onOpenChange={setAddOpen}
              onAdd={addCatalogReasons}
            />
          )}
          <DeleteExclusionReasonModal
            target={deleteTarget}
            onOpenChange={handleDeleteOpenChange}
            onConfirm={confirmDelete}
          />
        </>
      )}
    </SettingsLayout>
  );
}
