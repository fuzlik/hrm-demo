import { Card, Label, Modal, ModalType, Separator, Text, TextColor, TextShade, TextVariant, TextWeight } from '@games-alabuga/ui-kit-dev-redesign';
import { ArrowRightLeft, Eye, EyeClosed, History, Plus, Trash } from 'lucide-react';
import type { CardTemplateChange, CardTemplateSave } from '../scenario/card-template-history';

const historyDay = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long' });
const historyTime = new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit' });
const savedChange = { kind: 'save', title: 'Шаблон сохранён', detail: undefined } as const;
const changeAppearance = {
  add: { icon: Plus, color: 'brand' },
  change: { icon: ArrowRightLeft, color: 'brand' },
  remove: { icon: Trash, color: 'danger' },
  show: { icon: Eye, color: 'inverse' },
  hide: { icon: EyeClosed, color: 'inverse' },
  save: { icon: History, color: 'inverse' },
} as const;

function CardHistoryEvent({ change, author, savedAt, source }: {
  change: CardTemplateChange | typeof savedChange; author: string; savedAt: string; source?: CardTemplateSave['source'];
}) {
  const { icon, color } = changeAppearance[change.kind];
  return (
    <Card size="sm" variant="secondary" className="cards-history-event">
      <div className="cards-history-event-head">
        <Label className="cards-history-icon" type="flat" size="xs" color={color} iconOnly={icon} rounded aria-hidden="true" />
        <Text as="span" variant={TextVariant.B3} weight={TextWeight.Medium} color={TextColor.Basic} shade={TextShade.Complementary}>
          {source === '1c' ? author : `HR – ${author}`}
        </Text>
        <time dateTime={savedAt}>{historyTime.format(new Date(savedAt))}</time>
      </div>
      <div className="cards-history-event-body">
        <Text as="p" variant={TextVariant.B1} weight={TextWeight.Medium}>{change.title}</Text>
        {change.detail && (
          <Text as="p" variant={TextVariant.B2} weight={TextWeight.Medium} color={TextColor.Basic} shade={TextShade.Complementary}>
            {change.detail}
          </Text>
        )}
      </div>
    </Card>
  );
}

export function CardTemplateHistoryDialog({ entries, onClose }: { entries: CardTemplateSave[]; onClose: () => void }) {
  const days = new Map<string, CardTemplateSave[]>();
  for (const entry of entries) {
    const date = new Date(entry.savedAt);
    const day = `${historyDay.format(date)}, ${date.getFullYear()}`;
    const saves = days.get(day);
    if (saves) saves.push(entry);
    else days.set(day, [entry]);
  }

  return (
    <Modal open type={ModalType.iceBox} size="sm" className="cards-history-modal" withBodyPadding={false}
      onOpenChange={(open) => { if (!open) onClose(); }}
      title={<Text as="h2" variant={TextVariant.H3} weight={TextWeight.Semibold} className="cards-history-title">
        История изменений карточки кандидата
      </Text>}>
      <div className="cards-history-list">
        {[...days].map(([day, saves]) => <section key={day} className="cards-history-day">
          <div className="cards-history-day-heading">
            <Separator margin="0" aria-hidden="true" />
            <Text as="h3" variant={TextVariant.B2} weight={TextWeight.Medium}>{day}</Text>
            <Separator margin="0" aria-hidden="true" />
          </div>
          <ol>
            {saves.flatMap(({ changes, author, savedAt, source }, saveIndex) =>
              (changes.length ? changes : [savedChange]).map((change, index) => (
                <li key={`${savedAt}-${saveIndex}-${index}`}>
                  <CardHistoryEvent change={change} author={author} savedAt={savedAt} source={source} />
                </li>
              )),
            )}
          </ol>
        </section>)}
        {!days.size && (
          <Text as="p" variant={TextVariant.B2} color={TextColor.Basic} shade={TextShade.Complementary}>
            Сохранений пока нет
          </Text>
        )}
      </div>
    </Modal>
  );
}
