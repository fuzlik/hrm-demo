import { UIKitProvider } from '@games-alabuga/ui-kit-dev-redesign';
import { lazy, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@games-alabuga/ui-kit-dev-redesign/styles.css';
import './ui/styles.css';
import { ApplicationLayout } from './ui/ApplicationLayout';
import { HolidayDecor } from './ui/HolidayDecor';
import { HrmDemo } from './ui/HrmDemo';
import { ScreenBoundary } from './ui/ScreenBoundary';

const Calculator = lazy(() => import('./ui/App').then(({ App }) => ({ default: App })));
const holidayEffectsKey = 'hrm.holiday-effects';

function readHolidayEffects() {
  try { return localStorage.getItem(holidayEffectsKey) !== 'off'; }
  catch { return true; }
}

function DemoApp() {
  const [holidayEffectsEnabled, setHolidayEffectsEnabled] = useState(readHolidayEffects);

  useEffect(() => {
    function syncHolidayEffects(event: StorageEvent) {
      if (event.key === holidayEffectsKey || event.key === null) {
        setHolidayEffectsEnabled(readHolidayEffects());
      }
    }

    window.addEventListener('storage', syncHolidayEffects);
    return () => window.removeEventListener('storage', syncHolidayEffects);
  }, []);

  function changeHolidayEffects(enabled: boolean) {
    setHolidayEffectsEnabled(enabled);
    try { localStorage.setItem(holidayEffectsKey, enabled ? 'on' : 'off'); }
    catch { /* The preference still applies to the current page. */ }
  }

  return (
    <UIKitProvider>
      {window.location.pathname === '/calculator' ? (
        <ApplicationLayout>
          <ScreenBoundary>
            <Calculator />
          </ScreenBoundary>
        </ApplicationLayout>
      ) : (
        <HrmDemo holidayEffectsEnabled={holidayEffectsEnabled} onHolidayEffectsChange={changeHolidayEffects} />
      )}
      {holidayEffectsEnabled && <HolidayDecor />}
    </UIKitProvider>
  );
}

const root = document.getElementById('root');
if (!root) throw new Error('Missing application root');

createRoot(root).render(<DemoApp />);
