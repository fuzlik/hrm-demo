import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { strFromU8, unzipSync } from 'fflate';

const settings = '/programs/polytech/settings';

test('configures duplicate keys from saved card fields and can export and delete them', async ({ page }) => {
  await page.goto(settings);
  const nav = page.getByRole('navigation', { name: 'Разделы настроек' });
  await nav.getByText('Ключи нахождения дубликатов', { exact: true }).click();
  await expect(page).toHaveURL(settings + '?settings=duplicate-keys');
  await expect(page.getByRole('heading', { name: 'Здесь пока нет ключей' })).toBeVisible();

  const table = page.getByRole('table');
  const add = page.getByRole('button', { name: 'Добавить ключ', exact: true }).first();
  const dialog = page.getByRole('dialog').filter({ has: page.getByRole('heading', { name: 'Добавление ключей' }) });
  const picker = dialog.getByRole('button', { name: /^Поля в составе ключа/ });
  const fieldSearch = page.getByRole('textbox', { name: 'Поиск по полям карточки' });
  const submit = dialog.getByRole('button', { name: 'Добавить', exact: true });

  await add.click();
  await expect(submit).toBeDisabled();
  await dialog.getByRole('textbox', { name: 'Название ключа' }).fill('Имя и телефон');
  await expect(submit).toBeDisabled();
  await picker.press('Enter');
  await fieldSearch.fill('ФИО');
  await page.getByRole('checkbox', { name: 'ФИО', exact: true }).check();
  await fieldSearch.fill('Телефон');
  await page.getByRole('checkbox', { name: 'Выбрать всё', exact: true }).check();
  await fieldSearch.press('Escape');
  await expect(dialog).toBeVisible();
  await expect(fieldSearch).toBeHidden();
  await submit.click();
  await expect(table.getByRole('row', { name: /Имя и телефон.*ФИО \+ Номер телефона/ })).toBeVisible();

  for (const [name, field] of [['Город проживания', 'Город'], ['По имени', 'ФИО']]) {
    await add.click();
    await dialog.getByRole('textbox', { name: 'Название ключа' }).fill(name);
    await picker.click();
    await fieldSearch.fill(field);
    await page.getByRole('checkbox', { name: field, exact: true }).check();
    await fieldSearch.press('Escape');
    await submit.click();
  }

  await page.reload();
  const search = page.getByRole('textbox', { name: 'Поиск ключей' });
  await search.fill('телефон');
  await expect(table.getByRole('row', { name: /Имя и телефон/ })).toBeVisible();
  await expect(table.getByRole('row', { name: /Город проживания/ })).toBeHidden();

  await page.getByRole('button', { name: 'Действия', exact: true }).click();
  await page.getByText('Выгрузить данные', { exact: true }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Выгрузить', exact: true }).click();
  const workbook = unzipSync(await readFile((await (await download).path())!));
  const sheet = strFromU8(workbook['xl/worksheets/sheet1.xml']);
  expect(sheet).toContain('ФИО + Номер телефона');
  expect(sheet).not.toContain('Город проживания');

  await table.getByRole('button', { name: 'Удалить «Имя и телефон»' }).click();
  await expect(page.getByRole('heading', { name: 'Вы уверены, что хотите удалить ключ?' })).toBeVisible();
  await page.getByRole('button', { name: 'Удалить', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Ключи не найдены' })).toBeVisible();

  await search.clear();
  await table.getByRole('checkbox').first().check();
  await expect(page.getByText('Выбрано: 2', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Удалить', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Вы уверены, что хотите удалить выбранные ключи?' })).toBeVisible();
  await page.getByRole('button', { name: 'Удалить', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Здесь пока нет ключей' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Здесь пока нет ключей' })).toBeVisible();
});
