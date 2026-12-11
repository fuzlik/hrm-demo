import { expect, test, type Page } from '@playwright/test';

const editorPath = '/programs/polytech/cards';
const leadsPath = '/programs/polytech';

async function addSection(page: Page, name: string) {
  await page.getByRole('button', { name: 'Создать раздел', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox', { name: 'Название раздела' }).fill(name);
  await dialog.getByRole('button', { name: 'Создать', exact: true }).click();
  await expect(dialog).toBeHidden();
}

function templateSection(page: Page, name: string) {
  return page.getByRole('navigation', { name: 'Разделы карточки' }).getByText(name, { exact: true });
}

test('renders all template sections in one scroll area and navigates to them with anchor links', async ({ page }) => {
  await page.goto(editorPath);
  const navigation = page.getByRole('navigation', { name: 'Разделы карточки' });
  const canvas = page.locator('.cards-layout-editor .cards-section-stage');
  const headings = canvas.getByRole('heading', { level: 2 });
  const names = ['Паспортные данные', 'Контакты', 'Данные кандидата'];
  await expect(headings).toHaveText(names);

  const contacts = navigation.getByRole('link', { name: /^Контакты/ });
  await expect(contacts).toHaveAttribute('href', '#card-section-contact');
  await contacts.press('Enter');
  await expect(contacts).toHaveAttribute('aria-current', 'location');
  await expect(canvas.getByRole('region', { name: 'Контакты' })).toBeFocused();
  await expect(canvas.getByRole('heading', { name: 'Контакты' })).toBeInViewport();

  const candidate = navigation.getByRole('link', { name: /^Данные кандидата/ });
  await candidate.click();
  await expect(candidate).toHaveAttribute('aria-current', 'location');
  await expect(canvas.getByRole('heading', { name: 'Данные кандидата' })).toBeInViewport();
  await expect(headings).toHaveText(names);

  await canvas.evaluate((element) => { element.scrollTop = 0; });
  await expect(navigation.getByRole('link', { name: /^Паспортные данные/ })).toHaveAttribute('aria-current', 'location');
  await expect(page.getByRole('button', { name: 'Сохранить изменения' })).toBeDisabled();

  await page.goto(`${editorPath}#card-section-contact`);
  await expect(canvas.getByRole('heading', { name: 'Контакты' })).toBeInViewport();
});

test('keeps the left column compact beside open file upload fields', async ({ page }) => {
  await page.setViewportSize({ width: 1512, height: 800 });
  await page.goto(editorPath);
  const passport = page.getByRole('region', { name: 'Паспортные данные' });
  const field = (name: string) => passport.locator('.cards-editor-field').filter({
    has: page.getByRole('button', { name: `Действия поля «${name}»`, exact: true }),
  });
  const series = field('Серия паспорта');
  const scan = field('Скан паспорта');
  const number = field('Номер паспорта');
  const proof = field('Документ о смене ФИО');
  const upload = scan.getByRole('group', { name: 'Скан паспорта', exact: true }).locator('input[type="file"]');
  await expect(upload).toBeEnabled();
  await expect(scan.locator('.cards-editor-file > :has(> input[type="file"])')).toHaveCSS('min-height', '130px');
  await expect(proof.getByRole('group', { name: 'Документ о смене ФИО', exact: true })).toBeVisible();

  const [seriesBox, scanBox, numberBox, proofBox] = await Promise.all(
    [series, scan, number, proof].map((item) => item.boundingBox()),
  );
  expect((await passport.boundingBox())!.width).toBeCloseTo(800);
  expect(seriesBox!.width).toBeCloseTo(371);
  expect(seriesBox!.x).toBeLessThan(scanBox!.x);
  expect(seriesBox!.y).toBeCloseTo(scanBox!.y);
  expect(numberBox!.y - (seriesBox!.y + seriesBox!.height)).toBeCloseTo(12);
  expect(numberBox!.y).toBeLessThan(scanBox!.y + scanBox!.height);
  expect(proofBox!.y).toBeGreaterThan(scanBox!.y + scanBox!.height);

  const numberToggle = number.getByRole('button', { name: 'Номер паспорта', exact: true });
  await numberToggle.click();
  await expect(numberToggle).toHaveAttribute('aria-expanded', 'true');
  await expect(upload).toBeEnabled();
  await numberToggle.click();

  await upload.setInputFiles({ name: 'test-passport.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') });
  await expect(scan.getByText('test-passport.pdf', { exact: true })).toBeVisible();
  expect((await number.boundingBox())!.y).toBeCloseTo(numberBox!.y);

  await page.setViewportSize({ width: 740, height: 985 });
  const [stackedSeries, stackedScan, stackedNumber] = await Promise.all(
    [series, scan, number].map((item) => item.boundingBox()),
  );
  expect(stackedSeries!.x).toBeCloseTo(stackedScan!.x);
  expect(stackedNumber!.y - (stackedSeries!.y + stackedSeries!.height)).toBeCloseTo(12);
  expect(stackedScan!.y).toBeGreaterThan(stackedNumber!.y + stackedNumber!.height);
});

test('uses the same drag handle for text, file and yes-or-no fields', async ({ page }) => {
  await page.goto(editorPath);
  const passport = page.getByRole('region', { name: 'Паспортные данные', exact: true });
  const handle = (name: string) => passport.getByRole('button', { name: `Переместить поле «${name}»`, exact: true });
  const series = handle('Серия паспорта');
  const scan = handle('Скан паспорта');
  const leftColumn = passport.locator('.cards-field-column').first();
  const firstSlot = leftColumn.locator('.cards-editor-field').first();
  await expect(handle('Меняли ли вы ФИО?')).toHaveAttribute('draggable', 'true');
  await expect(handle('Дата выдачи паспорта')).toHaveAttribute('draggable', 'true');

  await series.dragTo(passport.getByRole('group', { name: 'Скан паспорта', exact: true }));
  await expect(firstSlot.getByRole('group', { name: 'Скан паспорта', exact: true })).toBeVisible();
  await scan.press('ArrowRight');
  await expect(firstSlot.getByRole('button', { name: 'Серия паспорта', exact: true })).toBeVisible();
  await expect(scan).toBeFocused();

  const emptySlot = leftColumn.getByRole('button', { name: /^Добавить поле в раздел/ }).last();
  await scan.dragTo(emptySlot);
  await expect(leftColumn.getByRole('group', { name: 'Скан паспорта', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Сохранить изменения', exact: true }).click();
  await page.reload();
  await expect(leftColumn.getByRole('group', { name: 'Скан паспорта', exact: true })).toBeVisible();
});

test('saves the card template from the sidebar and restores it after reload', async ({ page }) => {
  const sectionName = 'Документы для собеседования';
  await page.goto(editorPath);
  const sidebar = page.getByRole('complementary', { name: 'Разделы', exact: true });
  const save = sidebar.getByRole('button', { name: 'Сохранить изменения' });
  await expect(save).toBeDisabled();

  await addSection(page, sectionName);
  await expect(page.getByRole('heading', { name: sectionName })).toBeInViewport();
  await expect(sidebar.getByRole('status')).toHaveText('Не сохранено');
  await expect(save).toBeEnabled();
  await save.click();
  await expect(save).toBeDisabled();
  await expect(sidebar.getByRole('status')).toBeEmpty();

  await page.reload();
  await expect(templateSection(page, sectionName)).toBeVisible();
  await expect(save).toBeDisabled();
});

test('only offers fields that are not placed anywhere in the current template', async ({ page }) => {
  await page.goto(editorPath);
  const openLibrary = (section: string) => page.getByRole('region', { name: section, exact: true })
    .getByRole('button', { name: /^Добавить поле в раздел/ }).first().click();
  const library = page.getByRole('dialog').filter({ has: page.getByRole('heading', { name: 'Библиотека полей' }) });
  await openLibrary('Паспортные данные');
  await expect(library.getByText('Скан паспорта', { exact: true })).toHaveCount(0);
  await expect(library.getByText('Резюме', { exact: true })).toHaveCount(0);

  const search = library.getByRole('textbox', { name: 'Поиск полей', exact: true });
  await search.fill('скан паспорта');
  await expect(library.getByText('Ничего не найдено')).toBeVisible();
  await search.clear();

  await library.getByRole('button', { name: 'Симуляции', exact: true }).click();
  await library.getByText('Оценочная симуляция', { exact: true }).click();
  await library.getByRole('button', { name: 'Добавить', exact: true }).click();
  await expect(library).toBeHidden();

  await openLibrary('Контакты');
  await library.getByRole('button', { name: 'Симуляции', exact: true }).click();
  await expect(library.getByText('Оценочная симуляция', { exact: true })).toHaveCount(0);
  await expect(library.getByText('Командная работа', { exact: true })).toBeVisible();
});

test('creates a repeatable section from a placed field and lets candidates add records after saving', async ({ page }) => {
  await page.goto(editorPath);
  const openCreate = () => page.getByRole('button', { name: 'Создать раздел', exact: true }).click();
  const dialog = page.getByRole('dialog').filter({ has: page.getByRole('heading', { name: 'Создание раздела' }) });
  const repeatableTab = dialog.getByRole('tab', { name: 'Повторяемый блок', exact: true });
  const originalField = page.getByRole('region', { name: 'Данные кандидата', exact: true })
    .getByRole('button', { name: 'Образование', exact: true });
  await expect(originalField).toBeVisible();

  await openCreate();
  await repeatableTab.click();
  await dialog.getByRole('button', { name: /^Поле из библиотеки/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Образование', exact: true }).click();
  await expect(dialog.getByRole('textbox', { name: 'Название раздела' })).toHaveValue('Образование');
  await dialog.getByRole('button', { name: 'Создать', exact: true }).click();

  const education = page.getByRole('region', { name: 'Образование', exact: true });
  const recordFields = education.getByRole('list', { name: 'Поля записи' }).getByRole('listitem');
  await expect(education.getByRole('heading', { name: 'Образование' })).toBeInViewport();
  await expect(recordFields).toHaveText([
    'Наименование учебного заведения',
    'Год окончания обучения в учебном заведении',
    'Диплом СПО/ВО (скан документа)',
  ]);
  await expect(originalField).toHaveCount(0);
  await expect(education.getByRole('button', { name: 'Добавить запись' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Сохранить изменения', exact: true }).click();
  await page.reload();
  await expect(recordFields).toHaveCount(3);
  await openCreate();
  await repeatableTab.click();
  await expect(dialog.getByText('Нет доступных повторяемых блоков')).toBeVisible();
  await dialog.getByRole('button', { name: 'Отмена', exact: true }).click();

  await page.goto(`${editorPath}/candidate/polytech-04`);
  await education.getByRole('button', { name: 'Добавить запись', exact: true }).click();
  await expect(education.getByRole('textbox', { name: 'Наименование учебного заведения' })).toBeEditable();
  await expect(education.getByRole('spinbutton', { name: 'Год окончания обучения в учебном заведении' })).toBeEditable();
  await expect(education.getByLabel('Диплом СПО/ВО (скан документа)')).toBeEnabled();

  await page.goto(leadsPath);
  await page.getByRole('button', { name: 'Алина Барова', exact: true }).click();
  await expect(education.getByRole('heading', { name: 'Образование', exact: true })).toBeVisible();
  await expect(education.getByRole('button', { name: 'Добавить запись' })).toHaveCount(0);
});

test('shows repeating block fields after adding the block and reopening the template', async ({ page }) => {
  await page.goto(editorPath);
  await page.getByRole('button', { name: 'Действия поля «Образование»' }).click();
  await page.getByRole('dialog', { name: 'Действия поля «Образование»' })
    .getByRole('button', { name: 'Удалить', exact: true }).click();
  const confirmation = page.getByRole('dialog').filter({
    has: page.getByRole('heading', { name: 'Вы действительно хотите удалить поле «Образование»?' }),
  });
  await confirmation.getByRole('button', { name: 'Удалить', exact: true }).click();

  const sectionName = 'Образование и документы';
  await addSection(page, sectionName);
  await page.getByRole('button', { name: `Добавить поле в раздел «${sectionName}», строка 1, колонка 1` }).click();
  await page.getByRole('button', { name: 'Ещё', exact: true }).click();
  await page.getByRole('button', { name: 'Повторяемый блок', exact: true }).click();
  const library = page.getByRole('dialog').filter({ has: page.getByRole('heading', { name: 'Библиотека полей' }) });
  await library.getByText('Образование', { exact: true }).click();
  await library.getByRole('button', { name: 'Добавить', exact: true }).click();

  const section = page.getByRole('region', { name: sectionName });
  const block = section.getByRole('button', { name: 'Образование', exact: true });
  const fields = section.getByRole('list', { name: 'Поля записи' });
  await expect(block).toHaveAttribute('aria-expanded', 'true');
  await expect(fields).toBeInViewport({ ratio: 1 });
  await expect(fields.getByRole('listitem')).toHaveText([
    'Наименование учебного заведения',
    'Год окончания обучения в учебном заведении',
    'Диплом СПО/ВО (скан документа)',
  ]);

  await expect(section.getByRole('button', { name: 'Добавить запись' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Сохранить изменения', exact: true }).click();
  await page.reload();
  await expect(block).toHaveAttribute('aria-expanded', 'true');
  await expect(fields.getByRole('listitem')).toHaveCount(3);

  await block.click();
  await expect(block).toHaveAttribute('aria-expanded', 'false');
  await expect(fields).toBeHidden();
});

test('warns before leaving with unsaved template changes and keeps the draft on cancel', async ({ page }) => {
  const sectionName = 'Несохранённый раздел';
  await page.goto(leadsPath);
  const openEditor = () => page.getByRole('button', { name: 'Карточки кандидата', exact: true }).click();
  await openEditor();
  await expect(page).toHaveURL(editorPath);
  await addSection(page, sectionName);

  const warning = page.getByRole('dialog').filter({
    has: page.getByRole('heading', { name: 'Несохранённые изменения' }),
  });
  await page.getByRole('button', { name: 'Лиды', exact: true }).click();
  await warning.getByRole('button', { name: 'Остаться' }).click();
  await expect(warning).toBeHidden();
  await expect(page).toHaveURL(editorPath);
  await expect(templateSection(page, sectionName)).toBeVisible();

  const goBack = () => page.evaluate(() => window.history.back());
  await goBack();
  await expect(warning).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(warning).toBeHidden();
  await expect(page).toHaveURL(editorPath);
  await expect(templateSection(page, sectionName)).toBeVisible();

  const reloadWarning = page.waitForEvent('dialog').then(async (dialog) => {
    await dialog.dismiss();
    return dialog.type();
  });
  const [warningType] = await Promise.all([reloadWarning, page.evaluate(() => window.location.reload())]);
  expect(warningType).toBe('beforeunload');
  await expect(templateSection(page, sectionName)).toBeVisible();

  await goBack();
  await warning.getByRole('button', { name: 'Уйти без сохранения' }).click();
  await expect(page).toHaveURL(leadsPath);
  await openEditor();
  await expect(page.getByRole('button', { name: 'Сохранить изменения' })).toBeDisabled();
  await expect(templateSection(page, sectionName)).toHaveCount(0);
});
