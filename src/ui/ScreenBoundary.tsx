import { Button } from '@games-alabuga/ui-kit-dev-redesign';
import { Component, Suspense, type ReactNode } from 'react';

export class ScreenBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (this.state.failed) {
      return (
        <div className="screen-status">
          <p role="alert">Не удалось открыть раздел.</p>
          <Button size="sm" type="flat" color="brand" onClick={() => window.location.reload()}>Повторить</Button>
        </div>
      );
    }

    return (
      <Suspense fallback={<p className="screen-status" role="status">Загружаем раздел…</p>}>
        {this.props.children}
      </Suspense>
    );
  }
}
