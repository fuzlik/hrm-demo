import {
  Button,
  Modal,
  ModalType,
  Text,
  TextColor,
  TextShade,
  TextVariant,
  TextWeight,
} from '@games-alabuga/ui-kit-dev-redesign';
import type { SettingsExclusionReason } from '../demo-data/settings-exclusion-reasons';

export type DeleteExclusionTarget =
  | { mode: 'single'; reason: SettingsExclusionReason }
  | { mode: 'bulk'; count: number; ids: string[] };

type DeleteExclusionReasonModalProps = {
  target: DeleteExclusionTarget | null;
  onOpenChange: (open: boolean) => void;
  onConfirm: (target: DeleteExclusionTarget) => void;
};

export function DeleteExclusionReasonModal({
  target,
  onOpenChange,
  onConfirm,
}: DeleteExclusionReasonModalProps) {
  const open = target !== null;
  const isBulk = target?.mode === 'bulk';

  function confirm() {
    if (!target) return;
    onConfirm(target);
    onOpenChange(false);
  }

  return (
    <Modal
      type={ModalType.dialog}
      size="sm"
      open={open}
      onOpenChange={onOpenChange}
      className="delete-exclusion-reason-modal"
      withBodyPadding={false}
      title={(
        <Text as="h2" variant={TextVariant.H3} weight={TextWeight.Semibold} className="delete-exclusion-reason-title">
          {isBulk
            ? 'Вы уверены что хотите удалить исключения?'
            : 'Вы уверены что хотите удалить исключение?'}
        </Text>
      )}
      subtitle={(
        <Text
          as="p"
          variant={TextVariant.B1}
          weight={TextWeight.Medium}
          color={TextColor.Basic}
          shade={TextShade.Complementary}
          className="delete-exclusion-reason-subtitle"
        >
          {isBulk && target?.mode === 'bulk'
            ? `Выбрано: ${target.count}`
            : `Название: ${target?.mode === 'single' ? target.reason.name : '—'}`}
        </Text>
      )}
      bottomSlot={(
        <div className="delete-exclusion-reason-actions">
          <Button size="sm" type="flat" color="inverse" onClick={() => onOpenChange(false)}>
            Отмена
          </Button>
          <Button size="sm" type="fill" color="danger" onClick={confirm}>
            Удалить
          </Button>
        </div>
      )}
    />
  );
}
