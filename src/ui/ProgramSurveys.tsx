import {
  Button,
  IconButton,
  Input,
  Modal,
  Plug,
  SearchAutocomplete,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Table,
  Text,
  TextVariant,
  TextWeight,
  createDataTableColumnHelper,
  useDataTableController,
  useUiController,
  type ColumnDef,
} from '@games-alabuga/ui-kit-dev-redesign';
import dayjs from 'dayjs';
import { Link, Plus, Settings } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Survey } from '../demo-data/surveys';
import { readProgramSurveys, surveyStorageKey, updateProgramSurveys } from '../storage/surveys';
import { surveyHref } from './hrmNavigation';
import './program-surveys.css';

type SurveyStatus = 'active' | 'closed';
type DateRange = { start?: Date; end?: Date };
const statusNames: Record<SurveyStatus, string> = { active: 'Активная', closed: 'Закрытая' };
const statusOptions = [
  { value: 'active', label: statusNames.active },
  { value: 'closed', label: statusNames.closed },
] satisfies { value: SurveyStatus; label: string }[];

const column = createDataTableColumnHelper<Survey>();
const columnSize = { size: 112, minSize: 112 };
const dateColumn = { ...columnSize, sortDescFirst: false, sortUndefined: 'last' } as const;
const emptyDateRange: DateRange = { start: undefined, end: undefined };
const filterDefaults = { title: '', status: [] as string[], createdAt: emptyDateRange, closedAt: emptyDateRange };
const noSelection = {};
const getSurveyId = ({ id }: Survey) => id;
const getStatus = ({ closedAt }: Survey): SurveyStatus => closedAt ? 'closed' : 'active';
const formatDate = (date: string | null | undefined) => date ? dayjs(date).format('DD.MM.YY') : '–';

function matchesDate(date: string | null, { start, end }: DateRange) {
  if (!start && !end) return true;
  return Boolean(date && (!start || date >= dayjs(start).format('YYYY-MM-DD'))
    && (!end || date <= dayjs(end).format('YYYY-MM-DD')));
}

function SurveyBulkActions({ selected, saving, onApply }: {
  selected: Survey[];
  saving: boolean;
  onApply: (status: SurveyStatus) => void;
}) {
  const [action, setAction] = useState<SurveyStatus | null>(null);
  const canClose = selected.some(({ closedAt }) => !closedAt);
  const canReopen = selected.some(({ closedAt }) => Boolean(closedAt));
  const available = action === 'closed' ? canClose : action === 'active' && canReopen;

  return (
    <div className="survey-bulk-controls">
      <Select<SurveyStatus | null> className="survey-bulk-select" size="sm"
        value={action} onValueChange={setAction} clearable={false} disabled={saving}>
        <SelectTrigger size="sm" aria-label="Действия"><SelectValue placeholder="Действия" /></SelectTrigger>
        <SelectContent side="top" sideOffset={8}>
          <SelectItem value="closed" disabled={!canClose}>Закрыть анкеты</SelectItem>
          <SelectItem value="active" disabled={!canReopen}>Открыть анкеты</SelectItem>
        </SelectContent>
      </Select>
      <Button size="sm" type="flat" color="inverse" disabled={!available || saving} loading={saving}
        onClick={() => action && onApply(action)}>Применить</Button>
    </div>
  );
}

function SurveySettings({ survey, saving, onClose, onSave, onOpenBuilder }: {
  survey: Survey;
  saving: boolean;
  onClose: () => void;
  onSave: (title: string, status: SurveyStatus) => void;
  onOpenBuilder: () => void;
}) {
  const [title, setTitle] = useState(survey.title);
  const [status, setStatus] = useState<SurveyStatus>(getStatus(survey));
  const formId = 'survey-editor-form';

  return (
    <Modal open size="sm" title="Настройки анкеты"
      onOpenChange={(open) => { if (!open && !saving) onClose(); }}
      bottomSlot={<div className="survey-dialog-actions">
        <Button size="sm" type="flat" color="inverse" disabled={saving} onClick={onClose}>Отмена</Button>
        <Button form={formId} htmlType="submit" size="sm" type="fill" color="brand"
          disabled={!title.trim() || saving} loading={saving}>Сохранить</Button>
      </div>}>
      <form className="survey-editor-form" id={formId} onSubmit={(event) => {
        event.preventDefault();
        if (title.trim() && !saving) onSave(title.trim(), status);
      }}>
        <Input size="sm" label="Название анкеты" aria-label="Название анкеты" required maxLength={150}
          clearable={false} value={title} disabled={saving} onChange={(event) => setTitle(event.target.value)} />
        <Select size="sm" label="Статус" value={status} options={statusOptions}
          clearable={false} disabled={saving} onValueChange={(value) => { if (value) setStatus(value); }} />
      </form>
      <Button className="survey-settings-builder" size="sm" type="flat" color="brand" disabled={saving} onClick={onOpenBuilder}>
        Открыть конструктор
      </Button>
    </Modal>
  );
}

function SurveyDetails({ survey, onClose }: { survey: Survey | undefined; onClose: () => void }) {
  return (
    <Modal open size="sm" title={survey?.title ?? 'Анкета не найдена'}
      onOpenChange={(open) => { if (!open) onClose(); }}
      bottomSlot={<div className="survey-dialog-actions">
        <Button size="sm" type="flat" color="inverse" onClick={onClose}>К списку анкет</Button>
      </div>}>
      {survey ? (
        <dl className="survey-details">
          <dt>Статус</dt><dd>{statusNames[getStatus(survey)]}</dd>
          <dt>Дата создания</dt><dd>{formatDate(survey.createdAt)}</dd>
          <dt>Дата закрытия</dt><dd>{formatDate(survey.closedAt)}</dd>
          <dt>Просмотрено</dt><dd>{survey.views}</dd>
          <dt>Ответов</dt><dd>{survey.responses}</dd>
        </dl>
      ) : <p>Проверьте ссылку и программу.</p>}
    </Modal>
  );
}

export function ProgramSurveys({ programId, canManage, surveyId, onCloseSurvey, onOpenBuilder }: {
  programId: string;
  canManage: boolean;
  surveyId: string | null;
  onCloseSurvey: () => void;
  onOpenBuilder: (id?: string) => void;
}) {
  const { showAlert } = useUiController();
  const [surveys, setSurveys] = useState(() => readProgramSurveys(programId));
  const [editor, setEditor] = useState<Survey | null>(null);
  const [saving, setSaving] = useState(false);
  const [selection, setSelection] = useState<Record<string, boolean>>(noSelection);

  useEffect(() => {
    function syncSurveys(event: StorageEvent) {
      if (event.key === null || event.key === surveyStorageKey(programId)) setSurveys(readProgramSurveys(programId));
    }
    window.addEventListener('storage', syncSurveys);
    return () => window.removeEventListener('storage', syncSurveys);
  }, [programId]);

  const copyLink = useCallback(async (id: string) => {
    try {
      await navigator.clipboard.writeText(new URL(surveyHref(programId, id), window.location.origin).href);
      showAlert({ type: 'success', message: 'Ссылка скопирована' });
    } catch {
      showAlert({ type: 'error', message: 'Не удалось скопировать ссылку' });
    }
  }, [programId, showAlert]);

  const columns = useMemo(() => [
    column.columnFilter('title', {
      header: () => <span>Название<br />анкеты</span>,
      ...columnSize,
      enableSorting: false,
      filter: { searchPlaceholder: 'Название анкеты' },
      cell: ({ getValue }) => <span className="survey-name" title={getValue()}>{getValue()}</span>,
    }),
    column.list(getStatus, {
      id: 'status',
      header: 'Статус',
      ...columnSize,
      enableSorting: false,
      filter: { options: statusOptions, searchable: false, selectAll: false },
      cell: ({ getValue }) => statusNames[getValue()],
    }),
    column.dateRange('createdAt', {
      ...dateColumn,
      header: () => <span>Дата<br />создания</span>,
      cell: ({ getValue }) => formatDate(getValue()),
    }),
    column.dateRange((survey) => survey.closedAt ?? undefined, {
      ...dateColumn,
      id: 'closedAt',
      header: () => <span>Дата<br />закрытия</span>,
      cell: ({ getValue }) => formatDate(getValue()),
    }),
    column.accessor('views', { ...columnSize, header: 'Просмотрено' }),
    column.accessor('responses', { ...columnSize, header: 'Ответов' }),
    column.display({
      id: 'actions',
      size: 104,
      enableSorting: false,
      cell: ({ row: { original: survey } }) => (
        <div className="survey-row-actions">
          <IconButton size="xs" type="ghost" color="inverse" icon={Link} iconSize={16}
            aria-label={`Скопировать ссылку на анкету «${survey.title}»`} title="Скопировать ссылку"
            onClick={() => { void copyLink(survey.id); }} />
          <IconButton size="xs" type="ghost" color="inverse" icon={Settings} iconSize={16} disabled={!canManage}
            aria-label={`Настройки анкеты «${survey.title}»`} title="Настройки анкеты"
            onClick={() => setEditor(survey)} />
        </div>
      ),
    }),
  ] as ColumnDef<Survey>[], [canManage, copyLink]);
  const controller = useDataTableController({ columns, defaultValues: filterDefaults });
  const { title, status, createdAt, closedAt } = controller.filters.values;
  const query = controller.searchValue.trim().toLocaleLowerCase('ru');
  const titleFilter = title.trim().toLocaleLowerCase('ru');
  const rows = surveys.filter((survey) => {
    const name = survey.title.toLocaleLowerCase('ru');
    return name.includes(query) && name.includes(titleFilter) && (!status.length || status.includes(getStatus(survey)))
      && matchesDate(survey.createdAt, createdAt) && matchesDate(survey.closedAt, closedAt);
  });
  const visibleSelection = Object.fromEntries(rows.filter(({ id }) => selection[id]).map(({ id }) => [id, true]));

  async function save(update: (current: Survey[]) => Survey[], message: string, onSuccess: () => void) {
    if (!canManage || saving) return;
    setSaving(true);
    try {
      const next = await updateProgramSurveys(programId, update);
      setSurveys(next);
      onSuccess();
      showAlert({ type: 'success', message });
    } catch {
      showAlert({ type: 'error', message: 'Не удалось сохранить изменения' });
    } finally {
      setSaving(false);
    }
  }

  function saveSurvey(title: string, status: SurveyStatus) {
    if (!editor) return;
    const today = dayjs().format('YYYY-MM-DD');
    void save((current) => current.map((item) => item.id === editor.id
      ? { ...item, title, closedAt: status === 'closed' ? item.closedAt ?? today : null }
      : item), 'Анкета сохранена', () => setEditor(null));
  }

  function applyStatus(selected: Survey[], status: SurveyStatus) {
    const ids = new Set(selected.map(getSurveyId));
    const today = dayjs().format('YYYY-MM-DD');
    void save((current) => current.map((item) => ids.has(item.id)
      ? { ...item, closedAt: status === 'closed' ? item.closedAt ?? today : null }
      : item), status === 'closed' ? 'Анкеты закрыты' : 'Анкеты открыты', () => setSelection(noSelection));
  }

  const createButton = (
    <Button size="sm" type="fill" color="brand" iconLeft={Plus} disabled={!canManage} onClick={() => onOpenBuilder()}>
      Создать
    </Button>
  );
  const emptyList = surveys.length === 0;
  const emptyState = (
    <Plug className="survey-empty"
      title={<Text as="h2" variant={TextVariant.B1} weight={TextWeight.Semibold}>
        {emptyList ? 'Элементов пока нет' : 'Анкеты не найдены'}
      </Text>}
      subtitle={emptyList && canManage ? 'Нажмите на кнопку ниже, чтобы создать первый' : undefined}
      actionSlot={emptyList ? (canManage ? createButton : undefined) : (
        <Button size="sm" type="flat" color="inverse" onClick={controller.clearAll}>Сбросить фильтры</Button>
      )} />
  );

  return (
    <>
      <Table aria-label="Анкеты" className="surveys-table" tableClassName="surveys-grid"
        data={rows} columns={columns} filters={controller.filters} manualFiltering getRowId={getSurveyId}
        rowSelection={visibleSelection} onRowSelectionChange={(change) => {
          setSelection(typeof change === 'function' ? change(visibleSelection) : change);
        }} enableRowSelection={canManage} enableColumnResizing={false} stickyHeader bordered showToolbar
        emptyState={emptyState} popoverAction={{
          className: 'survey-bulk-bar',
          closeAriaLabel: 'Снять выделение',
          onClose: () => setSelection(noSelection),
          children: ({ selectedRows }) => {
            const selected = selectedRows.map(({ original }) => original);
            return <SurveyBulkActions selected={selected} saving={saving} onApply={(action) => applyStatus(selected, action)} />;
          },
        }}
        toolbarProps={{
          className: 'surveys-toolbar',
          showSearch: false,
          showResetFilters: false,
          middleSlot: <div className="survey-toolbar-controls">
            <div className="survey-search">
              <SearchAutocomplete aria-label="Поиск анкет" placeholder="Поиск" clearable maxLength={150}
                value={controller.searchValue} onValueChange={controller.setSearchValue}
                onClear={() => controller.setSearchValue('')} />
            </div>
            <span className="survey-count" aria-live="polite">Счетчик строк: <strong>{rows.length}</strong></span>
            {createButton}
          </div>,
        }} />
      {editor && <SurveySettings survey={editor} saving={saving} onClose={() => setEditor(null)} onSave={saveSurvey}
        onOpenBuilder={() => onOpenBuilder(editor.id)} />}
      {surveyId && <SurveyDetails survey={surveys.find(({ id }) => id === surveyId)} onClose={onCloseSurvey} />}
    </>
  );
}
