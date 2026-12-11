import {
  Button,
  CheckBox,
  Input,
  Modal,
  ModalType,
  Text,
  TextColor,
  TextShade,
  TextVariant,
  TextWeight,
} from '@games-alabuga/ui-kit-dev-redesign';
import { useEffect, useId, useState } from 'react';
import type { SettingsExclusionReason } from '../demo-data/settings-exclusion-reasons';

export const EXCLUSION_REASON_NAME_MAX = 100;

export type ExclusionReasonDraft = {
  name: string;
  blacklist: boolean;
};

type ExclusionReasonModalProps = {
  open: boolean;
  reason?: SettingsExclusionReason | null;
  onOpenChange: (open: boolean) => void;
  onSubmit: (draft: ExclusionReasonDraft) => boolean;
};

export function ExclusionReasonModal({
  open,
  reason = null,
  onOpenChange,
  onSubmit,
}: ExclusionReasonModalProps) {
  const editing = Boolean(reason);
  const titleId = useId();
  const hintId = useId();
  const [name, setName] = useState('');
  const [blacklist, setBlacklist] = useState(false);
  const trimmed = name.trim();
  const canSubmit = Boolean(trimmed) && trimmed.length <= EXCLUSION_REASON_NAME_MAX;

  useEffect(() => {
    if (!open) return;
    setName(reason?.name ?? '');
    setBlacklist(reason?.blacklist ?? false);
  }, [open, reason]);

  function submit() {
    if (!canSubmit) return;
    if (onSubmit({ name: trimmed, blacklist })) onOpenChange(false);
  }

  return (
    <Modal
      type={ModalType.modal}
      size="sm"
      open={open}
      onOpenChange={onOpenChange}
      className="exclusion-reason-modal"
      withBodyPadding={false}
      title={(
        <Text as="h2" variant={TextVariant.H3} weight={TextWeight.Semibold} className="exclusion-reason-modal-title">
          {editing ? 'Редактирование исключения' : 'Создание исключения'}
        </Text>
      )}
      bottomSlot={(
        <div className="exclusion-reason-modal-actions">
          <Button size="sm" type="flat" color="inverse" onClick={() => onOpenChange(false)}>
            Отмена
          </Button>
          <Button size="sm" type="fill" color="brand" disabled={!canSubmit} onClick={submit}>
            {editing ? 'Сохранить' : 'Создать'}
          </Button>
        </div>
      )}
    >
      <div className="exclusion-reason-modal-body">
        <Input
          size="md"
          label="Название"
          required
          value={name}
          maxCount={EXCLUSION_REASON_NAME_MAX}
          maxLength={EXCLUSION_REASON_NAME_MAX}
          onChange={(event) => setName(event.target.value)}
        />
        <div className="exclusion-reason-blacklist">
          <CheckBox
            size="md"
            checked={blacklist}
            onChange={(event) => setBlacklist(event.target.checked)}
            aria-labelledby={titleId}
            aria-describedby={hintId}
          />
          <button
            type="button"
            className="exclusion-reason-blacklist-copy"
            onClick={() => setBlacklist((current) => !current)}
          >
            <Text id={titleId} as="span" variant={TextVariant.H4} weight={TextWeight.Semibold}>
              Добавить в ЧС
            </Text>
            <Text
              id={hintId}
              as="span"
              variant={TextVariant.B2}
              color={TextColor.Basic}
              shade={TextShade.Complementary}
            >
              При исключении по этой причине кандидат попадёт в чёрный список
            </Text>
          </button>
        </div>
      </div>
    </Modal>
  );
}
