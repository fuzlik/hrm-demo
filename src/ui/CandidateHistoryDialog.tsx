import {
  Button, Card, DateRange, FilterList, Label, Modal, ModalType, Popover, SearchAutocomplete, Separator,
  Text, TextColor, TextShade, TextVariant, TextWeight, type DateRangeValue, type FilterListGroup, type LabelColor,
} from '@games-alabuga/ui-kit-dev-redesign';
import { Check, ChevronDown, ChevronLeft, Eye, EyeClosed, Funnel, History, Lock, LockOpen, MessageCircleMore, Plus, Trash2, X, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import type { CandidateAction } from '../storage/candidate-card-values';

const moscow = { timeZone: 'Europe/Moscow' };
const dayKey = new Intl.DateTimeFormat('sv-SE', moscow);
const dayLabel = new Intl.DateTimeFormat('ru-RU', { ...moscow, day: 'numeric', month: 'long' });
const yearLabel = new Intl.DateTimeFormat('ru-RU', { ...moscow, year: 'numeric' });
const timeLabel = new Intl.DateTimeFormat('ru-RU', { ...moscow, hour: '2-digit', minute: '2-digit' });

const roles = [{ value: 'candidate', label: 'Кандидат' }, { value: 'hr', label: 'HR' }, { value: 'system', label: 'Система' }];
const events: { value: string; label: string; pattern: RegExp; icon?: LucideIcon; color?: LabelColor }[] = [
  { value: 'filled', label: 'Заполнено поле', pattern: /^Заполнил/iu },
  { value: 'cleared', label: 'Очищено поле', pattern: /^Очистил/iu, icon: Trash2, color: 'danger' },
  { value: 'changed', label: 'Изменено поле', pattern: /^Изменил\(а\) поле/iu },
  { value: 'submitted', label: 'Отправлена анкета', pattern: /отправил\(а\).*(анкету|на проверку)/iu, icon: Check, color: 'positive' },
  { value: 'created', label: 'Создан кандидат', pattern: /^Создал/iu },
  { value: 'stage', label: 'Изменён этап', pattern: /^Сменил.*этап|^Этап/iu },
  { value: 'assigned', label: 'Назначен ответственный HR', pattern: /(Назначил|Сменил).*ответственн/iu },
  { value: 'transfer', label: 'Перенос кандидата', pattern: /Перенес.*программ/iu },
  { value: 'comment', label: 'Комментарий к полю', pattern: /комментарий/iu, icon: MessageCircleMore, color: 'brand' },
  { value: 'locked', label: 'Заблокировано поле', pattern: /^Заблокировал|^Поле успешно заблокировано/iu, icon: Lock, color: 'inverse' },
  { value: 'unlocked', label: 'Разблокировано поле', pattern: /^Разблокировал|^Поле успешно разблокировано/iu, icon: LockOpen, color: 'inverse' },
  { value: 'hidden', label: 'Скрыто поле', pattern: /^Скрыл|^Поле успешно скрыто/iu, icon: EyeClosed, color: 'inverse' },
  { value: 'shown', label: 'Открыто поле', pattern: /^Открыл|^Поле успешно открыто/iu, icon: Eye, color: 'inverse' },
  { value: 'returned', label: 'Возврат на доработку', pattern: /вернул.*доработку/iu, icon: MessageCircleMore, color: 'brand' },
  { value: 'approved', label: 'Утверждены данные', pattern: /^Утвердил/iu, icon: Check, color: 'positive' },
  { value: 'excluded', label: 'Исключение кандидата', pattern: /исключ(ил|ен|ён)/iu, icon: X, color: 'danger' },
  { value: 'sending', label: 'Отправка данных в 1С', pattern: /запусти.*отправк.*1[СC]|^Отправка данных в 1[СC]/iu },
  { value: 'sent', label: 'Данные отправлены в 1С', pattern: /данные отправлены в 1[СC]/iu, icon: Check, color: 'positive' },
  { value: 'sendError', label: 'Ошибка отправки данных в 1С', pattern: /(не удалось отправить|ошибка отправки).*1[СC]/iu, icon: X, color: 'danger' },
  { value: 'verified', label: 'Данные прошли проверку в 1С', pattern: /данные прошли проверку.*1[СC]/iu, icon: Check, color: 'positive' },
  { value: 'verifyError', label: 'Данные не прошли проверку в 1С', pattern: /не прошли проверку.*1[СC]/iu, icon: X, color: 'danger' },
];
const eventGroups: FilterListGroup<string>[] = [
  { label: 'Кандидат', options: events.slice(0, 4) },
  { label: 'HR', options: events.slice(4, 17) },
  { label: 'Система', options: events.slice(17) },
];

type HistoryFilters = { dates: DateRangeValue; roles: string[]; events: string[] };
const emptyFilters: HistoryFilters = { dates: {}, roles: [], events: [] };

function dateBound(value: DateRangeValue['start']) {
  if (!value) return '';
  if (!(value instanceof Date)) return value.format('YYYY-MM-DD');
  return [value.getFullYear(), value.getMonth() + 1, value.getDate()].map((part) => String(part).padStart(2, '0')).join('-');
}

function filterCount({ dates, roles, events }: HistoryFilters) {
  return Number(Boolean(dates.start || dates.end)) + Number(Boolean(roles.length)) + Number(Boolean(events.length));
}

function actorRole(actor: string) {
  if (/^HR(?:$|[\s—-])/iu.test(actor)) return 'hr';
  return actor === 'Система' ? 'system' : 'candidate';
}

function HistoryFacet({ label, groups, value, onChange, wide }: {
  label: string; groups: FilterListGroup<string>[]; value: string[]; onChange: (value: string[]) => void; wide?: boolean;
}) {
  const [query, setQuery] = useState('');
  const search = query.trim().toLocaleLowerCase('ru');
  const options = groups.flatMap((group) => group.options);
  const visible = groups.map((group) => ({ ...group, options: group.options.filter(({ label }) =>
    String(label).toLocaleLowerCase('ru').includes(search)) })).filter((group) => group.options.length);
  const visibleValues = new Set(visible.flatMap(({ options }) => options.map(({ value }) => value)));

  return <Popover onOpenChange={(open) => { if (!open) setQuery(''); }}>
    <div className={`candidate-history-facet${value.length ? ' candidate-history-facet-filled' : ''}`}>
      <Popover.Trigger>
        <button type="button" className="candidate-history-facet-trigger">
          {label}<ChevronDown size={16} aria-hidden="true" />
        </button>
      </Popover.Trigger>
      {value.length > 0 && <div className="candidate-history-chips">
        {options.filter((option) => value.includes(option.value)).map((option) => (
          <button type="button" key={option.value} aria-label={`Убрать «${option.label}»`}
            onClick={() => onChange(value.filter((current) => current !== option.value))}>
            {option.label}<X size={14} aria-hidden="true" />
          </button>
        ))}
      </div>}
    </div>
    <Popover.Content matchTriggerWidth={false} aria-label={label} align="start">
      <Popover.Surface className={`candidate-history-facet-menu${wide ? ' candidate-history-facet-menu-wide' : ''}`}>
        <SearchAutocomplete aria-label={`Поиск · ${label}`} placeholder="Поиск" value={query} onValueChange={setQuery} clearable />
        {visible.length ? <FilterList size="sm" showSelectAll selectAllLabel="Выбрать всё" groups={visible}
          value={value.filter((item) => visibleValues.has(item))}
          onChange={(selected) => onChange([...value.filter((item) => !visibleValues.has(item)), ...selected])} />
          : <p className="candidate-history-empty">Ничего не найдено</p>}
      </Popover.Surface>
    </Popover.Content>
  </Popover>;
}

export function CandidateHistoryDialog({ name, actions, onClose }: {
  name: string; actions: CandidateAction[]; onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState(emptyFilters);
  const [draft, setDraft] = useState<HistoryFilters>();
  const search = query.trim().toLocaleLowerCase('ru');
  const count = filterCount(filters);
  const start = dateBound(filters.dates.start);
  const end = dateBound(filters.dates.end);
  const days = new Map<string, { action: CandidateAction; date: Date; icon: LucideIcon; color: LabelColor }[]>();
  for (const action of actions) {
    const date = new Date(action.at);
    if (!Number.isFinite(date.getTime())) continue;
    const day = dayKey.format(date);
    const event = events.find(({ pattern }) => pattern.test(action.title));
    if (start && day < start || end && day > end || filters.roles.length && !filters.roles.includes(actorRole(action.actor))
      || filters.events.length && (!event || !filters.events.includes(event.value))
      || search && ![action.title, action.detail, action.actor].some((value) => value?.toLocaleLowerCase('ru').includes(search))) continue;
    const entries = days.get(day) ?? [];
    entries.push({ action, date, icon: event?.icon ?? (event ? Plus : History), color: event?.color ?? (event ? 'brand' : 'inverse') });
    days.set(day, entries);
  }

  const title = draft ? 'Фильтры для истории кандидата' : 'История действий по кандидату';
  const draftStart = dateBound(draft?.dates.start);
  const draftEnd = dateBound(draft?.dates.end);
  const reversed = Boolean(draftStart && draftEnd && draftStart > draftEnd);
  const clean = !draft || (!filterCount(draft) && !count);
  return <Modal open type={ModalType.iceBox} size="sm" className="cards-history-modal candidate-history-modal" withBodyPadding={false}
    title={<div className="candidate-history-title">
      {draft && <Button size="xs" type="flat" color="inverse" iconOnly={ChevronLeft} aria-label="Назад к истории" onClick={() => setDraft(undefined)} />}
      <Text as="h2" variant={TextVariant.H3} weight={TextWeight.Semibold} className="cards-history-title">{title}</Text>
    </div>}
    subtitle={!draft ? name : undefined} showCloseButton={!draft} closeOnEscape={!draft}
    onOpenChange={(open) => { if (!open) { if (draft) setDraft(undefined); else onClose(); } }}
    headBottomSlot={!draft && <div className="candidate-history-toolbar">
      <SearchAutocomplete aria-label="Поиск по действиям" placeholder="Поиск по действиям" value={query} onValueChange={setQuery} clearable />
      <div className="candidate-history-filter-trigger">
        <Button size="sm" type="flat" color="inverse" iconOnly={Funnel} aria-label="Фильтры истории"
          aria-description={count ? `Применено фильтров: ${count}` : undefined} onClick={() => setDraft(filters)} />
        {count > 0 && <Label className="candidate-history-filter-count" color="warning" size="xs" type="fill" rounded aria-hidden="true">{count}</Label>}
      </div>
    </div>}
    actionSlot={draft && <div className="cards-dialog-actions profile-dialog-actions">
      <Button size="sm" type="flat" color="inverse" onClick={() => setDraft(emptyFilters)}>Очистить</Button>
      <Button size="sm" type="fill" color="brand" disabled={clean || reversed} onClick={() => { setFilters(draft); setDraft(undefined); }}>Применить</Button>
    </div>}>
    {draft ? <div className="candidate-history-filters">
      <DateRange size="md" placeholderStart="Дата начала" placeholderEnd="Дата окончания" value={draft.dates}
        onChange={(dates) => setDraft({ ...draft, dates })} startError={reversed} endError={reversed} />
      <HistoryFacet label="Кто сделал" groups={[{ options: roles }]} value={draft.roles} onChange={(roles) => setDraft({ ...draft, roles })} />
      <HistoryFacet label="Что сделал" groups={eventGroups} value={draft.events} onChange={(events) => setDraft({ ...draft, events })} wide />
    </div> : <div className="cards-history-list">
      {!days.size && <p className="candidate-history-empty">{actions.length ? 'Ничего не найдено' : 'Действий пока нет'}</p>}
      {[...days].map(([day, entries]) => <section key={day} className="cards-history-day">
        <div className="cards-history-day-heading">
          <Separator margin="0" aria-hidden="true" />
          <Text as="h3" variant={TextVariant.B2} weight={TextWeight.Medium}>{`${dayLabel.format(entries[0].date)}, ${yearLabel.format(entries[0].date)}`}</Text>
          <Separator margin="0" aria-hidden="true" />
        </div>
        <ol>{entries.map(({ action, date, icon, color }) => <li key={action.id}>
          <Card size="sm" variant="secondary" className="cards-history-event">
            <div className="cards-history-event-head">
              <Label className="cards-history-icon" iconOnly={icon} type="flat" size="xs" color={color} rounded aria-hidden="true" />
              <Text as="span" variant={TextVariant.B3} weight={TextWeight.Medium} color={TextColor.Basic} shade={TextShade.Complementary}>{action.actor}</Text>
              <time dateTime={action.at}>{timeLabel.format(date)}</time>
            </div>
            <div className="cards-history-event-body">
              <Text as="p" variant={TextVariant.B1} weight={TextWeight.Medium}>{action.title}</Text>
              {action.detail && <Text as="p" variant={TextVariant.B2} weight={TextWeight.Medium} color={TextColor.Basic}
                shade={TextShade.Complementary}>{action.detail}</Text>}
            </div>
          </Card>
        </li>)}</ol>
      </section>)}
    </div>}
  </Modal>;
}
