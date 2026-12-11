import type { LucideIcon } from 'lucide-react';
import { Check, CircleAlert, RefreshCw, X } from 'lucide-react';

export type FieldHistoryKind = 'add' | 'change' | 'exclude' | 'error';

export type FieldHistoryEvent = {
  id: string;
  kind: FieldHistoryKind;
  title: string;
  detail?: string;
  change?: string;
};

export type FieldHistoryVersion = {
  id: string;
  label: string;
  events: FieldHistoryEvent[];
};

export const fieldHistoryKindMeta: Record<FieldHistoryKind, {
  label: string;
  color: 'positive' | 'info' | 'danger';
  icon: LucideIcon;
}> = {
  add: { label: 'Добавление', color: 'positive', icon: Check },
  change: { label: 'Изменение', color: 'info', icon: RefreshCw },
  exclude: { label: 'Исключение', color: 'danger', icon: X },
  error: { label: 'Ошибка обработки', color: 'danger', icon: CircleAlert },
};

const sampleEvents: FieldHistoryEvent[] = [
  {
    id: 'add',
    kind: 'add',
    title: 'Добавлено новое поле «Дата рождение»',
  },
  {
    id: 'change',
    kind: 'change',
    title: 'Изменение в поле «Дата рождение»',
    detail: 'Изменилось название поля',
    change: 'Дата рождения → Дата рождение',
  },
  {
    id: 'exclude',
    kind: 'exclude',
    title: 'Поле «Дата рождение» исключен',
  },
  {
    id: 'error',
    kind: 'error',
    title: 'Не получилось обработать данные из 1С',
    detail: 'Причина: Неверная аутентификация и права (HTTP 401 / 403)',
  },
];

export function createDemoFieldHistory(programId: string): FieldHistoryVersion[] {
  return [
    {
      id: `${programId}-v2`,
      label: 'Версия 2',
      events: sampleEvents.map((event) => ({ ...event, id: `${programId}-v2-${event.id}` })),
    },
    {
      id: `${programId}-v1`,
      label: 'Версия 1',
      events: sampleEvents.map((event) => ({ ...event, id: `${programId}-v1-${event.id}` })),
    },
  ];
}
