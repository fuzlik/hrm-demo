import {
  Button,
  IconButton,
  ListItem,
  ListItemVariant,
  Modal,
  ModalType,
  Popover,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Separator,
  Text,
  TextColor,
  TextShade,
  TextVariant,
  TextWeight,
} from '@games-alabuga/ui-kit-dev-redesign';
import { Ellipsis, UserRoundPlus, UserRoundX } from 'lucide-react';
import { useEffect, useState } from 'react';
import { LeadSearchSelect } from './LeadSearchSelect';

const assignLabel = 'Назначить ответственного HR';
const actionLabels = { assign: assignLabel, exclude: 'Исключить' };
type LeadAction = keyof typeof actionLabels;

export function LeadRowActions({ onOpen, onAssign, onExclude, onChangeReason }: {
  onOpen?: () => void;
  onAssign?: () => void;
  onExclude?: () => void;
  onChangeReason?: () => void;
}) {
  const [open, setOpen] = useState(false);

  function run(action: () => void) {
    setOpen(false);
    action();
  }

  return (
    <div className="lead-row-actions" onClick={(event) => event.stopPropagation()}>
      <Popover open={open} onOpenChange={setOpen}>
        <Popover.Trigger>
          <IconButton size="xs" type="ghost" color="inverse" icon={Ellipsis} iconSize={16} aria-label="Действия" />
        </Popover.Trigger>
        <Popover.Content matchTriggerWidth={false} align="end" aria-label="Действия с кандидатом">
          <Popover.Surface className="lead-row-actions-menu">
            {onOpen && <ListItem size="sm" title="Открыть" onClick={() => run(onOpen)} />}
            {onChangeReason && <ListItem size="sm" title="Изменить причину" onClick={() => run(onChangeReason)} />}
            {onAssign && (
              <ListItem size="sm" title={assignLabel} iconLeft={UserRoundPlus} onClick={() => run(onAssign)} />
            )}
            {onAssign && onExclude && <Separator />}
            {onExclude && (
              <ListItem
                size="sm"
                className="lead-row-exclude"
                title={actionLabels.exclude}
                iconLeft={UserRoundX}
                variant={ListItemVariant.Danger}
                onClick={() => run(onExclude)}
              />
            )}
          </Popover.Surface>
        </Popover.Content>
      </Popover>
    </div>
  );
}

export function LeadBulkActions({ canAssign, canExclude, onApply }: {
  canAssign: boolean;
  canExclude: boolean;
  onApply: (action: LeadAction) => void;
}) {
  const [action, setAction] = useState<LeadAction | null>(null);

  return (
    <div className="lead-bulk-controls" data-action={action ?? undefined}>
      <Select className="lead-bulk-select" size="sm" label="Действия" value={action} onValueChange={setAction} clearable={false}>
        <SelectTrigger size="sm">
          <SelectValue placeholder="Выбрать из списка">
            {action && actionLabels[action]}
          </SelectValue>
        </SelectTrigger>
        <SelectContent className="lead-bulk-menu" side="top" sideOffset={8}>
          {canAssign && (
              <SelectItem value="assign">
                <span className="lead-bulk-option"><UserRoundPlus size={16} aria-hidden="true" />{assignLabel}</span>
              </SelectItem>
          )}
          {canAssign && canExclude && <Separator />}
          {canExclude && (
              <SelectItem value="exclude" className="lead-bulk-danger">
                <span className="lead-bulk-option"><UserRoundX size={16} aria-hidden="true" />{actionLabels.exclude}</span>
              </SelectItem>
          )}
        </SelectContent>
      </Select>
      <Button size="md" type="flat" color="brand" disabled={!action} onClick={() => action && onApply(action)}>
        Применить
      </Button>
    </div>
  );
}

export function AssignLeadOwnerModal({ bulk, owners, onClose, onAssign }: {
  bulk: boolean;
  owners: string[];
  onClose: () => void;
  onAssign: (name: string) => boolean;
}) {
  const [owner, setOwner] = useState<string | null>(null);
  const [missingOwner, setMissingOwner] = useState(false);

  useEffect(() => {
    function dismiss(event: KeyboardEvent) {
      if (event.key === 'Escape' && !event.defaultPrevented) onClose();
    }
    document.addEventListener('keydown', dismiss);
    return () => document.removeEventListener('keydown', dismiss);
  }, [onClose]);

  function save() {
    if (!owner) {
      setMissingOwner(true);
      return;
    }
    if (onAssign(owner)) onClose();
  }

  return (
    <Modal
      type={ModalType.modal}
      size="sm"
      open
      onOpenChange={(open) => { if (!open) onClose(); }}
      closeOnEscape={false}
      className="lead-action-modal assign-lead-modal"
      withBodyPadding={false}
      title={<Text as="h2" variant={TextVariant.H3} weight={TextWeight.Semibold} className="lead-action-title">{assignLabel}</Text>}
      subtitle={(
        <Text as="p" variant={TextVariant.B1} weight={TextWeight.Medium} color={TextColor.Basic} shade={TextShade.Complementary} className="lead-action-subtitle">
          Выберите сотрудника, который будет вести
          <br />
          {bulk ? 'лидов.' : 'лида.'}
        </Text>
      )}
      bottomSlot={(
        <div className="lead-action-footer">
          <Button size="sm" type="flat" color="inverse" onClick={onClose}>Отмена</Button>
          <Button size="sm" type="fill" color="brand" disabled={bulk && !owner} onClick={save}>
            Сохранить
          </Button>
        </div>
      )}
    >
      <div className="lead-action-body">
        <LeadSearchSelect
          label="Ответственный HR"
          searchLabel="Поиск сотрудников"
          emptyMessage="Сотрудники не найдены"
          value={owner}
          options={owners.map((name) => ({ value: name, label: name }))}
          hintError={missingOwner ? 'Выберите ответственного HR' : undefined}
          onValueChange={(value) => {
            setOwner(value);
            setMissingOwner(false);
          }}
        />
      </div>
    </Modal>
  );
}
