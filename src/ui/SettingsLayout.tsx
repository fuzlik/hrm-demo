import {
  InsideSidebar,
  ListItem,
  Text,
  TextVariant,
  TextWeight,
} from '@games-alabuga/ui-kit-dev-redesign';
import { Ban, CirclePlus, KeyRound } from 'lucide-react';
import type { ReactNode } from 'react';
import type { SettingsSection } from './hrmNavigation';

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
            {showCandidateNav && section !== 'duplicate-keys' ? 'Конструктор' : 'Настройка параметров'}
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
            {showCandidateNav && (
              <ListItem
                size="xs"
                iconLeft={KeyRound}
                title="Ключи нахождения дубликатов"
                wrapText={false}
                selected={section === 'duplicate-keys'}
                visualSelected={section === 'duplicate-keys'}
                onClick={() => onSectionChange('duplicate-keys')}
              />
            )}
          </div>
        )}
      />
      <div className="settings-content">{children}</div>
    </div>
  );
}
