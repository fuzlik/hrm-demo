import { Button, Modal, ModalType, Select, Separator, Text, TextVariant, TextWeight } from '@games-alabuga/ui-kit-dev-redesign';
import { useEffect, useState, type ReactNode } from 'react';
import type { CardAnswer, CardLibraryField, CardRule, CardSection } from '../demo-data/card-sections';

function CardDialog({ title, subtitle, className, label, onCancel, onApply, disabled, danger, closeOnEscape, children }: {
  title: ReactNode; subtitle?: ReactNode; className?: string; label: string; onCancel: () => void; onApply: () => void;
  disabled?: boolean; danger?: boolean; closeOnEscape?: boolean; children?: ReactNode;
}) {
  return (
    <Modal open type={ModalType.modal} size="sm" className={danger ? 'cards-confirmation-modal' : className}
      withBodyPadding={!danger}
      title={danger ? <Text as="h2" variant={TextVariant.H3} weight={TextWeight.Semibold} className="cards-confirmation-title">
        {title}
      </Text> : title}
      subtitle={subtitle}
      closeOnEscape={closeOnEscape}
      onOpenChange={(open) => { if (!open) onCancel(); }}
      bottomSlot={<div className="cards-dialog-actions">
        <Button size="sm" type="flat" color="inverse" onClick={onCancel}>Отмена</Button>
        <Button size="sm" type="fill" color={danger ? 'danger' : 'brand'} onClick={onApply} disabled={disabled}>{label}</Button>
      </div>}>
      {children}
    </Modal>
  );
}

export function CardConfirmation({ title, action, onCancel, onApply }: {
  title: string; action: string; onCancel: () => void; onApply: () => void;
}) {
  return <CardDialog title={title} label={action} onCancel={onCancel} onApply={onApply} danger />;
}

export function CardRuleDialog({ section, name, rule, sources, onCancel, onApply }: {
  section: boolean; name: string; rule?: CardRule; sources: CardLibraryField[]; onCancel: () => void;
  onApply: (rule?: CardRule) => void;
}) {
  const [source, setSource] = useState<string | null>(rule?.source || null);
  const [sourceOpen, setSourceOpen] = useState(false);
  const [answers, setAnswers] = useState<CardAnswer[]>(rule?.answers ?? []);
  const unavailable = source !== null && !sources.some(({ id }) => id === source);
  const options = [
    { value: null, label: 'Без условия' },
    ...(unavailable ? [{ value: source, label: 'Вопрос недоступен', disabled: true }] : []),
    ...sources.map(({ id, label }) => ({ value: id, label })),
  ];

  useEffect(() => {
    function dismiss(event: KeyboardEvent) {
      if (event.key !== 'Escape' || sourceOpen) return;
      event.preventDefault();
      onCancel();
    }

    // Let the select handle the first Escape while its options are open.
    window.addEventListener('keydown', dismiss, true);
    return () => window.removeEventListener('keydown', dismiss, true);
  }, [sourceOpen, onCancel]);

  return (
    <CardDialog className="cards-rule-modal" title={(
      <Text as="h2" variant={TextVariant.H3} weight={TextWeight.Semibold} className="cards-rule-title">
        {section ? 'Условие показа раздела' : 'Условие показа'}
      </Text>
    )} subtitle={<p className="cards-rule-description">«{name}» можно показать после ответа на вопрос в шаблоне.</p>}
      label="Готово" onCancel={onCancel} closeOnEscape={false}
      disabled={Boolean(source && (unavailable || !answers.length))}
      onApply={() => onApply(source ? { source, answers } : undefined)}>
      <div className="cards-rule-content">
        <Select<string | null> size="md" label="Показывать после ответа на вопрос"
          value={source} options={options} clearable={false}
          triggerClassName="cards-rule-source-trigger" contentClassName="cards-rule-source-menu"
          open={sourceOpen} onOpenChange={setSourceOpen}
          onValueChange={(next) => {
            if (next === source) return;
            setSource(next);
            setAnswers([]);
          }} />
        {source && !unavailable && <>
          <Separator margin="1px 0" />
          <fieldset className="cards-rule-answers">
            <legend>После каких ответов показать {section ? 'раздел' : 'поле'}</legend>
            <div className="cards-rule-answer-options">
              {([{ value: 'yes', label: 'Да' }, { value: 'no', label: 'Нет' }] as const).map(({ value, label }) => (
                <label key={value}>
                  <input className="sr-only" type="checkbox" checked={answers.includes(value)}
                    onChange={(event) => setAnswers(event.target.checked ? [...answers, value] : answers.filter((answer) => answer !== value))} />
                  <span>{label}</span>
                </label>
              ))}
            </div>
          </fieldset>
        </>}
      </div>
    </CardDialog>
  );
}

export function CardMoveDialog({ sections, onCancel, onApply }: {
  sections: CardSection[]; onCancel: () => void; onApply: (section: CardSection) => void;
}) {
  const [target, setTarget] = useState('');
  const selected = sections.find(({ id }) => id === target);
  return (
    <CardDialog title="Перемещение поля" label="Переместить" onCancel={onCancel} disabled={!selected}
      onApply={() => { if (selected) onApply(selected); }}>
      <label className="cards-dialog-options">Раздел
        <select className="cards-input" value={target} onChange={(event) => setTarget(event.target.value)}>
          <option value="">Выберите раздел</option>
          {sections.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
        </select>
      </label>
    </CardDialog>
  );
}
