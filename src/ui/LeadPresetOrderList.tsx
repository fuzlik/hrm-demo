import { GripVertical } from 'lucide-react';
import { useState, type ReactNode, type UIEventHandler } from 'react';

export function movePresetItem<T extends { id: string }>(items: T[], from: string, to: string) {
  const fromIndex = items.findIndex(({ id }) => id === from);
  const toIndex = items.findIndex(({ id }) => id === to);
  if (fromIndex === -1 || toIndex === -1 || fromIndex === toIndex) return items;
  const next = [...items];
  const [item] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, item);
  return next;
}

export function LeadPresetOrderList<T extends { id: string }>({ items, label, name, hidden, parent, content, actions, onChange, onScroll }: {
  items: T[];
  label: string;
  name: (item: T) => string;
  hidden?: (item: T) => boolean;
  parent?: (item: T) => string | undefined;
  content?: (item: T) => ReactNode;
  actions?: (item: T) => ReactNode;
  onChange: (items: T[]) => void;
  onScroll?: UIEventHandler<HTMLUListElement>;
}) {
  const [drag, setDrag] = useState<string>();

  function move(item: T, target: T) {
    const siblings = items.filter((entry) => parent?.(entry) === parent?.(item));
    if (!siblings.includes(target) || item === target) return;
    const ordered = movePresetItem(siblings, item.id, target.id);
    let index = 0;
    onChange(items.map((entry) => parent?.(entry) === parent?.(item) ? ordered[index++] : entry));
  }

  return (
    <ul className="lead-preset-order-list preset-reorder-list" aria-label={label} onScroll={onScroll}>
      {items.map((item) => (
        <li key={item.id} className={`preset-reorder-item${parent?.(item) ? ' is-child' : ''}${hidden?.(item) ? ' is-hidden' : ''}${drag === item.id ? ' is-dragging' : ''}`}
          onDragOver={(event) => { if (drag) event.preventDefault(); }}
          onDrop={(event) => {
            if (!drag) return;
            event.preventDefault();
            const origin = items.find(({ id }) => id === drag);
            if (origin) move(origin, item);
            setDrag(undefined);
          }}>
          <button type="button" className="preset-reorder-handle" draggable
            aria-label={`Переместить «${name(item)}» клавишами вверх и вниз`}
            onDragStart={(event) => {
              event.dataTransfer.effectAllowed = 'move';
              event.dataTransfer.setData('text/plain', item.id);
              setDrag(item.id);
            }}
            onDragEnd={() => setDrag(undefined)}
            onKeyDown={(event) => {
              const step = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0;
              if (!step) return;
              event.preventDefault();
              const siblings = items.filter((entry) => parent?.(entry) === parent?.(item));
              const neighbor = siblings[siblings.indexOf(item) + step];
              if (neighbor) move(item, neighbor);
            }}>
            <GripVertical size={16} aria-hidden="true" />
            {!content && <span>{name(item)}</span>}
          </button>
          {content?.(item)}
          {actions?.(item)}
        </li>
      ))}
    </ul>
  );
}
