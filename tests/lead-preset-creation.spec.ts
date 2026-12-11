import { expect, test, type Locator, type Page } from '@playwright/test';

async function setCityCondition(page: Page, condition: Locator, city: string) {
  await condition.getByRole('button', { name: 'Поле', exact: true }).click();
  const fieldMenu = page.getByRole('dialog').filter({ has: page.getByRole('textbox', { name: 'Поиск поля' }) });
  await fieldMenu.getByRole('button', { name: 'Город', exact: true }).click();
  await condition.getByRole('button', { name: 'Сравнение', exact: true }).click();
  await page.getByRole('button', { name: 'Равно', exact: true }).click();
  await condition.getByRole('textbox', { name: 'Текст для поиска' }).fill(city);
}

test('creates a preset whose selection conditions stay active when its named filter is turned off', async ({ page }) => {
  await page.goto('/demo/leads');
  await page.getByRole('button', { name: 'Все', exact: true }).click();
  await page.getByRole('button', { name: 'Настройки пресетов' }).click();
  await page.getByRole('button', { name: 'Создать пресет' }).click();

  const editor = page.getByRole('dialog').filter({ has: page.getByRole('heading', { name: 'Создание пресета' }) });
  const next = editor.getByRole('button', { name: 'Далее', exact: true });
  await next.click();
  await expect(editor.getByText('Введите название пресета')).toBeVisible();
  await editor.getByRole('textbox', { name: 'Название пресета' }).fill('Кандидаты из Казани');
  await setCityCondition(page, editor.getByRole('group', { name: 'Условие 1' }), 'Казань');
  await next.click();
  await expect(editor.getByRole('checkbox', { name: 'Показывать столбец «Город»' })).toBeChecked();
  await next.click();
  const roles = editor.getByRole('button', { name: /^Выбранные роли/ });
  await expect(roles).toHaveText('Выбранные роли');
  await roles.press('Enter');
  await page.getByRole('group', { name: 'Выбранные роли' }).getByRole('checkbox', { name: 'HR', exact: true }).check();
  await page.keyboard.press('Escape');
  await expect(roles).toHaveAttribute('aria-expanded', 'false');
  await expect(roles.getByText('HR', { exact: true })).toBeVisible();
  await next.click();

  const create = editor.getByRole('button', { name: 'Создать', exact: true });
  await expect(editor.getByRole('heading', { name: 'Фильтров пока нет' })).toBeVisible();
  await expect(create).toBeDisabled();
  await editor.getByRole('button', { name: 'Добавить фильтр' }).click();
  const filter = editor.getByRole('region', { name: 'Фильтр 1' });
  await filter.getByRole('textbox', { name: 'Название фильтра' }).fill('Уфа');
  await filter.getByRole('button', { name: 'Поля для фильтра' }).click();
  const filterFields = page.getByRole('group', { name: 'Поля для фильтра' });
  await filterFields.getByRole('textbox', { name: 'Поиск · Поля для фильтра' }).fill('Город');
  await filterFields.getByText('Город', { exact: true }).click();
  await filter.getByRole('heading', { name: 'Фильтр', exact: true }).click();
  await setCityCondition(page, filter.getByRole('group', { name: 'Условие 1' }), 'Уфа');

  await page.evaluate(() => {
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'hrm.lead-presets.v2.demo-leads') {
        Storage.prototype.setItem = setItem;
        throw new DOMException('Write failed', 'QuotaExceededError');
      }
      setItem.call(this, key, value);
    };
  });
  await create.click();
  await expect(page.getByText('Не удалось создать пресет', { exact: true })).toBeVisible();
  await expect(filter.getByRole('textbox', { name: 'Название фильтра' })).toHaveValue('Уфа');
  await create.click();
  await expect(page.getByText('Пресет создан', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Кандидаты из Казани', exact: true })).toHaveAttribute('aria-pressed', 'true');

  const count = page.getByText('Кол-во кандидатов:', { exact: false });
  const chip = page.getByRole('group', { name: 'Фильтры пресета' }).getByRole('button', { name: 'Уфа', exact: true });
  await expect(count).toHaveText('Кол-во кандидатов: 0');
  await chip.click();
  await expect(count).toHaveText(/Кол-во кандидатов: [1-9]\d*/);
  await expect(page.getByRole('cell', { name: 'Казань', exact: true }).first()).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Уфа', exact: true })).toHaveCount(0);

  await page.reload();
  await expect(chip).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByRole('cell', { name: 'Казань', exact: true }).first()).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Уфа', exact: true })).toHaveCount(0);
});

test('edits and deletes a preset filter from its actions menu', async ({ page }) => {
  await page.goto('/demo/leads');
  const filters = page.getByRole('group', { name: 'Фильтры пресета' });

  async function filterAction(filter: string, action: string) {
    const name = `Действия с фильтром «${filter}»`;
    await filters.getByRole('button', { name, exact: true }).click();
    await page.getByRole('dialog', { name, exact: true }).getByRole('button', { name: action, exact: true }).click();
  }

  await filterAction('Chips', 'Редактировать');
  const editor = page.getByRole('dialog').filter({ has: page.getByRole('heading', { name: 'Редактирование фильтра', exact: true }) });
  const name = editor.getByRole('textbox', { name: 'Название фильтра' });
  await expect(name).toHaveValue('Chips');
  await expect(editor.getByRole('heading', { name: 'Фильтр', exact: true })).toBeVisible();
  await expect(editor.getByRole('button', { name: 'Поля для фильтра' })).toHaveCount(0);
  const query = editor.getByRole('textbox', { name: 'Текст для поиска' });
  await expect(query).toHaveValue('Казань');
  await editor.getByRole('button', { name: 'Добавить условие' }).click();
  await editor.getByRole('group', { name: 'Условие 2' }).getByRole('button', { name: 'Удалить условие' }).click();
  await name.fill('Лиды из Уфы');
  await query.fill('Уфа');
  await editor.getByRole('button', { name: 'Сохранить', exact: true }).click();
  await expect(page.getByText('Изменения сохранены', { exact: true })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Уфа', exact: true }).first()).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Казань', exact: true })).toHaveCount(0);

  const confirmation = page.getByRole('dialog').filter({
    has: page.getByRole('heading', { name: 'Вы уверены что хотите удалить фильтр?', exact: true }),
  });
  const chip = filters.getByRole('button', { name: 'Лиды из Уфы', exact: true });
  await filterAction('Лиды из Уфы', 'Удалить');
  await confirmation.getByRole('button', { name: 'Отмена', exact: true }).click();
  await expect(chip).toBeVisible();
  await filterAction('Лиды из Уфы', 'Удалить');
  await confirmation.getByRole('button', { name: 'Удалить', exact: true }).click();
  await expect(page.getByText('Фильтр удалён', { exact: true })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Казань', exact: true }).first()).toBeVisible();

  await page.reload();
  await expect(page.getByRole('button', { name: 'Лидер', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(chip).toHaveCount(0);
});

test('adds a filter to an existing preset from the filter toolbar', async ({ page }) => {
  await page.goto('/demo/leads');
  const filters = page.getByRole('group', { name: 'Фильтры пресета' });
  const add = filters.getByRole('button', { name: 'Добавить фильтр', exact: true });
  const existing = filters.getByRole('button', { name: 'Chips', exact: true });
  await expect(existing).toHaveAttribute('aria-pressed', 'true');
  await add.click();

  const editor = page.getByRole('dialog').filter({ has: page.getByRole('heading', { name: 'Создание фильтра', exact: true }) });
  const name = editor.getByRole('textbox', { name: 'Название фильтра' });
  const create = editor.getByRole('button', { name: 'Создать', exact: true });
  await expect(editor.getByRole('heading', { name: 'Фильтр', exact: true })).toBeVisible();
  await expect(editor.getByRole('button', { name: 'Поля для фильтра' })).toHaveCount(0);
  await name.fill('Черновик');
  await editor.getByRole('button', { name: 'Отмена', exact: true }).click();
  await expect(filters.getByRole('button', { name: 'Черновик', exact: true })).toHaveCount(0);

  await add.click();
  await expect(name).toHaveValue('');
  await create.click();
  await expect(editor.getByText('Введите название фильтра', { exact: true })).toBeVisible();
  await name.fill('Лиды из Уфы');
  await setCityCondition(page, editor.getByRole('group', { name: 'Условие 1' }), 'Уфа');
  await create.click();
  await expect(page.getByText('Фильтр создан', { exact: true })).toBeVisible();
  await expect(existing).toHaveAttribute('aria-pressed', 'true');
  const created = filters.getByRole('button', { name: 'Лиды из Уфы', exact: true });
  await expect(created).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('Кол-во кандидатов:', { exact: false })).toHaveText('Кол-во кандидатов: 0');

  await existing.click();
  await expect(page.getByRole('cell', { name: 'Уфа', exact: true }).first()).toBeVisible();
  await page.reload();
  await expect(created).toHaveAttribute('aria-pressed', 'true');
  await expect(existing).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByRole('cell', { name: 'Уфа', exact: true }).first()).toBeVisible();
});

test('preserves selected filter roles and applies its conditions only for those roles', async ({ page }) => {
  await page.goto('/demo/leads');
  const filters = page.getByRole('group', { name: 'Фильтры пресета' });
  const chip = filters.getByRole('button', { name: 'Chips', exact: true });
  const editor = page.getByRole('dialog').filter({ has: page.getByRole('heading', { name: 'Редактирование фильтра', exact: true }) });
  const rolePicker = editor.getByRole('button', { name: /^Выбранные роли/ });
  const save = editor.getByRole('button', { name: 'Сохранить', exact: true });
  const hr = 'HR';
  const manager = 'HR с правом управления';

  async function editFilter() {
    const actions = 'Действия с фильтром «Chips»';
    await filters.getByRole('button', { name: actions, exact: true }).click();
    await page.getByRole('dialog', { name: actions, exact: true }).getByRole('button', { name: 'Редактировать' }).click();
  }

  await expect(chip).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('cell', { name: 'Уфа', exact: true })).toHaveCount(0);
  await editFilter();
  await expect(rolePicker.getByText(hr, { exact: true })).toBeVisible();
  await expect(rolePicker.getByText(manager, { exact: true })).toBeVisible();
  await rolePicker.press('Enter');
  const roleOptions = page.getByRole('group', { name: 'Выбранные роли', exact: true });
  await roleOptions.getByRole('checkbox', { name: manager, exact: true }).uncheck();
  await page.keyboard.press('Escape');
  await expect(roleOptions).toBeHidden();
  await save.click();

  await expect(chip).toBeDisabled();
  await expect(page.getByRole('cell', { name: 'Уфа', exact: true }).first()).toBeVisible();
  await page.reload();
  await expect(chip).toBeDisabled();
  await editFilter();
  await expect(rolePicker.getByText(hr, { exact: true })).toBeVisible();
  await expect(rolePicker.getByText(manager, { exact: true })).toHaveCount(0);
  await editor.getByRole('button', { name: 'Отмена', exact: true }).click();

  await page.getByRole('button', { name: 'Меню аккаунта' }).click();
  await page.getByText('Сменить демо-аккаунт', { exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: /Анна Орлова/ }).click();
  await page.getByRole('button', { name: 'Дмитрий Лебедев', exact: true }).click();
  await expect(chip).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('cell', { name: 'Казань', exact: true }).first()).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Уфа', exact: true })).toHaveCount(0);
});
