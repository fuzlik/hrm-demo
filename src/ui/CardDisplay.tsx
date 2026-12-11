import {
  Block, BlockVariant, Button, HeaderInside, InsideSidebar, Label, ListItem, Modal, Plug, ProgressBar, Separator,
  Text, TextArea, TextVariant, TextWeight, useUiController,
} from '@games-alabuga/ui-kit-dev-redesign';
import { Eye, EyeClosed, History, Lock, LockOpen, MessageCircleMore, MessageSquare, RefreshCw, Upload } from 'lucide-react';
import { useEffect, useEffectEvent, useMemo, useRef, useState, type ReactNode } from 'react';
import { programCardLibrary, resolveCardField, type CardSection, type CardSectionField, type CardTemplate } from '../demo-data/card-sections';
import { createDemoLeads, type Lead } from '../demo-data/leads';
import { getLeadFieldValue, leadCardFieldId } from '../demo-data/lead-preset-fields';
import type { DemoProgramPermission } from '../demo-data/lead-presets';
import { activeCardCorrections, visibleCardSections, type CardLibrary, type CardValues } from '../scenario/card-template';
import {
  assignedCandidateStages, candidateCommentLimit, candidateProfileRows, candidateProgramStages, candidateTemplate,
  moscowExportDate, profileFieldRestricted, profileSections,
} from '../scenario/candidate-profile';
import { isSavedValue } from '../scenario/lead-preset-selection';
import {
  candidateAction, readCandidateCard, updateCandidateCard, watchCandidateCards, type CandidateAction, type CandidateFieldState, type CandidateReview,
} from '../storage/candidate-card-values';
import { cardSectionsStorageKey, readCardTemplate } from '../storage/card-sections';
import { readCreatedCandidates } from '../storage/created-candidates';
import { CardTemplateField, validateCardField } from './CardTemplateField';
import { CandidateHistoryDialog } from './CandidateHistoryDialog';
import { ProfileCommentDialog, ProfileCommentView, ProfileMenu, ProfileSectionFilter, ProfileStagesDialog, type ProfileMenuItem } from './CandidateProfileControls';
import { downloadExcel } from './downloadExcel';
import { programHref } from './hrmNavigation';

export function CardSectionBlock({ section, actions, children, required }: {
  section: CardSection; actions?: ReactNode; children: ReactNode; required?: boolean;
}) {
  return (
    <Block className={`cards-section-block${section.hidden ? ' cards-section-hidden' : ''}`} size="md" variant={BlockVariant.Basic}>
      <div className="cards-section-header">
        <div className="cards-section-title">
          {section.hidden && (
            <Text as="span" variant={TextVariant.B2} weight={TextWeight.Medium} className="cards-section-hidden-label">
              <EyeClosed size={16} aria-hidden="true" /> Скрыто от кандидата
            </Text>
          )}
          <Text as="h2" variant={TextVariant.H2} weight={TextWeight.Semibold}>
            {section.name}{required && <span className="cards-required" aria-hidden="true"> *</span>}
          </Text>
        </div>
        {actions}
      </div>
      <Separator margin="var(--cards-section-separator-margin, 0)" />
      {children}
    </Block>
  );
}

function valueText(value: unknown): string {
  if (!isSavedValue(value)) return 'пусто';
  if (typeof value === 'boolean') return value ? 'Да' : 'Нет';
  if (value instanceof File) return value.name;
  if (Array.isArray(value)) return value.map(valueText).join(', ');
  if (typeof value === 'object' && value !== null) {
    if ('name' in value && typeof value.name === 'string') return value.name;
    return Object.values(value).map(valueText).join(', ');
  }
  return String(value);
}

function sameValue(left: unknown, right: unknown): boolean {
  if (Object.is(left, right) || !isSavedValue(left) && !isSavedValue(right)) return true;
  if (left instanceof File || right instanceof File) return false;
  if (Array.isArray(left) && Array.isArray(right)) {
    return left.length === right.length && left.every((value, i) => sameValue(value, right[i]));
  }
  return JSON.stringify(left) === JSON.stringify(right);
}

const candidateInstantFields = new Set(['select', 'stage', 'address', 'boolean', 'radio', 'checkbox', 'multiselect', 'file', 'list']);
type ProfileDialog = { kind: 'stages' } | { kind: 'comment-view'; id: string }
  | { kind: 'comment'; id: string; initial: string; remove?: boolean };

function savedProfileValues(lead: Lead, library: CardLibrary, stored: CardValues): CardValues {
  return Object.fromEntries([...library.keys()].map((id) => {
    const key = leadCardFieldId(id);
    return [id, Object.hasOwn(stored, key) ? stored[key] : Object.hasOwn(stored, id) ? stored[id] : getLeadFieldValue(lead, key)];
  }));
}

function canApproveProfile(template: CardTemplate, library: CardLibrary, stages: readonly string[], fields: Record<string, CandidateFieldState>,
  values: CardValues, review?: CandidateReview) {
  if (review?.state === 'submitted') return true;
  return profileSections(template, library, stages).length > 0
    && visibleCardSections(candidateTemplate(template, stages, fields), library, values).every((section) => section.fields.every((field) => {
      const definition = resolveCardField(field, library, 'visible');
      return definition.required === false || fields[field.catalogId]?.locked || !validateCardField(definition, values[field.catalogId]);
    }));
}

export function CardDisplay({ template, library, title, back, interactive, candidate }: {
  template: CardTemplate; library: CardLibrary; title: string; back?: ReactNode; interactive?: boolean;
  candidate?: {
    lead: Lead; programId: string; additionalHistory?: CandidateAction[];
    hr?: { name: string; canEdit: boolean; canReadHistory: boolean; can: (permission?: DemoProgramPermission) => boolean;
      onBack: () => void; note?: string };
  };
}) {
  const { showAlert } = useUiController();
  const [values, setValues] = useState<CardValues>({});
  const [fixed, setFixed] = useState<CardValues>({});
  const [inputRevision, setInputRevision] = useState(0);
  const [initial, setInitial] = useState<CardValues>({});
  const [record, setRecord] = useState<Awaited<ReturnType<typeof readCandidateCard>>>();
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'failed'>(candidate ? 'loading' : 'ready');
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [pending, setPending] = useState(false);
  const [checked, setChecked] = useState(false);
  const [submitFailed, setSubmitFailed] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [returnComments, setReturnComments] = useState<Record<string, string> | null>(null);
  const [commentId, setCommentId] = useState<string>();
  const [active, setActive] = useState<string>();
  const [sectionFilter, setSectionFilter] = useState<string[] | null>(null);
  const [profileDialog, setProfileDialog] = useState<ProfileDialog>();
  const [profilePending, setProfilePending] = useState(false);
  const sectionRefs = useRef(new Map<string, HTMLElement>());
  const fieldRefs = useRef(new Map<string, HTMLDivElement>());
  const lead = candidate?.lead;
  const programId = candidate?.programId;
  const hr = candidate?.hr;
  const isCandidate = Boolean(candidate && !hr);
  const loaded = loadState === 'ready';
  const fieldStates = record?.profile?.fields ?? {};
  const stages = assignedCandidateStages(record?.profile?.stages, template, lead?.stage ?? '');
  const effectiveTemplate = candidate ? candidateTemplate(template, stages, fieldStates) : template;
  const unlocked = (draft: CardValues) => isCandidate ? Object.fromEntries(Object.entries(draft)
    .filter(([id]) => !fieldStates[id]?.hidden && !fieldStates[id]?.locked)) : draft;
  const displayValues = { ...initial, ...unlocked(values) };
  const allSections = hr ? profileSections(template, library, stages) : visibleCardSections(effectiveTemplate, library, displayValues);
  const sections = hr && sectionFilter !== null ? allSections.filter(({ id }) => sectionFilter.includes(id)) : allSections;
  const review = record?.review;
  const viewedComment = profileDialog?.kind === 'comment-view'
    ? fieldStates[profileDialog.id]?.comment ?? review?.comments?.[profileDialog.id] : undefined;
  const comments = review?.state === 'returned' ? review.comments : undefined;
  const openComment = commentId ? comments?.[commentId] : undefined;
  const activeSection = sections.some(({ id }) => id === active) ? active : sections[0]?.id;
  const corrections = activeCardCorrections(Object.keys(comments ?? {}), sections);
  const waiting = isCandidate && (review?.state === 'submitted' || review?.state === 'approved');
  const editing = Boolean(interactive || candidate && loaded && (hr ? hr.canEdit : !waiting));
  const fixedValues = { ...initial, ...unlocked(fixed) };
  const confirmedSections = isCandidate ? visibleCardSections(effectiveTemplate, library, fixedValues) : [];
  const requirements = confirmedSections.flatMap(({ fields }) => fields.filter((field) => {
    const definition = resolveCardField(field, library);
    return definition.type !== 'sim' && definition.required !== false && !fieldStates[field.catalogId]?.locked;
  }));
  const completedFields = new Set(requirements.filter((field) => {
    const id = field.catalogId;
    const value = fixedValues[id];
    const definition = resolveCardField(field, library, 'visible');
    return corrections.includes(id) ? Object.hasOwn(fixed, id) && !sameValue(value, initial[id])
      && !validateCardField(definition, value)
      : isSavedValue(value) && !validateCardField(definition, value);
  }).map(({ id }) => id));
  const completed = completedFields.size;
  const total = requirements.length;
  const percent = total ? Math.round(completed / total * 100) : 0;
  const canSendChanges = confirmedSections.some(({ fields }) => fields.some(({ catalogId }) => Object.hasOwn(fixed, catalogId)
    && !fieldStates[catalogId]?.locked && !sameValue(fixedValues[catalogId], initial[catalogId])));
  const readyToSend = isCandidate && loaded && !waiting && canSendChanges && completed === total;
  const canHide = hr?.can('hideCardField');
  const canLock = hr?.can('lockCardField');
  const canComment = hr?.can('commentCardField');
  const canChangeStages = hr?.can('changeCardStages');

  useEffect(() => {
    if (!lead || !programId) return;
    let revision = 0;
    const profileLead = lead;
    const cardProgram = programId;
    function refresh() {
      const current = ++revision;
      void readCandidateCard(cardProgram, profileLead.id).then((saved) => {
        if (revision !== current) return;
        if (isCandidate && saved.profile?.fields) {
          const states = saved.profile.fields;
          function removeRestricted(draft: CardValues) {
            const ids = Object.keys(draft).filter((id) => !states[id]?.hidden && !states[id]?.locked);
            return ids.length === Object.keys(draft).length ? draft : Object.fromEntries(ids.map((id) => [id, draft[id]]));
          }
          setValues(removeRestricted);
          setFixed(removeRestricted);
        }
        setInitial(savedProfileValues(profileLead, library, saved.values));
        setRecord(saved);
        setLoadState('ready');
      }).catch(() => {
        if (revision === current) setLoadState('failed');
      });
    }
    const unsubscribe = watchCandidateCards(cardProgram, refresh);
    refresh();
    return () => {
      revision++;
      unsubscribe();
    };
  }, [lead, programId, library, loadAttempt, isCandidate]);

  useEffect(() => {
    if (!hr || !active || active === activeSection) return;
    setActive(activeSection);
    if (activeSection) sectionRefs.current.get(activeSection)?.scrollIntoView({ block: 'start' });
  }, [hr, active, activeSection]);

  useEffect(() => {
    if (!openComment) setCommentId(undefined);
  }, [openComment]);

  async function save(nextReview?: CandidateReview, changes = values) {
    if (!candidate || !loaded || pending) return;
    const actor = hr ? `HR — ${hr.name}` : 'Кандидат';
    setPending(true);
    try {
      const saved = await updateCandidateCard(candidate.programId, candidate.lead.id, (current) => {
        if (hr && (!hr.can('editCard') || nextReview?.state === 'returned' && !hr.can('commentCardField'))) throw new Error('Нет доступа');
        if (nextReview && current.review?.state !== record?.review?.state) {
          throw new Error('Состояние проверки изменилось');
        }
        let applied = changes;
        if (isCandidate || nextReview?.state === 'approved') {
          const currentTemplate = readCardTemplate(candidate.programId);
          const states = current.profile?.fields ?? {};
          const stages = assignedCandidateStages(current.profile?.stages, currentTemplate, candidate.lead.stage);
          const baseline = savedProfileValues(candidate.lead, library, current.values);
          if (isCandidate) {
            const allowed = candidateTemplate(currentTemplate, stages, states);
            const editableChanges = Object.fromEntries(Object.entries(changes).filter(([id]) => !states[id]?.hidden && !states[id]?.locked));
            const available = visibleCardSections(allowed, library, { ...baseline, ...editableChanges }).flatMap(({ fields }) => fields);
            applied = Object.fromEntries(available.flatMap(({ catalogId }) => Object.hasOwn(editableChanges, catalogId)
              ? [[catalogId, editableChanges[catalogId]]] : []));
            if (!Object.entries(applied).some(([id, value]) => !sameValue(value, baseline[id]))
              || !canApproveProfile(currentTemplate, library, stages, states, { ...baseline, ...applied })) {
              throw new Error('Изменились доступные для заполнения поля');
            }
          } else if (!canApproveProfile(currentTemplate, library, stages, states, baseline, current.review)) {
            throw new Error('Изменились обязательные поля');
          }
        }
        const changesById = Object.fromEntries(Object.entries(applied).map(([id, value]) => [leadCardFieldId(id), value]));
        let profile = current.profile;
        const history: CandidateAction[] = Object.entries(applied).flatMap(([id, value]) => {
          const previous = Object.hasOwn(current.values, leadCardFieldId(id)) ? current.values[leadCardFieldId(id)] : initial[id];
          if (sameValue(previous, value)) return [];
          const action = !isSavedValue(value) ? 'Очистил(а)' : isSavedValue(previous) ? 'Изменил(а)' : 'Заполнил(а)';
          return [candidateAction(actor, `${action} поле «${library.get(id)?.label ?? id}»`, `${valueText(previous)} → ${valueText(value)}`)];
        });
        if (nextReview?.state === 'submitted') {
          history.unshift(candidateAction(actor, comments ? 'Повторно отправил(а) данные на проверку' : 'Отправил(а) данные на проверку'));
        } else if (nextReview?.state === 'returned') {
          const fields = { ...profile?.fields };
          for (const [id, comment] of Object.entries(nextReview.comments ?? {})) {
            history.unshift(candidateAction(actor, `Добавил(а) комментарий к полю «${library.get(id)?.label ?? id}»`, comment));
            fields[id] = { ...fields[id], comment, commentAuthor: hr?.name };
          }
          profile = { ...profile, fields };
          history.unshift(candidateAction(actor, 'Вернул(а) данные на доработку'));
        } else if (nextReview?.state === 'approved') history.unshift(candidateAction(actor, 'Утвердил(а) данные'));

        return { ...current, profile, values: { ...current.values, ...changesById },
          review: nextReview ?? current.review, history: [...history, ...current.history] };
      });
      setRecord(saved);
      setInitial(savedProfileValues(candidate.lead, library, saved.values));
      setValues({});
      setFixed({});
      setChecked(false);
      setReturnComments(null);
      setSubmitFailed(false);
      if (hr) showAlert({ type: 'success', message: nextReview?.state === 'returned' ? 'Данные возвращены на доработку'
        : nextReview?.state === 'approved' ? 'Данные утверждены' : 'Данные карточки сохранены' });
    } catch {
      if (isCandidate) setSubmitFailed(true);
      else showAlert({ type: 'error', message: 'Не удалось сохранить данные карточки' });
    } finally {
      setPending(false);
    }
  }

  const submitAfterInput = useEffectEvent(() => {
    if (readyToSend && !pending && !submitFailed) void save({ state: 'submitted' }, unlocked(fixed));
  });
  useEffect(() => {
    submitAfterInput();
  }, [inputRevision]);

  async function changeProfile(permission: DemoProgramPermission, success: string, failure: string,
    update: Parameters<typeof updateCandidateCard>[2], eventTitle: string, eventDetail?: string) {
    if (!candidate || !hr || !loaded || profilePending) return;
    setProfilePending(true);
    try {
      const saved = await updateCandidateCard(candidate.programId, candidate.lead.id, (current) => {
        if (!hr.can(permission)) throw new Error('Нет доступа');
        const next = update(current);
        return { ...next, history: [candidateAction(`HR — ${hr.name}`, eventTitle, eventDetail), ...current.history] };
      });
      setRecord(saved);
      setProfileDialog(undefined);
      showAlert({ type: 'success', message: success });
    } catch {
      showAlert({ type: 'error', message: failure });
    } finally {
      setProfilePending(false);
    }
  }

  function changeFieldState(id: string, update: Partial<CandidateFieldState>, permission: DemoProgramPermission,
    success: string, failure: string, event: string) {
    if (!candidate) return;
    void changeProfile(permission, success, failure, (current) => {
      const savedTemplate = readCardTemplate(candidate.programId);
      const savedStages = assignedCandidateStages(current.profile?.stages, savedTemplate, candidate.lead.stage);
      if (!profileSections(savedTemplate, library, savedStages).some(({ fields }) => fields.some(({ catalogId }) => catalogId === id))) {
        throw new Error('Поле недоступно');
      }
      const previous = current.profile?.fields?.[id];
      const field = { ...previous, ...update };
      if (Object.hasOwn(update, 'comment')) field.commentAuthor = update.comment ? previous?.commentAuthor ?? hr?.name : undefined;
      const fields = { ...current.profile?.fields, [id]: field };
      let review = current.review;
      if (Object.hasOwn(update, 'comment') && review?.comments && Object.hasOwn(review.comments, id)) {
        const comments = { ...review.comments };
        if (update.comment) comments[id] = update.comment;
        else delete comments[id];
        review = { ...review, comments };
      }
      return { ...current, review, profile: { ...current.profile, fields } };
    }, `${event} «${library.get(id)?.label ?? id}»`, update.comment);
  }

  function saveComment(value: string | null) {
    if (profileDialog?.kind !== 'comment' || value !== null && (!value.trim() || [...value].length > candidateCommentLimit)) return;
    const operation = value === null ? 'Удалил(а)' : profileDialog.initial ? 'Изменил(а)' : 'Добавил(а)';
    changeFieldState(profileDialog.id, { comment: value ?? undefined }, 'commentCardField',
      value === null ? 'Комментарий удален' : 'Комментарий сохранен',
      value === null ? 'Не удалось удалить комментарий' : 'Не удалось сохранить комментарий', `${operation} комментарий к полю`);
  }

  function saveStages(selected: string[]) {
    if (!programId) return;
    const options = candidateProgramStages(programId, library);
    const next = options.filter((stage) => selected.includes(stage));
    if (!next.length || next.length === stages.length && next.every((stage) => stages.includes(stage))) return;
    void changeProfile('changeCardStages', next.length === 1 ? 'Этап выбран' : 'Этапы выбраны',
      next.length === 1 ? 'Не удалось обновить этап' : 'Не удалось обновить этапы',
      (current) => ({ ...current, profile: { ...current.profile, stages: next } }), 'Сменил(а) этапы кандидата', next.join(', '));
  }

  async function exportProfile() {
    if (!candidate || !hr || !loaded || profilePending) return;
    setProfilePending(true);
    try {
      if (!hr.can()) throw new Error('Нет доступа');
      const saved = await readCandidateCard(candidate.programId, candidate.lead.id);
      if (!hr.can()) throw new Error('Нет доступа');
      const savedTemplate = readCardTemplate(candidate.programId);
      const assigned = assignedCandidateStages(saved.profile?.stages, savedTemplate, candidate.lead.stage);
      const date = moscowExportDate(new Date());
      const rows = candidateProfileRows(candidate.lead.id, date, assigned, profileSections(savedTemplate, library, assigned), library,
        savedProfileValues(candidate.lead, library, saved.values), saved.profile?.fields ?? {}, saved.review?.comments);
      downloadExcel(`${date}_профиль_пользователя_${candidate.lead.id}.xlsx`, rows, 'Профиль кандидата');
      showAlert({ type: 'success', message: 'Данные выгружены' });
    } catch {
      showAlert({ type: 'error', message: 'Не удалось выгрузить данные кандидата' });
    } finally {
      setProfilePending(false);
    }
  }

  function confirmInput(id: string, value: unknown) {
    if (Object.hasOwn(fixed, id) && Object.is(fixed[id], value)) return;
    setFixed((current) => ({ ...current, [id]: value }));
    setInputRevision((current) => current + 1);
  }

  function renderField(field: CardSectionField, section: CardSection, hideListLabel = false) {
    const visibleDefinition = resolveCardField(field, library, 'visible');
    const definition = hr && field.recordLayout ? resolveCardField(field, library) : visibleDefinition;
    const id = field.catalogId;
    const state = fieldStates[id];
    const locked = Boolean(state?.locked);
    const hiddenInTemplate = Boolean(field.hidden || section.hidden);
    const hidden = hiddenInTemplate || Boolean(state?.hidden);
    const comment = state?.comment ?? review?.comments?.[id];
    const canOpenComment = Boolean(comment || canComment);
    const canChangeVisibility = canHide && (!hiddenInTemplate || state?.hidden);
    const lockAction = locked ? 'Разблокировать поле' : 'Заблокировать поле';
    const visibilityAction = hidden ? 'Открыть поле' : 'Скрыть поле';
    const hasFieldControls = canOpenComment || canLock || locked || canChangeVisibility || hidden;
    const correction = corrections.includes(id);
    const corrected = correction && Object.hasOwn(fixed, id) && !sameValue(fixed[id], initial[id])
      && !validateCardField(visibleDefinition, fixed[id]);
    const showAllErrors = checked && Object.hasOwn(values, id);
    return <div key={field.id} className={field.fullWidth ? 'cards-full-width-field' : undefined} onBlur={(event) => {
      const next = event.relatedTarget;
      if (isCandidate && !locked && Object.hasOwn(values, id)
        && (!event.currentTarget.contains(next) || next?.closest('[data-card-field-actions]'))) confirmInput(id, values[id]);
    }} ref={(element) => {
      if (element) fieldRefs.current.set(id, element);
      else fieldRefs.current.delete(id);
    }}>
      {isCandidate && correction && <div className="cards-correction-label">
        <Label size="xs" type="flat" color={corrected ? 'positive' : 'warning'}>
          {corrected ? 'Исправлено' : 'Требуется правка'}
        </Label>
      </div>}
      <CardTemplateField field={definition} value={displayValues[id]} compact={Boolean(hr)}
        canAddRecords={Boolean(interactive || isCandidate && !locked)} hideListLabel={hideListLabel} showAllErrors={showAllErrors}
        error={showAllErrors || isCandidate && !locked && Object.hasOwn(fixed, id) ? validateCardField(visibleDefinition, displayValues[id]) : undefined}
        actions={hr && hasFieldControls ? <div className="profile-field-controls" role="group" aria-label={`Действия поля «${definition.label}»`}>
          {canOpenComment && <span className="profile-comment-trigger" data-has-comment={Boolean(comment)}>
            <Button className="profile-field-icon" size="xs" type="ghost" color="inverse" iconOnly={MessageCircleMore}
              title={comment ? 'Посмотреть комментарий' : 'Оставить комментарий'} aria-label={`Комментарий к полю «${definition.label}»`}
              disabled={profilePending} onClick={() => setProfileDialog(comment ? { kind: 'comment-view', id } : { kind: 'comment', id, initial: '' })} />
          </span>}
          {canLock ? <Button className="profile-field-icon" size="xs" type="ghost" color="inverse" iconOnly={locked ? Lock : LockOpen}
            title={lockAction} aria-label={`${lockAction} «${definition.label}»`} aria-pressed={locked} disabled={profilePending}
            onClick={() => changeFieldState(id, { locked: !locked }, 'lockCardField',
              locked ? 'Поле успешно разблокировано' : 'Поле успешно заблокировано',
              locked ? 'Не удалось разблокировать поле' : 'Не удалось заблокировать поле',
              locked ? 'Разблокировал(а) поле' : 'Заблокировал(а) поле')} />
            : locked && <span className="profile-field-icon profile-field-status" role="img" title="Заблокировано"
              aria-label={`Заблокировано поле «${definition.label}»`}><Lock aria-hidden="true" /></span>}
          {canChangeVisibility ? <Button className="profile-field-icon" size="xs" type="ghost" color="inverse" iconOnly={hidden ? EyeClosed : Eye}
            title={visibilityAction} aria-label={`${visibilityAction} «${definition.label}»`} aria-pressed={hidden} disabled={profilePending}
            onClick={() => changeFieldState(id, { hidden: !state?.hidden }, 'hideCardField',
              hidden ? 'Поле успешно открыто' : 'Поле успешно скрыто',
              hidden ? 'Не удалось открыть поле' : 'Не удалось скрыть поле', hidden ? 'Открыл(а) поле' : 'Скрыл(а) поле')} />
            : hidden && <span className="profile-field-icon profile-field-status" role="img" title={hiddenInTemplate ? 'Скрыто в шаблоне' : 'Скрыто'}
              aria-label={`Скрыто поле «${definition.label}»`}><EyeClosed aria-hidden="true" /></span>}
        </div> : isCandidate && (locked || comments?.[id]) ? <div className="profile-field-controls" data-card-field-actions>
          {locked && <Label size="xs" type="flat" color="inverse" iconLeft={Lock}>Заблокировано</Label>}
          {comments?.[id] && <Button size="xs" type="ghost" color="inverse" iconOnly={MessageSquare}
            aria-label={`Комментарий к полю «${definition.label}»`} onClick={() => setCommentId(id)} />}
        </div> : undefined}
        simulationStatus={candidate ? 'Данные HRP недоступны' : undefined}
        onChange={editing && !pending && !(isCandidate && locked) ? (value) => {
          setValues((current) => ({ ...current, [id]: value }));
          if (isCandidate && (candidateInstantFields.has(definition.type)
            || (definition.type === 'date' || definition.type === 'datetime') && !validateCardField(visibleDefinition, value))) {
            confirmInput(id, value);
          }
        } : undefined} />
      {returnComments && definition.type !== 'sim' && <div className="cards-review-comment">
        <TextArea size="sm" label={`Комментарий к полю «${definition.label}»`} maxLength={candidateCommentLimit}
          value={returnComments[id] ?? ''} onChange={(event) => {
          setReturnComments({ ...returnComments, [id]: event.target.value });
        }} />
      </div>}
    </div>;
  }

  const profileActions: ProfileMenuItem[] = hr && loaded ? [
    ...(hr.canReadHistory ? [{ label: 'История кандидата', icon: History, action: () => {
      if (hr.can('history')) setHistoryOpen(true);
    } }] : []),
    ...(canChangeStages ? [{ label: 'Смена этапа', icon: RefreshCw, action: () => setProfileDialog({ kind: 'stages' }) }] : []),
    { label: 'Выгрузить данные', icon: Upload, action: () => { void exportProfile(); } },
  ] : [];
  const readyForApproval = hr && canApproveProfile(template, library, stages, fieldStates, initial, review);
  const emptyLabel = hr ? allSections.length ? 'Нет выбранных разделов' : 'Нет доступных полей' : 'Нет видимых полей';

  return (
    <div className={`cards-layout${isCandidate ? ' cards-layout-candidate' : ''}${hr ? ' cards-layout-hr' : ''}`}>
      {hr && lead && <HeaderInside className="profile-header"
        title={<span role="heading" aria-level={1} aria-label={title} aria-description={lead.name}>{lead.name || 'Кандидат'}</span>}
        subtitle={<>ID: <span>{lead.id}</span></>}
        onBackClick={hr.onBack} showNotification={false} showActionButton={false}
        topSlot={loaded && stages.length > 0 && <ul className="profile-stages" aria-label="Этапы кандидата">
          {stages.map((stage) => <li key={stage}>
            <Label size="sm" type="flat" color="inverse" rounded>{stage}</Label>
          </li>)}
        </ul>}
      />}
      <InsideSidebar className="cards-inside-sidebar"
        title={<Text variant={TextVariant.H3} weight={TextWeight.Semibold}>Разделы</Text>}
        actionSlot={hr && allSections.length > 0 ? <ProfileSectionFilter sections={allSections} selected={sectionFilter} onChange={setSectionFilter} /> : undefined}
        slotContent={sections.length ? <nav className="cards-sections-nav" aria-label={hr ? 'Разделы профиля' : 'Видимые разделы'}>
          {sections.map((section) => {
            if (hr) {
              const restricted = section.fields.filter(({ catalogId }) => profileFieldRestricted(section, catalogId, fieldStates)).length;
              return <ListItem key={section.id} asChild size="sm" className="profile-section-link" selected={activeSection === section.id}
                visualSelected={activeSection === section.id} aria-pressed={undefined}>
                <a href={`#profile-section-${section.id}`} aria-current={section.id === activeSection ? 'location' : undefined}
                  onClick={(event) => {
                    event.preventDefault();
                    setActive(section.id);
                    sectionRefs.current.get(section.id)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
                  }}><span className="profile-section-name">{section.name}</span>
                    <Label className="profile-section-count" size="xs" type="flat" color="inverse" rounded>
                      {restricted} / {section.fields.length}
                    </Label>
                  </a>
              </ListItem>;
            }
            const count = requirements.filter((field) => section.fields.some(({ id }) => id === field.id));
            const filled = count.filter(({ id }) => completedFields.has(id)).length;
            return <ListItem key={section.id} size="sm" title={count.length ? `${section.name} · ${filled}/${count.length}` : section.name}
            selected={section.id === activeSection} visualSelected={section.id === activeSection} wrapText={false}
            onClick={() => {
              setActive(section.id);
              sectionRefs.current.get(section.id)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
            }} />;
          })}
        </nav> : <div className="cards-sections-empty"><Plug subtitle={hr ? emptyLabel : 'Нет видимых разделов'} /></div>}
        bottomSlotAction={hr ? <div className="profile-sidebar-actions"><ProfileMenu items={profileActions} disabled={profilePending} /></div> : back}
      />
      <div className="cards-content">
        {!hr && <header className="cards-toolbar">
          <Text as="h1" variant={TextVariant.H2} weight={TextWeight.Semibold}>{title}</Text>
        </header>}
        {hr?.note && <p className="profile-exclusion-note">{hr.note}</p>}
        {hr?.canEdit && loaded && (Object.keys(values).length > 0 || returnComments
          || canComment && review?.state === 'submitted' || readyForApproval && review?.state !== 'approved') && (
          <div className="cards-review-actions profile-review-actions">
            {Object.keys(values).length > 0 && <Button size="sm" type="fill" color="brand" disabled={pending}
              loading={pending} onClick={() => {
                if (allSections.some((section) => section.fields.some((field) => Object.hasOwn(values, field.catalogId)
                  && validateCardField(resolveCardField(field, library, 'visible'), displayValues[field.catalogId])))) {
                  setChecked(true);
                  return;
                }
                void save();
              }}>Сохранить данные</Button>}
            {hr.canEdit && canComment && review?.state === 'submitted' && !returnComments
              && <Button size="sm" type="flat" color="inverse" disabled={pending} onClick={() => setReturnComments({})}>Вернуть на доработку</Button>}
            {hr.canEdit && readyForApproval && review?.state !== 'approved' && !returnComments
              && <Button size="sm" type="flat" color="brand" disabled={pending} onClick={() => void save({ state: 'approved' }, {})}>Утвердить и отправить дальше</Button>}
            {returnComments && <>
              <Button size="sm" type="flat" color="inverse" onClick={() => setReturnComments(null)}>Отмена</Button>
              <Button size="sm" type="fill" color="brand" disabled={pending || !Object.values(returnComments).some((text) => text.trim())}
                onClick={() => void save({ state: 'returned', comments: Object.fromEntries(Object.entries(returnComments)
                  .filter(([, text]) => text.trim()).map(([id, text]) => [id, text.trim()])) }, {})}>Отправить замечания</Button>
            </>}
          </div>
        )}
        {isCandidate && loaded && <section className="cards-review-status" aria-live="polite">
          {waiting ? <>
            <h2>{review?.state === 'approved' ? 'Данные проверены' : 'Дождитесь результатов проверки'}</h2>
            {review?.state === 'submitted' && <p>Ваши данные отправлены. Ожидайте, пока мы их проверим</p>}
          </> : <>
            <h2>{comments ? 'HR вернул данные на доработку' : 'Процесс заполнения документов'}</h2>
            <p>{comments ? 'Откройте комментарии у выделенных элементов и внесите правки' : 'Заполните поля и прикрепите нужные документы'}</p>
            <div className="cards-review-progress">
              <ProgressBar progress={percent} status="loading" showStatusLabel={false} role="progressbar"
                aria-label="Прогресс заполнения" aria-valuenow={percent} />
              <span>{completed}/{total} · {percent}%</span>
            </div>
            {pending && <p>Отправляем данные на проверку…</p>}
            {submitFailed && <p>Не удалось отправить данные. <Button size="xs" type="flat" color="brand"
              disabled={!readyToSend || pending} onClick={() => void save({ state: 'submitted' }, unlocked(fixed))}>Повторить</Button></p>}
          </>}
        </section>}
        {!loaded ? <div className="cards-empty-stage">
          {loadState === 'loading' ? <p role="status">Загружаем данные карточки…</p> : (
            <Plug title="Не удалось загрузить данные карточки"
              actionSlot={<Button size="sm" type="flat" color="brand" onClick={() => {
                setLoadState('loading');
                setLoadAttempt((attempt) => attempt + 1);
              }}>Повторить</Button>} />
          )}
        </div> : sections.length ? <div className="cards-section-stage">
          {isCandidate && corrections.length > 0 && <aside className="cards-corrections" aria-label="Запрошенные правки">
            <strong>Запрошенные правки</strong>
            <div>{corrections.map((id) => <Button key={id} size="xs" type="flat" color="inverse" onClick={() => {
              const field = fieldRefs.current.get(id);
              field?.scrollIntoView({ block: 'center', behavior: 'smooth' });
              field?.querySelector<HTMLElement>('input:enabled, textarea:enabled, [role="combobox"]:enabled, button:enabled')
                ?.focus({ preventScroll: true });
            }}>{library.get(id)?.label ?? id}</Button>)}</div>
          </aside>}
          {sections.map((section) => {
            const fields = [...section.fields].sort((a, b) => a.position - b.position);
            const columnFields = fields.filter(({ fullWidth }) => !fullWidth);
            const listField = section.repeatable ? fields[0] : undefined;
            return (
              <section className="cards-section-anchor" key={section.id} id={hr ? `profile-section-${section.id}` : undefined} aria-label={section.name} ref={(element) => {
                if (element) sectionRefs.current.set(section.id, element);
                else sectionRefs.current.delete(section.id);
              }}>
                <CardSectionBlock section={section} required={listField && resolveCardField(listField, library).required !== false}>
                  {listField ? renderField(listField, section, true) : <div className="cards-section-fields">
                    {columnFields.length > 0 && [0, 1].map((column) => <div key={column} className="cards-field-column">
                      {columnFields.filter(({ position }) => position % 2 === column).map((field) => renderField(field, section))}
                    </div>)}
                    {fields.filter(({ fullWidth }) => fullWidth).map((field) => renderField(field, section))}
                  </div>}
                </CardSectionBlock>
              </section>
            );
          })}
        </div> : <div className="cards-empty-stage"><Plug title={emptyLabel} /></div>}
      </div>
      {openComment && <Modal open size="sm" title="Комментарий от HR-сотрудника"
        onOpenChange={(open) => { if (!open) setCommentId(undefined); }}
        bottomSlot={<Button size="sm" type="fill" color="brand" onClick={() => setCommentId(undefined)}>Понятно</Button>}>
        <p className="profile-comment-text">{openComment}</p>
      </Modal>}
      {historyOpen && hr?.canReadHistory && lead && (
        <CandidateHistoryDialog name={String(getLeadFieldValue(lead, 'name') || 'Кандидат')}
          actions={[...record?.history ?? [], ...candidate?.additionalHistory ?? []]
            .sort((left, right) => right.at.localeCompare(left.at))} onClose={() => setHistoryOpen(false)} />
      )}
      {profileDialog?.kind === 'stages' && programId && <ProfileStagesDialog options={candidateProgramStages(programId, library)}
        stages={stages} pending={profilePending} onClose={() => setProfileDialog(undefined)} onSave={saveStages} />}
      {profileDialog?.kind === 'comment-view' && viewedComment && <ProfileCommentView comment={viewedComment}
        author={fieldStates[profileDialog.id]?.commentAuthor} pending={profilePending} onClose={() => setProfileDialog(undefined)}
        onEdit={canComment ? () => setProfileDialog({ kind: 'comment', id: profileDialog.id, initial: viewedComment }) : undefined}
        onDelete={canComment ? () => setProfileDialog({ kind: 'comment', id: profileDialog.id, initial: viewedComment, remove: true }) : undefined} />}
      {profileDialog?.kind === 'comment' && <ProfileCommentDialog key={profileDialog.id} comment={profileDialog.initial} remove={profileDialog.remove}
        pending={profilePending} onClose={() => setProfileDialog(undefined)} onSave={saveComment}
        onDelete={() => setProfileDialog({ ...profileDialog, remove: true })} />}
    </div>
  );
}

export function CandidateCardPage({ programId, candidateId }: { programId: string; candidateId: string }) {
  const [template, setTemplate] = useState(() => readCardTemplate(programId));
  const library = useMemo(() => programCardLibrary(programId), [programId]);
  const lead = useMemo(() => [...readCreatedCandidates(programId), ...createDemoLeads(programId)]
    .find(({ id }) => id === candidateId), [programId, candidateId]);

  useEffect(() => {
    function refresh(event: StorageEvent) {
      if (event.key === null || event.key === cardSectionsStorageKey(programId)) setTemplate(readCardTemplate(programId));
    }
    window.addEventListener('storage', refresh);
    return () => window.removeEventListener('storage', refresh);
  }, [programId]);

  const back = <Button asChild size="sm" type="flat" color="inverse">
    <a href={programHref(programId)}>К лидам</a>
  </Button>;
  if (!lead) return <div className="cards-empty-stage"><Plug title="Кандидат не найден" actionSlot={back} /></div>;
  return <CardDisplay template={template} library={library} title="Карточка кандидата" back={back}
    candidate={{ lead, programId }} />;
}
