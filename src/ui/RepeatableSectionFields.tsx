import { IconButton } from '@games-alabuga/ui-kit-dev-redesign';
import { Eye, EyeOff } from 'lucide-react';
import { useState } from 'react';
import type { CardRecordField, CardRecordFieldLayout } from '../demo-data/card-sections';
import { CardFieldDragHandle, startCardFieldDrag } from './CardFieldDragHandle';
import { movePresetItem } from './LeadPresetOrderList';

const recordFieldDragType = 'application/x-hrm-card-record-field';

export function RepeatableSectionFields({ items, onChange }: {
  items: CardRecordField[];
  onChange: (layout: CardRecordFieldLayout[]) => void;
}) {
  const [drag, setDrag] = useState<{ id: string; over?: string }>();

  function move(from: string, to: string) {
    const reordered = movePresetItem(items, from, to);
    if (reordered !== items) onChange(reordered.map(({ id, hidden }) => ({ id, hidden })));
  }

  return (
    <ul className="cards-section-fields cards-repeatable-section-fields" role="list" aria-label="Поля записи">
      {items.map((item, index) => (
        <li key={item.id} className={`cards-field-tile${item.hidden ? ' cards-field-hidden' : ''}`}
          data-drag-source={drag?.id === item.id || undefined}
          data-drop-target={drag?.over === item.id || undefined}
          onDragOver={(event) => {
            if (!drag || drag.id === item.id || !event.dataTransfer.types.includes(recordFieldDragType)) return;
            event.preventDefault();
            event.dataTransfer.dropEffect = 'move';
            if (drag.over !== item.id) setDrag({ id: drag.id, over: item.id });
          }}
          onDragLeave={(event) => {
            if (event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget)) return;
            setDrag((current) => current?.over === item.id ? { id: current.id } : current);
          }}
          onDrop={(event) => {
            if (!drag || !event.dataTransfer.types.includes(recordFieldDragType)) return;
            event.preventDefault();
            move(drag.id, item.id);
            setDrag(undefined);
          }}>
          <CardFieldDragHandle label={item.label} disabled={items.length < 2}
            onDragStart={(event) => {
              startCardFieldDrag(event, recordFieldDragType, item.id);
              setDrag({ id: item.id });
            }}
            onDragEnd={() => setDrag(undefined)}
            onStep={(step) => {
              const neighbor = items[index + step];
              if (neighbor) move(item.id, neighbor.id);
            }} />
          <span className="cards-field-tile-label cards-repeatable-field-name">{item.label}</span>
          <div className="cards-field-tile-actions">
            <IconButton size="xs" type="ghost" color="inverse" icon={item.hidden ? EyeOff : Eye}
              aria-label={`Видимость поля «${item.label}»`} aria-pressed={!item.hidden}
              onClick={() => onChange(items.map(({ id, hidden }) => ({
                id, hidden: (id === item.id ? !hidden : hidden) || undefined,
              })))} />
          </div>
        </li>
      ))}
    </ul>
  );
}
