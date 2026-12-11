import { Button, IconButton, Label, Popover, Select, Text, TextVariant, TextWeight } from '@games-alabuga/ui-kit-dev-redesign';
import { X } from 'lucide-react';
import { useState } from 'react';
import { baseFieldParameters, type BaseFieldParameter } from '../demo-data/platform-fields';
import type { Program } from '../demo-data/programs';
import type { BaseFieldAssignments } from '../storage/base-field-parameters';

export function FieldPrograms({ programs }: { programs: readonly Program[] }) {
  if (!programs.length) return '—';
  const extra = programs.slice(2);
  return (
    <div className="platform-field-programs" onClick={(event) => event.stopPropagation()}>
      {programs.slice(0, 2).map(({ id, title }) => (
        <Label key={id} size="xs" type="flat" color="inverse" rounded className="platform-field-program">
          <span className="field-value" title={title}>{title}</span>
        </Label>
      ))}
      {extra.length > 0 && (
        <Popover>
          <Popover.Trigger>
            <Button size="sm" type="flat" color="inverse" aria-label={'Ещё программ: ' + extra.length}>
              {'+' + extra.length}
            </Button>
          </Popover.Trigger>
          <Popover.Content align="start" matchTriggerWidth={false} aria-label="Другие программы с этим полем"
            onCloseAutoFocus={(event) => {
              if (document.activeElement && document.activeElement !== document.body) event.preventDefault();
            }}>
            <Popover.Surface className="platform-field-programs-popover">
              <Popover.ScrollArea maxHeight={300} showScrollbar>
                <ul>
                  {extra.map(({ id, title }) => <li key={id}>
                    <Text as="span" variant={TextVariant.B2} weight={TextWeight.Medium}>{title}</Text>
                  </li>)}
                </ul>
              </Popover.ScrollArea>
            </Popover.Surface>
          </Popover.Content>
        </Popover>
      )}
    </div>
  );
}

export function BaseParameterCell({ fieldKey, fieldName, assignments, canEdit, onChange }: {
  fieldKey: string;
  fieldName: string;
  assignments: BaseFieldAssignments;
  canEdit: boolean;
  onChange: (key: string, value: BaseFieldParameter | null) => void;
}) {
  const value = assignments[fieldKey] ?? null;
  const [open, setOpen] = useState(false);
  if (!canEdit) return baseFieldParameters.find((parameter) => parameter.value === value)?.label ?? '—';

  const used = new Set(Object.values(assignments));
  const options = baseFieldParameters.map((option) => ({
    ...option,
    disabled: option.value !== value && used.has(option.value),
  }));
  return (
    <div className="platform-field-parameter" role="group" aria-label={'Базовый параметр для поля «' + fieldName + '»'}
      onClick={(event) => event.stopPropagation()}>
      <Select size="xs" value={value} options={options} disabled={options.every((option) => option.disabled)}
        clearable={false} open={open} onOpenChange={setOpen} onValueChange={(next) => onChange(fieldKey, next)}
        contentClassName="platform-parameter-options" sideOffset={4} placeholder={open ? 'Выбрать из списка' : 'Не выбрано'} />
      {value && (
        <IconButton size="xs" type="ghost" color="inverse" icon={X} className="platform-field-clear"
          aria-label="Снять назначение" onClick={() => onChange(fieldKey, null)} />
      )}
    </div>
  );
}
