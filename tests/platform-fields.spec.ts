import { expect, test } from '@playwright/test';

test('shares unique base field assignments with HR accounts that can only view them', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Библиотека полей' }).click();
  await expect(page).toHaveURL('/fields');

  const table = page.getByRole('table');
  const row = table.getByRole('row').filter({ has: page.getByRole('cell', { name: 'Номер телефона', exact: true }) });
  const parameter = (name: string) => table.getByRole('group', { name: 'Базовый параметр для поля «' + name + '»' });
  const openOptions = page.locator('[data-state="open"] .platform-parameter-options');
  const choice = (name: string) => openOptions.getByRole('button', { name, exact: true });
  await row.getByRole('button', { name: /Ещё программ/ }).click();
  await expect(page.getByRole('dialog', { name: 'Другие программы с этим полем' }).getByText('Карьера Старт')).toBeVisible();
  await page.keyboard.press('Escape');

  const phone = parameter('Номер телефона');
  await phone.getByRole('button', { name: 'Не выбрано' }).click();
  await choice('Номер телефона').click();
  await expect(phone.getByRole('button', { name: 'Номер телефона', exact: true })).toBeVisible();
  const telegram = parameter('Telegram');
  await telegram.getByRole('button', { name: 'Не выбрано' }).click();
  await expect(choice('Номер телефона')).toBeDisabled();
  await expect(choice('Фамилия')).toBeEnabled();
  await page.keyboard.press('Escape');

  await page.reload();
  await expect(phone.getByRole('button', { name: 'Номер телефона', exact: true })).toBeVisible();
  await phone.hover();
  await phone.getByRole('button', { name: 'Снять назначение' }).click();
  await telegram.getByRole('button', { name: 'Не выбрано' }).click();
  await expect(choice('Номер телефона')).toBeEnabled();
  await page.keyboard.press('Escape');
  await phone.getByRole('button', { name: 'Не выбрано' }).click();
  await choice('Номер телефона').click();
  await expect(page.locator('.platform-parameter-options')).toBeHidden();

  await page.getByRole('button', { name: 'Меню аккаунта' }).click();
  await page.getByText('Сменить демо-аккаунт', { exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: /Анна Орлова/ }).click();
  await page.getByRole('button', { name: 'Дмитрий Лебедев', exact: true }).click();
  await expect(row.getByRole('cell', { name: 'Номер телефона', exact: true })).toHaveCount(2);
  await expect(phone).toHaveCount(0);
  await expect(table.getByRole('group', { name: /Базовый параметр для поля/ })).toHaveCount(0);

  await page.goto('/programs/polytech/fields');
  await expect(page.getByRole('columnheader', { name: /Базовый параметр/ })).toHaveCount(0);
  await expect(page.getByRole('columnheader', { name: /Этап 1С/ })).toBeVisible();
});
