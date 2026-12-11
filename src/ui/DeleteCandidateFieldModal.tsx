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

export type DeleteCandidateFieldTarget = {
  ids: string[];
  count: number;
};

type DeleteCandidateFieldModalProps = {
  target: DeleteCandidateFieldTarget | null;
  onOpenChange: (open: boolean) => void;
  onConfirm: (target: DeleteCandidateFieldTarget) => void;
};

export function DeleteCandidateFieldModal({
  target,
  onOpenChange,
  onConfirm,
}: DeleteCandidateFieldModalProps) {
  const open = target !== null;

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
      className="delete-candidate-field-modal"
      withBodyPadding={false}
      title={(
        <Text as="h2" variant={TextVariant.H3} weight={TextWeight.Semibold} className="delete-candidate-field-title">
          Вы уверены что хотите удалить поле?
        </Text>
      )}
      subtitle={(
        <Text
          as="p"
          variant={TextVariant.B1}
          weight={TextWeight.Medium}
          color={TextColor.Basic}
          shade={TextShade.Complementary}
          className="delete-candidate-field-subtitle"
        >
          {`Выбрано: ${target?.count ?? 0}`}
        </Text>
      )}
      bottomSlot={(
        <div className="delete-candidate-field-actions">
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
