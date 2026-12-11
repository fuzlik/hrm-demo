import {
  Card,
  Label,
  Modal,
  ModalType,
  Text,
  TextColor,
  TextShade,
  TextVariant,
  TextWeight,
} from '@games-alabuga/ui-kit-dev-redesign';
import {
  createDemoFieldHistory,
  fieldHistoryKindMeta,
  type FieldHistoryEvent,
  type FieldHistoryVersion,
} from '../demo-data/field-history';

function HistoryEventCard({ event }: { event: FieldHistoryEvent }) {
  const meta = fieldHistoryKindMeta[event.kind];

  return (
    <Card size="sm" variant="secondary" className="fields-history-card">
      <Label type="text" color={meta.color} size="xs" iconLeft={meta.icon} className="fields-history-kind">
        {meta.label}
      </Label>
      <div className="fields-history-event-text">
        <Text as="h3" variant={TextVariant.B1} weight={TextWeight.Semibold}>{event.title}</Text>
        {event.detail && (
          <Text as="p" variant={TextVariant.B2} weight={TextWeight.Medium} color={TextColor.Basic} shade={TextShade.Complementary}>
            {event.detail}
          </Text>
        )}
        {event.change && (
          <Text as="p" variant={TextVariant.B2} weight={TextWeight.Medium} color={TextColor.Basic} shade={TextShade.Complementary}>
            {event.change}
          </Text>
        )}
      </div>
    </Card>
  );
}

function HistoryVersion({ version }: { version: FieldHistoryVersion }) {
  return (
    <section className="fields-history-version" aria-label={version.label}>
      <Label type="flat" color="inverse" size="xs" rounded className="fields-history-version-label">
        {version.label}
      </Label>
      <div className="fields-history-events">
        {version.events.map((event) => (
          <HistoryEventCard key={event.id} event={event} />
        ))}
      </div>
    </section>
  );
}

type FieldsHistoryModalProps = {
  programId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function FieldsHistoryModal({ programId, open, onOpenChange }: FieldsHistoryModalProps) {
  const versions = createDemoFieldHistory(programId);

  return (
    <Modal
      type={ModalType.modal}
      size="sm"
      open={open}
      onOpenChange={onOpenChange}
      className="fields-history-modal"
      withBodyPadding={false}
      title={(
        <Text as="h2" variant={TextVariant.H3} weight={TextWeight.Semibold} className="fields-history-title">
          История полей
        </Text>
      )}
    >
      <div className="fields-history-list">
        {versions.map((version) => (
          <HistoryVersion key={version.id} version={version} />
        ))}
      </div>
    </Modal>
  );
}
