import { resolveCardField, type CardAnswer, type CardLibraryField, type CardRule, type CardSectionField, type CardTemplate } from '../demo-data/card-sections';

export const cardHistoryKinds = ['add', 'change', 'remove', 'show', 'hide'] as const;
export type CardTemplateChange = {
  kind: typeof cardHistoryKinds[number];
  title: string;
  detail?: string;
};
export type CardTemplateSave = {
  savedAt: string;
  author: string;
  changes: CardTemplateChange[];
  source?: '1c';
};

const ruleAnswers: Record<CardAnswer, string> = { yes: 'Да', no: 'Нет' };

function ruleDescription(rule: CardRule | undefined, names: ReadonlyMap<string, string>) {
  if (!rule) return 'Без условия';
  const question = names.get(rule.source);
  return `${question ? `«${question}»` : 'Вопрос недоступен'} · ${rule.answers.map((answer) => ruleAnswers[answer]).join(' или ')}`;
}

function positionLabel(position: number) {
  return `Строка ${Math.floor(position / 2) + 1}, колонка ${position % 2 + 1}`;
}

function fieldLocation(sectionName: string, field: CardSectionField) {
  return `Раздел «${sectionName}» · ${field.fullWidth ? 'На всю ширину' : positionLabel(field.position)}`;
}

export function cardTemplateChanges(
  previous: CardTemplate, next: CardTemplate, library: ReadonlyMap<string, CardLibraryField>,
  clearedSections?: ReadonlyMap<string, ReadonlySet<string>>,
) {
  const changes: CardTemplateChange[] = [];
  const beforeSections = new Map(previous.sections.map((section) => [section.id, section]));
  const afterSections = new Map(next.sections.map((section) => [section.id, section]));
  const fieldLocations = (template: CardTemplate) => new Map(template.sections.flatMap((section) =>
    section.fields.map((field) => [field.catalogId, { field, section }] as const)));
  const beforeFields = fieldLocations(previous);
  const afterFields = fieldLocations(next);
  const fieldName = (field: CardSectionField) => resolveCardField(field, library).label;
  const beforeNames = new Map([...beforeFields].map(([id, { field }]) => [id, fieldName(field)]));
  const afterNames = new Map([...afterFields].map(([id, { field }]) => [id, fieldName(field)]));
  const clearedFields = new Set<string>();

  function recordChange(title: string, before: string, after: string) {
    changes.push({ kind: 'change', title, detail: `${before} → ${after}` });
  }

  function recordVisibility(label: string, before?: boolean, after?: boolean) {
    if (Boolean(before) === Boolean(after)) return;
    changes.push(after ? { kind: 'hide', title: `Скрыл ${label}`, detail: 'Видно → Скрыто' }
      : { kind: 'show', title: `Показал ${label}`, detail: 'Скрыто → Видно' });
  }

  function recordRule(label: string, before?: CardRule, after?: CardRule) {
    if (!before) {
      if (after) changes.push({ kind: 'add', title: `Добавил условие показа · ${label}`, detail: ruleDescription(after, afterNames) });
      return;
    }
    if (!after) {
      changes.push({ kind: 'remove', title: `Удалил условие показа · ${label}`, detail: ruleDescription(before, beforeNames) });
      return;
    }
    const sameAnswers = (Object.keys(ruleAnswers) as CardAnswer[]).every((answer) =>
      before.answers.includes(answer) === after.answers.includes(answer));
    if (before.source !== after.source || !sameAnswers) {
      recordChange(`Изменил условие показа · ${label}`, ruleDescription(before, beforeNames), ruleDescription(after, afterNames));
    } else if (beforeNames.has(before.source) !== afterNames.has(after.source)) {
      const event = afterNames.has(after.source) ? 'Вопрос условия возвращён в шаблон' : 'Вопрос условия удалён из шаблона';
      recordChange(`${event} · ${label}`, ruleDescription(before, beforeNames), ruleDescription(after, afterNames));
    }
  }

  for (const [index, section] of next.sections.entries()) {
    const before = beforeSections.get(section.id);
    const label = `раздел «${section.name}»`;
    if (!before) {
      changes.push({ kind: 'add', title: `Добавил ${label}`, detail: `Позиция ${index + 1}` });
    } else if (before.name !== section.name) {
      recordChange('Переименовал раздел', before.name, section.name);
    }
    recordVisibility(label, before?.hidden, section.hidden);
    recordRule(label, before?.rule, section.rule);

    const cleared = clearedSections?.get(section.id);
    const removed = before && cleared ? before.fields.filter(({ catalogId }) => cleared.has(catalogId) && !afterFields.has(catalogId)) : [];
    if (removed.length) {
      removed.forEach(({ catalogId }) => clearedFields.add(catalogId));
      changes.push({ kind: 'remove', title: `Очистил ${label}`, detail: removed.map(fieldName).join(', ') });
    }
  }

  const beforeOrder = previous.sections.filter(({ id }) => afterSections.has(id));
  const afterOrder = next.sections.filter(({ id }) => beforeSections.has(id));
  if (beforeOrder.some(({ id }, index) => id !== afterOrder[index].id)) {
    recordChange('Изменил порядок разделов', beforeOrder.map(({ name }) => name).join(', '),
      afterOrder.map(({ name }) => name).join(', '));
  }

  for (const [id, { field, section }] of afterFields) {
    const before = beforeFields.get(id);
    const label = `${field.type === 'sim' ? 'симуляцию' : 'поле'} «${fieldName(field)}»`;
    if (!before) {
      changes.push({ kind: 'add', title: `Добавил ${label}`, detail: fieldLocation(section.name, field) });
    } else if (before.section.id !== section.id) {
      recordChange(`Переместил ${label}`, fieldLocation(before.section.name, before.field), fieldLocation(section.name, field));
    } else if (before.field.position !== field.position) {
      recordChange(`Переместил ${label}`, positionLabel(before.field.position), positionLabel(field.position));
    }
    if (before && Boolean(before.field.fullWidth) !== Boolean(field.fullWidth)) {
      recordChange(`Изменил ширину · ${label}`, field.fullWidth ? 'Одна колонка' : 'На всю ширину',
        field.fullWidth ? 'На всю ширину' : 'Одна колонка');
    }
    recordVisibility(label, before?.field.hidden, field.hidden);
    recordRule(label, before?.field.rule, field.rule);

    if (field.recordLayout?.length || before?.field.recordLayout?.length) {
      const previousItems = (before ? resolveCardField(before.field, library) : library.get(id))?.itemFields ?? [];
      const items = resolveCardField(field, library).itemFields ?? [];
      const previousVisibility = new Map(previousItems.map(({ id, hidden }) => [id, hidden]));
      for (const item of items) {
        recordVisibility(`поле «${item.label}» в разделе «${section.name}»`, previousVisibility.get(item.id), item.hidden);
      }
      if (items.some((item, index) => item.id !== previousItems[index]?.id)) {
        recordChange(`Изменил порядок полей · раздел «${section.name}»`, previousItems.map(({ label }) => label).join(', '),
          items.map(({ label }) => label).join(', '));
      }
    }
  }

  for (const [id, { field, section }] of beforeFields) {
    if (afterFields.has(id) || clearedFields.has(id) || !afterSections.has(section.id)) continue;
    const label = field.type === 'sim' ? 'симуляцию' : 'поле';
    changes.push({ kind: 'remove', title: `Удалил ${label} «${fieldName(field)}»`, detail: `Раздел «${section.name}» → Удалено` });
  }
  for (const section of previous.sections) {
    if (afterSections.has(section.id)) continue;
    const removed = section.fields.filter(({ catalogId }) => !afterFields.has(catalogId));
    changes.push({ kind: 'remove', title: `Удалил раздел «${section.name}»`,
      detail: removed.length ? removed.map(fieldName).join(', ') : 'В шаблоне → Удалено' });
  }

  const beforeStages = new Set(previous.visibleStages);
  const afterStages = new Set(next.visibleStages);
  if (beforeStages.size !== afterStages.size || [...beforeStages].some((stage) => !afterStages.has(stage))) {
    recordChange('Изменил видимые этапы', [...beforeStages].join(', ') || 'Нет видимых этапов',
      [...afterStages].join(', ') || 'Нет видимых этапов');
  }

  return changes;
}
