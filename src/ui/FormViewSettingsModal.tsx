import {
  Button,
  IconButton,
  Modal,
  ModalType,
  Text,
  TextColor,
  TextShade,
  TextVariant,
  TextWeight,
} from '@games-alabuga/ui-kit-dev-redesign';
import { GripVertical } from 'lucide-react';
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type DragEvent,
  type RefObject,
} from 'react';
import type { CandidateCreateField } from '../demo-data/candidate-create-fields';
import { CandidateFieldInput } from './CandidateFieldInput';

type FormViewSettingsModalProps = {
  open: boolean;
  fields: CandidateCreateField[];
  onOpenChange: (open: boolean) => void;
  onSave: (fields: CandidateCreateField[]) => void;
};

function reorder(list: CandidateCreateField[], fromId: string, toId: string) {
  if (fromId === toId) return list;
  const from = list.findIndex((field) => field.id === fromId);
  const to = list.findIndex((field) => field.id === toId);
  if (from < 0 || to < 0) return list;
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

function PreviewFields({
  draft,
  dragId,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
}: {
  draft: CandidateCreateField[];
  dragId: string | null;
  onDragStart: (event: DragEvent<HTMLDivElement>, id: string) => void;
  onDragOver: (event: DragEvent<HTMLDivElement>) => void;
  onDrop: (event: DragEvent<HTMLDivElement>, id: string) => void;
  onDragEnd: () => void;
}) {
  return (
    <div className="form-view-settings-list" role="list">
      {draft.map((field) => (
        <div
          key={field.id}
          className={`form-view-settings-row${dragId === field.id ? ' is-dragging' : ''}`}
          role="listitem"
          draggable
          onDragStart={(event) => onDragStart(event, field.id)}
          onDragOver={onDragOver}
          onDrop={(event) => onDrop(event, field.id)}
          onDragEnd={onDragEnd}
        >
          <IconButton
            className="form-view-settings-handle"
            size="md"
            type="icon"
            color="inverse"
            icon={GripVertical}
            aria-label={`Перетащить поле ${field.name}`}
            tabIndex={-1}
          />
          <div className="form-view-settings-field" inert>
            <CandidateFieldInput field={field} />
          </div>
        </div>
      ))}
      {!draft.length && (
        <Text
          as="p"
          variant={TextVariant.B2}
          color={TextColor.Basic}
          shade={TextShade.Complementary}
          className="form-view-settings-empty"
        >
          Нет полей для отображения
        </Text>
      )}
    </div>
  );
}

/** Kit Modal always portals to body — pin its panel into the gray preview host. */
function useEmbeddedModalHost(open: boolean, hostRef: RefObject<HTMLDivElement | null>) {
  useLayoutEffect(() => {
    if (!open) return;

    let cancelled = false;
    let frame = 0;

    const sync = () => {
      if (cancelled) return;
      const host = hostRef.current;
      const panel = document.querySelector<HTMLElement>('.form-view-settings-preview-modal');
      const layer = panel?.closest<HTMLElement>('[data-ui-modal]');
      if (!host || !panel || !layer) {
        frame = window.requestAnimationFrame(sync);
        return;
      }

      layer.dataset.formViewPreviewLayer = 'true';
      const overlay = layer.firstElementChild as HTMLElement | null;
      const wrapper = overlay?.nextElementSibling as HTMLElement | null;
      if (overlay) {
        overlay.style.display = 'none';
        overlay.style.pointerEvents = 'none';
      }
      if (!wrapper) {
        frame = window.requestAnimationFrame(sync);
        return;
      }

      const rect = host.getBoundingClientRect();
      layer.style.pointerEvents = 'none';
      wrapper.style.position = 'fixed';
      wrapper.style.inset = 'auto';
      wrapper.style.top = `${rect.top}px`;
      wrapper.style.left = `${rect.left}px`;
      wrapper.style.width = `${rect.width}px`;
      wrapper.style.height = `${rect.height}px`;
      wrapper.style.display = 'flex';
      wrapper.style.alignItems = 'center';
      wrapper.style.justifyContent = 'center';
      wrapper.style.padding = '0';
      wrapper.style.margin = '0';
      wrapper.style.overflow = 'hidden';
      wrapper.style.pointerEvents = 'auto';
      wrapper.style.zIndex = '1';
    };

    sync();
    window.addEventListener('resize', sync);

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(frame);
      window.removeEventListener('resize', sync);
      const layer = document.querySelector<HTMLElement>('[data-form-view-preview-layer="true"]');
      if (!layer) return;
      delete layer.dataset.formViewPreviewLayer;
      layer.style.pointerEvents = '';
      const overlay = layer.firstElementChild as HTMLElement | null;
      const wrapper = overlay?.nextElementSibling as HTMLElement | null;
      if (overlay) {
        overlay.style.display = '';
        overlay.style.pointerEvents = '';
      }
      if (wrapper) {
        wrapper.style.position = '';
        wrapper.style.inset = '';
        wrapper.style.top = '';
        wrapper.style.left = '';
        wrapper.style.width = '';
        wrapper.style.height = '';
        wrapper.style.display = '';
        wrapper.style.alignItems = '';
        wrapper.style.justifyContent = '';
        wrapper.style.padding = '';
        wrapper.style.margin = '';
        wrapper.style.overflow = '';
        wrapper.style.pointerEvents = '';
        wrapper.style.zIndex = '';
      }
    };
  }, [hostRef, open]);
}

export function FormViewSettingsModal({
  open,
  fields,
  onOpenChange,
  onSave,
}: FormViewSettingsModalProps) {
  const [draft, setDraft] = useState(fields);
  const [dragId, setDragId] = useState<string | null>(null);
  const hostRef = useRef<HTMLDivElement>(null);

  useEmbeddedModalHost(open, hostRef);

  useEffect(() => {
    if (!open) return;
    setDraft(fields);
    setDragId(null);
  }, [fields, open]);

  function handleDragStart(event: DragEvent<HTMLDivElement>, id: string) {
    setDragId(id);
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', id);
  }

  function handleDragOver(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
  }

  function handleDrop(event: DragEvent<HTMLDivElement>, targetId: string) {
    event.preventDefault();
    const fromId = dragId || event.dataTransfer.getData('text/plain');
    if (!fromId) return;
    setDraft((current) => reorder(current, fromId, targetId));
    setDragId(null);
  }

  function submit() {
    onSave(draft);
  }

  return (
    <>
      <Modal
        type={ModalType.modal}
        size="md"
        open={open}
        onOpenChange={onOpenChange}
        className="form-view-settings-modal"
        withBodyPadding={false}
        title={(
          <Text as="h2" variant={TextVariant.H3} weight={TextWeight.Semibold} className="form-view-settings-title">
            Настройка представления формы
          </Text>
        )}
        subtitle={(
          <Text
            as="p"
            variant={TextVariant.B1}
            weight={TextWeight.Medium}
            color={TextColor.Basic}
            shade={TextShade.Complementary}
            className="form-view-settings-subtitle"
          >
            Перетащите поля в нужном порядке, чтобы настроить окно, которое увидит HR при добавлении кандидата
          </Text>
        )}
        bottomSlot={(
          <div className="form-view-settings-actions">
            <Button size="sm" type="flat" color="inverse" onClick={() => onOpenChange(false)}>
              Отмена
            </Button>
            <Button
              size="sm"
              type="fill"
              color="brand"
              disabled={!draft.length}
              onClick={(event) => {
                event.stopPropagation();
                submit();
              }}
            >
              Сохранить представление
            </Button>
          </div>
        )}
      >
        <div ref={hostRef} className="form-view-settings-body" aria-hidden />
      </Modal>

      <Modal
        type={ModalType.modal}
        size="sm"
        open={open}
        onOpenChange={() => {
          /* Preview close is decorative — outer modal owns dismissal. */
        }}
        className="form-view-settings-preview-modal"
        withBodyPadding={false}
        closeOnOverlayClick={false}
        closeOnEscape={false}
        title={(
          <Text as="h2" variant={TextVariant.H3} weight={TextWeight.Semibold}>
            Создание кандидата
          </Text>
        )}
        subtitle={(
          <Text
            as="p"
            variant={TextVariant.B2}
            weight={TextWeight.Medium}
            color={TextColor.Basic}
            shade={TextShade.Complementary}
          >
            Заполните данные кандидата
          </Text>
        )}
      >
        <PreviewFields
          draft={draft}
          dragId={dragId}
          onDragStart={handleDragStart}
          onDragOver={handleDragOver}
          onDrop={handleDrop}
          onDragEnd={() => setDragId(null)}
        />
      </Modal>
    </>
  );
}
