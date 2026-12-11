import { expect, test, type Page } from '@playwright/test';

const leadsPath = '/programs/polytech';
const candidatePath = `${leadsPath}/cards/candidate`;
const candidateName = 'Иван Зайцев';
const city = { id: 'city', catalogId: 'city', name: 'Город', type: 'text', position: 1 };
const phone = { id: 'phone', catalogId: 'phone', name: 'Номер телефона', type: 'phone', position: 1 };
const education = { id: 'education', catalogId: 'education', name: 'Образование', type: 'list', position: 1 };

async function openProfileActions(page: Page) {
  await page.getByRole('button', { name: 'Действия', exact: true }).click();
  return page.getByRole('dialog', { name: 'Действия', exact: true });
}

async function seedCardTemplate(page: Page, field: typeof city, { form, repeatable = false }: {
  form?: { id: string; name: string; required: boolean }[];
  repeatable?: boolean;
} = {}) {
  await page.addInitScript(({ secondField, savedForm, repeatable }) => {
    const key = 'hrm.card-sections.v3.polytech';
    if (!localStorage.getItem(key)) {
      localStorage.setItem(key, JSON.stringify({
        template: {
          sections: [
            { id: 'contacts', name: 'Контакты', fields: [
              { id: 'name', catalogId: 'name', name: 'ФИО', type: 'text', position: 0 },
              ...(!repeatable ? [secondField] : []),
            ] },
            ...(repeatable ? [{ id: secondField.id, name: secondField.name, repeatable: true, fields: [secondField] }] : []),
          ],
          visibleStages: ['Онборд', 'Анкета', 'Документы'],
        },
        removed: [], history: [],
      }));
      if (savedForm) localStorage.setItem('hrm.candidate-create-fields.v1.polytech', JSON.stringify(savedForm));
    }
  }, { secondField: field, savedForm: form, repeatable });
}

test('candidates submit and resubmit values that HR can edit and find in leads', async ({ page }) => {
  await seedCardTemplate(page, city);
  const card = `${candidatePath}/polytech-01`;
  await page.goto(card);

  const name = page.getByRole('textbox', { name: 'ФИО', exact: true });
  await name.fill('');
  await name.press('Tab');
  await expect(name).toHaveAttribute('aria-invalid', 'true');
  await expect(name).toHaveAccessibleDescription('Обязательное поле');
  await name.fill(candidateName);
  await name.press('Tab');
  await expect(name).not.toHaveAttribute('aria-invalid', 'true');
  const field = page.getByRole('textbox', { name: 'Город', exact: true });
  await field.fill('Пермь');
  await field.press('Tab');
  await expect(page.getByRole('heading', { name: 'Дождитесь результатов проверки' })).toBeVisible();
  await page.getByRole('link', { name: 'К лидам' }).click();
  await expect(page.getByRole('row').filter({ hasText: candidateName }).getByText('Пермь', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: candidateName, exact: true }).click();
  await expect(field).toHaveValue('Пермь');
  await page.getByRole('button', { name: 'Вернуть на доработку' }).click();
  await page.getByRole('textbox', { name: 'Комментарий к полю «Город»', exact: true }).fill('Уточните город проживания');
  await page.getByRole('button', { name: 'Отправить замечания' }).click();
  await expect(page.getByText('Данные возвращены на доработку', { exact: true })).toBeVisible();
  await page.goto(card);

  await expect(page.getByRole('heading', { name: 'HR вернул данные на доработку' })).toBeVisible();
  await page.getByRole('button', { name: 'Комментарий к полю «Город»' }).click();
  await expect(page.getByText('Уточните город проживания', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Понятно' }).click();
  await field.fill('Уфа');
  await field.press('Tab');
  await expect(page.getByRole('heading', { name: 'Дождитесь результатов проверки' })).toBeVisible();

  await page.getByRole('link', { name: 'К лидам' }).click();
  const search = page.getByRole('textbox', { name: 'Поиск кандидатов' });
  await search.fill('Зайцев Уфа');
  await expect(page.getByRole('button', { name: candidateName, exact: true })).toBeVisible();
  await page.getByRole('button', { name: candidateName, exact: true }).click();
  await expect(field).toHaveValue('Уфа');
  await field.fill('Елабуга');
  await page.getByRole('button', { name: 'Сохранить данные', exact: true }).click();
  await expect(page.getByText('Данные карточки сохранены')).toBeVisible();
  await (await openProfileActions(page)).getByRole('button', { name: 'История кандидата' }).click();
  await expect(page.getByText('Повторно отправил(а) данные на проверку', { exact: true })).toBeVisible();
  await expect(page.getByText('Изменил(а) поле «Город»', { exact: true }).last()).toBeVisible();
});

test('candidates add education records that HR can review and edit', async ({ page }) => {
  const name = 'Алина Барова';
  const schoolLabel = 'Наименование учебного заведения';
  await seedCardTemplate(page, education, { form: [
    { id: 'name', name: 'ФИО', required: true },
    { id: 'education', name: 'Образование', required: true },
  ] });
  await page.goto(leadsPath);

  await page.locator('.lead-toolbar-actions').getByRole('button', { name: 'Действия', exact: true }).click();
  await page.getByText('Создать кандидата', { exact: true }).click();
  const createForm = page.locator('.create-candidate-modal');
  await expect(createForm.getByRole('textbox', { name: 'ФИО', exact: true })).toBeVisible();
  await expect(createForm.getByText('Образование', { exact: true })).toHaveCount(0);
  await createForm.getByRole('button', { name: 'Отмена', exact: true }).click();

  const addRecord = page.getByRole('button', { name: 'Добавить запись', exact: true });
  await page.getByRole('button', { name, exact: true }).click();
  await expect(page.getByText('Нет записей', { exact: true })).toBeVisible();
  await expect(addRecord).toHaveCount(0);
  await page.goto(`${candidatePath}/polytech-04`);

  await addRecord.click();
  await page.getByRole('textbox', { name: schoolLabel }).fill('Казанский федеральный университет');
  await page.getByRole('spinbutton', { name: 'Год окончания обучения в учебном заведении' }).fill('2025');
  const diploma = page.getByLabel('Диплом СПО/ВО (скан документа)');
  await diploma.setInputFiles({ name: 'Диплом.txt', mimeType: 'text/plain', buffer: Buffer.from('Диплом') });
  await expect(diploma).toHaveAttribute('aria-invalid', 'true');
  await expect(diploma).toHaveAccessibleDescription(/Не удалось загрузить «Диплом.txt»/);
  await diploma.setInputFiles({
    name: 'Диплом.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4'),
  });
  await expect(page.getByRole('heading', { name: 'Дождитесь результатов проверки' })).toBeVisible();

  await page.getByRole('link', { name: 'К лидам' }).click();
  await page.getByRole('button', { name, exact: true }).click();
  const school = page.getByRole('textbox', { name: schoolLabel });
  await expect(school).toHaveValue('Казанский федеральный университет');
  await expect(page.getByText('Диплом.pdf', { exact: true })).toBeVisible();
  await expect(addRecord).toHaveCount(0);
  await school.fill('Казанский университет');
  await page.getByRole('button', { name: 'Сохранить данные', exact: true }).click();
  await expect(page.getByText('Данные карточки сохранены')).toBeVisible();
});

test('uses the saved order and visibility of repeatable section fields in candidate records', async ({ page }) => {
  const schoolLabel = 'Наименование учебного заведения';
  const yearLabel = 'Год окончания обучения в учебном заведении';
  const diplomaLabel = 'Диплом СПО/ВО (скан документа)';
  const editor = `${leadsPath}/cards`;
  await seedCardTemplate(page, education, { repeatable: true });
  await page.goto(editor);

  const section = page.getByRole('region', { name: 'Образование', exact: true });
  const fields = section.getByRole('list', { name: 'Поля записи' }).getByRole('listitem');
  const tile = (name: string) => fields.filter({ hasText: name });
  const handle = (name: string) => section.getByRole('button', { name: `Переместить поле «${name}»`, exact: true });
  const diplomaVisibility = section.getByRole('button', { name: `Видимость поля «${diplomaLabel}»`, exact: true });
  await expect(fields).toHaveText([schoolLabel, yearLabel, diplomaLabel]);
  await handle(diplomaLabel).dragTo(tile(schoolLabel));
  await expect(fields).toHaveText([diplomaLabel, schoolLabel, yearLabel]);
  await handle(yearLabel).press('ArrowUp');
  await diplomaVisibility.click();
  await page.getByRole('button', { name: 'Сохранить изменения', exact: true }).click();
  await page.reload();
  await expect(fields).toHaveText([diplomaLabel, yearLabel, schoolLabel]);
  await expect(diplomaVisibility).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByRole('link', { name: /Образование\s*1 \/ 3/ })).toBeVisible();

  await page.goto(`${editor}/candidate/polytech-04`);
  await section.getByRole('button', { name: 'Добавить запись', exact: true }).click();
  await expect(section.getByLabel(diplomaLabel)).toHaveCount(0);
  const recordInputs = section.getByRole('group', { name: 'Запись 1' }).locator('input[aria-required="true"]');
  await expect(recordInputs).toHaveCount(2);
  await expect(recordInputs.nth(0)).toHaveAccessibleName(yearLabel);
  await expect(recordInputs.nth(1)).toHaveAccessibleName(schoolLabel);
  await section.getByRole('spinbutton', { name: yearLabel }).fill('2025');
  await section.getByRole('textbox', { name: schoolLabel }).fill('Казанский университет');
  await expect(page.getByRole('heading', { name: 'Дождитесь результатов проверки' })).toBeVisible();

  await page.getByRole('link', { name: 'К лидам' }).click();
  await page.getByRole('button', { name: 'Алина Барова', exact: true }).click();
  await expect(section.getByRole('textbox', { name: schoolLabel })).toHaveValue('Казанский университет');
  await expect(section.getByLabel(diplomaLabel)).toBeEnabled();
});

test('candidate creation accepts a duplicate phone and preserves the form values', async ({ page }) => {
  await seedCardTemplate(page, phone, { form: [
    { id: 'name', name: 'ФИО', required: true },
    { id: 'phone', name: 'Номер телефона', required: true },
  ] });
  await page.goto(leadsPath);
  const phoneNumber = '+7 000 000-00-01';
  const name = 'Кандидат внутреннего прогона';
  await page.locator('.lead-toolbar-actions').getByRole('button', { name: 'Действия', exact: true }).click();
  await page.getByText('Создать кандидата', { exact: true }).click();
  const dialog = page.locator('.create-candidate-modal');
  await dialog.getByRole('textbox', { name: 'ФИО', exact: true }).fill(name);
  await dialog.getByRole('textbox', { name: 'Номер телефона', exact: true }).fill(phoneNumber);
  await dialog.getByRole('button', { name: 'Создать', exact: true }).click();
  await expect(page.getByRole('button', { name, exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('row').filter({ hasText: name }).getByText(phoneNumber, { exact: true })).toBeVisible();
});
