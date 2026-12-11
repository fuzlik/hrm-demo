import { GripVertical } from 'lucide-react';
import type { DragEvent } from 'react';

export function startCardFieldDrag(event: DragEvent, type: string, id: string) {
  event.dataTransfer.effectAllowed = 'move';
  event.dataTransfer.setData(type, id);
  const tile = event.currentTarget.closest('.cards-field-tile, .cards-editor-field-heading');
  if (!tile) return;

  const { left, top, width } = tile.getBoundingClientRect();
  const ghost = tile.cloneNode(true) as HTMLElement;
  ghost.removeAttribute('id');
  ghost.querySelectorAll('[id]').forEach((element) => element.removeAttribute('id'));
  ghost.classList.add('cards-field-drag-image');
  ghost.style.left = `${left}px`;
  ghost.style.top = `${top}px`;
  ghost.style.width = `${width}px`;
  ghost.inert = true;
  document.body.append(ghost);
  event.dataTransfer.setDragImage(ghost, event.clientX - left, event.clientY - top);
  requestAnimationFrame(() => ghost.remove());
}

export function CardFieldDragHandle({ id, label, disabled, onDragStart, onDragEnd, onStep }: {
  id?: string;
  label: string;
  disabled?: boolean;
  onDragStart: (event: DragEvent<HTMLButtonElement>) => void;
  onDragEnd: () => void;
  onStep: (step: -1 | 1) => void;
}) {
  return (
    <button id={id} type="button" className="cards-grip cards-field-drag-handle" draggable={!disabled} disabled={disabled}
      aria-label={`Переместить поле «${label}»`} title="Перетащите или используйте стрелки"
      onDragStart={onDragStart} onDragEnd={onDragEnd}
      onKeyDown={(event) => {
        const step = event.key === 'ArrowUp' || event.key === 'ArrowLeft' ? -1
          : event.key === 'ArrowDown' || event.key === 'ArrowRight' ? 1 : 0;
        if (!step) return;
        event.preventDefault();
        onStep(step);
      }}>
      <GripVertical size={16} aria-hidden="true" />
    </button>
  );
}
