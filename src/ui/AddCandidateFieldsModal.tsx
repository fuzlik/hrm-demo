import {
  Button,
  Input,
  ListItem,
  Modal,
  ModalType,
  Separator,
  Text,
  TextColor,
  TextShade,
  TextVariant,
  TextWeight,
} from '@games-alabuga/ui-kit-dev-redesign';
import { Search } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { CandidateCreateCatalogItem } from '../demo-data/candidate-create-fields';

type AddCandidateFieldsModalProps = {
  open: boolean;
  catalog: CandidateCreateCatalogItem[];
  existingIds: string[];
  onOpenChange: (open: boolean) => void;
  onAdd: (items: CandidateCreateCatalogItem[]) => void;
};

export function AddCandidateFieldsModal({
  open,
  catalog,
  existingIds,
  onOpenChange,
  onAdd,
}: AddCandidateFieldsModalProps) {
  const [query, setQuery] = useState('');
  const [selection, setSelection] = useState<Record<string, boolean>>({});

  const available = useMemo(
    () => catalog.filter((item) => !existingIds.includes(item.id)),
    [catalog, existingIds],
  );

  const visible = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('ru');
    if (!q) return available;
    return available.filter((item) => item.name.toLocaleLowerCase('ru').includes(q));
  }, [available, query]);

  const selectedCount = available.filter((item) => selection[item.id]).length;
  const allVisibleSelected = visible.length > 0 && visible.every((item) => selection[item.id]);
  const someVisibleSelected = visible.some((item) => selection[item.id]);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setSelection({});
  }, [open]);

  function toggle(id: string) {
    setSelection((current) => ({ ...current, [id]: !current[id] }));
  }

  function toggleAll() {
    if (allVisibleSelected) {
      setSelection((current) => {
        const next = { ...current };
        visible.forEach((item) => {
          delete next[item.id];
        });
        return next;
      });
      return;
    }
    setSelection((current) => {
      const next = { ...current };
      visible.forEach((item) => {
        next[item.id] = true;
      });
      return next;
    });
  }

  function submit() {
    const items = available.filter((item) => selection[item.id]);
    if (!items.length) return;
    onAdd(items);
  }

  return (
    <Modal
      type={ModalType.modal}
      size="sm"
      open={open}
      onOpenChange={onOpenChange}
      className="add-candidate-fields-modal"
      withBodyPadding={false}
      title={(
        <Text as="h2" variant={TextVariant.H3} weight={TextWeight.Semibold} className="add-candidate-fields-title">
          Добавление полей при создании
        </Text>
      )}
      subtitle={(
        <span className="add-candidate-fields-subtitle-block">
          <Text
            as="p"
            variant={TextVariant.B1}
            weight={TextWeight.Medium}
            color={TextColor.Basic}
            shade={TextShade.Complementary}
            className="add-candidate-fields-subtitle"
          >
            Отметьте поля, которые будут видны при создании кандидата
          </Text>
          <Text
            as="p"
            variant={TextVariant.B1}
            weight={TextWeight.Medium}
            color={TextColor.Basic}
            shade={TextShade.Complementary}
            className="add-candidate-fields-count"
          >
            {`Выбрано: ${selectedCount}`}
          </Text>
        </span>
      )}
      bottomSlot={(
        <div className="add-candidate-fields-actions">
          <Button size="sm" type="flat" color="inverse" onClick={() => onOpenChange(false)}>
            Отмена
          </Button>
          <Button
            size="sm"
            type="fill"
            color="brand"
            disabled={!selectedCount}
            onClick={(event) => {
              event.stopPropagation();
              submit();
            }}
          >
            Добавить
          </Button>
        </div>
      )}
    >
      <div className="add-candidate-fields-body">
        <Input
          aria-label="Поиск полей"
          placeholder="Поиск"
          size="xs"
          iconLeft={Search}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          clearable
          onClear={() => setQuery('')}
        />
        <div className="add-candidate-fields-list">
          <ListItem
            size="xs"
            title="Выбрать всё"
            checkbox
            selected={allVisibleSelected}
            indeterminate={someVisibleSelected && !allVisibleSelected}
            disabled={!visible.length}
            wrapText={false}
            onClick={toggleAll}
          />
          <Separator className="add-candidate-fields-separator" />
          <div className="add-candidate-fields-items" role="list">
            {visible.map((item) => (
              <ListItem
                key={item.id}
                size="xs"
                title={item.name}
                checkbox
                selected={Boolean(selection[item.id])}
                wrapText={false}
                onClick={() => toggle(item.id)}
              />
            ))}
            {!visible.length && (
              <Text
                as="p"
                variant={TextVariant.B2}
                color={TextColor.Basic}
                shade={TextShade.Complementary}
                className="add-candidate-fields-empty"
              >
                {available.length ? 'Ничего не найдено' : 'Все поля уже добавлены'}
              </Text>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}
