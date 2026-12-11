import { AppLayout, Button, Header, useTheme } from '@games-alabuga/ui-kit-dev-redesign';
import type { ReactNode } from 'react';

type ApplicationLayoutProps = {
  children: ReactNode;
  fill?: boolean;
  header?: ReactNode;
  sidebar?: ReactNode;
};

export function ApplicationLayout({ children, fill, header, sidebar }: ApplicationLayoutProps) {
  const { theme, toggleTheme } = useTheme();

  return (
    <AppLayout
      container={fill ? 'fill' : undefined}
      size={fill ? undefined : 1040}
      sidebar={sidebar}
      header={header === undefined ? (
        <Header
          title="Демо"
          role="presentation"
          showMenuButton={false}
          showNotification={false}
          topSlot={
            <Button size="xs" color="generic" type="ghost" onClick={toggleTheme}>
              {theme === 'dark' ? 'Светлая тема' : 'Тёмная тема'}
            </Button>
          }
        />
      ) : header}
    >
      {children}
    </AppLayout>
  );
}
