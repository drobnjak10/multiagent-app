import { expect, test, type Page } from '@playwright/test';

// The API keeps state in memory for the lifetime of the server, so each test
// uses a unique title and cleans up after itself.
const uniqueTitle = (label: string) =>
  `${label} ${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

async function totalTasks(page: Page): Promise<number> {
  const value = page
    .getByLabel('Task statistics', { exact: true })
    .getByText('Total tasks')
    .locator('xpath=following-sibling::dd');
  return Number(await value.textContent());
}

test('dashboard shows statistics and tasks', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Dashboard', exact: true })).toBeVisible();
  await expect(page.getByLabel('Task statistics', { exact: true })).toBeVisible();
  await expect(
    page.getByRole('list', { name: 'Tasks' }).getByRole('listitem').first(),
  ).toBeVisible();
});

test('create, edit and delete a task', async ({ page }) => {
  const title = uniqueTitle('E2E task');
  const renamed = `${title} (edited)`;

  await page.goto('/');
  await expect(page.getByRole('list', { name: 'Tasks' })).toBeVisible();
  const before = await totalTasks(page);

  // Create
  await page.getByRole('button', { name: '+ New task' }).click();
  const createDialog = page.getByRole('dialog', { name: 'New task' });
  await createDialog.getByLabel('Title').fill(title);
  await createDialog.getByLabel('Priority').selectOption('high');
  await createDialog.getByRole('button', { name: 'Create task' }).click();
  await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();
  await expect.poll(() => totalTasks(page)).toBe(before + 1);

  // Edit
  await page.getByRole('button', { name: `Edit ${title}`, exact: true }).click();
  const editDialog = page.getByRole('dialog', { name: 'Edit task' });
  await editDialog.getByLabel('Title').fill(renamed);
  await editDialog.getByLabel('Status').selectOption('done');
  await editDialog.getByRole('button', { name: 'Save changes' }).click();
  const card = page.getByRole('article', { name: renamed });
  await expect(card).toBeVisible();
  await expect(card.getByText('Done', { exact: true })).toBeVisible();

  // Delete
  await page.getByRole('button', { name: `Delete ${renamed}` }).click();
  await page
    .getByRole('dialog', { name: 'Delete task?' })
    .getByRole('button', { name: 'Delete' })
    .click();
  await expect(card).toHaveCount(0);
  await expect.poll(() => totalTasks(page)).toBe(before);
});

test('validation error is shown for an empty title', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '+ New task' }).click();
  const dialog = page.getByRole('dialog', { name: 'New task' });
  await dialog.getByRole('button', { name: 'Create task' }).click();
  await expect(dialog.getByText('Title is required')).toBeVisible();
});
