import {
  Button,
  CheckBox,
  Counter,
  IconButton,
  Label,
  ListItem,
  ListItemVariant,
  Modal,
  ModalType,
  Popover,
  Plug,
  SearchAutocomplete,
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
  type ButtonDropItem,
  type ColumnDef,
  type SortingState,
} from '@games-alabuga/ui-kit-dev-redesign';
import { ArrowLeft, ChevronDown, EllipsisVertical, Eye, EyeOff, FunnelX, Pencil, Plus, Settings, SlidersHorizontal, Trash, Upload, UserRoundPlus, UserRoundX, X } from 'lucide-react';
import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { CandidateCreateField } from '../demo-data/candidate-create-fields';
import type { CardValues } from '../scenario/card-template';
import { programCardLibrary, resolveCardField } from '../demo-data/card-sections';
import { OTHER_EXCLUSION_REASON } from '../demo-data/exclusion-reasons';
import type { SchemaField } from '../demo-data/fields';
import { getLeadFieldValue, getLeadPresetColumns, getLeadPresetColumnValue, getLeadPresetFields, leadCardFieldId, type LeadPresetColumn } from '../demo-data/lead-preset-fields';
import {
  canApplyPreset, canEditPreset, getPresetAccess, hasProgramPermission, presetFilterAppliesToRole, presetFilterNameError, presetNameError,
  leadsDemoLeaderPresetId,
  type DemoPresetUser, type DemoProgramPermission, type LeadPreset, type LeadPresetDraft, type LeadPresetFilter, type PresetDisplay,
} from '../demo-data/lead-presets';
import { createCandidateLead, createDemoLeads, leadFields, type Lead, type LeadField } from '../demo-data/leads';
import { leadsDemoProgramId, type AccessibleProgram, type ArchivedProgram } from '../demo-data/programs';
import { isSavedValue, optionMatches, parsePresetDate, parsePresetNumber, selectPresetCandidates, validatePresetCondition } from '../scenario/lead-preset-selection';
import { readCandidateCreateFields } from '../storage/candidate-create-fields';
import {
  candidateAction, readProgramCandidateValues, removeCandidateCard, updateCandidateCard, watchCandidateCards, type CandidateAction,
} from '../storage/candidate-card-values';
import { cardSectionsStorageKey, readCardSections, readCardTemplate } from '../storage/card-sections';
import { readCreatedCandidates, writeCreatedCandidates } from '../storage/created-candidates';
import { exclusionCatalogKey, programExclusionReasons, readExclusionCatalog, resolveLeadExclusion } from '../storage/exclusion-catalog';
import { applyLeadChange, readLeadChanges, writeLeadChanges } from '../storage/lead-changes';
import {
  leadPresetsStorageKey, presetDisplayFor, readPresetSnapshot, replacePresetFilter, updatePresetSnapshot,
} from '../storage/lead-presets';
import { readDemoPresetUsers } from '../storage/demo-preset-access';
import { CardDisplay } from './CardDisplay';
import { CreateCandidateModal } from './CreateCandidateModal';
import { ExcludeLeadModal, type ExcludeLeadPayload } from './ExcludeLeadModal';
import { LeadPresetConditionMenu } from './LeadPresetConditionMenu';
import { createPresetFilter } from './LeadPresetFilterFields';
import { LeadPresetFilterModal } from './LeadPresetFilterModal';
import { LeadPresetModal } from './LeadPresetModal';
import { LeadPresetOrderList } from './LeadPresetOrderList';
import { presetPageSize } from '../scenario/lead-preset-pagination';
import { AssignLeadOwnerModal, LeadBulkActions, LeadRowActions } from './LeadSelectionActions';
import { downloadExcel } from './downloadExcel';
import { candidateProfileHref, programHref } from './hrmNavigation';

const column = createDataTableColumnHelper<Lead>();
const columns = [
  column.list('type', {
    id: 'type',
    header: 'Тип',
    size: 155,
    enableSorting: false,
    filter: { options: ['Созданный', 'Зарегистрированный', 'ЧС'].map((value) => ({ value, label: value })) },
    cell: ({ getValue }) => <Label className="lead-kind" size="xs" color="inverse" type="flat" rounded>{getValue()}</Label>,
  }),
  ...leadFields.filter(({ key }) => key !== 'type').map(({ key, title }) => column.columnFilter(key, {
    id: key,
    header: title,
    size: key === 'owner' ? 190 : 154,
    minSize: 136,
    cell: ({ getValue }) => <span className="lead-value" title={getValue()}>{getValue()}</span>,
  })),
] as ColumnDef<Lead>[];
const columnById = new Map(columns.map((definition) => [definition.id, definition]));
const collator = new Intl.Collator('ru', { numeric: true, sensitivity: 'base' });
const dateFormat = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'short', timeZone: 'UTC' });
const dateTimeFormat = new Intl.DateTimeFormat('ru-RU', {
  dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Moscow',
});
const selectionDefault = { ids: [], auto: false };
const invalidCreateForm = 'Не удалось создать кандидата. Настройте поля в разделе «Конструктор» → «Создание кандидата».';
type LeadSelection = { ids: string[]; auto: boolean };
type SavedFilterTarget = { presetId: string; filter: LeadPresetFilter };
type FilterEditorTarget = SavedFilterTarget & { creating?: boolean };

class DuplicatePresetName extends Error {}


const filterDefaults: Record<LeadField, string | string[]> = {
  type: [], name: '', phone: '', email: '', city: '', stage: '', owner: '',
};

function displayCardValue(field: SchemaField, value: unknown): string {
  if (!isSavedValue(value)) return '';
  if (Array.isArray(value)) {
    if (field.type === 'list') return value.flatMap((record) => {
      if (!record || typeof record !== 'object') return [];
      return [(field.itemFields ?? []).filter(({ id }) => isSavedValue(record[id]))
        .map((item) => displayCardValue(item, record[item.id])).join(', ')];
    }).filter(Boolean).join(' · ');
    return value.map((item) => displayCardValue(field, item)).join(', ');
  }
  const option = field.options?.find((option) => optionMatches(option.value, value));
  if (option) return option.label;
  if (typeof value === 'boolean') return value ? 'Да' : 'Нет';
  if (field.type === 'date' || field.type === 'datetime') {
    const withTime = field.type === 'datetime';
    const timestamp = parsePresetDate(value, withTime);
    return Number.isFinite(timestamp) ? (withTime ? dateTimeFormat : dateFormat).format(timestamp) : '';
  }
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  if (typeof value === 'object' && value !== null) {
    if (field.type === 'address') {
      const address = value as { label?: unknown; displayText?: unknown; value?: unknown };
      const label = address.label ?? address.displayText ?? address.value;
      if (typeof label === 'string') return label;
    }
    if ('name' in value && typeof value.name === 'string') return value.name;
  }
  return '';
}

function LeadPresetSettings({ onCreate, onOrder, hasPresets }: {
  onCreate: () => void; onOrder: () => void; hasPresets: boolean;
}) {
  const [open, setOpen] = useState(false);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Popover.Trigger>
        <IconButton
          className="lead-tab-action"
          size="xs"
          type="flat"
          color="inverse"
          icon={Settings}
          iconSize={20}
          aria-label="Настройки пресетов"
          aria-expanded={open}
        />
      </Popover.Trigger>
      <Popover.Content align="start" aria-label="Настройки пресетов" matchTriggerWidth={false}>
        <Popover.Surface className="lead-preset-menu lead-preset-settings-menu">
          <ListItem
            size="sm"
            iconLeft={Plus}
            title="Создать пресет"
            wrapText={false}
            onClick={() => {
              setOpen(false);
              onCreate();
            }}
          />
          <ListItem
            size="sm"
            iconLeft={SlidersHorizontal}
            title="Порядок пресетов"
            wrapText={false}
            disabled={!hasPresets}
            onClick={() => { setOpen(false); onOrder(); }}
          />
        </Popover.Surface>
      </Popover.Content>
    </Popover>
  );
}

function LeadPresetActions({ preset, onEdit, onAddFilter, onDelete }: {
  preset: LeadPreset;
  onEdit: () => void;
  onAddFilter: () => void;
  onDelete: () => void;
}) {
  const [open, setOpen] = useState(false);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Popover.Trigger>
        <IconButton
          className="lead-tab-action lead-preset-actions-trigger"
          size="xs"
          type="flat"
          color="inverse"
          icon={EllipsisVertical}
          iconSize={20}
          aria-label="Действия с пресетом"
          title={`Действия с пресетом «${preset.name}»`}
        />
      </Popover.Trigger>
      <Popover.Content matchTriggerWidth={false} aria-label={`Действия с пресетом «${preset.name}»`}>
        <Popover.Surface className="lead-preset-menu lead-preset-actions-menu">
          <ListItem
            size="sm"
            title="Редактировать"
            iconLeft={Pencil}
            onClick={() => {
              setOpen(false);
              onEdit();
            }}
          />
          <ListItem size="sm" title="Добавить фильтр" iconLeft={Plus} onClick={() => {
            setOpen(false);
            onAddFilter();
          }} />
          <Separator />
          <ListItem
            size="sm"
            variant={ListItemVariant.Danger}
            title="Удалить"
            iconLeft={Trash}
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

function CandidateActions({ actions }: { actions: ButtonDropItem[] }) {
  const [open, setOpen] = useState(false);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Popover.Trigger>
        <Button size="sm" type="flat" color="inverse" iconRight={ChevronDown}>
          Действия
        </Button>
      </Popover.Trigger>
      <Popover.Content matchTriggerWidth={false} align="end" sideOffset={8} aria-label="Действия с кандидатами">
        <Popover.Surface className="candidate-actions-menu">
          {actions.map((action) => (
            <ListItem
              key={action.value}
              size="xs"
              iconLeft={action.icon}
              disabled={action.disabled}
              wrapText={false}
              onClick={() => {
                setOpen(false);
                action.onClick?.();
              }}
            >
              {action.label}
            </ListItem>
          ))}
        </Popover.Surface>
      </Popover.Content>
    </Popover>
  );
}

export function ProgramLeads({ program, user, users, profileId, onNavigate }: {
  program: AccessibleProgram | ArchivedProgram;
  user: DemoPresetUser;
  users: DemoPresetUser[];
  profileId: string | null;
  onNavigate: (href: string) => void;
}) {
  const { showAlert } = useUiController();
  const { canRead, canManage } = getPresetAccess(user, program.id);
  const isLeadsDemo = program.id === leadsDemoProgramId;
  const hasAccess = program.accessible && canRead;
  const canEdit = hasAccess && !program.archived;
  const canAssign = canEdit && hasProgramPermission(user, program.id, 'assign');
  const canExclude = canEdit && hasProgramPermission(user, program.id, 'exclude');
  const [exclusionCatalog, setExclusionCatalog] = useState(readExclusionCatalog);
  const [demoLeads] = useState(() => createDemoLeads(program.id));
  const [createdCandidates, setCreatedCandidates] = useState(() => hasAccess ? readCreatedCandidates(program.id) : []);
  const [template, setTemplate] = useState(() => hasAccess ? readCardTemplate(program.id) : { sections: [], visibleStages: [] });
  const library = useMemo(() => programCardLibrary(program.id), [program.id]);
  const [savedCardValues, setSavedCardValues] = useState<Awaited<ReturnType<typeof readProgramCandidateValues>>>({});
  const [leadChanges, setLeadChanges] = useState(() => hasAccess ? readLeadChanges(program.id) : {});
  const [candidateFields, setCandidateFields] = useState<CandidateCreateField[] | null>(null);
  const closeCandidate = useCallback(() => setCandidateFields(null), []);
  const viewKey = `hrm.lead-preset-view.${program.id}.${user.id}`;
  const [requestedView, setView] = useState(() => {
    const initialView = isLeadsDemo ? leadsDemoLeaderPresetId : 'all';
    try { return sessionStorage.getItem(viewKey) ?? initialView; }
    catch { return initialView; }
  });
  const [snapshot, setSnapshot] = useState(() => hasAccess ? readPresetSnapshot(program.id) : { presets: [], display: {} });
  const [selections, setSelections] = useState<Record<string, LeadSelection>>({});
  const [sorting, setSorting] = useState<SortingState>([]);
  const [reload, setReload] = useState(0);
  const [page, setPage] = useState({ key: '', limit: presetPageSize });
  const containerRef = useRef<HTMLDivElement>(null);
  const [editor, setEditor] = useState<{ preset: LeadPreset | null } | null>(null);
  const [filterEditor, setFilterEditor] = useState<FilterEditorTarget | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<LeadPreset | null>(null);
  const [deleteFilterTarget, setDeleteFilterTarget] = useState<SavedFilterTarget | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [orderDraft, setOrderDraft] = useState<PresetDisplay[] | null>(null);
  const [savingOrder, setSavingOrder] = useState(false);
  const [savingConditions, setSavingConditions] = useState(false);
  const [excludeTarget, setExcludeTarget] = useState<{ ids: string[]; open: boolean; previous?: ExcludeLeadPayload }>({ ids: [], open: false });
  const [assignment, setAssignment] = useState<{ ids: string[]; bulk: boolean } | null>(null);
  const cardFields = useMemo(() => new Map(template.sections.flatMap(({ fields }) => [...fields]
    .sort((left, right) => left.position - right.position)
    .flatMap((field): [string, SchemaField][] => {
      const { id, type, ...definition } = resolveCardField(field, library);
      return type === 'sim' ? [] : [[leadCardFieldId(id), { ...definition, id: leadCardFieldId(id), type }]];
    }))), [library, template.sections]);
  const baseColumns = useMemo(() => [
    columns[0],
    ...[...cardFields].map(([id, field]) => columnById.get(id) ?? column.columnFilter(
      (lead) => displayCardValue(field, getLeadFieldValue(lead, id)), {
        id, header: field.label, size: 190, minSize: 136,
        cell: ({ getValue }) => <span className="lead-value" title={getValue()}>{getValue()}</span>,
      },
    )),
  ], [cardFields]);
  const defaultFilters = useMemo(() => ({
    ...Object.fromEntries([...cardFields.keys()].map((id) => [id, ''])), ...filterDefaults,
  }), [cardFields]);
  const controller = useDataTableController({ columns: baseColumns, defaultValues: defaultFilters });

  useEffect(() => {
    if (!hasAccess) return;
    function refresh(event?: StorageEvent) {
      if (!event || event.key === null || event.key === leadPresetsStorageKey(program.id)) setSnapshot(readPresetSnapshot(program.id));
      if (!event || event.key === null || event.key === cardSectionsStorageKey(program.id)) setTemplate(readCardTemplate(program.id));
      if (!event || !event.key || event.key === exclusionCatalogKey) setExclusionCatalog(readExclusionCatalog());
      if (!event || !event.key || event.key.endsWith(`.${program.id}`)) {
        setCreatedCandidates(readCreatedCandidates(program.id));
        setLeadChanges(readLeadChanges(program.id));
      }
    }
    function onFocus() { refresh(); }
    window.addEventListener('storage', refresh);
    window.addEventListener('focus', onFocus);
    return () => {
      window.removeEventListener('storage', refresh);
      window.removeEventListener('focus', onFocus);
    };
  }, [program.id, hasAccess]);

  useEffect(() => {
    if (!hasAccess) return;
    let revision = 0;
    function refresh() {
      const current = ++revision;
      void readProgramCandidateValues(program.id).then((values) => {
        if (revision === current) setSavedCardValues(values);
      }).catch(() => {
        if (revision === current) showAlert({ type: 'error', message: 'Не удалось загрузить данные карточек' });
      });
    }
    const unsubscribe = watchCandidateCards(program.id, refresh);
    refresh();
    window.addEventListener('focus', refresh);
    return () => {
      revision++;
      unsubscribe();
      window.removeEventListener('focus', refresh);
    };
  }, [hasAccess, program.id, showAlert]);

  const applicable = useMemo(() => hasAccess
    ? snapshot.presets.filter((preset) => canApplyPreset(preset, user, program.id)) : [], [snapshot, user, program.id, hasAccess]);
  const managedOnly = canEdit && canManage ? snapshot.presets.filter((preset) => (
    preset.visibility.kind === 'shared' && !canApplyPreset(preset, user, program.id)
  )) : [];
  const display = useMemo(() => presetDisplayFor(applicable, snapshot.display[user.id] ?? []), [applicable, snapshot.display, user.id]);
  const presetById = new Map(applicable.map((preset) => [preset.id, preset]));
  const visiblePresets = display.flatMap(({ id, hidden }) => {
    const preset = presetById.get(id);
    return !hidden && preset ? [preset] : [];
  });
  const defaultView = isLeadsDemo && visiblePresets.some(({ id }) => id === leadsDemoLeaderPresetId) ? leadsDemoLeaderPresetId : 'all';
  const view = requestedView === 'all' || requestedView === 'excluded' || visiblePresets.some(({ id }) => id === requestedView)
    ? requestedView : defaultView;
  const activePreset = presetById.get(view);
  const canEditActivePreset = activePreset && canEdit && canEditPreset(activePreset, user.id, canManage);
  const presetRole = canManage ? 'manager' : 'hr';
  const applicablePresetFilters = useMemo(() => activePreset?.filters.filter((filter) => (
    presetFilterAppliesToRole(filter, presetRole)
  )) ?? [], [activePreset, presetRole]);
  const activeDisplay = display.find(({ id }) => id === view);
  useEffect(() => {
    if (view !== requestedView) setView(view);
    if (!hasAccess) return;
    try { sessionStorage.setItem(viewKey, view); }
    catch { /* The active tab is still available in the current page. */ }
  }, [view, requestedView, viewKey, hasAccess]);

  const leads = useMemo(() => hasAccess
    ? [...createdCandidates, ...demoLeads].map((lead) => {
      const change = leadChanges[lead.id];
      const applied = applyLeadChange(lead, change);
      const type = change?.exclusion && resolveLeadExclusion(change.exclusion, exclusionCatalog).blacklist ? 'ЧС' : applied.type;
      const updated = { ...applied, type };
      const saved = savedCardValues[lead.id];
      if (!saved) return updated;
      const basics = Object.fromEntries(leadFields.filter(({ key }) => key !== 'type' && key !== 'owner' && key !== 'stage'
        && Object.hasOwn(saved, key)).map(({ key }) => [key, String(saved[key] ?? '')]));
      return { ...updated, ...basics, cardValues: { ...updated.cardValues, ...saved } };
    })
    : [], [createdCandidates, demoLeads, exclusionCatalog, leadChanges, savedCardValues, hasAccess]);
  const presetFields = useMemo(() => getLeadPresetFields(template.sections, program.id), [template.sections, program.id]);
  const presetColumns = useMemo(() => getLeadPresetColumns(presetFields), [presetFields]);
  const recipients = users.filter((employee) => getPresetAccess(employee, program.id).canRead)
    .map(({ id, name }) => ({ value: id, label: name }));
  const presetSelection = useMemo(() => {
    if (!activePreset) return undefined;
    const { disabledFilters, disabledConditions } = activeDisplay ?? {};
    const enabled = applicablePresetFilters.flatMap((filter) => disabledFilters?.includes(filter.id) ? []
      : filter.conditions.filter((condition) => !disabledConditions?.includes(condition.id)));
    return selectPresetCandidates(leads, [...(activePreset.selectionConditions ?? []), ...enabled], presetFields);
  }, [activePreset, applicablePresetFilters, activeDisplay, leads, presetFields]);
  const activeError = presetSelection?.error;
  const query = controller.searchValue.trim().toLocaleLowerCase('ru');
  const filterValues = controller.filters.values;
  const filtering = useMemo(() => Object.entries(filterValues).filter(([id]) => id === 'type' || cardFields.has(id)), [cardFields, filterValues]);
  const displayedColumns = useMemo(() => {
    if (!activePreset) return baseColumns;
    return activePreset.columnOrder.flatMap((id) => {
      const field = presetColumns.get(id);
      if (!field || !activePreset.columns.includes(id)) return [];
      const system = columnById.get(id);
      return [system ?? column.accessor((lead) => displayCardValue(field, getLeadPresetColumnValue(lead, field)), {
        id, header: field.label, size: 190, minSize: 136,
        cell: ({ getValue }) => <span className="lead-value" title={getValue()}>{getValue()}</span>,
      })];
    });
  }, [activePreset, baseColumns, presetColumns]);
  const tableFields = useMemo(() => new Map<string, LeadPresetColumn>([...presetColumns, ...cardFields]), [cardFields, presetColumns]);
  const activeSorting = useMemo(() => sorting.filter(({ id }) => tableFields.has(id)), [sorting, tableFields]);
  useEffect(() => {
    setSorting((current) => current.some(({ id }) => !tableFields.has(id))
      ? current.filter(({ id }) => tableFields.has(id)) : current);
  }, [tableFields]);

  const candidates = useMemo(() => activeError ? []
    : presetSelection?.candidates ?? leads.filter(({ excluded }) => excluded === (view === 'excluded')),
  [activeError, leads, presetSelection, view]);
  const searching = query.length > 1 || /^\d$/.test(query);
  const searchIndex = useMemo(() => {
    if (!searching) return null;
    const index = new Map<Lead, { text: string[]; numbers: number[] }>();
    for (const lead of candidates) {
      const text: string[] = [];
      const numbers: number[] = [];
      for (const [id, field] of cardFields) {
        const value = getLeadFieldValue(lead, id);
        if (!isSavedValue(value)) continue;
        text.push(displayCardValue(field, value).toLocaleLowerCase('ru'));
        if (field.type === 'number' || field.type === 'integer') numbers.push(parsePresetNumber(value));
      }
      index.set(lead, { text, numbers });
    }
    return index;
  }, [candidates, cardFields, searching]);
  const sortedCandidates = useMemo(() => {
    if (!activeSorting.length) return candidates;
    return [...candidates].sort((left, right) => {
      for (const { id, desc } of activeSorting) {
        const field = tableFields.get(id);
        if (!field) continue;
        const a = getLeadPresetColumnValue(left, field);
        const b = getLeadPresetColumnValue(right, field);
        let result: number;
        if (!field.parentId && field.type === 'number') {
          result = (parsePresetNumber(a) || 0) - (parsePresetNumber(b) || 0);
        } else if (!field.parentId && (field.type === 'date' || field.type === 'datetime')) {
          result = (parsePresetDate(a, field.type === 'datetime') || 0) - (parsePresetDate(b, field.type === 'datetime') || 0);
        } else {
          result = collator.compare(displayCardValue(field, a), displayCardValue(field, b));
        }
        if (result) return desc ? -result : result;
      }
      return 0;
    });
  }, [activeSorting, candidates, tableFields]);
  const visibleLeads = useMemo(() => {
    const filters = filtering.filter(([, filter]) => filter.length).map(([key, filter]) => [
      key, Array.isArray(filter) ? new Set(filter) : filter.trim().toLocaleLowerCase('ru'),
    ] as const);
    if (!searchIndex && !filters.length) return sortedCandidates;
    const words = query.split(/\s+/);
    return sortedCandidates.filter((lead) => {
      const indexed = searchIndex?.get(lead);
      if (indexed && !(query.length === 1 ? indexed.numbers.includes(Number(query))
        : words.every((word) => indexed.text.some((value) => value.includes(word))))) return false;
      return filters.every(([key, filter]) => {
        const field = tableFields.get(key);
        const value = field ? displayCardValue(field, getLeadFieldValue(lead, key)) : '';
        return typeof filter === 'string' ? value.toLocaleLowerCase('ru').includes(filter) : filter.has(value);
      });
    });
  }, [filtering, query, searchIndex, sortedCandidates, tableFields]);
  const pageKey = useMemo(() => JSON.stringify([view, reload, query, filtering, activeSorting, visibleLeads.map(({ id }) => id)]),
    [view, reload, query, filtering, activeSorting, visibleLeads]);
  const limit = page.key === pageKey ? page.limit : presetPageSize;
  const hasMoreLeads = limit < visibleLeads.length;
  const loadedLeads = useMemo(() => visibleLeads.slice(0, limit), [visibleLeads, limit]);
  const availableIds = useMemo(() => new Set(visibleLeads.map(({ id }) => id)), [visibleLeads]);
  const selection = selections[view] ?? selectionDefault;
  const selectedIds = selection.ids.filter((id) => availableIds.has(id));
  const selectedSet = new Set(selectedIds);
  const allLoadedSelected = loadedLeads.length > 0 && loadedLeads.every(({ id }) => selectedSet.has(id));
  const setExcludeOpen = useCallback((open: boolean) => setExcludeTarget((target) => ({ ...target, open })), []);

  useLayoutEffect(() => {
    const scroller = containerRef.current?.querySelector('table')?.parentElement;
    if (scroller) scroller.scrollTop = 0;
  }, [pageKey]);
  useEffect(() => {
    setPage((current) => current.key === pageKey ? current : { key: pageKey, limit: presetPageSize });
    setSelections((current) => {
      const previous = current[view];
      if (!previous) return current;
      const ids = previous.ids.filter((id) => availableIds.has(id));
      return previous.auto || previous.ids.length !== ids.length ? { ...current, [view]: { ids, auto: false } } : current;
    });
  }, [pageKey]); // A new result set keeps only the selections it still contains.

  const fillTableViewport = useEffectEvent((scroller: HTMLElement) => {
    if (scroller.clientHeight > 0 && scroller.scrollHeight <= scroller.clientHeight) loadMore();
  });

  useEffect(() => {
    if (!hasMoreLeads) return;
    const table = containerRef.current?.querySelector('table');
    const scroller = table?.parentElement;
    if (!table || !scroller) return;

    // Keep loading when a batch fits the viewport and cannot produce a scroll event.
    const observer = new ResizeObserver(() => fillTableViewport(scroller));
    observer.observe(table);
    observer.observe(scroller);
    return () => observer.disconnect();
  }, [hasMoreLeads, pageKey]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    container.querySelector('.preset-tab-item.is-active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    container.scrollTop = 0;
  }, [view]);

  function select(ids: string[], auto = false) {
    setSelections((current) => ({ ...current, [view]: { ids, auto } }));
  }

  function loadMore() {
    if (!hasMoreLeads) return;
    const nextLimit = Math.min(limit + presetPageSize, visibleLeads.length);
    setPage((current) => current.key === pageKey && current.limit >= nextLimit ? current : { key: pageKey, limit: nextLimit });
    setSelections((current) => {
      const previous = current[view];
      if (!previous?.auto) return current;
      const ids = visibleLeads.slice(0, nextLimit).map(({ id }) => id);
      return { ...current, [view]: { ids, auto: true } };
    });
  }

  function toggleAll() {
    const scope = (limit === presetPageSize ? visibleLeads : loadedLeads).map(({ id }) => id);
    if (scope.every((id) => selectedSet.has(id))) select([]);
    else select(scope, true);
  }

  function changeView(next: string) {
    setView(next);
    if (next === 'all' || next === 'excluded' || visiblePresets.some(({ id }) => id === next)) setReload((current) => current + 1);
  }

  function latestAccess() {
    const latestUser = readDemoPresetUsers().find(({ id }) => id === user.id) ?? user;
    const access = getPresetAccess(latestUser, program.id);
    if (!program.accessible || program.archived || !access.canRead) throw new Error('Нет доступа к программе');
    return { ...access, latestUser };
  }

  function canUseProfile(permission?: DemoProgramPermission) {
    const latestUser = readDemoPresetUsers().find(({ id }) => id === user.id) ?? user;
    return program.accessible && getPresetAccess(latestUser, program.id).canRead
      && (!permission || (permission === 'history' || !program.archived) && hasProgramPermission(latestUser, program.id, permission));
  }

  function openProfile(lead: Lead) {
    if (canUseProfile()) onNavigate(candidateProfileHref(program.id, lead.id));
  }

  async function savePreset(draft: LeadPresetDraft) {
    const target = editor?.preset;
    const id = target?.id ?? crypto.randomUUID();
    try {
      const next = await updatePresetSnapshot(program.id, (current) => {
        const { canManage } = latestAccess();
        const previous = current.presets.find((preset) => preset.id === id);
        if (target && (!previous || !canEditPreset(previous, user.id, canManage))) throw new Error('Пресет недоступен');
        if (draft.visibility.kind === 'shared' && !canManage) throw new Error('Нет права управления общими пресетами');
        const fields = getLeadPresetFields(readCardSections(program.id), program.id);
        const columns = getLeadPresetColumns(fields);
        if (!draft.columns.some((column) => columns.has(column))
          || draft.selectionConditions?.some((condition) => validatePresetCondition(condition, fields))
          || draft.filters.some(({ name, conditions, fieldIds }) => presetFilterNameError(name) || !conditions.length
            || conditions.some((condition) => validatePresetCondition(condition, fields, fieldIds)))) {
          throw new Error('Поля пресета изменились');
        }
        const author = previous?.author ?? user.id;
        const error = presetNameError(draft, author, current.presets, id);
        if (error) throw new DuplicatePresetName(error);
        const saved = { ...draft, id, author };
        return {
          ...current,
          presets: previous ? current.presets.map((preset) => preset.id === id ? saved : preset) : [...current.presets, saved],
        };
      });
      setSnapshot(next);
      const saved = next.presets.find((preset) => preset.id === id);
      const hidden = next.display[user.id]?.some((item) => item.id === id && item.hidden);
      if (saved && !hidden && canApplyPreset(saved, user, program.id)) {
        setView(id);
        setReload((current) => current + 1);
      }
      setEditor(null);
      showAlert({ type: 'success', message: target ? 'Изменения сохранены' : 'Пресет создан' });
    } catch (error) {
      if (error instanceof DuplicatePresetName) return error.message;
      showAlert({ type: 'error', message: target ? 'Не удалось сохранить изменения' : 'Не удалось создать пресет' });
    }
  }

  function openFilterCreation(presetId: string) {
    setFilterEditor({ presetId, filter: createPresetFilter(), creating: true });
  }

  function persistFilter(target: FilterEditorTarget, replacement: LeadPresetFilter | null) {
    return updatePresetSnapshot(program.id, (current) => {
      const { canManage } = latestAccess();
      const preset = current.presets.find(({ id }) => id === target.presetId);
      if (!preset || !canEditPreset(preset, user.id, canManage)) throw new Error('Пресет недоступен');
      if (replacement) {
        const fields = getLeadPresetFields(readCardSections(program.id), program.id);
        if (presetFilterNameError(replacement.name) || !replacement.conditions.length
          || replacement.conditions.some((condition) => validatePresetCondition(condition, fields, replacement.fieldIds))) {
          throw new Error('Проверьте условия фильтра');
        }
      }
      const filter = preset.filters.find(({ id }) => id === target.filter.id);
      if (target.creating && replacement) {
        if (filter) return current;
        const updatedPreset = { ...preset, filters: [...preset.filters, replacement] };
        return { ...current, presets: current.presets.map((item) => item.id === preset.id ? updatedPreset : item) };
      }
      if (!filter) throw new Error('Фильтр пресета недоступен');
      return replacePresetFilter(current, preset, filter, replacement);
    });
  }

  async function saveFilter(draft: LeadPresetFilter) {
    if (!filterEditor) return;
    try {
      setSnapshot(await persistFilter(filterEditor, draft));
      setFilterEditor(null);
      showAlert({ type: 'success', message: filterEditor.creating ? 'Фильтр создан' : 'Изменения сохранены' });
    } catch {
      showAlert({ type: 'error', message: 'Не удалось сохранить фильтр' });
    }
  }

  async function deleteFilter() {
    if (!deleteFilterTarget || deleting) return;
    setDeleting(true);
    try {
      setSnapshot(await persistFilter(deleteFilterTarget, null));
      setDeleteFilterTarget(null);
      showAlert({ type: 'success', message: 'Фильтр удалён' });
    } catch {
      showAlert({ type: 'error', message: 'Не удалось удалить фильтр' });
    } finally {
      setDeleting(false);
    }
  }

  function closeDeletion() {
    if (deleting) return;
    setDeleteTarget(null);
    setDeleteFilterTarget(null);
  }

  async function deletePreset() {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      const { id } = deleteTarget;
      const next = await updatePresetSnapshot(program.id, (current) => {
        const { canManage } = latestAccess();
        const preset = current.presets.find((item) => item.id === id);
        if (!preset || !canEditPreset(preset, user.id, canManage)) throw new Error('Пресет недоступен');
        return {
          presets: current.presets.filter((item) => item.id !== id),
          display: Object.fromEntries(Object.entries(current.display).map(([employee, order]) => (
            [employee, order.filter((item) => item.id !== id)]
          ))),
        };
      });
      setSnapshot(next);
      setDeleteTarget(null);
      showAlert({ type: 'success', message: 'Пресет удалён' });
    } catch {
      showAlert({ type: 'error', message: 'Не удалось удалить пресет' });
    } finally {
      setDeleting(false);
    }
  }

  async function saveOrder() {
    if (!orderDraft || savingOrder) return;
    setSavingOrder(true);
    try {
      const next = await updatePresetSnapshot(program.id, (current) => {
        const { latestUser } = latestAccess();
        const presets = current.presets.filter((preset) => canApplyPreset(preset, latestUser, program.id));
        const latestDisplay = new Map(presetDisplayFor(presets, current.display[user.id] ?? []).map((item) => [item.id, item]));
        const order = orderDraft.flatMap(({ id, hidden }) => {
          const item = latestDisplay.get(id);
          if (!item) return [];
          latestDisplay.delete(id);
          return [{ ...item, hidden }];
        });
        return { ...current, display: { ...current.display, [user.id]: [...order, ...latestDisplay.values()] } };
      });
      setSnapshot(next);
      setOrderDraft(null);
      showAlert({ type: 'success', message: 'Отображение сохранено' });
    } catch {
      showAlert({ type: 'error', message: 'Не удалось сохранить отображение' });
    } finally {
      setSavingOrder(false);
    }
  }

  async function togglePresetFilter(presetId: string, filterId: string, enabled: boolean, conditionId?: string) {
    if (savingConditions) return;
    setSavingConditions(true);
    try {
      const next = await updatePresetSnapshot(program.id, (current) => {
        const { canManage, latestUser } = latestAccess();
        const presets = current.presets.filter((preset) => canApplyPreset(preset, latestUser, program.id));
        const preset = presets.find(({ id }) => id === presetId);
        const filter = preset?.filters.find(({ id }) => id === filterId);
        if (!preset || !filter || !presetFilterAppliesToRole(filter, canManage ? 'manager' : 'hr')
          || (conditionId && !filter.conditions.some(({ id }) => id === conditionId))) {
          throw new Error('Фильтр пресета недоступен');
        }
        const userDisplay = presetDisplayFor(presets, current.display[user.id] ?? []).map((item) => {
          if (item.id !== presetId) return item;
          const disabledFilters = new Set(item.disabledFilters);
          const disabledConditions = new Set(item.disabledConditions);
          if (conditionId) {
            if (enabled) {
              disabledConditions.delete(conditionId);
              disabledFilters.delete(filterId);
            } else disabledConditions.add(conditionId);
          } else if (enabled) {
            disabledFilters.delete(filterId);
            if (filter.conditions.every(({ id }) => disabledConditions.has(id))) {
              for (const { id } of filter.conditions) disabledConditions.delete(id);
            }
          } else disabledFilters.add(filterId);
          return {
            ...item,
            disabledFilters: preset.filters.map(({ id }) => id).filter((id) => disabledFilters.has(id)),
            disabledConditions: preset.filters.flatMap(({ conditions }) => conditions.map(({ id }) => id))
              .filter((id) => disabledConditions.has(id)),
          };
        });
        return { ...current, display: { ...current.display, [user.id]: userDisplay } };
      });
      setSnapshot(next);
    } catch {
      showAlert({ type: 'error', message: 'Не удалось изменить фильтр пресета' });
    } finally {
      setSavingConditions(false);
    }
  }

  function openCandidateForm() {
    const fields = readCandidateCreateFields(program.id);
    if (!fields.some(({ required }) => required)) {
      showAlert({ type: 'error', message: invalidCreateForm });
      return;
    }
    setCandidateFields(fields);
  }

  async function createCandidate(draft: CardValues) {
    const currentFields = readCandidateCreateFields(program.id);
    if (!currentFields.some(({ required }) => required)) {
      showAlert({ type: 'error', message: invalidCreateForm });
      return invalidCreateForm;
    }
    const known = new Set(candidateFields?.map(({ id }) => id));
    if (currentFields.some(({ id, required }) => required && !known.has(id))) {
      showAlert({ type: 'error', message: 'Не удалось создать кандидата' });
      return 'Не удалось создать кандидата';
    }
    const values = Object.fromEntries(currentFields.flatMap(({ id }) => Object.hasOwn(draft, id) ? [[id, draft[id]]] : []));
    const candidate = createCandidateLead(currentFields.flatMap(({ id, name }) => {
      const value = values[id];
      return typeof value === 'string' ? [{ id: id === 'name' ? 'full-name' : id, name, value }] : [];
    }));
    try {
      latestAccess();
      await updateCandidateCard(program.id, candidate.id, (current) => ({
        ...current, values, history: [candidateAction(`HR — ${user.name}`, 'Создал(а) кандидата')],
      }));
      latestAccess();
      const next = [candidate, ...readCreatedCandidates(program.id)];
      writeCreatedCandidates(program.id, next);
      setCreatedCandidates(next);
    } catch {
      await removeCandidateCard(program.id, candidate.id).catch(() => undefined);
      showAlert({ type: 'error', message: 'Не удалось создать кандидата' });
      return 'Не удалось создать кандидата';
    }
    changeView('all');
    controller.clearAll();
    closeCandidate();
    showAlert({ type: 'success', message: 'Кандидат создан' });
    return undefined;
  }

  function changeLeads(ids: string[], permission: DemoProgramPermission, change: Parameters<typeof writeLeadChanges>[2], action: CandidateAction) {
    try {
      const { latestUser } = latestAccess();
      if (!hasProgramPermission(latestUser, program.id, permission) || ids.some((id) => !leads.some((lead) => lead.id === id))) {
        throw new Error('Нет доступа к действию');
      }
      setLeadChanges(writeLeadChanges(program.id, ids, change, action));
    } catch {
      showAlert({ type: 'error', message: 'Не удалось обновить кандидатов' });
      return false;
    }
    select([]);
    return true;
  }

  function openExclude(ids: string[]) {
    if (!ids.length) return;
    setExcludeTarget({ ids, open: true });
  }

  function changeExclusion(lead: Lead) {
    const saved = leadChanges[lead.id]?.exclusion;
    const current = saved ? resolveLeadExclusion(saved, exclusionCatalog) : undefined;
    setExcludeTarget({ ids: [lead.id], open: true,
      previous: { reason: current?.reasonId ?? OTHER_EXCLUSION_REASON, comment: current?.comment ?? '' } });
  }

  function confirmExclude(payload: ExcludeLeadPayload) {
    const { ids, open, previous } = excludeTarget;
    const catalog = readExclusionCatalog();
    const reason = programExclusionReasons(catalog, program.id).find(({ id }) => id === payload.reason);
    if (!open || !reason) {
      showAlert({ type: 'error', message: 'Выберите доступную причину исключения' });
      setExclusionCatalog(catalog);
      return false;
    }
    const exclusion = { reasonId: reason.id, reason: reason.name, comment: payload.comment };
    if (!changeLeads(ids, 'exclude', { exclusion },
      candidateAction(`HR — ${user.name}`, previous ? 'Изменил(а) причину исключения' : 'Исключил(а) кандидата',
        [reason.name, payload.comment].filter(Boolean).join(' · ')))) return false;
    showAlert({
      type: 'success',
      message: previous ? 'Причина исключения обновлена' : ids.length > 1 ? 'Кандидаты исключены' : 'Кандидат исключён',
    });
    return true;
  }

  function assignOwner(owner: string) {
    if (!assignment || !changeLeads(assignment.ids, 'assign', { owner },
      candidateAction(`HR — ${user.name}`, 'Назначил(а) ответственного HR', owner))) return false;
    showAlert({ type: 'success', message: 'Ответственный HR назначен' });
    return true;
  }

  function exportLeads() {
    const ids = displayedColumns.flatMap(({ id }) => id ? [id] : []);
    const fields = ids.map((id) => tableFields.get(id)).filter((field) => field !== undefined);
    const exportFields = fields.some(({ id }) => id === 'type') ? fields : [tableFields.get('type')!, ...fields];
    downloadExcel(`${program.id}-leads.xlsx`, [
      exportFields.map(({ label }) => label),
      ...visibleLeads.map((lead) => exportFields.map((field) => {
        const value = getLeadPresetColumnValue(lead, field);
        if (typeof value === 'number' && (field.type === 'number' || field.type === 'integer')) return value;
        return displayCardValue(field, value);
      })),
    ]);
  }

  const actions: ButtonDropItem[] = [
    { value: 'export', label: 'Выгрузить данные', icon: Upload, disabled: !visibleLeads.length, onClick: exportLeads },
  ];
  if (canEdit) {
    actions.push({
      value: 'create',
      label: 'Создать кандидата',
      icon: UserRoundPlus,
      onClick: openCandidateForm,
    });
  }
  const canReset = Boolean(controller.searchValue || controller.filters.activeCount);
  if (isLeadsDemo && hasAccess && view !== 'excluded') {
    actions.push({ value: 'excluded', label: 'Исключённые', icon: UserRoundX, onClick: () => changeView('excluded') });
  }
  const nameVisible = displayedColumns.some(({ id }) => id === 'name');
  const canSelect = view !== 'excluded' && (canAssign || canExclude);
  const tableColumns: ColumnDef<Lead>[] = [
    ...(canSelect ? [{
      ...column.display({
        id: '__row-selection', size: 52, minSize: 52, maxSize: 52, enableSorting: false, enableResizing: false,
        header: () => <CheckBox size="xs" checked={allLoadedSelected} indeterminate={selectedIds.length > 0 && !allLoadedSelected}
          disabled={!loadedLeads.length} aria-label="Выбрать всех кандидатов" onChange={toggleAll} />,
        cell: ({ row: { original } }) => (
          <div className="lead-selection-checkbox" onClick={(event) => event.stopPropagation()}>
            <CheckBox size="xs" checked={selectedSet.has(original.id)}
              aria-label={`Выбрать кандидата «${original.name}»`}
              onChange={() => select(selectedSet.has(original.id) ? selectedIds.filter((id) => id !== original.id) : [...selectedIds, original.id])} />
          </div>
        ),
      }),
      sticky: 'left' as const,
    }] : []),
    ...displayedColumns.map((definition) => definition.id === 'name' ? {
      ...definition,
      cell: ({ row }: { row: { original: Lead } }) => (
        <button type="button" className="lead-name-button lead-value" onClick={(event) => {
          event.stopPropagation();
          openProfile(row.original);
        }}>
          {row.original.name || 'Карточка кандидата'}
        </button>
      ),
    } : definition),
    {
      ...column.display({
        id: '__row-actions',
        header: () => null,
        size: 52,
        minSize: 52,
        maxSize: 52,
        enableSorting: false,
        enableResizing: false,
        cell: ({ row: { original } }) => (
          <LeadRowActions
            onOpen={!nameVisible || original.excluded || !canEdit ? () => openProfile(original) : undefined}
            onAssign={canAssign && !original.excluded ? () => setAssignment({ ids: [original.id], bulk: false }) : undefined}
            onExclude={canExclude && !original.excluded ? () => openExclude([original.id]) : undefined}
            onChangeReason={canExclude && original.excluded ? () => changeExclusion(original) : undefined}
          />
        ),
      }),
      sticky: 'right',
    },
  ];
  const showUnavailableColumns = activePreset && !activeError && !displayedColumns.length;
  const showBulkControls = canSelect && selectedIds.length > 0;

  if (profileId) {
    const goBack = () => onNavigate(programHref(program.id));
    const back = <Button size="sm" type="ghost" color="inverse" iconOnly={ArrowLeft} aria-label="К лидам"
      onClick={goBack} />;
    const lead = canUseProfile() ? leads.find(({ id }) => id === profileId) : undefined;
    if (!lead) return <div className="cards-empty-stage"><Plug title="Профиль кандидата недоступен" actionSlot={back} /></div>;
    const savedExclusion = leadChanges[lead.id]?.exclusion;
    const exclusion = savedExclusion ? resolveLeadExclusion(savedExclusion, exclusionCatalog) : undefined;
    return <CardDisplay key={lead.id} template={template} library={library} title="Профиль кандидата"
      candidate={{ lead, programId: program.id, additionalHistory: leadChanges[lead.id]?.history,
        hr: { name: user.name, canEdit: canUseProfile('editCard'), canReadHistory: hasProgramPermission(user, program.id, 'history'),
          can: canUseProfile, onBack: goBack,
          note: exclusion && `Причина исключения — ${exclusion.reason}${exclusion.comment ? ` · ${exclusion.comment}` : ''}` } }} />;
  }

  const toolbarFilters = canEditActivePreset ? activePreset.filters : applicablePresetFilters;
  const presetFilters = canEdit && activePreset && (canEditActivePreset || toolbarFilters.length > 0) && (
    <div className="preset-condition-toolbar" role="group" aria-label="Фильтры пресета">
      {toolbarFilters.map((filter) => {
        const name = filter.name || `Фильтр ${activePreset.filters.indexOf(filter) + 1}`;
        const target = { presetId: activePreset.id, filter: { ...filter, name } };
        return <LeadPresetConditionMenu key={`${activePreset.id}-${filter.id}`} name={name}
          canApply={presetFilterAppliesToRole(filter, presetRole)}
          enabled={!activeDisplay?.disabledFilters?.includes(filter.id)} conditions={filter.conditions} fields={presetFields}
          disabledConditions={activeDisplay?.disabledConditions ?? []} saving={savingConditions}
          onToggle={(enabled) => { void togglePresetFilter(activePreset.id, filter.id, enabled); }}
          onConditionToggle={(id, enabled) => { void togglePresetFilter(activePreset.id, filter.id, enabled, id); }}
          onEdit={canEditActivePreset ? () => setFilterEditor(target) : undefined}
          onDelete={canEditActivePreset ? () => setDeleteFilterTarget(target) : undefined} />;
      })}
      {canEditActivePreset && <div className="preset-filter-add-slot">
        <IconButton className="preset-filter-add lead-tab-action" size="xs" type="flat" color="inverse" icon={Plus} iconSize={20}
          aria-label="Добавить фильтр" title="Добавить фильтр" onClick={() => openFilterCreation(activePreset.id)} />
      </div>}
    </div>
  );

  const candidateViews: { id: 'all' | 'excluded'; name: string }[] = [{ id: 'all', name: 'Все' }];
  if (!isLeadsDemo || view === 'excluded') candidateViews.push({ id: 'excluded', name: 'Исключённые' });

  return (
    <div className="program-leads" ref={containerRef}>
      <Table
        aria-label={`Лиды программы «${program.title}»`}
        className="leads-table"
        cellClassName="leads-cell"
        data={loadedLeads}
        columns={tableColumns}
        sorting={activeSorting}
        onSortingChange={setSorting}
        manualSorting
        getRowId={({ id }) => id}
        onRowClick={({ original }) => openProfile(original)}
        filters={controller.filters}
        manualFiltering
        onScrollEnd={hasMoreLeads ? loadMore : undefined}
        bordered
        stickyHeader
        showToolbar
        emptyState={activeError ?? (!hasAccess ? 'Нет доступа к кандидатам этой программы'
          : candidates.length || searching || controller.filters.activeCount ? 'Ничего не найдено' : 'Лидов пока нет')}
        toolbarProps={{
          className: 'leads-table-toolbar',
          showSearch: false,
          showResetFilters: false,
          topSlot: (<>
            <div className="lead-tabs" role="group" aria-label="Виды и настройки кандидатов">
              <div className="lead-tab-list preset-tab-strip" role="group" aria-label="Списки кандидатов">
                {[...candidateViews, ...visiblePresets].map((item) => (
                  <div key={item.id} className={`preset-tab-item${view === item.id ? ' is-active' : ''}`}>
                    <button type="button" className="preset-tab-button" aria-pressed={view === item.id} onClick={() => changeView(item.id)}>
                      <span>{item.name}</span>
                      {'selectionConditions' in item && item.selectionConditions?.length
                        ? <Counter className="preset-count" count={item.selectionConditions.length} size="xs" variant="neutral" aria-hidden="true" />
                        : null}
                    </button>
                    {'author' in item && canEdit && canEditPreset(item, user.id, canManage) && (
                      <LeadPresetActions preset={item} onEdit={() => setEditor({ preset: item })}
                        onAddFilter={() => openFilterCreation(item.id)} onDelete={() => setDeleteTarget(item)} />
                    )}
                  </div>
                ))}
              </div>
              {canEdit && (
                <div className="lead-tab-settings">
                  <LeadPresetSettings hasPresets={Boolean(display.length || managedOnly.length)}
                    onCreate={() => setEditor({ preset: null })} onOrder={() => setOrderDraft(display)} />
                </div>
              )}
            </div>
            {presetFilters}
          </>),
          middleSlot: (
            <div className="programs-toolbar">
              <div className="programs-search">
                <SearchAutocomplete
                  aria-label="Поиск кандидатов"
                  placeholder="Поиск"
                  value={controller.searchValue}
                  onValueChange={controller.setSearchValue}
                  clearable
                  onClear={() => controller.setSearchValue('')}
                />
              </div>
              <span className="programs-count" aria-live="polite">Кол-во кандидатов: <strong>{hasAccess && !activeError ? visibleLeads.length : '—'}</strong></span>
              <div className="lead-toolbar-actions">
                <Button
                  size="sm"
                  type="flat"
                  color="inverse"
                  iconLeft={FunnelX}
                  disabled={!canReset}
                  onClick={controller.clearAll}
                >
                  Сбросить
                </Button>
                <CandidateActions actions={actions} />
              </div>
            </div>
          ),
          bottomSlot: showUnavailableColumns || showBulkControls ? <>
            {showUnavailableColumns &&
              <p className="preset-table-notice" role="status">Столбцы пресета недоступны</p>}
            {showBulkControls && <div className="preset-bulk-controls">
              <strong aria-live="polite">Выбрано: {selectedIds.length}</strong>
              <LeadBulkActions canAssign={canAssign} canExclude={canExclude} onApply={(action) => {
                if (action === 'assign') setAssignment({ ids: selectedIds, bulk: true });
                else openExclude(selectedIds);
              }} />
              <IconButton size="xs" type="flat" color="inverse" icon={X} aria-label="Снять выделение" onClick={() => select([])} />
            </div>}
          </> : undefined,
        }}
      />
      {candidateFields && <CreateCandidateModal fields={candidateFields} library={library} onClose={closeCandidate} onCreate={createCandidate} />}
      {editor && hasAccess && <LeadPresetModal
        preset={editor.preset} fields={presetFields} columns={presetColumns} canManage={canManage} recipients={recipients}
        onClose={() => setEditor(null)} onSave={savePreset}
      />}
      {filterEditor && hasAccess && <LeadPresetFilterModal filter={filterEditor.filter} fields={presetFields} creating={filterEditor.creating}
        onClose={() => setFilterEditor(null)} onSave={saveFilter} />}
      {orderDraft && !editor && !filterEditor && !deleteTarget && !deleteFilterTarget && <Modal open size="sm" className="preset-display-modal" title="Порядок пресетов"
        onOpenChange={(open) => { if (!open && !savingOrder) setOrderDraft(null); }}
        bottomSlot={<div className="lead-preset-create-actions">
          <Button size="sm" type="flat" color="inverse" disabled={savingOrder} onClick={() => setOrderDraft(null)}>Отмена</Button>
          <Button size="sm" type="fill" color="brand" loading={savingOrder} disabled={savingOrder} onClick={saveOrder}>Сохранить</Button>
        </div>}>
        <LeadPresetOrderList label="Порядок вкладок" items={orderDraft.filter(({ id }) => presetById.has(id))}
          name={({ id }) => presetById.get(id)?.name ?? ''} hidden={({ hidden }) => hidden} onChange={setOrderDraft}
          actions={({ id, hidden }) => <IconButton size="xs" type="flat" color="inverse" icon={hidden ? EyeOff : Eye}
            aria-label={`${hidden ? 'Показать' : 'Скрыть'} пресет «${presetById.get(id)?.name}»`}
            onClick={() => setOrderDraft((current) => current?.map((item) => item.id === id ? { ...item, hidden: !item.hidden } : item) ?? null)} />} />
        {managedOnly.length > 0 && <section className="preset-managed" aria-label="Общие пресеты">
          <h3>Общие пресеты</h3>
          {managedOnly.map((preset) => <div key={preset.id} className="preset-reorder-item">
            <span>{preset.name}</span>
            <LeadPresetActions preset={preset} onEdit={() => setEditor({ preset })}
              onAddFilter={() => openFilterCreation(preset.id)} onDelete={() => setDeleteTarget(preset)} />
          </div>)}
        </section>}
      </Modal>}
      <Modal
        type={ModalType.dialog}
        size="sm"
        open={deleteTarget !== null || deleteFilterTarget !== null}
        onOpenChange={(open) => { if (!open) closeDeletion(); }}
        className={`lead-preset-delete-modal${deleteFilterTarget ? ' lead-preset-delete-filter-modal' : ''}`}
        title={(
          <Text as="h2" variant={TextVariant.H3} weight={TextWeight.Semibold} className="lead-preset-delete-title">
            {deleteFilterTarget ? 'Вы уверены что хотите удалить фильтр?' : 'Действительно хотите удалить пресет?'}
          </Text>
        )}
        subtitle={deleteTarget && (
          <Text as="p" variant={TextVariant.B1} weight={TextWeight.Medium} color={TextColor.Basic} shade={TextShade.Complementary}>
            {deleteTarget.name}
          </Text>
        )}
        bottomSlot={(
          <div className="lead-preset-create-actions">
            <Button size="sm" type="flat" color="inverse" disabled={deleting} onClick={closeDeletion}>Отмена</Button>
            <Button size="sm" type="fill" color="danger" loading={deleting} disabled={deleting}
              onClick={deleteFilterTarget ? deleteFilter : deletePreset}>{deleteFilterTarget ? 'Удалить' : 'Да'}</Button>
          </div>
        )}
      />
      <ExcludeLeadModal
        open={excludeTarget.open}
        count={excludeTarget.ids.length}
        options={programExclusionReasons(exclusionCatalog, program.id).map(({ id, name }) => ({ value: id, label: name }))}
        previous={excludeTarget.previous}
        onOpenChange={setExcludeOpen}
        onConfirm={confirmExclude}
      />
      {assignment && <AssignLeadOwnerModal bulk={assignment.bulk} owners={recipients.map(({ label }) => label)}
        onClose={() => setAssignment(null)} onAssign={assignOwner} />}
    </div>
  );
}
