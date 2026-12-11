import { Button, Input, Modal } from '@games-alabuga/ui-kit-dev-redesign';
import { useId, useState, type FormEvent } from 'react';
import type { CandidateCreateField } from '../demo-data/candidate-create-fields';
import type { CardLibrary, CardValues } from '../scenario/card-template';
import { isSavedValue } from '../scenario/lead-preset-selection';
import { CardTemplateField } from './CardTemplateField';

export function CreateCandidateModal({ fields, library, onClose, onCreate }: {
  fields: CandidateCreateField[];
  library: CardLibrary;
  onClose: () => void;
  onCreate: (values: CardValues) => Promise<string | undefined>;
}) {
  const [values, setValues] = useState<CardValues>({});
  const [showErrors, setShowErrors] = useState(false);
  const [formError, setFormError] = useState<string>();
  const [pending, setPending] = useState(false);
  const formId = useId();

  function isFilled(value: unknown) {
    return typeof value === 'string' ? Boolean(value.trim()) : isSavedValue(value);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setShowErrors(true);
    setFormError(undefined);
    if (fields.some(({ id, required }) => required && !isFilled(values[id]))) return;
    setPending(true);
    try {
      const error = await onCreate(Object.fromEntries(Object.entries(values).filter(([, value]) => isFilled(value))));
      if (error) setFormError(error);
    } finally { setPending(false); }
  }

  return (
    <Modal open size="sm" title="Создание кандидата" subtitle="Заполните данные кандидата"
      className="create-candidate-modal" onOpenChange={(open) => { if (!open && !pending) onClose(); }}
      bottomSlot={<div className="create-candidate-actions">
        <Button size="sm" type="flat" color="inverse" disabled={pending} onClick={onClose}>Отмена</Button>
        <Button size="sm" type="fill" color="brand" htmlType="submit" form={formId} loading={pending}>Создать</Button>
      </div>}>
      <form className="create-candidate-form" id={formId} noValidate onSubmit={(event) => void submit(event)}>
        {formError && <p className="create-candidate-error" role="alert">{formError}</p>}
        {fields.map(({ id, name, required }) => {
          const definition = library.get(id);
          const value = values[id];
          const error = showErrors && required && !isFilled(value) ? 'Обязательное поле' : undefined;
          function change(next: unknown) {
            setValues((current) => ({ ...current, [id]: next }));
          }
          if (!definition || definition.type === 'phone' || definition.type === 'email') {
            return <Input key={id} size="md" label={name} aria-label={name} required={required}
              error={Boolean(error)} hintError={error} disabled={pending}
              value={typeof value === 'string' ? value : ''} onChange={(event) => change(event.target.value)} />;
          }
          return <CardTemplateField key={id} field={{ ...definition, label: name, required }} value={value}
            error={error} onChange={pending ? undefined : change} />;
        })}
      </form>
    </Modal>
  );
}
