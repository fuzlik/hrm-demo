import {
  Button,
  Modal,
  ModalType,
  Text,
  TextArea,
  TextColor,
  TextShade,
  TextVariant,
  TextWeight,
} from '@games-alabuga/ui-kit-dev-redesign';
import { useEffect, useState } from 'react';
import {
  COMMENT_MAX_LENGTH,
  OTHER_EXCLUSION_REASON,
} from '../demo-data/exclusion-reasons';
import { LeadSearchSelect } from './LeadSearchSelect';

export type ExcludeLeadPayload = {
  reason: string;
  comment: string;
};

type ExcludeLeadModalProps = {
  open: boolean;
  count: number;
  options: { value: string; label: string }[];
  previous?: ExcludeLeadPayload;
  onOpenChange: (open: boolean) => void;
  onConfirm: (payload: ExcludeLeadPayload) => boolean;
};

export function ExcludeLeadModal({ open, count, options, previous, onOpenChange, onConfirm }: ExcludeLeadModalProps) {
  const plural = count > 1;
  const [reason, setReason] = useState<string | null>(null);
  const [comment, setComment] = useState('');
  const needsComment = reason === OTHER_EXCLUSION_REASON;
  const canSubmit = options.some(({ value }) => value === reason) && (!needsComment || Boolean(comment.trim()));

  useEffect(() => {
    if (!open) return;
    setReason(previous?.reason ?? null);
    setComment(previous?.comment ?? '');
  }, [open, previous?.reason, previous?.comment]);

  useEffect(() => {
    if (!open) return;
    function dismiss(event: KeyboardEvent) {
      if (event.key === 'Escape' && !event.defaultPrevented) onOpenChange(false);
    }
    document.addEventListener('keydown', dismiss);
    return () => document.removeEventListener('keydown', dismiss);
  }, [open, onOpenChange]);

  function submit() {
    if (!reason || !canSubmit) return;
    if (onConfirm({ reason, comment: comment.trim() })) onOpenChange(false);
  }

  return (
    <Modal
      type={ModalType.modal}
      size="sm"
      open={open}
      onOpenChange={onOpenChange}
      closeOnEscape={false}
      className="lead-action-modal exclude-lead-modal"
      withBodyPadding={false}
      title={(
        <Text as="h2" variant={TextVariant.H3} weight={TextWeight.Semibold} className="lead-action-title">
          {previous ? 'Изменить причину исключения' : plural ? 'Исключить кандидатов' : 'Исключить кандидата'}
        </Text>
      )}
      subtitle={!previous && (
        <Text as="p" className="lead-action-subtitle" variant={TextVariant.B1} weight={TextWeight.Medium} color={TextColor.Basic} shade={TextShade.Complementary}>
          {plural ? 'Кандидаты перейдут во вкладку' : 'Кандидат перейдёт во вкладку'}
          <br />
          «Исключённые» этой программы.
        </Text>
      )}
      bottomSlot={(
        <div className="lead-action-footer">
          <Button size="sm" type="flat" color="inverse" onClick={() => onOpenChange(false)}>Отмена</Button>
          <Button size="sm" type="fill" color="brand" disabled={!canSubmit} onClick={submit}>{previous ? 'Сохранить' : 'Исключить'}</Button>
        </div>
      )}
    >
      <div className="lead-action-body">
        <LeadSearchSelect
          label="Причина исключения"
          searchLabel="Поиск причин исключения"
          emptyMessage="Причины не найдены"
          options={options}
          value={reason}
          onValueChange={(value) => {
            setReason(value);
            if (value !== OTHER_EXCLUSION_REASON) setComment('');
          }}
        />
          <TextArea
            className="exclude-lead-comment"
            size="md"
            label="Комментарий"
            aria-required={needsComment}
            placeholder="Уточните причину исключения"
            required={needsComment}
            value={comment}
            maxLength={COMMENT_MAX_LENGTH}
            resizeMode="both"
            clearable={false}
            onChange={(event) => setComment(event.target.value)}
          />
      </div>
    </Modal>
  );
}
