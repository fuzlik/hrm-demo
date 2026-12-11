import { CheckBox, Counter, IconButton, ListItem, ListItemVariant, Popover, Separator } from '@games-alabuga/ui-kit-dev-redesign';
import { EllipsisVertical, Pencil, Trash } from 'lucide-react';
import { useId, useState } from 'react';
import type { SchemaField } from '../demo-data/fields';
import { resolvePresetField } from '../demo-data/lead-preset-fields';
import { comparisonLabels, type PresetCondition } from '../demo-data/lead-presets';
import { conditionComparisons, conditionOptions } from '../scenario/lead-preset-selection';

export function LeadPresetConditionMenu({
  name, enabled, canApply, conditions, fields, disabledConditions, saving, onToggle, onConditionToggle, onEdit, onDelete,
}: {
  name: string;
  enabled: boolean;
  canApply: boolean;
  conditions: PresetCondition[];
  fields: ReadonlyMap<string, SchemaField>;
  disabledConditions: string[];
  saving: boolean;
  onToggle: (checked: boolean) => void;
  onConditionToggle: (id: string, checked: boolean) => void;
  onEdit?: () => void;
  onDelete?: () => void;
}) {
  const fieldId = useId();
  const [open, setOpen] = useState(false);
  const active = canApply && enabled && conditions.some(({ id }) => !disabledConditions.includes(id));
  const showConditions = conditions.length > 1;
  const unavailable = canApply ? undefined : 'Фильтр доступен только выбранным ролям';
  const label = <><span>{name}</span>
    <Counter className="preset-count" count={conditions.length} size="xs" variant="neutral" aria-hidden="true" />
  </>;

  return (
    <div className="preset-filter-chip" data-active={active}>
      {showConditions ? <Popover>
        <Popover.Trigger>
          <button type="button" className="preset-filter-name" title={name}
            aria-label={`Условия фильтра «${name}»`} aria-description={unavailable ?? (active ? 'Фильтр включён' : 'Фильтр выключен')}>
            {label}
          </button>
        </Popover.Trigger>
        <Popover.Content align="start" aria-label={`Условия фильтра «${name}»`} matchTriggerWidth={false}>
          <Popover.Surface className="lead-preset-menu">
            <div className="preset-condition-option">
              <CheckBox id={fieldId} size="xs" checked={active} disabled={saving || !canApply}
                onChange={(event) => onToggle(event.target.checked)} />
              <label htmlFor={fieldId}>Применять фильтр</label>
            </div>
            <Separator />
            <Popover.ScrollArea maxHeight={280} showScrollbar className="w-full">
              {conditions.map((condition, index) => {
                const resolved = resolvePresetField(fields, condition.field);
                const comparison = resolved && conditionComparisons(resolved.field).find((value) => value === condition.comparison);
                const options = resolved && comparison ? conditionOptions(resolved.field, comparison) : undefined;
                const values = Array.isArray(condition.query) ? condition.query : [condition.query];
                const value = values.map((entry) => options?.find((option) => String(option.value) === entry)?.label ?? entry).join(', ');
                const label = resolved?.label ?? `Условие ${index + 1} · недоступное поле`;
                const description = comparison && `${comparisonLabels[comparison]} ${value}`.trim();
                const id = `${fieldId}-${index}`;

                return <div key={condition.id} className="preset-condition-option">
                  <CheckBox id={id} size="xs" checked={canApply && !disabledConditions.includes(condition.id)} disabled={saving || !canApply}
                    onChange={(event) => onConditionToggle(condition.id, event.target.checked)} />
                  <label htmlFor={id}>
                    {label}
                    {description && <span>{description}</span>}
                  </label>
                </div>;
              })}
            </Popover.ScrollArea>
          </Popover.Surface>
        </Popover.Content>
    </Popover> : <button type="button" className="preset-filter-name" title={unavailable ?? name}
        aria-pressed={active} aria-description={unavailable} disabled={saving || !canApply} onClick={() => onToggle(!active)}>
        {label}
      </button>}
      {onEdit && <Popover open={open} onOpenChange={setOpen}>
        <Popover.Trigger>
          <IconButton className="lead-tab-action preset-filter-actions" size="xs" type="flat" color="inverse"
            icon={EllipsisVertical} iconSize={20}
            aria-label={`Действия с фильтром «${name}»`} />
        </Popover.Trigger>
        <Popover.Content align="start" aria-label={`Действия с фильтром «${name}»`} matchTriggerWidth={false}>
          <Popover.Surface className="lead-preset-menu lead-preset-actions-menu">
            <ListItem size="sm" title="Редактировать" leading={<Pencil className="preset-filter-edit-icon" size={16} aria-hidden="true" />}
              onClick={() => { setOpen(false); onEdit(); }} />
            <Separator />
            <ListItem size="sm" title="Удалить" variant={ListItemVariant.Danger} leading={<Trash size={16} aria-hidden="true" />}
              onClick={() => { setOpen(false); onDelete?.(); }} />
          </Popover.Surface>
        </Popover.Content>
      </Popover>}
    </div>
  );
}
