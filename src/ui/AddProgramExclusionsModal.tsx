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
import type { ProgramExclusionCatalogItem } from '../demo-data/settings-exclusion-reasons';

type AddProgramExclusionsModalProps = {
  open: boolean;
  catalog: ProgramExclusionCatalogItem[];
  existingIds: string[];
  onOpenChange: (open: boolean) => void;
  onAdd: (items: ProgramExclusionCatalogItem[]) => void;
};

export function AddProgramExclusionsModal({
  open,
  catalog,
  existingIds,
  onOpenChange,
  onAdd,
}: AddProgramExclusionsModalProps) {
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
    onOpenChange(false);
  }

  return (
    <Modal
      type={ModalType.modal}
      size="sm"
      open={open}
      onOpenChange={onOpenChange}
      className="add-program-exclusions-modal"
      withBodyPadding={false}
      title={(
        <Text as="h2" variant={TextVariant.H3} weight={TextWeight.Semibold} className="add-program-exclusions-title">
          Добавление исключения
        </Text>
      )}
      subtitle={(
        <Text
          as="p"
          variant={TextVariant.B1}
          weight={TextWeight.Medium}
          color={TextColor.Basic}
          shade={TextShade.Complementary}
          className="add-program-exclusions-subtitle"
        >
          {`Выбрано: ${selectedCount}`}
        </Text>
      )}
      bottomSlot={(
        <div className="add-program-exclusions-actions">
          <Button size="sm" type="flat" color="inverse" onClick={() => onOpenChange(false)}>
            Отмена
          </Button>
          <Button size="sm" type="fill" color="brand" disabled={!selectedCount} onClick={submit}>
            Добавить
          </Button>
        </div>
      )}
    >
      <div className="add-program-exclusions-body">
        <Input
          aria-label="Поиск причин исключений"
          placeholder="Поиск"
          size="xs"
          iconLeft={Search}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          clearable
          onClear={() => setQuery('')}
        />
        <div className="add-program-exclusions-list">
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
          <Separator className="add-program-exclusions-separator" />
          <div className="add-program-exclusions-items" role="list">
            {visible.map((item) => (
              <ListItem
                key={item.id}
                size="xs"
                title={item.name}
                checkbox
                selected={Boolean(selection[item.id])}
                wrapText={false}
                suffix={item.blacklist ? (
                  <Text
                    as="span"
                    variant={TextVariant.B3}
                    color={TextColor.Danger}
                    className="add-program-exclusions-chs"
                  >
                    ЧС
                  </Text>
                ) : undefined}
                onClick={() => toggle(item.id)}
              />
            ))}
            {!visible.length && (
              <Text
                as="p"
                variant={TextVariant.B2}
                color={TextColor.Basic}
                shade={TextShade.Complementary}
                className="add-program-exclusions-empty"
              >
                {available.length ? 'Ничего не найдено' : 'Все причины уже добавлены'}
              </Text>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}
