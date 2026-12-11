import {
  InsideSidebar,
  ListItem,
  Text,
  TextVariant,
  TextWeight,
} from '@games-alabuga/ui-kit-dev-redesign';
import { Ban, CirclePlus } from 'lucide-react';
import type { ReactNode } from 'react';

export type SettingsSection = 'exclusions' | 'candidate';

export function SettingsLayout({
  section,
  showCandidateNav,
  onSectionChange,
  children,
}: {
  section: SettingsSection;
  showCandidateNav: boolean;
  onSectionChange: (section: SettingsSection) => void;
  children: ReactNode;
}) {
  return (
    <div className="settings-layout">
      <InsideSidebar
        className="settings-inside-sidebar"
        title={(
          <Text variant={TextVariant.H3} weight={TextWeight.Semibold}>
            {showCandidateNav ? 'Конструктор' : 'Настройка параметров'}
          </Text>
        )}
        slotContent={(
          <div className="settings-inside-nav" role="navigation" aria-label="Разделы настроек">
            <ListItem
              size="xs"
              iconLeft={Ban}
              title="Причины исключений"
              wrapText={false}
              selected={section === 'exclusions'}
              visualSelected={section === 'exclusions'}
              onClick={() => onSectionChange('exclusions')}
            />
            {showCandidateNav && (
              <ListItem
                size="xs"
                iconLeft={CirclePlus}
                title="Создание кандидата"
                wrapText={false}
                selected={section === 'candidate'}
                visualSelected={section === 'candidate'}
                onClick={() => onSectionChange('candidate')}
              />
            )}
          </div>
        )}
      />
      <div className="settings-content">{children}</div>
    </div>
  );
}
