import { Block, Label, Modal, ModalType, Text, TextColor, TextShade, TextVariant, TextWeight } from '@games-alabuga/ui-kit-dev-redesign';
import type { MouseEventHandler } from 'react';
import type { ArchivedProgram } from '../demo-data/programs';
import { programHref } from './hrmNavigation';

const archiveDateFormat = new Intl.DateTimeFormat('ru-RU', {
  day: '2-digit', month: '2-digit', year: '2-digit', timeZone: 'UTC',
});

type ArchivedProgramsModalProps = {
  programs: ArchivedProgram[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onNavigate: MouseEventHandler<HTMLAnchorElement>;
};

export function ArchivedProgramsModal({ programs, open, onOpenChange, onNavigate }: ArchivedProgramsModalProps) {
  return (
    <Modal
      type={ModalType.modal}
      size="sm"
      open={open}
      onOpenChange={onOpenChange}
      className="program-archive-modal"
      withBodyPadding={false}
      title={<Text as="h2" variant={TextVariant.H3} weight={TextWeight.Semibold} className="program-archive-title">Архивные программы</Text>}
    >
      <div className="program-archive-list">
        {programs.length === 0 && <Text as="p" variant={TextVariant.B2}>Нет архивированных программ</Text>}
        {programs.map(({ id, title, hr, candidates, owner, archived }) => (
          <a key={id} className="program-archive-link" href={programHref(id)} onClick={onNavigate}>
            <Block size="sm" variant="basic" className="program-archive-card">
              <div className="program-archive-meta">
                <Label size="sm" color="danger" type="text" className="program-archive-date">
                  <span>Архивировано <time dateTime={archived.date}>{archiveDateFormat.format(new Date(archived.date))}</time></span>
                </Label>
                <Text as="span" variant={TextVariant.B3} color={TextColor.Basic} shade={TextShade.Secondary} weight={TextWeight.Medium}>{owner}</Text>
              </div>
              <div className="program-archive-summary">
                <Text as="h3" variant={TextVariant.B1} weight={TextWeight.Medium}>{title}</Text>
                <Text as="p" variant={TextVariant.B2} color={TextColor.Basic} shade={TextShade.Complementary}>Кол-во HR: {hr ?? '—'}</Text>
                <Text as="p" variant={TextVariant.B2} color={TextColor.Basic} shade={TextShade.Complementary}>Кол-во кандидатов: {candidates ?? '—'}</Text>
              </div>
            </Block>
          </a>
        ))}
      </div>
    </Modal>
  );
}
