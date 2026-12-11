import { Button, Modal, ModalType, Text, TextVariant, TextWeight } from '@games-alabuga/ui-kit-dev-redesign';
import { useId, useState, type FormEvent } from 'react';
import type { SchemaField } from '../demo-data/fields';
import { presetFilterNameError, type LeadPresetFilter } from '../demo-data/lead-presets';
import { validatePresetCondition } from '../scenario/lead-preset-selection';
import { LeadPresetFilterFields } from './LeadPresetFilterFields';

export function LeadPresetFilterModal({ filter, fields, creating = false, onSave, onClose }: {
  filter: LeadPresetFilter;
  fields: ReadonlyMap<string, SchemaField>;
  creating?: boolean;
  onSave: (draft: LeadPresetFilter) => Promise<void>;
  onClose: () => void;
}) {
  const formId = useId();
  const [draft, setDraft] = useState(filter);
  const [showErrors, setShowErrors] = useState(false);
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setShowErrors(true);
    if (presetFilterNameError(draft.name) || !draft.conditions.length
      || draft.conditions.some((condition) => validatePresetCondition(condition, fields, draft.fieldIds))) return;
    setSaving(true);
    try {
      await onSave({ ...draft, name: draft.name.trim() });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open onOpenChange={(open) => { if (!open && !saving) onClose(); }}
      type={ModalType.modal} size="sm" withBodyPadding={false}
      className={`lead-preset-create-modal lead-preset-filter-modal${creating ? ' lead-preset-filter-create-modal' : ''}`}
      title={<Text as="h2" variant={TextVariant.H3} weight={TextWeight.Semibold} className="lead-preset-create-title">
        {creating ? 'Создание фильтра' : 'Редактирование фильтра'}
      </Text>}
      bottomSlot={<div className="lead-preset-create-actions">
        <Button size="sm" type="flat" color="inverse" disabled={saving} onClick={onClose}>Отмена</Button>
        <Button size="sm" type="fill" color="brand" htmlType="submit" form={formId} loading={saving} disabled={saving}>
          {creating ? 'Создать' : 'Сохранить'}
        </Button>
      </div>}>
      <form className="lead-preset-create-body lead-preset-filters" id={formId} noValidate onSubmit={submit}>
        <fieldset className="preset-form-fields" disabled={saving}>
          <LeadPresetFilterFields label="Настройки фильтра" filter={draft} fields={fields} showErrors={showErrors}
            showFieldPicker={false} showRolePicker={!creating} onChange={setDraft} />
        </fieldset>
      </form>
    </Modal>
  );
}
