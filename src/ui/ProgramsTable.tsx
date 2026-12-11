import {
  Button,
  Input,
  ListItem,
  Popover,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Table,
  createDataTableColumnHelper,
  useDataTableController,
  useUiController,
  type ColumnDef,
  type SortingState,
} from '@games-alabuga/ui-kit-dev-redesign';
import { Archive, ChevronDown, ChevronUp, FunnelX, Search, Upload } from 'lucide-react';
import { useMemo, useState, type MouseEventHandler } from 'react';
import { type ArchivedProgram, type Program } from '../demo-data/programs';
import { getPresetAccess, hasProgramPermission, type DemoPresetUser } from '../demo-data/lead-presets';
import { ArchivedProgramsModal } from './ArchivedProgramsModal';
import { downloadExcel } from './downloadExcel';
import { programHref } from './hrmNavigation';

const columnsForPrograms = createDataTableColumnHelper<Program>();
const ownersKey = 'hrm.program-owners.v1';

function readProgramOwners(): Record<string, string> {
  try { return JSON.parse(localStorage.getItem(ownersKey) ?? '{}') ?? {}; }
  catch { return {}; }
}

function exportPrograms(programs: Program[]) {
  downloadExcel('programs.xlsx', [
    ['Программа', 'Кол-во кандидатов', 'Кол-во HR', 'Ответственный'],
    ...programs.map(({ title, candidates, hr, owner }) => [title, candidates ?? '', hr ?? '', owner]),
  ]);
}

function ProgramActions({ onArchive, onExport, canExport }: {
  onArchive: () => void;
  onExport: () => void;
  canExport: boolean;
}) {
  const [open, setOpen] = useState(false);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Popover.Trigger>
        <Button size="sm" type="flat" color="inverse" iconRight={open ? ChevronUp : ChevronDown}>Действия</Button>
      </Popover.Trigger>
      <Popover.Content align="end" aria-label="Действия с программами" matchTriggerWidth={false}>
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
            iconLeft={Archive}
            title="Архивные программы"
            wrapText={false}
            onClick={() => {
              setOpen(false);
              onArchive();
            }}
          />
        </Popover.Surface>
      </Popover.Content>
    </Popover>
  );
}

export function ProgramsTable({ catalog, user, users, hidden, onNavigate }: {
  catalog: Program[]; user: DemoPresetUser; users: DemoPresetUser[];
  hidden: boolean; onNavigate: MouseEventHandler<HTMLAnchorElement>;
}) {
  const { showAlert } = useUiController();
  const [assignments, setAssignments] = useState(readProgramOwners);
  const [sorting, setSorting] = useState<SortingState>([]);
  const programs = catalog.map((program) => ({
    ...program, owner: typeof assignments[program.id] === 'string' ? assignments[program.id] : program.owner,
  }));
  const assignedOwners = [...new Set(programs.filter(({ archived }) => !archived).map(({ owner }) => owner))];
  const [archiveOpen, setArchiveOpen] = useState(false);
  const columns = useMemo(() => [
    columnsForPrograms.accessor('title', {
      header: 'Программа',
      enableSorting: false,
      cell: ({ row }) => {
        const program = row.original;
        return program.accessible ? (
          <a className="program-link" href={programHref(program.id)} onClick={onNavigate}>{program.title}</a>
        ) : (
          <span title="Нет доступа к программе">{program.title}</span>
        );
      },
    }),
    columnsForPrograms.accessor('candidates', { header: 'Кол-во кандидатов', sortUndefined: 'last' }),
    columnsForPrograms.accessor('hr', { header: 'Кол-во HR', sortUndefined: 'last' }),
    columnsForPrograms.list('owner', {
      header: 'Ответственный',
      filter: {
        options: assignedOwners.map((owner) => ({ label: owner, value: owner })),
        selectAll: false,
        popoverWidth: 298,
        className: 'program-owner-filter',
      },
      sortingFn: (left, right) => left.original.owner.localeCompare(right.original.owner, 'ru'),
      cell: ({ row }) => {
        const program = row.original;
        if (!program.accessible || !hasProgramPermission(user, program.id, 'assign')) return program.owner;
        const ownerOptions = [...new Set([program.owner, ...users.filter((employee) => getPresetAccess(employee, program.id).canRead)
          .map(({ name }) => name)])];

        return (
          <Select
            size="xs"
            value={program.owner}
            clearable={false}
            onValueChange={(owner) => {
              if (!owner) return;
              try {
                const next = { ...readProgramOwners(), [program.id]: owner };
                localStorage.setItem(ownersKey, JSON.stringify(next));
                setAssignments(next);
              } catch {
                showAlert({ type: 'error', message: 'Не удалось назначить ответственного' });
              }
            }}
          >
            <SelectTrigger size="xs">
              <SelectValue>{program.owner}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {ownerOptions.map((owner) => <SelectItem key={owner} value={owner}>{owner}</SelectItem>)}
            </SelectContent>
          </Select>
        );
      },
    }),
  ] as ColumnDef<Program>[], [assignedOwners.join('\n'), onNavigate, showAlert, user, users]);
  const controller = useDataTableController({ columns, defaultValues: { owner: [] as string[] } });
  const rawQuery = controller.searchValue.trim().toLocaleLowerCase('ru');
  const query = rawQuery.length > 1 ? rawQuery.slice(0, 150) : '';
  const ownerFilter = controller.filters.getValue('owner');
  const visiblePrograms = programs.filter(({ title, owner, archived }) => (
    !archived && (!ownerFilter.length || ownerFilter.includes(owner)) &&
    (!query || title.toLocaleLowerCase('ru').includes(query))
  ));
  if (sorting.length) {
    visiblePrograms.sort((left, right) => {
      for (const { id, desc } of sorting) {
        if (id !== 'owner' && id !== 'candidates' && id !== 'hr') continue;
        const a = left[id];
        const b = right[id];
        if (a === b) continue;
        if (a === undefined) return 1;
        if (b === undefined) return -1;
        const compared = typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b), 'ru');
        if (compared) return desc ? -compared : compared;
      }
      return 0;
    });
  }
  const exportablePrograms = visiblePrograms.filter(({ accessible }) => accessible);
  const archivedPrograms = programs.filter((program): program is ArchivedProgram => program.accessible && program.archived !== undefined);

  return (
    <>
      <Table
        aria-label="Программы"
        hidden={hidden}
        className="programs-table"
        cellClassName="programs-cell"
        rowClassName={({ original }) => original.accessible ? '' : 'program-restricted-row'}
        data={visiblePrograms}
        columns={columns}
        sorting={sorting}
        onSortingChange={setSorting}
        manualSorting
        getRowId={(program) => program.id}
        filters={controller.filters}
        manualFiltering
        bordered
        stickyHeader
        showToolbar
        emptyState="Программы не найдены"
        toolbarProps={{
          showSearch: false,
          showResetFilters: false,
          middleSlot: (
            <>
              <div className="programs-toolbar">
                <div className="programs-search">
                  <Input
                    aria-label="Поиск программ"
                    placeholder="Поиск"
                    size="xs"
                    iconLeft={Search}
                    value={controller.searchValue}
                    maxLength={150}
                    onChange={(event) => controller.setSearchValue(event.target.value)}
                    clearable
                    onClear={() => controller.setSearchValue('')}
                  />
                </div>
                <span className="programs-count" aria-live="polite">
                  Кол-во программ: <strong>{visiblePrograms.length}</strong>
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
              <ProgramActions
                canExport={exportablePrograms.length > 0}
                onExport={() => exportPrograms(exportablePrograms)}
                onArchive={() => setArchiveOpen(true)}
              />
            </>
          ),
        }}
      />
      <ArchivedProgramsModal
        programs={archivedPrograms}
        open={archiveOpen && !hidden}
        onOpenChange={setArchiveOpen}
        onNavigate={(event) => {
          onNavigate(event);
          if (event.defaultPrevented) setArchiveOpen(false);
        }}
      />
    </>
  );
}
