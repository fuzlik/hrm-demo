import { IconButton, Label, Segmented } from '@games-alabuga/ui-kit-dev-redesign';
import { Calendar, Eye, EyeOff } from 'lucide-react';
import { useState, type ComponentProps, type ReactNode } from 'react';
import type { CardAnswer, CardLibraryField, CardSectionField } from '../demo-data/card-sections';
import { cardAnswer } from '../scenario/card-template';
import { CardMenu, EditorFileField } from './CardEditorControls';
import { CardTemplateField } from './CardTemplateField';

const answers: { value: CardAnswer; label: string }[] = [
  { value: 'yes', label: 'Да' }, { value: 'no', label: 'Нет' },
];

export type SurveyCondition = { number: number; text: string };

export function SurveyConditionBadge({ condition }: { condition: SurveyCondition }) {
  return <Label className="survey-condition" size="xs" type="fill" color="brand" rounded title={condition.text}>
    Условие {condition.number}
  </Label>;
}

export function SurveyBuilderField({ field, definition, value, preview, grip, items, conditions, onVisibility, onValue }: {
  field: CardSectionField;
  definition: CardLibraryField;
  value: unknown;
  preview: boolean;
  grip?: ReactNode;
  items: ComponentProps<typeof CardMenu>['items'];
  conditions: SurveyCondition[];
  onVisibility: () => void;
  onValue: (value: unknown) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const { label, type, required } = definition;
  const requiredMark = required && <span className="survey-required" aria-label="Обязательное поле">*</span>;
  const canAnswer = preview || !field.hidden;
  const actions = <div className="cards-field-tile-actions">
    {type === 'date' && !preview && <Calendar className="cards-editor-calendar" size={18} aria-hidden="true" />}
    <IconButton size="xs" type="ghost" color="inverse" icon={field.hidden ? EyeOff : Eye} iconSize={16}
      aria-pressed={!field.hidden} aria-label={`Видимость поля «${label}»`} onClick={onVisibility} />
    <CardMenu scope="field" label={`Действия поля «${label}»`} items={items} />
  </div>;
  const badge = conditions.length > 0 && <div className="survey-field-conditions">
    {conditions.map((condition) => <SurveyConditionBadge key={condition.number} condition={condition} />)}
  </div>;

  if (type === 'file') return (
    <>
      <div className="cards-editor-field-heading survey-field-heading">
        {requiredMark}{grip}<span className="survey-field-name">{label}</span>{actions}
      </div>
      <EditorFileField field={definition} value={value} onChange={onValue} disabled={!canAnswer} />
      {badge}
    </>
  );

  if (type === 'boolean') return (
    <>
      <div className="cards-editor-field-heading cards-editor-boolean-heading survey-field-heading">
        {requiredMark}{grip}<span className="survey-field-name">{label}</span>
      </div>
      <div className="cards-editor-segment" role="group" aria-label={label}>
        <Segmented<CardAnswer | ''> className="cards-editor-segmented" size="md" shape="round"
          value={cardAnswer(value) ?? (preview ? '' : 'yes')}
          options={canAnswer ? answers : answers.map((answer) => ({ ...answer, disabled: true }))}
          onChange={onValue} />
        {actions}
      </div>
      {badge}
    </>
  );

  if (preview) return (
    <>
      <div className="survey-preview-control" data-empty-date={type === 'date' && !value || undefined}>
        <CardTemplateField field={definition} value={value} onChange={canAnswer ? onValue : undefined} compact
          canAddRecords={preview && type === 'list'} actions={<>{grip}{actions}</>} />
      </div>
      {badge}
    </>
  );

  return (
    <>
      <div className="cards-field-tile">
        {requiredMark}
        {grip}
        <button type="button" className="cards-field-tile-label" disabled={field.hidden}
          aria-expanded={expanded && !field.hidden} title={label} onClick={() => setExpanded(!expanded)}>{label}</button>
        {actions}
      </div>
      {expanded && !field.hidden && <div className="cards-field-preview">
        <CardTemplateField field={definition} value={value} onChange={onValue} />
      </div>}
      {badge}
    </>
  );
}
