import { Button, modalController, Text, TextColor, TextShade, TextVariant, TextWeight } from '@games-alabuga/ui-kit-dev-redesign';

let warningId: string | undefined;

export function showCardTemplateLeaveWarning(onLeave: () => void) {
  if (warningId) return;

  const id = modalController.show<boolean>({
    size: 'small',
    title: <Text as="h2" variant={TextVariant.H3} weight={TextWeight.Semibold}>Несохранённые изменения</Text>,
    subtitle: (
      <Text as="p" variant={TextVariant.B2} color={TextColor.Basic} shade={TextShade.Complementary}>
        Если уйти сейчас, правки шаблона будут потеряны.
      </Text>
    ),
    content: (
      <div className="cards-leave-actions">
        <Button size="sm" type="flat" color="inverse" onClick={() => modalController.closeById(id)}>
          Остаться
        </Button>
        <Button size="sm" type="fill" color="danger" onClick={() => modalController.closeById(id, true)}>
          Уйти без сохранения
        </Button>
      </div>
    ),
    onClose: (confirmed) => {
      warningId = undefined;
      if (confirmed) onLeave();
    },
  });
  warningId = id;
}
