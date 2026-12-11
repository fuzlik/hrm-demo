import { expect, test, type Page } from '@playwright/test';
import type { CardSection, CardSectionField, CardTemplate } from '../src/demo-data/card-sections';

const editorPath = '/programs/polytech/cards';
const historyModule = '/src/scenario/card-template-history.ts';

function field(id: string, name: string, props: Partial<CardSectionField> = {}): CardSectionField {
  return { id, catalogId: id, name, position: 0, type: 'text', ...props };
}

function template(...sections: CardSection[]): CardTemplate {
  return { sections, visibleStages: [] };
}

function templateChanges(page: Page, before: CardTemplate, after: CardTemplate, cleared: [string, string[]][] = []) {
  return page.evaluate(async ({ before, after, cleared, historyModule }) => {
    const { cardTemplateChanges } = await import(historyModule) as typeof import('../src/scenario/card-template-history');
    const clearedSections = new Map(cleared.map(([id, fields]) => [id, new Set(fields)]));
    return cardTemplateChanges(before, after, new Map(), clearedSections);
  }, { before, after, cleared, historyModule });
}

async function openHistory(page: Page) {
  await page.getByRole('button', { name: 'Действия', exact: true }).click();
  await page.getByRole('button', { name: 'История', exact: true }).click();
  const history = page.getByRole('dialog').filter({ has: page.getByRole('heading', { name: 'История изменений карточки кандидата' }) });
  await expect(history).toBeVisible();
  return history;
}

test('records section creation, rename, order, visibility, clear and deletion as distinct changes', async ({ page }) => {
  await page.goto(editorPath);
  const contact: CardSection = { id: 'contact', name: 'Контакты', fields: [field('email', 'Почта')] };
  const documents: CardSection = { id: 'docs', name: 'Документы', fields: [field('scan', 'Скан')] };
  const extra: CardSection = { id: 'extra', name: 'Дополнительно', fields: [field('portfolio', 'Портфолио')] };
  const prior = template(contact, { ...documents, hidden: true }, extra);
  const next = template({ ...documents, hidden: false }, { id: 'interview', name: 'Интервью', fields: [] },
    { ...contact, name: 'Связь', hidden: true, fields: [] });

  expect(await templateChanges(page, prior, next, [['contact', ['email']]])).toEqual([
    { kind: 'show', title: 'Показал раздел «Документы»', detail: 'Скрыто → Видно' },
    { kind: 'add', title: 'Добавил раздел «Интервью»', detail: 'Позиция 2' },
    { kind: 'change', title: 'Переименовал раздел', detail: 'Контакты → Связь' },
    { kind: 'hide', title: 'Скрыл раздел «Связь»', detail: 'Видно → Скрыто' },
    { kind: 'remove', title: 'Очистил раздел «Связь»', detail: 'Почта' },
    { kind: 'change', title: 'Изменил порядок разделов', detail: 'Контакты, Документы → Документы, Связь' },
    { kind: 'remove', title: 'Удалил раздел «Дополнительно»', detail: 'Портфолио' },
  ]);
  expect(await templateChanges(page, template(contact), template({ ...contact, fields: [] }))).toEqual([
    { kind: 'remove', title: 'Удалил поле «Почта»', detail: 'Раздел «Контакты» → Удалено' },
  ]);
});

test('records adding and removing fields and simulations, moves, visibility and both file widths', async ({ page }) => {
  await page.goto(editorPath);
  const name = field('name', 'Имя', { hidden: true });
  const city = field('city', 'Город', { position: 1 });
  const scan = field('scan', 'Скан', { type: 'file', position: 2 });
  const attachment = field('attachment', 'Вложение', { type: 'file', position: 3, fullWidth: true });
  const previous = template(
    { id: 'contact', name: 'Контакты', fields: [name, city, scan, attachment, field('removed-sim', 'Оценка', { type: 'sim', position: 4 })] },
    { id: 'docs', name: 'Документы', fields: [] },
  );
  const next = template(
    { id: 'contact', name: 'Контакты', fields: [{ ...city, hidden: true, position: 0 }, { ...scan, fullWidth: true }, { ...attachment, fullWidth: false }] },
    { id: 'docs', name: 'Документы', fields: [
      { ...name, hidden: false, position: 1 }, field('email', 'Почта', { position: 2 }),
      field('new-sim', 'Командная работа', { type: 'sim', position: 3 }),
    ] },
  );

  expect(await templateChanges(page, previous, next)).toEqual([
    { kind: 'change', title: 'Переместил поле «Город»', detail: 'Строка 1, колонка 2 → Строка 1, колонка 1' },
    { kind: 'hide', title: 'Скрыл поле «Город»', detail: 'Видно → Скрыто' },
    { kind: 'change', title: 'Изменил ширину · поле «Скан»', detail: 'Одна колонка → На всю ширину' },
    { kind: 'change', title: 'Изменил ширину · поле «Вложение»', detail: 'На всю ширину → Одна колонка' },
    { kind: 'change', title: 'Переместил поле «Имя»', detail: 'Раздел «Контакты» · Строка 1, колонка 1 → Раздел «Документы» · Строка 1, колонка 2' },
    { kind: 'show', title: 'Показал поле «Имя»', detail: 'Скрыто → Видно' },
    { kind: 'add', title: 'Добавил поле «Почта»', detail: 'Раздел «Документы» · Строка 2, колонка 1' },
    { kind: 'add', title: 'Добавил симуляцию «Командная работа»', detail: 'Раздел «Документы» · Строка 2, колонка 2' },
    { kind: 'remove', title: 'Удалил симуляцию «Оценка»', detail: 'Раздел «Контакты» → Удалено' },
  ]);
});

test('records adding, changing and removing rules and detects a missing or returned question', async ({ page }) => {
  await page.goto(editorPath);
  const question = field('question', 'Нужны документы?', { type: 'boolean' });
  const scan = field('scan', 'Скан');
  const deletedRule = field('address', 'Адрес', { position: 1, rule: { source: question.catalogId, answers: ['yes'] } });
  const changedRule = field('amount', 'Сумма', { position: 2, rule: { source: question.catalogId, answers: ['yes'] } });
  const docs: CardSection = { id: 'docs', name: 'Документы', fields: [scan, deletedRule, changedRule] };
  const questions: CardSection = { id: 'questions', name: 'Вопросы', fields: [question] };
  const before = template(questions, docs);
  const after = template(questions, { ...docs, rule: { source: question.catalogId, answers: ['yes'] }, fields: [
    { ...scan, rule: { source: question.catalogId, answers: ['yes', 'no'] } },
    { ...deletedRule, rule: undefined },
    { ...changedRule, rule: { source: question.catalogId, answers: ['no'] } },
  ] });

  expect(await templateChanges(page, before, after)).toEqual([
    { kind: 'add', title: 'Добавил условие показа · раздел «Документы»', detail: '«Нужны документы?» · Да' },
    { kind: 'add', title: 'Добавил условие показа · поле «Скан»', detail: '«Нужны документы?» · Да или Нет' },
    { kind: 'remove', title: 'Удалил условие показа · поле «Адрес»', detail: '«Нужны документы?» · Да' },
    { kind: 'change', title: 'Изменил условие показа · поле «Сумма»', detail: '«Нужны документы?» · Да → «Нужны документы?» · Нет' },
  ]);

  const missing = template({ ...questions, fields: [] }, after.sections[1]);
  expect(await templateChanges(page, after, missing)).toContainEqual({
    kind: 'change', title: 'Вопрос условия удалён из шаблона · раздел «Документы»', detail: '«Нужны документы?» · Да → Вопрос недоступен · Да',
  });
  expect(await templateChanges(page, missing, after)).toContainEqual({
    kind: 'change', title: 'Вопрос условия возвращён в шаблон · раздел «Документы»', detail: 'Вопрос недоступен · Да → «Нужны документы?» · Да',
  });
  expect(await templateChanges(page, after, template(questions, {
    ...after.sections[1], fields: [
      { ...after.sections[1].fields[0], rule: { source: question.catalogId, answers: ['no', 'yes'] } },
      ...after.sections[1].fields.slice(1),
    ],
  }))).toEqual([]);
});

test('records the actual clear action in saved history without separate deletion rows', async ({ page }) => {
  await page.goto(editorPath);
  await page.getByRole('button', { name: 'Действия раздела «Контакты»', exact: true }).click();
  await page.getByRole('button', { name: 'Очистить раздел', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Очистить', exact: true }).click();
  await page.getByRole('button', { name: 'Сохранить изменения', exact: true }).click();
  await page.reload();

  const history = await openHistory(page);
  await expect(history.getByText('Очистил раздел «Контакты»', { exact: true })).toBeVisible();
  await expect(history.getByText('ФИО, Номер телефона, E-mail, Город, Адрес постоянной регистрации из паспорта')).toBeVisible();
  await expect(history.getByText(/^Удалил поле/)).toHaveCount(0);
});

test('records a 1C field removal once and preserves existing history', async ({ page }) => {
  await page.goto(editorPath);
  await page.evaluate(() => localStorage.setItem('hrm.card-sections.v3.polytech', JSON.stringify({
    template: {
      visibleStages: ['Документы'],
      sections: [{ id: 'docs', name: 'Документы', fields: [
        { id: 'legacy-field', catalogId: 'file-5', name: 'Старый скан', type: 'file', position: 0 },
      ] }],
    },
    removed: [],
    history: [{ author: 'Анна Орлова', savedAt: '2025-11-18T10:00:00.000Z', changes: [{ kind: 'add', title: 'Добавил раздел «Документы»' }] }],
  })));
  await page.reload();
  await expect(page.getByText('Поле „Старый скан“ удалено в 1С и исключено из шаблона')).toBeVisible();
  await page.reload();

  const history = await openHistory(page);
  await expect(history.getByText('Поле «Старый скан» удалено в 1С', { exact: true })).toHaveCount(1);
  await expect(history.getByText('1С', { exact: true })).toBeVisible();
  await expect(history.getByText('Добавил раздел «Документы»', { exact: true })).toBeVisible();
});
