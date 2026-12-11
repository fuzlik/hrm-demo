import {
  Button, IconButton, InsideSidebar, Label, ListItem,
  Plug, Segmented, Text, TextColor, TextShade, TextVariant, TextWeight, useUiController,
} from '@games-alabuga/ui-kit-dev-redesign';
import {
  ArrowLeft, Calendar, Eye, EyeOff, FolderGit2, FolderInput,
  GitBranch, GripVertical, History, Maximize2, Minimize2, Pencil, Plus, Trash, UserRound,
} from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import { createCardSection, createCardSectionField, programCardLibrary, resolveCardField, sectionCounter,
  type CardAnswer, type CardLibraryField, type CardRule, type CardSection, type CardSectionField, type CardTemplate } from '../demo-data/card-sections';
import { availableCardStages, cardAnswer, cardRuleSources, moveCardField, nextFirstColumnPosition,
  sectionNameError, trimCardStages, type CardTarget, type CardValues } from '../scenario/card-template';
import { cardSectionsStorageKey, readCardTemplate, readCardTemplateHistory, unreadCardDeletions, writeCardTemplate } from '../storage/card-sections';
import { AddCardFieldsModal } from './AddCardFieldsModal';
import { CardConfirmation, CardMoveDialog, CardRuleDialog } from './CardTemplateDialogs';
import { CardTemplateHistoryDialog } from './CardTemplateHistoryDialog';
import { CardDisplay, CardSectionBlock } from './CardDisplay';
import { CardTemplateField } from './CardTemplateField';
import { CardMenu, EditorFileField } from './CardEditorControls';
import { CreateSectionModal } from './CreateSectionModal';
import { CardFieldDragHandle, startCardFieldDrag } from './CardFieldDragHandle';
import { movePresetItem } from './LeadPresetOrderList';
import { RepeatableSectionFields } from './RepeatableSectionFields';

type FieldLocation = Required<CardTarget>;
type CardFieldDrag = { source: FieldLocation; hovered?: FieldLocation };
type CardDialog = { kind: 'name'; sectionId?: string }
  | { kind: 'library' | 'move'; target: FieldLocation }
  | { kind: 'rule'; target: CardTarget }
  | { kind: 'history' }
  | { kind: 'confirm'; title: string; label: string; apply: () => void };

const fieldDragType = 'application/x-hrm-card-field';
const sectionDragType = 'application/x-hrm-card-section';
const cardAnswerOptions: { value: CardAnswer; label: string }[] = [
  { value: 'yes', label: 'Да' }, { value: 'no', label: 'Нет' },
];
const disabledCardAnswerOptions = cardAnswerOptions.map((option) => ({ ...option, disabled: true }));
const sectionAnchorId = (id: string) => `card-section-${id}`;
const sectionAnchorHref = (id: string) => `#${encodeURIComponent(sectionAnchorId(id))}`;
const fieldPreviewId = (id: string) => `cards-field-preview-${id}`;
const fieldGripId = (id: string) => `cards-field-grip-${id}`;

function sameFieldLocation(left: FieldLocation | undefined, right: FieldLocation) {
  return left?.sectionId === right.sectionId && left.position === right.position;
}

function CardRuleMark({ rule, names, id }: { rule: CardRule; names: ReadonlyMap<string, string>; id?: string }) {
  const name = names.get(rule.source);
  const text = name ? `${name} · ${rule.answers.map((answer) => answer === 'yes' ? 'Да' : 'Нет').join(' или ')}` : 'Вопрос удалён из шаблона';
  return <small id={id} title={id ? text : undefined} className={id ? 'cards-field-rule-hint' : 'cards-rule-mark'}>
    {!id && <GitBranch size={13} aria-hidden="true" />}
    {text}
  </small>;
}

export function ProgramCards({ programId, user, canEdit, onDirtyChange }: {
  programId: string; user: { id: string; name: string }; canEdit: boolean; onDirtyChange: (dirty: boolean) => void;
}) {
  const { showAlert } = useUiController();
  const library = useMemo(() => programCardLibrary(programId), [programId]);
  const [saved, setSaved] = useState(() => readCardTemplate(programId));
  const [draft, setDraft] = useState(saved);
  const [dirty, setDirty] = useState(false);
  const [preview, setPreview] = useState(false);
  const [values, setValues] = useState<CardValues>({});
  const [openedField, setOpenedField] = useState<string | null>();
  const [active, setActive] = useState<string>();
  const [dialog, setDialog] = useState<CardDialog>();
  const [fieldDrag, setFieldDrag] = useState<CardFieldDrag>();
  const sectionDrag = useRef<string | null>(null);
  const clearedSections = useRef(new Map<string, Set<string>>());
  const sectionViewport = useRef<HTMLDivElement>(null);
  const pendingAnchor = useRef(window.location.hash);
  const scrollAnchor = useRef<{ id: string; top: number } | undefined>(undefined);
  const sections = draft.sections;
  const fields = sections.flatMap((section) => section.fields);
  const definitions = fields.map((field) => resolveCardField(field, library));
  const firstRepeatingField = fields.find(({ catalogId, hidden }) => {
    const definition = library.get(catalogId);
    return !hidden && definition?.type === 'list' && definition.itemFields?.length;
  });
  const expandedFieldId = openedField === undefined ? firstRepeatingField?.id : openedField;
  const names = new Map(definitions.map(({ id, label }) => [id, label]));
  const ruleSourceIds = definitions.filter(({ type }) => type === 'boolean').map(({ id }) => id);
  const activeId = sections.some(({ id }) => id === active) ? active : sections[0]?.id;

  const scrollToSection = useCallback((id: string, focus = false) => {
    const viewport = sectionViewport.current;
    const target = document.getElementById(sectionAnchorId(id));
    if (!viewport || !target || target.parentElement !== viewport) return;

    if (focus) target.focus({ preventScroll: true });
    const top = viewport.scrollTop + target.getBoundingClientRect().top - viewport.getBoundingClientRect().top;
    viewport.scrollTo({ top, behavior: 'instant' });
    // Keep the requested anchor current even if a short section cannot reach the top.
    scrollAnchor.current = { id, top: viewport.scrollTop };
    setActive(id);
  }, []);

  const syncVisibleSection = useCallback(() => {
    const viewport = sectionViewport.current;
    if (!viewport) return;
    const bounds = viewport.getBoundingClientRect();
    const top = bounds.top + 8;
    const anchor = scrollAnchor.current;
    if (anchor && Math.abs(viewport.scrollTop - anchor.top) < 1) {
      const target = document.getElementById(sectionAnchorId(anchor.id));
      if (target?.parentElement === viewport) {
        const anchorTop = target.getBoundingClientRect().top;
        if (anchorTop >= bounds.top - 1 && anchorTop < bounds.bottom) return;
      }
    }

    scrollAnchor.current = undefined;
    const bottom = viewport.scrollHeight - viewport.clientHeight;
    let current = viewport.firstElementChild;
    if (bottom > 1 && viewport.scrollTop >= bottom - 1) {
      current = viewport.lastElementChild;
    } else {
      for (const section of viewport.children) {
        if (section.getBoundingClientRect().top > top) break;
        current = section;
      }
    }
    setActive(current?.getAttribute('data-section-id') ?? undefined);
  }, []);

  useLayoutEffect(() => {
    if (!sectionViewport.current) return;
    const requested = sections.find(({ id }) => sectionAnchorHref(id) === pendingAnchor.current);
    pendingAnchor.current = '';
    if (requested) scrollToSection(requested.id);
    else syncVisibleSection();
  }, [canEdit, preview, sections, scrollToSection, syncVisibleSection]);

  useEffect(() => {
    if (!canEdit) return;
    try {
      const removed = unreadCardDeletions(programId, user.id);
      if (removed.length) showAlert({
        type: 'info',
        message: removed.length === 1
          ? `Поле „${removed[0].name}“ удалено в 1С и исключено из шаблона`
          : `Из шаблона исключены поля, удалённые в 1С: ${removed.map(({ name }) => name).join(', ')}`,
      });
    } catch {
      showAlert({ type: 'error', message: 'Не удалось сохранить уведомление об удалённых полях' });
    }
  }, [programId, user.id, canEdit, showAlert]);

  useEffect(() => {
    function refresh(event: StorageEvent) {
      if (event.key !== null && event.key !== cardSectionsStorageKey(programId)) return;
      const next = readCardTemplate(programId);
      setSaved(next);
      if (!dirty) setDraft(next);
    }
    window.addEventListener('storage', refresh);
    return () => window.removeEventListener('storage', refresh);
  }, [programId, dirty]);

  useEffect(() => {
    if (!canEdit || !dirty) return;
    function warnBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = true;
    }

    onDirtyChange(true);
    window.addEventListener('beforeunload', warnBeforeUnload);
    return () => {
      onDirtyChange(false);
      window.removeEventListener('beforeunload', warnBeforeUnload);
    };
  }, [canEdit, dirty, onDirtyChange]);

  function updateSections(next: CardSection[], visibleStages = draft.visibleStages) {
    setDraft(trimCardStages({ sections: next, visibleStages }, library));
    setDirty(true);
  }

  function editSection(id: string, change: (section: CardSection) => CardSection) {
    updateSections(sections.map((section) => section.id === id ? change(section) : section));
  }

  function clearSection(section: CardSection) {
    const cleared = clearedSections.current.get(section.id) ?? new Set<string>();
    section.fields.forEach(({ catalogId }) => cleared.add(catalogId));
    clearedSections.current.set(section.id, cleared);
    editSection(section.id, (entry) => ({ ...entry, fields: [] }));
  }

  function editField(target: FieldLocation, change: (field: CardSectionField) => CardSectionField) {
    editSection(target.sectionId, (section) => ({
      ...section, fields: section.fields.map((field) => field.position === target.position ? change(field) : field),
    }));
  }

  function save() {
    try {
      const next = writeCardTemplate(programId, draft, user.name, clearedSections.current);
      clearedSections.current.clear();
      setSaved(next);
      setDraft(next);
      setDirty(false);
      showAlert({ type: 'success', message: 'Шаблон сохранён' });
    } catch {
      showAlert({ type: 'error', message: 'Не удалось сохранить шаблон' });
    }
  }

  function moveField(from: FieldLocation, to: FieldLocation, placeInColumn = false) {
    const result = moveCardField(sections, from, to, placeInColumn);
    if (result.error) {
      showAlert({ type: 'error', message: result.error });
      return;
    }
    if (result.sections) {
      updateSections(result.sections);
      showAlert({ type: 'success', message: 'Поле перемещено' });
    }
    setDialog(undefined);
  }

  function confirm(title: string, label: string, apply: () => void, message: string) {
    setDialog({ kind: 'confirm', title, label, apply: () => {
      apply();
      setDialog(undefined);
      showAlert({ type: 'success', message });
    } });
  }

  function acceptsDrop(event: DragEvent, type: string) {
    if (!event.dataTransfer.types.includes(type)) return false;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    return true;
  }

  function startFieldDrag(event: DragEvent, source: FieldLocation, id: string) {
    startCardFieldDrag(event, fieldDragType, id);
    setFieldDrag({ source });
  }

  function fieldDropTarget(target: FieldLocation, drop: (source: FieldLocation) => void) {
    if (!fieldDrag || sameFieldLocation(fieldDrag.source, target)) return {};
    const { source } = fieldDrag;
    const highlighted = sameFieldLocation(fieldDrag.hovered, target);

    function highlight(event: DragEvent) {
      if (!acceptsDrop(event, fieldDragType)) return;
      event.stopPropagation();
      if (!highlighted) setFieldDrag({ source, hovered: target });
    }

    return {
      'data-drop-target': highlighted || undefined,
      // Upload zones consume drag events, so handle field moves before they reach the uploader.
      onDragEnterCapture: highlight,
      onDragOverCapture: highlight,
      onDragLeaveCapture: (event: DragEvent) => {
        if (!event.dataTransfer.types.includes(fieldDragType)) return;
        event.stopPropagation();
        if (event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget)) return;
        setFieldDrag((current) => current && sameFieldLocation(current.hovered, target) ? { source: current.source } : current);
      },
      onDropCapture: (event: DragEvent) => {
        if (!acceptsDrop(event, fieldDragType)) return;
        event.stopPropagation();
        setFieldDrag(undefined);
        drop(source);
      },
    };
  }

  if (!canEdit || preview) {
    return <CardDisplay key={preview ? 'preview' : 'saved'} template={preview ? draft : saved} library={library}
      title={preview ? 'Вид кандидата' : 'Шаблон карточки'} interactive={preview}
      back={preview ? <Button size="sm" type="flat" color="inverse" iconLeft={ArrowLeft} onClick={() => {
        if (activeId) pendingAnchor.current = sectionAnchorHref(activeId);
        setPreview(false);
      }}>К шаблону</Button> : undefined} />;
  }

  const close = () => setDialog(undefined);
  const target = dialog && 'target' in dialog ? dialog.target : undefined;
  const selectedSection = sections.find(({ id }) => id === (target?.sectionId ?? (dialog?.kind === 'name' ? dialog.sectionId : undefined)));
  const selectedField = selectedSection?.fields.find(({ position }) => position === target?.position);
  const selectedRule = target?.position === undefined ? selectedSection?.rule : selectedField?.rule;
  const listOptions = dialog?.kind === 'name' && !selectedSection ? [...library.values()].flatMap((field) => {
    if (field.type !== 'list' || !field.itemFields?.length) return [];
    const source = sections.find((section) => section.fields.some(({ catalogId }) => catalogId === field.id));
    return source?.repeatable ? [] : [{ field, from: source?.name }];
  }) : [];

  function saveSection(name: string, field?: CardLibraryField) {
    if (!name || sectionNameError(name, sections, selectedSection?.id)) return;
    if (selectedSection) {
      editSection(selectedSection.id, (section) => ({ ...section, name }));
    } else {
      const section = createCardSection(name);
      let next = sections;
      let stages = draft.visibleStages;
      if (field) {
        const source = sections.find((entry) => entry.fields.some(({ catalogId }) => catalogId === field.id));
        if (source?.repeatable) return;
        const placed = source?.fields.find(({ catalogId }) => catalogId === field.id) ?? createCardSectionField(field, 0);
        section.repeatable = true;
        section.hidden = source?.hidden || placed.hidden || undefined;
        section.rule = source?.rule ?? placed.rule;
        // Both existing conditions still apply if the source section and field each have a rule.
        section.fields = [{ ...placed, position: 0, hidden: undefined, rule: source?.rule ? placed.rule : undefined }];
        next = sections.map((entry) => entry === source
          ? { ...entry, fields: entry.fields.filter(({ id }) => id !== placed.id) } : entry);
        const existingStages = new Set(availableCardStages(sections, library));
        stages = [...new Set([...stages, ...field.stages.filter((stage) => !existingStages.has(stage))])];
        clearedSections.current.forEach((ids) => ids.delete(field.id));
      }
      pendingAnchor.current = sectionAnchorHref(section.id);
      updateSections([...next, section], stages);
    }
    close();
    showAlert({ type: 'success', message: selectedSection ? 'Раздел переименован' : 'Раздел создан' });
  }

  return (
    <div className="cards-layout cards-layout-editor">
      <InsideSidebar className="cards-inside-sidebar" aria-label="Разделы"
        title={<Text variant={TextVariant.H3} weight={TextWeight.Semibold}>Разделы</Text>}
        actionSlot={<Button size="xs" type="fill" color="brand" iconOnly={Plus} aria-label="Создать раздел"
          onClick={() => setDialog({ kind: 'name' })} />}
        slotContent={sections.length ? (
          <nav className="cards-sections-nav" aria-label="Разделы карточки">
            {sections.map((section, index) => {
              return <div key={section.id} className={`cards-nav-row${section.id === activeId ? ' cards-nav-row-active' : ''}`}
                onDragOver={(event) => { acceptsDrop(event, sectionDragType); }}
                onDrop={(event) => {
                  if (!acceptsDrop(event, sectionDragType) || !sectionDrag.current) return;
                  const next = movePresetItem(sections, sectionDrag.current, section.id);
                  sectionDrag.current = null;
                  if (next !== sections) updateSections(next);
                }}>
                <button type="button" className="cards-grip" draggable
                  aria-label={`Переместить раздел «${section.name}»`}
                  onDragStart={(event) => {
                    sectionDrag.current = section.id;
                    event.dataTransfer.effectAllowed = 'move';
                    event.dataTransfer.setData(sectionDragType, section.id);
                  }}
                  onDragEnd={() => { sectionDrag.current = null; }}
                  onKeyDown={(event) => {
                    const step = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0;
                    if (!step) return;
                    event.preventDefault();
                    const neighbor = sections[index + step];
                    if (neighbor) updateSections(movePresetItem(sections, section.id, neighbor.id));
                  }}><GripVertical size={12} aria-hidden="true" /></button>
                <ListItem asChild className="cards-nav-section" size="md" wrapText={false} aria-pressed={undefined}>
                  <a href={sectionAnchorHref(section.id)} draggable={false} aria-current={section.id === activeId ? 'location' : undefined}
                    onClick={(event) => {
                      if (event.defaultPrevented || event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
                      event.preventDefault();
                      scrollToSection(section.id, true);
                    }}>
                    <span className="cards-nav-section-name">{section.name}</span>
                    <span className="cards-nav-count">
                      {section.hidden && <EyeOff size={14} aria-label="Раздел скрыт" />}
                      <Label size="xs" type="flat" color="inverse" rounded>{sectionCounter(section, library)}</Label>
                    </span>
                  </a>
                </ListItem>
              </div>;
            })}
          </nav>
        ) : <div className="cards-sections-empty"><Plug subtitle="Нет созданных разделов" /></div>}
        bottomSlotAction={<div className="cards-sidebar-footer">
          <CardMenu scope="template" label="Действия" items={[
            { label: 'Как видит кандидат', icon: UserRound, disabled: !sections.length, action: () => setPreview(true) },
            { label: 'История', icon: History, action: () => setDialog({ kind: 'history' }) },
          ]} />
          <Text as="span" role="status" variant={TextVariant.B3} color={TextColor.Basic} shade={TextShade.Complementary}>
            {dirty ? 'Не сохранено' : ''}
          </Text>
          <Button size="sm" type="fill" color="brand" disabled={!dirty} onClick={save}>
            Сохранить изменения
          </Button>
        </div>}
      />
      <div className="cards-content">
        {sections.length > 0 ? <div className="cards-section-stage" ref={sectionViewport} onScroll={syncVisibleSection}>
          {sections.map((section) => {
            const repeatableField = section.repeatable ? section.fields[0] : undefined;
            const itemFields = repeatableField && resolveCardField(repeatableField, library).itemFields;
            const hasMoveDestination = sections.some(({ id, repeatable }) => id !== section.id && !repeatable);
            const occupied = new Map(section.fields.map((field) => [field.position, field]));
            const columnFields = section.fields.filter(({ fullWidth }) => !fullWidth).sort((a, b) => a.position - b.position);
            const wideFields = section.fields.filter(({ fullWidth }) => fullWidth).sort((a, b) => a.position - b.position);
            const columnSlots = [0, 1].map((column) => {
              let next = column;
              for (const { position, fullWidth } of section.fields) {
                if (!fullWidth && position % 2 === column) next = Math.max(next, position + 2);
              }
              while (occupied.get(next)?.fullWidth) next += 2;
              return Array.from({ length: (next - column) / 2 + 1 }, (_, row) => row * 2 + column)
                .filter((position) => !occupied.get(position)?.fullWidth);
            });
            const draggedField = fieldDrag?.source.sectionId === section.id ? occupied.get(fieldDrag.source.position) : undefined;

            function reorderFields(fields: CardSectionField[], from: CardSectionField, to: CardSectionField) {
              const ordered = movePresetItem(fields, from.id, to.id);
              if (ordered === fields) return;
              const positions = new Map(ordered.map(({ id }, index) => [id, fields[index].position]));
              editSection(section.id, (entry) => ({
                ...entry, fields: entry.fields.map((field) => ({ ...field, position: positions.get(field.id) ?? field.position })),
              }));
            }

            function renderField(field: CardSectionField) {
              const target = { sectionId: section.id, position: field.position };
              const definition = resolveCardField(field, library);
              const isFile = definition.type === 'file';
              const isBoolean = definition.type === 'boolean';
              const canExpand = !field.hidden && !isFile && !isBoolean;
              const expanded = canExpand && expandedFieldId === field.id;
              const panelId = fieldPreviewId(field.id);
              const ruleId = field.rule && `${panelId}-rule`;
              const rule = field.rule && <CardRuleMark id={ruleId} rule={field.rule} names={names} />;
              const showRule = field.rule || ruleSourceIds.some((id) => id !== field.catalogId);
              const value = values[field.catalogId];
              const changeValue = (next: unknown) => setValues((current) => ({ ...current, [field.catalogId]: next }));
              const labelDrag = {
                draggable: true,
                onDragStart: (event: DragEvent) => startFieldDrag(event, target, field.id),
                onDragEnd: () => setFieldDrag(undefined),
              };
              const orderedFields = field.fullWidth ? wideFields : columnFields;
              const grip = <CardFieldDragHandle id={fieldGripId(field.id)} label={definition.label}
                onDragStart={labelDrag.onDragStart} onDragEnd={labelDrag.onDragEnd} onStep={(step) => {
                  const neighbor = orderedFields[orderedFields.indexOf(field) + step];
                  if (!neighbor) return;
                  reorderFields(orderedFields, field, neighbor);
                  requestAnimationFrame(() => document.getElementById(fieldGripId(field.id))?.focus());
                }} />;
              const label = canExpand
                ? <button type="button" className="cards-field-tile-label" title={definition.label} {...labelDrag}
                  aria-expanded={expanded} aria-controls={expanded ? panelId : undefined} aria-describedby={ruleId}
                  onClick={() => setOpenedField(expanded ? null : field.id)}>{definition.label}</button>
                : <span className="cards-field-tile-label" title={definition.label} {...labelDrag}>{definition.label}</span>;
              const actions = <div className="cards-field-tile-actions">
                {definition.type === 'date' && <Calendar size={18} className="cards-editor-calendar" aria-hidden="true" />}
                <IconButton size="xs" type="ghost" color="inverse" icon={field.hidden ? EyeOff : Eye}
                  aria-label={`Видимость поля «${definition.label}»`} aria-pressed={!field.hidden}
                  onClick={() => {
                    if (expanded) setOpenedField(null);
                    editField(target, (item) => ({ ...item, hidden: !item.hidden }));
                    showAlert({ type: 'success', message: field.hidden ? 'Поле показано' : 'Поле скрыто' });
                  }} />
                <CardMenu scope="field" label={`Действия поля «${definition.label}»`} items={[
                  { label: 'Переместить', icon: FolderInput, disabled: !hasMoveDestination,
                    action: () => setDialog({ kind: 'move', target }) },
                  ...(showRule ? [
                    { label: 'Условие показа', icon: FolderGit2, action: () => setDialog({ kind: 'rule', target }) },
                  ] : []),
                  ...(isFile ? [{
                    label: field.fullWidth ? 'В одну колонку' : 'На всю ширину',
                    icon: field.fullWidth ? Minimize2 : Maximize2,
                    action: () => editField(target, (item) => ({ ...item, fullWidth: !item.fullWidth || undefined })),
                  }] : []),
                  { label: 'Удалить', icon: Trash, danger: true, separator: true, action: () => confirm(
                    `Вы действительно хотите удалить поле «${definition.label}»?`, 'Удалить',
                    () => editSection(section.id, (entry) => ({ ...entry, fields: entry.fields.filter(({ id }) => id !== field.id) })), 'Поле удалено') },
                ]} />
              </div>;
              return <div key={field.id}
                className={`cards-editor-field${isFile ? ' cards-editor-field-file' : ''}${field.hidden ? ' cards-field-hidden' : ''}${field.fullWidth ? ' cards-full-width-field' : ''}`}
                data-drag-source={sameFieldLocation(fieldDrag?.source, target) || undefined}
                {...(draggedField && Boolean(draggedField.fullWidth) === Boolean(field.fullWidth)
                  ? fieldDropTarget(target, () => reorderFields(orderedFields, draggedField, field)) : {})}>
                {isFile ? <>
                  <div className="cards-editor-field-heading">{grip}{label}{actions}</div>
                  <EditorFileField field={definition} value={value} disabled={field.hidden} onChange={changeValue} />
                  {rule}
                </> : isBoolean ? <>
                  <div className="cards-editor-field-heading cards-editor-boolean-heading">{grip}{label}</div>
                  <div className="cards-editor-segment" role="group" aria-label={definition.label}>
                    <Segmented className="cards-editor-segmented" size="md" shape="round"
                      options={field.hidden ? disabledCardAnswerOptions : cardAnswerOptions}
                      value={cardAnswer(value) ?? 'yes'} onChange={changeValue} />
                    {actions}
                  </div>
                  {rule}
                </> : (
                  <div className="cards-field-tile">
                    {grip}
                    <div className="cards-field-tile-heading">{label}{rule}</div>
                    {actions}
                  </div>
                )}
                {expanded && (
                  <div id={panelId} className="cards-field-preview">
                    {definition.type === 'list' ? (
                      <ul className="cards-record-field-names" aria-label="Поля записи">
                        {definition.itemFields?.map((item) => <li key={item.id}>{item.label}</li>)}
                      </ul>
                    ) : <CardTemplateField field={definition} value={value} onChange={changeValue} />}
                  </div>
                )}
              </div>;
            }

            function renderAddSlot(position: number, row: number, column: number) {
              const target = { sectionId: section.id, position };
              return <div key={`slot-${position}`} className="cards-drop-slot"
                {...fieldDropTarget(target, (source) => moveField(source, target, true))}>
                <Button className="cards-add-field" size="md" type="flat" color="brand" iconOnly={Plus}
                  aria-label={`Добавить поле в раздел «${section.name}», строка ${row + 1}, колонка ${column + 1}`}
                  onClick={() => setDialog({ kind: 'library', target })} />
              </div>;
            }

            return <section key={section.id} className="cards-section-anchor" id={sectionAnchorId(section.id)}
              data-section-id={section.id} aria-label={section.name} tabIndex={-1}>
              <CardSectionBlock section={section} actions={<div className="cards-field-actions">
                <CardMenu scope="section" label={`Действия раздела «${section.name}»`} items={[
                  { label: 'Редактировать', icon: Pencil, action: () => setDialog({ kind: 'name', sectionId: section.id }) },
                  { label: 'Условие показа раздела', icon: GitBranch, action: () => setDialog({ kind: 'rule', target: { sectionId: section.id } }) },
                  ...(repeatableField?.rule ? [{ label: 'Дополнительное условие показа', icon: GitBranch,
                    action: () => setDialog({ kind: 'rule', target: { sectionId: section.id, position: repeatableField.position } }) }] : []),
                  { label: section.hidden ? 'Показать раздел' : 'Скрыть раздел', icon: section.hidden ? Eye : EyeOff,
                    action: () => {
                      editSection(section.id, (entry) => ({ ...entry, hidden: !entry.hidden }));
                      showAlert({ type: 'success', message: section.hidden ? 'Раздел показан' : 'Раздел скрыт' });
                    } },
                  ...(!section.repeatable ? [{ label: 'Очистить раздел', icon: Trash, danger: true, action: () => confirm(
                    `Вы уверены, что хотите очистить раздел «${section.name}»?`, 'Очистить',
                    () => clearSection(section), 'Раздел очищен') }] : []),
                  { label: 'Удалить раздел', icon: Trash, danger: true, action: () => confirm(
                    `Вы уверены, что хотите удалить раздел «${section.name}»?`, 'Удалить',
                    () => updateSections(sections.filter(({ id }) => id !== section.id)), 'Раздел удалён') },
                ]} />
              </div>}>
                {section.rule && <CardRuleMark rule={section.rule} names={names} />}
                {repeatableField?.rule && <CardRuleMark rule={repeatableField.rule} names={names} />}
                {repeatableField ? (
                  <RepeatableSectionFields items={itemFields ?? []} onChange={(recordLayout) => {
                    editField({ sectionId: section.id, position: repeatableField.position }, (field) => ({ ...field, recordLayout }));
                  }} />
                ) : <div className="cards-section-fields">
                  {columnSlots.map((positions, column) => (
                    <div key={column} className="cards-field-column">
                      {positions.map((position, row) => {
                        const field = occupied.get(position);
                        return field ? renderField(field) : renderAddSlot(position, row, column);
                      })}
                    </div>
                  ))}
                  {wideFields.map(renderField)}
                </div>}
              </CardSectionBlock>
            </section>;
          })}
        </div> : <div className="cards-empty-stage">
          <Plug className="cards-create-plug" title={<Text as="h2" variant={TextVariant.H4} weight={TextWeight.Semibold}>
            Пока нету созданных разделов
          </Text>}
            subtitle="Создайте раздел и наполните его поля"
            actionSlot={<Button className="cards-create-action" size="sm" type="fill" color="brand"
              onClick={() => setDialog({ kind: 'name' })}>Создать раздел</Button>} />
        </div>}
      </div>
      {dialog?.kind === 'name' && <CreateSectionModal key={selectedSection?.id ?? 'new'}
        section={selectedSection} sections={sections} listOptions={listOptions} onClose={close} onSubmit={saveSection} />}
      {dialog?.kind === 'library' && <AddCardFieldsModal fields={[...library.values()]} placed={new Set(names.keys())}
        onClose={close} onAdd={(field) => {
          if (names.has(field.id) || !selectedSection || selectedSection.repeatable
            || selectedSection.fields.some(({ position }) => position === dialog.target.position)) return;
          clearedSections.current.forEach((fields) => fields.delete(field.id));
          const placedField = createCardSectionField(field, dialog.target.position);
          editSection(selectedSection.id, (section) => ({
            ...section, fields: [...section.fields, placedField],
          }));
          close();
          if (field.type === 'list' && field.itemFields?.length) {
            setOpenedField(placedField.id);
            requestAnimationFrame(() => {
              document.getElementById(fieldPreviewId(placedField.id))?.parentElement?.scrollIntoView({ block: 'nearest' });
            });
          }
          showAlert({ type: 'success', message: field.type === 'sim' ? 'Симуляция добавлена' : 'Поле добавлено' });
        }} />}
      {dialog?.kind === 'history' && <CardTemplateHistoryDialog entries={readCardTemplateHistory(programId)} onClose={close} />}
      {dialog?.kind === 'rule' && selectedSection && (dialog.target.position === undefined || selectedField) && <CardRuleDialog
        section={dialog.target.position === undefined}
        name={selectedField ? resolveCardField(selectedField, library).label : selectedSection.name}
        sources={cardRuleSources(sections, dialog.target, library)}
        rule={selectedRule}
        onCancel={close} onApply={(rule) => {
          const { sectionId, position } = dialog.target;
          if (position === undefined) editSection(sectionId, (section) => ({ ...section, rule }));
          else editField({ sectionId, position }, (field) => ({ ...field, rule }));
          close();
          if (rule && !selectedRule) {
            showAlert({ type: 'success', message: <span className="cards-rule-created-message">Условия показа созданы</span> });
          }
        }} />}
      {dialog?.kind === 'move' && <CardMoveDialog sections={sections.filter(({ id, repeatable }) => id !== dialog.target.sectionId && !repeatable)}
        onCancel={close} onApply={(section) => moveField(dialog.target, { sectionId: section.id, position: nextFirstColumnPosition(section) })} />}
      {dialog?.kind === 'confirm' && <CardConfirmation title={dialog.title} action={dialog.label} onCancel={close} onApply={dialog.apply} />}
    </div>
  );
}
