import {
  Button, CheckBox, ListItem, Modal, ModalType, SearchAutocomplete, TabsOverflow, Text, TextVariant, TextWeight,
} from '@games-alabuga/ui-kit-dev-redesign';
import { useId, useState } from 'react';
import { cardFieldTab, cardFieldTabs, type CardFieldTab, type CardLibraryField } from '../demo-data/card-sections';

export function AddCardFieldsModal({ fields, placed, onClose, onAdd }: {
  fields: CardLibraryField[];
  placed: ReadonlySet<string>;
  onClose: () => void;
  onAdd: (field: CardLibraryField) => void;
}) {
  const [tab, setTab] = useState<CardFieldTab>('file');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string>();
  const fieldIdPrefix = useId();
  const normalized = query.trim().toLocaleLowerCase('ru');
  const searchEnabled = [...normalized].length >= 2;
  const visible = fields.filter((field) => !placed.has(field.id) && cardFieldTab(field) === tab
    && (!searchEnabled || field.label.toLocaleLowerCase('ru').includes(normalized)));
  const selected = visible.find(({ id }) => id === selectedId);

  return (
    <Modal open onOpenChange={(open) => { if (!open) onClose(); }} type={ModalType.modal} size="sm"
      className="add-card-fields-modal" withBodyPadding={false}
      title={<Text as="h2" variant={TextVariant.H3} weight={TextWeight.Semibold} className="add-card-fields-title">Библиотека полей</Text>}
      slotHead={<TabsOverflow<CardFieldTab> aria-label="Типы полей" className="add-card-fields-tabs"
        size="sm" value={tab} onValueChange={(value) => { setTab(value); setSelectedId(undefined); }}
        items={[...cardFieldTabs]} moreLabel="Ещё" />}
      bottomSlot={<div className="add-card-fields-actions">
        <Button size="sm" type="flat" color="inverse" onClick={onClose}>Отмена</Button>
        <Button size="sm" type="fill" color="brand" disabled={!selected} onClick={() => { if (selected) onAdd(selected); }}>Добавить</Button>
      </div>}>
      <div className="add-card-fields-body">
        <SearchAutocomplete aria-label="Поиск полей" className="add-card-fields-search"
          value={query} onValueChange={(value) => setQuery([...value].slice(0, 150).join(''))} />
        <div className="add-card-fields-items" role="group" aria-label="Поля библиотеки">
          {visible.map((field) => {
            const inputId = `${fieldIdPrefix}-${field.id}`;
            return <ListItem key={field.id} asChild size="md" wrapText={false} aria-pressed={undefined}
              className="cards-library-option">
              <div>
                <CheckBox id={inputId} size="sm" checked={selectedId === field.id}
                  onChange={(event) => setSelectedId(event.target.checked ? field.id : undefined)} />
                <label htmlFor={inputId} title={field.label}><span>{field.label}</span></label>
              </div>
            </ListItem>;
          })}
          {!visible.length && <p className="add-card-fields-empty">{searchEnabled ? 'Ничего не найдено' : 'Нет доступных полей'}</p>}
        </div>
      </div>
    </Modal>
  );
}
