import { expect, test } from '@playwright/test';
import { initialProjectBoard } from '../src/demo-data/project-board-diagram';
import { mergeBoard, parseBoardEdit } from '../src/scenario/project-board-snapshot';

test('keeps new card edits when a successful file write loses its response', async ({ page }) => {
  let file = initialProjectBoard;
  const receivedIds: string[] = [];
  const acceptedIds = new Set<string>();

  await page.route('**/hrm/project-boards/polytech.json', async (route) => {
    if (route.request().method() === 'GET') {
      await route.fulfill({ json: file });
      return;
    }

    const edit = parseBoardEdit(route.request().postDataJSON());
    receivedIds.push(edit.id);
    if (!acceptedIds.has(edit.id)) {
      file = mergeBoard(file, edit.before, edit.after);
      acceptedIds.add(edit.id);
    }
    if (receivedIds.length <= 2) await route.abort();
    else await route.fulfill({ json: file });
  });

  await page.goto('/programs/polytech/project-link');
  await expect(page.getByText('Сохранено в проекте')).toBeVisible();
  await page.getByRole('button', { name: 'Заметка', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox', { name: 'Название', exact: true }).fill('Новая карточка');
  await dialog.getByRole('button', { name: 'Добавить', exact: true }).click();
  await expect(page.getByText('Копия сохранена в браузере')).toBeVisible();

  await page.reload();
  await expect(page.getByText('Копия сохранена в браузере')).toBeVisible();
  await page.getByRole('button', { name: 'Новая карточка', exact: true }).click();
  await page.getByRole('button', { name: 'Редактировать', exact: true }).click();
  await dialog.getByRole('textbox', { name: 'Название', exact: true }).fill('Уточнённая карточка');
  await dialog.getByRole('button', { name: 'Сохранить', exact: true }).click();
  await expect(page.getByText('Сохранено в проекте')).toBeVisible();

  expect(receivedIds).toHaveLength(4);
  expect(receivedIds.slice(0, 3)).toEqual(Array(3).fill(receivedIds[0]));
  expect(receivedIds[3]).not.toBe(receivedIds[0]);
  expect(file.nodes.some(({ title }) => title === 'Уточнённая карточка')).toBe(true);
  expect(file.nodes.some(({ title }) => title === 'Новая карточка')).toBe(false);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Уточнённая карточка', exact: true })).toBeVisible();
});
