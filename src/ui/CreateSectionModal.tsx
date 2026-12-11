import { Button, Input, Modal, ModalType, Segmented, Select, Text, TextVariant, TextWeight } from '@games-alabuga/ui-kit-dev-redesign';
import { useState } from 'react';
import type { CardLibraryField, CardSection } from '../demo-data/card-sections';
import { sectionNameError } from '../scenario/card-template';

type SectionKind = 'custom' | 'list';
type ListOption = { field: CardLibraryField; from?: string };

const sectionKinds: { value: SectionKind; label: string }[] = [
  { value: 'custom', label: 'Обычный' },
  { value: 'list', label: 'Повторяемый блок' },
];

export function CreateSectionModal({ section, sections, listOptions, onClose, onSubmit }: {
  section?: CardSection;
  sections: CardSection[];
  listOptions: ListOption[];
  onClose: () => void;
  onSubmit: (name: string, field?: CardLibraryField) => void;
}) {
  const [kind, setKind] = useState<SectionKind>('custom');
  const [customName, setCustomName] = useState(section?.name ?? '');
  const [listId, setListId] = useState<string | null>(null);
  const [listName, setListName] = useState<string>();
  const source = listOptions.find(({ field }) => field.id === listId);
  const name = kind === 'list' ? listName ?? source?.field.label ?? '' : customName;
  const trimmed = name.trim();
  const error = sectionNameError(name, sections, section?.id);
  const title = section ? 'Переименование раздела' : 'Создание раздела';
  const canSubmit = Boolean(trimmed && !error && (kind === 'custom' || source));

  function submit() {
    if (canSubmit) onSubmit(trimmed, kind === 'list' ? source?.field : undefined);
  }

  return (
    <Modal open type={ModalType.modal} size="sm" onOpenChange={(open) => { if (!open) onClose(); }}
      className="create-section-modal" withBodyPadding={false}
      title={<Text as="h2" variant={TextVariant.H3} weight={TextWeight.Semibold} className="create-section-modal-title">{title}</Text>}
      bottomSlot={<div className="create-section-modal-actions">
        <Button size="sm" type="flat" color="inverse" onClick={onClose}>Отмена</Button>
        <Button size="sm" type="fill" color="brand" disabled={!canSubmit} onClick={submit}>
          {section ? 'Сохранить' : 'Создать'}
        </Button>
      </div>}>
      <div className="create-section-modal-body">
        {!section && <div role="group" aria-label="Тип раздела">
          <Segmented className="create-section-type" size="sm" value={kind} options={sectionKinds} onChange={setKind} />
        </div>}
        {kind === 'list' && (listOptions.length ? (
          <Select<string | null> size="md" label="Поле из библиотеки" placeholder="Выберите повторяемый блок"
            value={listId} options={listOptions.map(({ field }) => ({ label: field.label, value: field.id }))}
            clearable={false} onValueChange={(id) => { setListId(id); setListName(undefined); }} />
        ) : <p className="create-section-list-note">Нет доступных повторяемых блоков</p>)}
        {kind === 'list' && source?.from && <p className="create-section-list-note">Поле будет перенесено из раздела «{source.from}».</p>}
        {(kind === 'custom' || source) && (
          <Input size="md" label="Название раздела" aria-label="Название раздела" value={name} clearable={false}
            aria-invalid={Boolean(error)} error={Boolean(error)} hintError={error}
            onChange={(event) => (kind === 'list' ? setListName : setCustomName)(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') { event.preventDefault(); submit(); }
            }} />
        )}
      </div>
    </Modal>
  );
}
