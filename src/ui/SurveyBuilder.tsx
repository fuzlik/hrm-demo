import {
  Block, BlockVariant, Button, HeaderInside, Input, InsideSidebar, ListItem, Modal, Separator,
  TabsOverflow, Text, TextArea, TextVariant, TextWeight, useUiController,
} from '@games-alabuga/ui-kit-dev-redesign';
import dayjs from 'dayjs';
import { ArrowLeftRight, Asterisk, GitBranch, GripVertical, Pencil, Plus, Trash2 } from 'lucide-react';
import { Fragment, useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import {
  createCardSection, createCardSectionField, programCardLibrary, resolveCardField,
  type CardLibraryField, type CardRule, type CardSection, type CardSectionField,
} from '../demo-data/card-sections';
import type { Survey } from '../demo-data/surveys';
import { availableCardStages, cardRuleSources, moveCardField, sectionNameError, visibleCardSections,
  type CardTarget, type CardValues } from '../scenario/card-template';
import { readProgramSurveys, updateProgramSurveys } from '../storage/surveys';
import { AddCardFieldsModal } from './AddCardFieldsModal';
import { CardMenu } from './CardEditorControls';
import { CardFieldDragHandle, startCardFieldDrag } from './CardFieldDragHandle';
import { CardConfirmation, CardRuleDialog } from './CardTemplateDialogs';
import { movePresetItem } from './LeadPresetOrderList';
import { SurveyBuilderField, SurveyConditionBadge, type SurveyCondition } from './SurveyBuilderField';
import './survey-builder.css';

type SurveyDraft = { title: string; description: string; sections: CardSection[] };
type Slot = Required<CardTarget>;
type BuilderTab = 'editor' | 'preview';
type Dialog = { kind: 'section'; id?: string; before?: string }
  | { kind: 'library'; target: Slot }
  | { kind: 'rule'; target: CardTarget }
  | { kind: 'delete'; target: CardTarget };

const builderTabs: { label: string; value: BuilderTab }[] = [
  { label: 'Конструктор', value: 'editor' }, { label: 'Предпросмотр', value: 'preview' },
];
const titleLimit = 64;
const descriptionLimit = 128;
const sectionMime = 'application/x-hrm-survey-section';
const fieldMime = 'application/x-hrm-survey-field';
const sectionAnchor = (id: string) => `survey-section-${id}`;
const fieldGrip = (id: string) => `survey-field-grip-${id}`;

function contentOf(survey: Survey): SurveyDraft {
  return { title: survey.title, description: survey.description ?? '', sections: survey.sections ?? [] };
}

function nextSectionName(sections: CardSection[]) {
  let number = 1;
  while (sections.some(({ name }) => name === `Раздел ${number}`)) number++;
  return `Раздел ${number}`;
}

function columnFields(section: CardSection, column: number) {
  return section.fields.filter(({ position }) => position % 2 === column).sort((a, b) => a.position - b.position);
}

function nextPosition(section: CardSection, column: number) {
  const last = columnFields(section, column).at(-1);
  return last ? last.position + 2 : column;
}

function withoutMissingSources(sections: CardSection[]) {
  const fields = new Set(sections.flatMap(({ fields }) => fields.map(({ catalogId }) => catalogId)));
  const keep = (rule?: CardRule) => rule && fields.has(rule.source) ? rule : undefined;
  return sections.map((section) => ({
    ...section, rule: keep(section.rule),
    fields: section.fields.map((field) => ({ ...field, rule: keep(field.rule) })),
  }));
}

function conditionBadges(sections: CardSection[]) {
  const names = new Map(sections.flatMap(({ fields }) => fields.map(({ catalogId, name }) => [catalogId, name] as const)));
  const targets = new Map<string, SurveyCondition>();
  const sources = new Map<string, SurveyCondition[]>();
  function add(id: string, rule: CardRule | undefined) {
    if (!rule) return;
    const answer = rule.answers.map((value) => value === 'yes' ? 'Да' : 'Нет').join(' или ');
    const name = names.get(rule.source);
    const condition = { number: targets.size + 1, text: name ? `${name} · ${answer}` : 'Вопрос недоступен' };
    targets.set(id, condition);
    sources.set(rule.source, [...(sources.get(rule.source) ?? []), condition]);
  }
  for (const section of sections) {
    add(section.id, section.rule);
    for (const field of [...section.fields].sort((a, b) => a.position - b.position)) add(field.id, field.rule);
  }
  return { targets, sources };
}

function acceptDrop(event: DragEvent, mime: string) {
  if (!event.dataTransfer.types.includes(mime)) return false;
  event.preventDefault();
  event.dataTransfer.dropEffect = 'move';
  return true;
}

function SurveySectionDialog({ section, sections, onClose, onSave }: {
  section?: CardSection; sections: CardSection[]; onClose: () => void; onSave: (name: string) => void;
}) {
  const [name, setName] = useState(section?.name ?? nextSectionName(sections));
  const error = sectionNameError(name, sections, section?.id);
  const canSave = Boolean(name.trim() && !error);
  const save = () => { if (canSave) onSave(name.trim()); };

  return <Modal open size="sm" title={section ? 'Редактирование раздела' : 'Создание раздела'}
    onOpenChange={(open) => { if (!open) onClose(); }}
    bottomSlot={<div className="survey-dialog-actions">
      <Button size="sm" type="flat" color="inverse" onClick={onClose}>Отмена</Button>
      <Button size="sm" type="fill" color="brand" disabled={!canSave} onClick={save}>{section ? 'Сохранить' : 'Создать'}</Button>
    </div>}>
    <Input size="sm" label="Название раздела" aria-label="Название раздела" value={name}
      error={Boolean(error)} hintError={error} onChange={(event) => setName(event.target.value)}
      onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); save(); } }} />
  </Modal>;
}

export function SurveyBuilder({ programId, surveyId, onDirtyChange, onClose }: {
  programId: string; surveyId?: string; onDirtyChange: (dirty: boolean) => void; onClose: () => void;
}) {
  const { showAlert } = useUiController();
  const [saved] = useState(() => surveyId ? readProgramSurveys(programId).find(({ id }) => id === surveyId) : undefined);
  const [draft, setDraft] = useState<SurveyDraft>(() => saved
    ? { ...contentOf(saved), sections: saved.sections ?? [createCardSection('Раздел 1')] }
    : { title: '', description: '', sections: [createCardSection('Раздел 1')] });
  const initialDraft = useRef(draft);
  const [tab, setTab] = useState<BuilderTab>('editor');
  const [active, setActive] = useState(draft.sections[0]?.id);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [values, setValues] = useState<CardValues>({});
  const [saving, setSaving] = useState(false);
  const sectionDrag = useRef<string | null>(null);
  const fieldDrag = useRef<Slot | null>(null);
  const library = useMemo(() => programCardLibrary(programId), [programId]);
  const { sections } = draft;
  const dirty = JSON.stringify(draft) !== JSON.stringify(initialDraft.current);
  const preview = tab === 'preview';
  const normalizedTitle = draft.title.trim();
  const titleTooLong = normalizedTitle.length > titleLimit;
  const canSave = Boolean(normalizedTitle && !titleTooLong && draft.description.length <= descriptionLimit);

  useEffect(() => {
    if (!dirty) return;
    function beforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = true;
    }
    onDirtyChange(true);
    window.addEventListener('beforeunload', beforeUnload);
    return () => {
      onDirtyChange(false);
      window.removeEventListener('beforeunload', beforeUnload);
    };
  }, [dirty, onDirtyChange]);

  function updateSections(next: CardSection[]) {
    setDraft((current) => ({ ...current, sections: next }));
  }

  function updateSection(id: string, change: (section: CardSection) => CardSection) {
    updateSections(sections.map((section) => section.id === id ? change(section) : section));
  }

  function updateTarget(target: CardTarget, patch: { rule?: CardRule; hidden?: boolean; required?: boolean }) {
    updateSection(target.sectionId, (section) => target.position === undefined
      ? { ...section, rule: patch.rule }
      : { ...section, fields: section.fields.map((field) => field.position === target.position ? { ...field, ...patch } : field) });
  }

  async function save() {
    if (!canSave || saving) return;
    setSaving(true);
    const content = { ...draft, title: normalizedTitle, description: draft.description.trim() };
    try {
      await updateProgramSurveys(programId, (current) => {
        if (!saved) return [{
          ...content, id: crypto.randomUUID(), createdAt: dayjs().format('YYYY-MM-DD'), closedAt: null, views: 0, responses: 0,
        }, ...current];
        const latest = current.find(({ id }) => id === saved.id);
        if (!latest || JSON.stringify(contentOf(latest)) !== JSON.stringify(contentOf(saved))) {
          throw new Error('Анкета изменилась в другой вкладке. Ваши правки остались в конструкторе.');
        }
        return current.map((survey) => survey.id === saved.id ? { ...survey, ...content } : survey);
      });
      onDirtyChange(false);
      showAlert({ type: 'success', message: saved ? 'Анкета сохранена' : 'Анкета создана' });
      onClose();
    } catch (error) {
      showAlert({ type: 'error', message: error instanceof DOMException
        ? 'Не удалось сохранить анкету' : error instanceof Error ? error.message : 'Не удалось сохранить анкету' });
    } finally {
      setSaving(false);
    }
  }

  function goToSection(id: string) {
    setActive(id);
    const section = document.getElementById(sectionAnchor(id));
    section?.scrollIntoView({ block: 'start' });
    section?.focus({ preventScroll: true });
  }

  function openEditorDialog(next: Dialog) {
    setTab('editor');
    setDialog(next);
  }

  function renameOrCreate(name: string) {
    if (dialog?.kind !== 'section') return;
    if (dialog.id) {
      updateSection(dialog.id, (section) => ({ ...section, name }));
    } else {
      const section = createCardSection(name);
      const index = sections.findIndex(({ id }) => id === dialog.before);
      updateSections(index < 0 ? [...sections, section] : [...sections.slice(0, index), section, ...sections.slice(index)]);
      requestAnimationFrame(() => goToSection(section.id));
    }
    setDialog(null);
  }

  function addField(target: Slot, definition: CardLibraryField) {
    if (sections.some(({ fields }) => fields.some(({ catalogId }) => catalogId === definition.id))) return;
    updateSection(target.sectionId, (section) => ({
      ...section, fields: [...section.fields, createCardSectionField(definition, target.position)],
    }));
    setDialog(null);
  }

  function removeTarget(target: CardTarget) {
    const next = target.position === undefined ? sections.filter(({ id }) => id !== target.sectionId)
      : sections.map((section) => section.id === target.sectionId
        ? { ...section, fields: section.fields.filter(({ position }) => position !== target.position) } : section);
    updateSections(withoutMissingSources(next));
    setDialog(null);
  }

  function moveField(from: Slot, to: Slot) {
    const { sections: next, error } = moveCardField(sections, from, to, true);
    if (error) showAlert({ type: 'info', message: error });
    if (next) updateSections(next);
  }

  function reorderField(section: CardSection, from: number, to: CardSectionField) {
    const fields = columnFields(section, to.position % 2);
    const source = fields.find(({ position }) => position === from);
    if (!source) return;
    const ordered = movePresetItem(fields, source.id, to.id);
    if (ordered === fields) return;
    const positions = new Map(ordered.map(({ id }, index) => [id, fields[index].position]));
    updateSection(section.id, (entry) => ({
      ...entry, fields: entry.fields.map((field) => ({ ...field, position: positions.get(field.id) ?? field.position })),
    }));
    requestAnimationFrame(() => document.getElementById(fieldGrip(source.id))?.focus());
  }

  const badges = conditionBadges(sections);
  const shownSections = preview ? visibleCardSections({
    sections, visibleStages: availableCardStages(sections, library),
  }, library, values) : sections;
  const placed = new Set(sections.flatMap(({ fields }) => fields.map(({ catalogId }) => catalogId)));
  const currentSection = sections.find(({ id }) => id === active) ?? sections[0];
  const targetSection = dialog && 'target' in dialog ? sections.find(({ id }) => id === dialog.target.sectionId) : undefined;
  const targetField = dialog && 'target' in dialog && targetSection
    ? targetSection.fields.find(({ position }) => position === dialog.target.position) : undefined;

  function renderField(section: CardSection, field: CardSectionField, column: CardSectionField[]) {
    const target = { sectionId: section.id, position: field.position };
    const definition = resolveCardField(field, library, preview ? 'visible' : 'all');
    const required = field.required ?? definition.required ?? false;
    const tag = badges.targets.get(field.id);
    const conditions = [...(tag ? [tag] : []), ...(badges.sources.get(field.catalogId) ?? [])];
    const canDropHere = () => fieldDrag.current?.sectionId === section.id
      && fieldDrag.current.position % 2 === field.position % 2;
    return <div key={field.id} className={`survey-field${field.hidden ? ' cards-field-hidden' : ''}`}
      data-condition-target={Boolean(tag) && !preview || undefined}
      onDragOver={preview ? undefined : (event) => { if (canDropHere()) acceptDrop(event, fieldMime); }}
      onDrop={preview ? undefined : (event) => {
        if (canDropHere() && acceptDrop(event, fieldMime) && fieldDrag.current) {
          reorderField(section, fieldDrag.current.position, field);
          fieldDrag.current = null;
        }
      }}>
      <SurveyBuilderField field={field} definition={{ ...definition, label: field.name, required }}
        value={values[field.catalogId]} preview={preview} conditions={conditions}
        onValue={(value) => setValues((current) => ({ ...current, [field.catalogId]: value }))}
        onVisibility={() => { setTab('editor'); updateTarget(target, { hidden: !field.hidden }); }}
        grip={!preview && <CardFieldDragHandle id={fieldGrip(field.id)} label={field.name}
          onDragStart={(event) => {
            fieldDrag.current = target;
            startCardFieldDrag(event, fieldMime, field.id);
          }} onDragEnd={() => { fieldDrag.current = null; }}
          onStep={(step) => {
            const neighbor = column[column.indexOf(field) + step];
            if (neighbor) reorderField(section, field.position, neighbor);
          }} />}
        items={[
          { label: 'Условие показа', icon: GitBranch, action: () => openEditorDialog({ kind: 'rule', target }) },
          { label: required ? 'Сделать необязательным' : 'Сделать обязательным', icon: Asterisk,
            action: () => { setTab('editor'); updateTarget(target, { required: !required }); } },
          { label: 'В другую колонку', icon: ArrowLeftRight, action: () => {
            const original = sections.find(({ id }) => id === section.id);
            if (!original) return;
            setTab('editor');
            moveField(target, { sectionId: section.id, position: nextPosition(original, 1 - field.position % 2) });
          } },
          { label: 'Удалить', icon: Trash2, danger: true, separator: true,
            action: () => openEditorDialog({ kind: 'delete', target }) },
        ]} />
    </div>;
  }

  return (
    <div className={`cards-layout cards-layout-hr survey-builder${preview ? ' survey-builder-preview' : ''}`}>
      <HeaderInside className="profile-header survey-builder-header" role="presentation"
        title={saved ? 'Редактирование анкеты' : 'Создание анкеты'} showActionButton={false}
        showNotification={false} showThemeSwitcher={false} onBackClick={() => { if (!saving) onClose(); }}
        topSlot={<Button size="sm" type="flat" color="positive" disabled={!canSave || saving || Boolean(surveyId && !saved)}
          loading={saving} onClick={() => { void save(); }}>Сохранить и выйти</Button>}>
        <TabsOverflow<BuilderTab> className="survey-builder-tabs" size="sm" aria-label="Режим работы с анкетой"
          items={builderTabs} value={tab} disabled={saving} onValueChange={setTab} />
      </HeaderInside>

      {surveyId && !saved ? <div className="survey-builder-missing" role="status">Анкета не найдена</div> : <>
        {!preview && <InsideSidebar className="cards-inside-sidebar survey-builder-sidebar" aria-label="Содержание" inert={saving}
          title={<Text variant={TextVariant.H3} weight={TextWeight.Semibold}>Содержание</Text>}
          actionSlot={<Button size="xs" type="fill" color="brand" iconOnly={Plus} aria-label="Добавить раздел"
            onClick={() => setDialog({ kind: 'section' })} />}
          slotContent={<nav className="cards-sections-nav" aria-label="Разделы анкеты">
            {sections.map((section, index) => (
              <div key={section.id} className={`cards-nav-row${section.id === currentSection?.id ? ' cards-nav-row-active' : ''}`}
                onDragOver={(event) => { if (sectionDrag.current) acceptDrop(event, sectionMime); }}
                onDrop={(event) => {
                  if (sectionDrag.current && acceptDrop(event, sectionMime)) {
                    updateSections(movePresetItem(sections, sectionDrag.current, section.id));
                    sectionDrag.current = null;
                  }
                }}>
                <button type="button" className="cards-grip" draggable aria-label={`Переместить раздел «${section.name}»`}
                  onDragStart={(event) => {
                    sectionDrag.current = section.id;
                    event.dataTransfer.effectAllowed = 'move';
                    event.dataTransfer.setData(sectionMime, section.id);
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
                  <a href={`#${sectionAnchor(section.id)}`} draggable={false}
                    aria-current={section.id === currentSection?.id ? 'location' : undefined}
                    onClick={(event) => { event.preventDefault(); goToSection(section.id); }}>
                    <span className="cards-nav-section-name">{section.name}</span>
                  </a>
                </ListItem>
              </div>
            ))}
          </nav>} />}

        <div className="survey-builder-scroll" key={tab} inert={saving}>
          <div className="survey-builder-content">
            <Block className={preview ? 'survey-preview-intro' : 'survey-builder-intro'} size="md" variant={BlockVariant.Basic}>
              {preview ? <>
                <Text as="h1" variant={TextVariant.H2} weight={TextWeight.Semibold}>{normalizedTitle || 'Название анкеты'}</Text>
                {(draft.description.trim() || !normalizedTitle) && <p>{draft.description.trim() || 'Описание анкеты'}</p>}
              </> : <>
                <Input size="md" label="Название анкеты" aria-label="Название анкеты" clearable={false}
                  count={draft.title.length} maxCount={titleLimit} maxLength={titleLimit} value={draft.title}
                  error={titleTooLong} hintError={titleTooLong ? 'Максимум 64 символа' : undefined}
                  onChange={(event) => setDraft({ ...draft, title: event.target.value })} />
                <TextArea size="md" label="Описание анкеты" aria-label="Описание анкеты" clearable={false} rows={2}
                  maxLength={descriptionLimit} value={draft.description}
                  onChange={(event) => setDraft({ ...draft, description: event.target.value })} />
              </>}
            </Block>

            {shownSections.map((section, index) => {
              const original = sections.find(({ id }) => id === section.id) ?? section;
              const condition = badges.targets.get(section.id);
              return <Fragment key={section.id}>
                {!preview && index > 0 && <div className="survey-section-insert">
                  <Button size="xs" type="fill" color="inverse" iconOnly={Plus}
                    aria-label={`Добавить раздел перед «${section.name}»`}
                    onClick={() => setDialog({ kind: 'section', before: section.id })} />
                </div>}
                <section id={sectionAnchor(section.id)} tabIndex={-1} aria-label={section.name}>
                  <Block className="survey-builder-section" size="md" variant={BlockVariant.Basic}>
                    <div className="survey-section-header">
                      <Text as="h2" variant={TextVariant.H2} weight={TextWeight.Semibold}>{section.name}</Text>
                      {condition && !preview && <SurveyConditionBadge condition={condition} />}
                      {!preview && <div className="survey-section-menu">
                        <CardMenu scope="section" label={`Действия раздела «${section.name}»`} items={[
                          { label: 'Редактировать', icon: Pencil, action: () => setDialog({ kind: 'section', id: section.id }) },
                          { label: 'Условие показа раздела', icon: GitBranch,
                            action: () => setDialog({ kind: 'rule', target: { sectionId: section.id } }) },
                          { label: 'Удалить', icon: Trash2, separator: true, danger: true,
                            action: () => setDialog({ kind: 'delete', target: { sectionId: section.id } }) },
                        ]} />
                      </div>}
                    </div>
                    <Separator margin="0" />
                    <div className="survey-field-grid">
                      {[0, 1].map((side) => {
                        const fields = columnFields(section, side);
                        const target = { sectionId: section.id, position: nextPosition(original, side) };
                        return <div className="survey-field-column" key={side}
                          onDragOver={preview ? undefined : (event) => { if (fieldDrag.current) acceptDrop(event, fieldMime); }}>
                          {fields.map((field) => renderField(section, field, fields))}
                          <div onDrop={preview ? undefined : (event) => {
                            if (fieldDrag.current && acceptDrop(event, fieldMime)) {
                              moveField(fieldDrag.current, target);
                              fieldDrag.current = null;
                            }
                          }}>
                            <Button className="cards-add-field" size="md" type="flat" color="brand" iconOnly={Plus}
                              aria-label={`Добавить поле в раздел «${section.name}», колонка ${side + 1}`}
                              onClick={() => openEditorDialog({ kind: 'library', target })} />
                          </div>
                        </div>;
                      })}
                    </div>
                  </Block>
                </section>
              </Fragment>;
            })}
            {!preview && <Button className="survey-add-section" size="sm" type="flat" color="inverse"
              onClick={() => setDialog({ kind: 'section' })}>Создать раздел</Button>}
          </div>
        </div>
      </>}

      {dialog?.kind === 'section' && <SurveySectionDialog section={sections.find(({ id }) => id === dialog.id)}
        sections={sections} onClose={() => setDialog(null)} onSave={renameOrCreate} />}
      {dialog?.kind === 'library' && <AddCardFieldsModal fields={[...library.values()]} placed={placed}
        onClose={() => setDialog(null)} onAdd={(definition) => addField(dialog.target, definition)} />}
      {dialog?.kind === 'rule' && targetSection && <CardRuleDialog section={!targetField}
        name={targetField?.name ?? targetSection.name} rule={targetField ? targetField.rule : targetSection.rule}
        sources={cardRuleSources(sections, dialog.target, library)} onCancel={() => setDialog(null)}
          onApply={(rule) => { updateTarget(dialog.target, { rule }); setDialog(null); }} />}
      {dialog?.kind === 'delete' && targetSection && <CardConfirmation
        title={targetField ? `Удалить поле «${targetField.name}»?` : `Удалить раздел «${targetSection.name}»?`}
        action="Удалить" onCancel={() => setDialog(null)} onApply={() => removeTarget(dialog.target)} />}
    </div>
  );
}
