import { expect, test, type Page } from '@playwright/test';
import { strFromU8, unzipSync } from 'fflate';
import { readFile } from 'node:fs/promises';

const leads = '/programs/polytech';
const candidateId = 'polytech-01';
const profile = `${leads}/leads/${candidateId}`;
const candidate = `${leads}/cards/candidate/${candidateId}`;
const accessKey = 'hrm.demo-preset-access';
const employee = 'Анна Орлова';

async function seedProfileTemplate(page: Page, includeSnils = true) {
  const field = (id: string, name: string, type: string, position: number) => ({ id, catalogId: id, name, type, position });
  const template = {
    sections: [
      { id: 'contacts', name: 'Контакты', fields: [field('name', 'ФИО', 'text', 0), field('city', 'Город', 'text', 1)] },
      { id: 'passport', name: 'Документы', fields: [
        field('passport-series', 'Серия паспорта', 'digits', 0),
        field('personalDataConsent', 'Согласие на обработку персональных данных', 'file', 1),
        ...(includeSnils ? [field('snilsNumber', 'Номер СНИЛС', 'digits', 2)] : []),
      ] },
    ],
    visibleStages: ['Онборд', 'Анкета', 'Документы', 'Собеседование'],
  };
  await page.addInitScript((template) => {
    const key = 'hrm.card-sections.v3.polytech';
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ template, removed: [], history: [] }));
  }, template);
}

function fieldControl(page: Page, field: string, action: string) {
  return page.getByRole('button', { name: `${action} «${field}»`, exact: true });
}

async function profileAction(page: Page, action: string) {
  await page.getByRole('button', { name: 'Действия', exact: true }).click();
  await page.getByRole('dialog', { name: 'Действия', exact: true }).getByRole('button', { name: action, exact: true }).click();
}

test('opens a profile from a lead and exports saved values across filtered sections', async ({ page }) => {
  await seedProfileTemplate(page);
  await page.goto(leads);
  await page.getByRole('row').filter({ hasText: 'Иван Зайцев' }).getByText('Созданный', { exact: true }).click();
  await expect(page).toHaveURL(profile);
  await expect(page.getByRole('heading', { name: 'Профиль кандидата' })).toBeVisible();
  await expect(page.getByRole('banner').getByText('Иван Зайцев', { exact: true })).toBeVisible();
  await expect(page.getByRole('list', { name: 'Этапы кандидата' }).getByRole('listitem')).toHaveCount(4);
  await page.getByRole('button', { name: 'Действия', exact: true }).click();
  const actions = page.getByRole('dialog', { name: 'Действия', exact: true });
  await expect(actions.getByRole('button')).toHaveText(['История кандидата', 'Смена этапа', 'Выгрузить данные']);
  await expect(actions.getByRole('link')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.getByText(candidateId, { exact: true })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'ФИО', exact: true })).toHaveCount(1);

  const nav = page.getByRole('navigation', { name: 'Разделы профиля' });
  await nav.getByRole('link', { name: /Документы/ }).click();
  await expect(nav.getByRole('link', { name: /Документы/ })).toHaveAttribute('aria-current', 'location');
  await fieldControl(page, 'Серия паспорта', 'Заблокировать поле').click();
  await expect(page.getByText('Поле успешно заблокировано')).toBeVisible();
  await fieldControl(page, 'Серия паспорта', 'Скрыть поле').click();
  await expect(nav.getByRole('link', { name: /Документы\s*1 \/ 3/ })).toBeVisible();
  const docs = page.getByRole('region', { name: 'Документы', exact: true });
  await expect(fieldControl(page, 'Серия паспорта', 'Открыть поле')).toHaveAttribute('aria-pressed', 'true');
  await expect(fieldControl(page, 'Серия паспорта', 'Разблокировать поле')).toHaveAttribute('aria-pressed', 'true');
  const file = 'Согласие на обработку персональных данных';
  const fileControls = docs.getByRole('group', { name: `Действия поля «${file}»`, exact: true }).getByRole('button');
  await expect(fileControls).toHaveCount(3);
  for (const [index, label] of ['Комментарий к полю', 'Заблокировать поле', 'Скрыть поле'].entries()) {
    await expect(fileControls.nth(index)).toHaveAccessibleName(`${label} «${file}»`);
  }

  await page.getByRole('button', { name: 'Фильтр разделов' }).click();
  await page.getByRole('checkbox', { name: 'Документы', exact: true }).uncheck();
  await expect(docs).toHaveCount(0);
  await expect(nav.getByRole('link', { name: /Контакты/ })).toHaveAttribute('aria-current', 'location');
  await page.getByRole('button', { name: 'Фильтр разделов' }).click();

  const downloadEvent = page.waitForEvent('download');
  await profileAction(page, 'Выгрузить данные');
  const download = await downloadEvent;
  const date = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Moscow' }).format(new Date());
  expect(download.suggestedFilename()).toBe(`${date}_профиль_пользователя_${candidateId}.xlsx`);
  const workbook = unzipSync(await readFile((await download.path())!));
  expect(strFromU8(workbook['xl/workbook.xml'])).toContain('name="Профиль кандидата"');
  const sheet = strFromU8(workbook['xl/worksheets/sheet1.xml']);
  expect(sheet.match(/>ФИО</g)).toHaveLength(1);
  expect(sheet).toContain('>Иван Зайцев<');
  expect(sheet).toContain('>Согласие.pdf<');
  expect(sheet).toContain('t="inlineStr"><is><t xml:space="preserve">00123<');
  expect(sheet).toMatch(/>Серия паспорта<\/t><\/is><\/c><c\/><c[^>]*><is><t[^>]*>Да<\/t><\/is><\/c><c[^>]*><is><t[^>]*>Да</);

  await page.getByRole('button', { name: 'Фильтр разделов' }).click();
  await page.getByRole('checkbox', { name: 'Контакты', exact: true }).uncheck();
  await expect(page.getByText('Нет выбранных разделов', { exact: true }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Сбросить', exact: true }).click();
  await expect(docs).toBeVisible();
  await page.getByRole('button', { name: 'Назад', exact: true }).click();
  await expect(page).toHaveURL(leads);
});

test('applies limits, comments and restrictions to the candidate card even with both views open', async ({ page, context }) => {
  await seedProfileTemplate(page, false);
  await page.goto(profile);
  const applicant = await context.newPage();
  await applicant.goto(candidate);
  const passport = applicant.getByRole('textbox', { name: 'Серия паспорта' });
  await expect(passport).toBeEditable();
  const applicantCity = applicant.getByRole('textbox', { name: 'Город', exact: true });
  await applicantCity.fill('Тюмень');
  await applicantCity.press('Tab');
  await fieldControl(page, 'Серия паспорта', 'Заблокировать поле').click();
  await expect(passport).not.toBeEditable();
  await expect(applicant.getByText('2/2 · 100%')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Утвердить и отправить дальше' })).toBeVisible();
  await fieldControl(page, 'Серия паспорта', 'Скрыть поле').click();
  await expect(passport).toHaveCount(0);
  await expect(applicant.getByRole('heading', { name: 'Процесс заполнения документов' })).toBeVisible();
  await fieldControl(page, 'Серия паспорта', 'Открыть поле').click();
  await expect(passport).not.toBeEditable();
  await expect(page.getByText('Поле успешно открыто')).toBeVisible();

  const cityComment = page.getByRole('button', { name: 'Комментарий к полю «Город»', exact: true });
  const commentView = page.locator('.profile-comment-view');
  await cityComment.click();
  const dialog = page.locator('.profile-dialog');
  const text = dialog.getByRole('textbox', { name: 'Комментарий к полю' });
  const save = dialog.getByRole('button', { name: 'Сохранить', exact: true });
  await text.fill('   ');
  await expect(save).toBeDisabled();
  await text.fill('я'.repeat(501));
  await expect(save).toBeDisabled();
  await text.fill('я'.repeat(500));
  await expect(save).toBeEnabled();
  await text.fill('Уточните место проживания');
  await save.click();
  await expect(page.getByText('Комментарий сохранен')).toBeVisible();
  await cityComment.click();
  await commentView.getByRole('button', { name: 'Редактировать', exact: true }).click();
  await expect(text).toHaveValue('Уточните место проживания');
  await text.fill('Укажите город регистрации');
  await dialog.getByRole('button', { name: 'Отмена' }).click();
  await cityComment.click();
  await expect(commentView.getByText('Уточните место проживания', { exact: true })).toBeVisible();
  await expect(commentView.getByText(employee, { exact: true })).toBeVisible();
  await commentView.getByRole('button', { name: 'Редактировать', exact: true }).click();
  await text.fill('Укажите город регистрации');
  await page.evaluate(({ key, user }) => localStorage.setItem(key, JSON.stringify({
    [user]: { permissions: { commentCardField: [], hideCardField: [] } },
  })), { key: accessKey, user: employee });
  await save.click();
  await expect(page.getByText('Не удалось сохранить комментарий')).toBeVisible();
  await expect(text).toHaveValue('Укажите город регистрации');
  await dialog.getByRole('button', { name: 'Отмена' }).click();
  await expect(fieldControl(page, 'Город', 'Заблокировать поле')).toBeVisible();
  await expect(fieldControl(page, 'Город', 'Скрыть поле')).toHaveCount(0);
  await cityComment.click();
  await expect(commentView.getByRole('button', { name: 'Редактировать', exact: true })).toHaveCount(0);
  await page.keyboard.press('Escape');

  await page.evaluate((key) => localStorage.removeItem(key), accessKey);
  await page.reload();
  await cityComment.click();
  await commentView.getByRole('button', { name: 'Удалить комментарий', exact: true }).click();
  await expect(dialog.getByText('Удалить комментарий к полю?')).toBeVisible();
  await dialog.getByRole('button', { name: 'Удалить', exact: true }).click();
  await expect(page.getByText('Комментарий удален')).toBeVisible();
  await expect(page.getByText('Уточните место проживания', { exact: true })).toHaveCount(0);
  await expect(applicant.getByRole('heading', { name: 'Процесс заполнения документов' })).toBeVisible();

  await applicantCity.fill('Тула');
  await applicantCity.press('Tab');
  await expect(applicant.getByRole('heading', { name: 'Дождитесь результатов проверки' })).toBeVisible();
  await page.getByRole('button', { name: 'Вернуть на доработку' }).click();
  await page.getByRole('textbox', { name: 'Комментарий к полю «Город»', exact: true }).fill('Сверьте город');
  await page.getByRole('button', { name: 'Отправить замечания' }).click();
  const remark = applicant.getByRole('button', { name: 'Комментарий к полю «Город»' });
  await remark.click();
  await expect(applicant.getByRole('dialog').getByText('Сверьте город', { exact: true })).toBeVisible();
  await cityComment.click();
  await commentView.getByRole('button', { name: 'Редактировать', exact: true }).click();
  await text.fill('Уточните город регистрации');
  await save.click();
  await expect(applicant.getByRole('dialog').getByText('Уточните город регистрации', { exact: true })).toBeVisible();
  await cityComment.click();
  await commentView.getByRole('button', { name: 'Удалить комментарий', exact: true }).click();
  await dialog.getByRole('button', { name: 'Удалить', exact: true }).click();
  await expect(applicant.getByRole('dialog')).toHaveCount(0);
  await expect(remark).toHaveCount(0);
});

test('replaces the full stage set and preserves fields when their stage is restored', async ({ page }) => {
  await seedProfileTemplate(page);
  await page.goto(profile);
  await fieldControl(page, 'Серия паспорта', 'Заблокировать поле').click();
  await profileAction(page, 'Смена этапа');

  const dialog = page.locator('.profile-dialog');
  const save = dialog.getByRole('button', { name: 'Сохранить', exact: true });
  const trigger = dialog.getByRole('button', { name: /^Этапы/ });
  const option = (name: string) => page.getByRole('button', { name, exact: true });
  await expect(save).toBeDisabled();
  await trigger.click();
  for (const stage of ['Онборд', 'Анкета', 'Документы', 'Собеседование']) await option(stage).click();
  await expect(save).toBeDisabled();
  await option('Анкета').click();
  await trigger.click();
  await save.click();
  await expect(page.getByText('Этап выбран')).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'ФИО', exact: true })).toHaveValue('Иван Зайцев');
  await expect(page.getByRole('region', { name: 'Документы', exact: true })).toHaveCount(0);

  await profileAction(page, 'Смена этапа');
  await trigger.click();
  await option('Документы').click();
  await trigger.click();
  await page.evaluate(({ key, user }) => localStorage.setItem(key, JSON.stringify({
    [user]: { permissions: { changeCardStages: [] } },
  })), { key: accessKey, user: employee });
  await save.click();
  await expect(page.getByText('Не удалось обновить этапы')).toBeVisible();
  await expect(trigger).toContainText('2');
  await expect(page.getByRole('region', { name: 'Документы', exact: true })).toHaveCount(0);
  await page.evaluate((key) => localStorage.removeItem(key), accessKey);
  await save.click();
  await expect(page.getByText('Этапы выбраны')).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'ФИО', exact: true })).toHaveCount(1);
  const docs = page.getByRole('region', { name: 'Документы', exact: true });
  await expect(docs.getByRole('button', { name: 'Разблокировать поле «Серия паспорта»' })).toHaveAttribute('aria-pressed', 'true');
  await expect(docs.getByText('Согласие.pdf', { exact: true })).toBeVisible();

  await profileAction(page, 'Смена этапа');
  await trigger.click();
  for (const stage of ['Анкета', 'Документы', 'Новый']) await option(stage).click();
  await trigger.click();
  await save.click();
  await expect(page.getByText('Нет доступных полей', { exact: true }).first()).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Профиль кандидата' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Действия', exact: true })).toBeVisible();
});

test('allows export with read access and rejects export after program access is revoked', async ({ page }) => {
  await seedProfileTemplate(page);
  await page.addInitScript(({ key, user }) => {
    if (localStorage.getItem(key)) return;
    localStorage.setItem(key, JSON.stringify({ [user]: { managedPrograms: [] } }));
  }, { key: accessKey, user: employee });
  await page.goto(profile);
  await expect(page.getByRole('heading', { name: 'Профиль кандидата' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^(Скрыть|Открыть|Заблокировать|Разблокировать) поле «/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Действия', exact: true }).click();
  const menu = page.getByRole('dialog', { name: 'Действия', exact: true });
  await expect(menu.getByRole('button', { name: 'Смена этапа' })).toHaveCount(0);
  const exportButton = menu.getByRole('button', { name: 'Выгрузить данные' });
  const download = page.waitForEvent('download');
  await exportButton.click();
  expect((await download).suggestedFilename()).toContain(candidateId);
  await page.getByRole('button', { name: 'Действия', exact: true }).click();
  await page.evaluate(({ key, user }) => localStorage.setItem(key, JSON.stringify({
    [user]: { programs: [], managedPrograms: [] },
  })), { key: accessKey, user: employee });
  await exportButton.click();
  await expect(page.getByText('Не удалось выгрузить данные кандидата')).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Профиль кандидата' })).toHaveCount(0);
});

test('searches and filters saved history by Moscow date, actor and action', async ({ page }) => {
  await page.goto(profile);
  await page.getByRole('button', { name: 'Действия', exact: true }).waitFor();
  await page.evaluate(async (id) => {
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.open('hrm.candidate-cards', 1);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        const transaction = db.transaction('values', 'readwrite');
        transaction.oncomplete = () => { db.close(); resolve(); };
        transaction.onabort = () => { db.close(); reject(transaction.error); };
        transaction.objectStore('values').put({ format: 'candidate-card', values: {}, history: [
          { id: 'later', at: '2026-12-10T21:05:00Z', actor: 'HR — Анна Орлова', title: 'Комментарий успешно обновлен', detail: 'Позднее замечание' },
          { id: 'locked', at: '2026-12-10T17:00:00Z', actor: 'HR — Анна Орлова', title: 'Поле успешно заблокировано' },
          { id: 'comment', at: '2026-12-09T21:05:00Z', actor: 'HR — Анна Орлова', title: 'Добавил(а) комментарий к полю «Город»', detail: 'Уточнить адрес' },
          { id: 'candidate', at: '2026-12-09T21:00:00Z', actor: 'Кандидат', title: 'Заполнил(а) поле «Город»' },
        ] }, ['polytech', id]);
      };
    });
  }, candidateId);
  await page.reload();
  await profileAction(page, 'История кандидата');
  const history = page.locator('.candidate-history-modal');
  const openFilters = history.getByRole('button', { name: 'Фильтры истории', exact: true });
  const search = history.getByRole('textbox', { name: 'Поиск по действиям' });
  await search.fill('уточнить адрес');
  await expect(history.getByText('Уточнить адрес', { exact: true })).toBeVisible();
  await expect(history.getByText('Позднее замечание', { exact: true })).toHaveCount(0);
  await search.fill('');
  await openFilters.click();

  const from = history.getByRole('textbox', { name: 'Выбрать дату начала' });
  const to = history.getByRole('textbox', { name: 'Выбрать дату окончания' });
  const filtersTitle = history.getByRole('heading', { name: 'Фильтры для истории кандидата' });
  await from.fill('10.12.2026');
  await from.press('Tab');
  await to.fill('10.12.2026');
  await to.press('Tab');
  await filtersTitle.click();
  await history.getByRole('button', { name: 'Кто сделал' }).click();
  await page.getByRole('dialog', { name: 'Кто сделал' }).getByText('HR', { exact: true }).click();
  await filtersTitle.click();
  await history.getByRole('button', { name: 'Что сделал' }).click();
  await page.getByRole('dialog', { name: 'Что сделал' }).getByText('Комментарий к полю', { exact: true }).click();
  await filtersTitle.click();
  await history.getByRole('button', { name: 'Применить' }).click();

  await expect(openFilters).toHaveAttribute('aria-description', 'Применено фильтров: 3');
  await expect(history.getByText('Уточнить адрес', { exact: true })).toBeVisible();
  await expect(history.getByText('Позднее замечание', { exact: true })).toHaveCount(0);
  await expect(history.getByText('Поле успешно заблокировано', { exact: true })).toHaveCount(0);
  await expect(history.getByText('Заполнил(а) поле «Город»', { exact: true })).toHaveCount(0);

  await openFilters.click();
  await history.getByRole('button', { name: 'Очистить', exact: true }).click();
  await history.getByRole('button', { name: 'Применить', exact: true }).click();
  await expect(history.getByText('Позднее замечание', { exact: true })).toBeVisible();
  await expect(history.getByText('Заполнил(а) поле «Город»', { exact: true })).toBeVisible();
});
