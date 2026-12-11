import { Button, CheckBox, ListItem, Modal, MultiSelect, Popover, TextArea } from '@games-alabuga/ui-kit-dev-redesign';
import { ChevronDown, Funnel, Trash2, type LucideIcon } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import type { CardSection } from '../demo-data/card-sections';
import { candidateCommentLimit } from '../scenario/candidate-profile';

export type ProfileMenuItem = { label: string; icon: LucideIcon; action: () => void };

export function ProfileMenu({ items, disabled }: { items: ProfileMenuItem[]; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  if (!items.length) return null;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Popover.Trigger>
        <Button size="sm" type="flat" color="inverse" iconRight={ChevronDown} disabled={disabled}>Действия</Button>
      </Popover.Trigger>
      <Popover.Content matchTriggerWidth={false} aria-label="Действия" align="start" side="top">
        <Popover.Surface className="profile-menu profile-menu-actions">
          {items.map(({ label, icon, action }) => (
            <ListItem key={label} size="sm" title={label} iconLeft={icon} disabled={disabled}
              onClick={() => { setOpen(false); action(); }} />
          ))}
        </Popover.Surface>
      </Popover.Content>
    </Popover>
  );
}

export function ProfileSectionFilter({ sections, selected, onChange }: {
  sections: CardSection[]; selected: string[] | null; onChange: (selected: string[] | null) => void;
}) {
  const prefix = useId();
  const active = selected ?? sections.map(({ id }) => id);
  return (
    <Popover>
      <Popover.Trigger>
        <Button size="xs" type="flat" color={selected === null ? 'inverse' : 'brand'}
          iconOnly={Funnel} aria-label="Фильтр разделов" />
      </Popover.Trigger>
      <Popover.Content align="end" aria-label="Фильтр разделов" matchTriggerWidth={false}>
        <Popover.Surface className="profile-menu profile-filter-menu">
          {sections.map(({ id, name }) => <label key={id} htmlFor={`${prefix}-${id}`}>
            <CheckBox id={`${prefix}-${id}`} size="sm" checked={active.includes(id)} onChange={(event) => {
              onChange(event.target.checked ? [...active, id] : active.filter((selectedId) => selectedId !== id));
            }} />
            <span>{name}</span>
          </label>)}
          <Button size="sm" type="flat" color="inverse" disabled={selected === null} onClick={() => onChange(null)}>Сбросить</Button>
        </Popover.Surface>
      </Popover.Content>
    </Popover>
  );
}

type ProfileDialogProps = { pending: boolean; onClose: () => void };

function ProfileDialog({ title, pending, disabled, danger, closeOnEscape, onClose, onApply, onDelete, children, commentLayout }: ProfileDialogProps & {
  title: string; disabled?: boolean; danger?: boolean; closeOnEscape?: boolean; onApply: () => void; onDelete?: () => void;
  children?: ReactNode; commentLayout?: boolean;
}) {
  return <Modal open size="sm" title={title} className={commentLayout ? 'profile-dialog profile-comment-dialog' : 'profile-dialog'} closeOnEscape={closeOnEscape}
    onOpenChange={(open) => { if (!open && !pending) onClose(); }} bottomSlot={<div className="cards-dialog-actions profile-dialog-actions">
      {onDelete && <DeleteCommentButton pending={pending} onClick={onDelete} />}
      <Button size="sm" type="flat" color="inverse" disabled={pending} onClick={onClose}>Отмена</Button>
      <Button size="sm" type="fill" color={danger ? 'danger' : 'brand'} loading={pending} disabled={pending || disabled}
        onClick={onApply}>{danger ? 'Удалить' : 'Сохранить'}</Button>
    </div>}>{children}</Modal>;
}

function DeleteCommentButton({ pending, onClick }: { pending: boolean; onClick: () => void }) {
  return <Button className="profile-comment-delete" size="sm" type="flat" color="danger" iconOnly={Trash2}
    aria-label="Удалить комментарий" disabled={pending} onClick={onClick} />;
}

export function ProfileCommentView({ comment, author, pending, onClose, onEdit, onDelete }: ProfileDialogProps & {
  comment: string; author?: string; onEdit?: () => void; onDelete?: () => void;
}) {
  const title = 'Комментарий от HR-сотрудника';
  return <Modal open size="sm" title={title} subtitle={author} className="profile-dialog profile-comment-dialog profile-comment-view"
    onOpenChange={(open) => { if (!open) onClose(); }} bottomSlot={onEdit && <div className="cards-dialog-actions profile-dialog-actions">
      {onDelete && <DeleteCommentButton pending={pending} onClick={onDelete} />}
      <Button size="sm" type="fill" color="brand" disabled={pending} onClick={onEdit}>Редактировать</Button>
    </div>}>
    <p className="profile-comment-text">{comment}</p>
  </Modal>;
}

export function ProfileCommentDialog({ comment, remove, pending, onClose, onSave, onDelete }: ProfileDialogProps & {
  comment: string; remove?: boolean; onSave: (value: string | null) => void; onDelete?: () => void;
}) {
  const [text, setText] = useState(comment);
  const count = [...text].length;
  const tooLong = count > candidateCommentLimit;
  return <ProfileDialog title={remove ? 'Удалить комментарий к полю?' : 'Комментарий'} pending={pending} onClose={onClose} commentLayout={!remove}
    danger={remove} disabled={!remove && (!text.trim() || tooLong)} onDelete={comment && !remove ? onDelete : undefined}
    onApply={() => onSave(remove ? null : text.trim())}>
    {!remove && <div className="profile-comment-editor">
      <TextArea aria-label="Комментарий к полю" label="Укажите комментарий для поля" size="md" rows={1} clearable={false}
        value={text} required error={tooLong} hintError={tooLong ? 'Максимум 500 символов' : undefined}
        disabled={pending} onChange={(event) => setText(event.target.value)} />
      <span className="profile-comment-count" aria-label={`${count} из ${candidateCommentLimit} символов`}>{count}/{candidateCommentLimit}</span>
    </div>}
  </ProfileDialog>;
}

export function ProfileStagesDialog({ options, stages, pending, onClose, onSave }: ProfileDialogProps & {
  options: string[]; stages: readonly string[]; onSave: (stages: string[]) => void;
}) {
  const [selected, setSelected] = useState([...stages]);
  const [selectOpen, setSelectOpen] = useState(false);
  const unchanged = selected.length === stages.length && selected.every((stage) => stages.includes(stage));
  return <ProfileDialog title="Выберите этапы кандидата" pending={pending} onClose={onClose} closeOnEscape={!selectOpen}
    disabled={!selected.length || unchanged} onApply={() => onSave(selected)}>
    <MultiSelect<string> label="Этапы программы" placeholder="Выбрать из списка" value={selected} size="md" disabled={pending}
      hint="У кандидата должен остаться хотя бы один этап." search searchPlaceholder="Поиск"
      renderValue={(values) => values.length === 1 ? values[0].label : `Выбрано этапов: ${values.length}`}
      options={options.map((stage) => ({ value: stage, label: stage }))} clearable open={selectOpen} onOpenChange={setSelectOpen}
      onValueChange={setSelected} />
  </ProfileDialog>;
}
