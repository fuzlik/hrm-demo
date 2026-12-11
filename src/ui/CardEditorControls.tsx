import {
  Button, InputFiles, ListItem, ListItemVariant, Popover, Separator,
} from '@games-alabuga/ui-kit-dev-redesign';
import { ChevronDown, ChevronUp, EllipsisVertical, type LucideIcon } from 'lucide-react';
import { Fragment, useState } from 'react';
import type { CardLibraryField } from '../demo-data/card-sections';
import { defaultCardFileExtensions } from './CardTemplateField';

type MenuItem = { label: string; icon: LucideIcon; action: () => void; danger?: boolean; disabled?: boolean; separator?: boolean };

export function EditorFileField({ field, value, disabled, onChange }: {
  field: CardLibraryField; value: unknown; disabled?: boolean; onChange: (value: File[]) => void;
}) {
  const [error, setError] = useState('');
  const size = field.maxSizeMB ?? 5;
  const maxFiles = field.maxFiles ?? 1;
  const extensions = field.accept ?? defaultCardFileExtensions;
  const files = Array.isArray(value) ? value.filter((file): file is File => file instanceof File) : [];

  return (
    <div role="group" aria-label={field.label}>
      <InputFiles className="cards-editor-file" value={files} multiple={maxFiles > 1} maxFiles={maxFiles}
        disabled={disabled} viewMode={disabled}
        maxSize={size * 1024 ** 2} accept={extensions.map((extension) => `.${extension}`).join(',')}
        textSelect="Выберите файл" textDrag="или перетащите его сюда" placeholderFullWidth
        placeholder={`Размер файла — до ${size} МБ.\nФорматы — ${extensions.join(', ').toUpperCase()}.`}
        validateFile={(file) => file.size > 0 || 'Файл пуст'}
        error={Boolean(error)} onValidationError={({ message }) => setError(message ?? 'Не удалось добавить файл')}
        onChange={(next) => {
          setError('');
          onChange(next ?? []);
        }} />
      {error && <small className="cards-field-error" role="alert">{error}</small>}
    </div>
  );
}

export function CardMenu({ label, items, scope }: {
  label: string; items: MenuItem[]; scope: 'field' | 'section' | 'template';
}) {
  const [open, setOpen] = useState(false);
  const template = scope === 'template';
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Popover.Trigger>
        {template
          ? <Button className="cards-actions-trigger" size="sm" type="flat" color="inverse"
              iconRight={open ? ChevronUp : ChevronDown}>{label}</Button>
          : <Button size="xs" type="ghost" color="inverse" iconOnly={EllipsisVertical} aria-label={label} />}
      </Popover.Trigger>
      <Popover.Content matchTriggerWidth={false} align={template ? 'start' : 'end'}
        side={template ? 'top' : 'bottom'} aria-label={label}>
        <Popover.Surface className={`cards-field-actions-menu cards-field-actions-menu-${scope}`}>
          {items.map((item) => <Fragment key={item.label}>
            {item.separator && <Separator margin="1px 0" />}
            <ListItem size="sm" title={item.label} iconLeft={item.icon}
              variant={item.danger ? ListItemVariant.Danger : undefined}
              className={item.danger ? 'cards-field-delete' : undefined}
              disabled={item.disabled} onClick={() => { setOpen(false); item.action(); }} />
          </Fragment>)}
        </Popover.Surface>
      </Popover.Content>
    </Popover>
  );
}
