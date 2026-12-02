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

// ---- AC19: search, status filter and pagination ----

async function createTask(page: Page, title: string, status?: 'done' | 'in_progress') {
  await page.getByRole('button', { name: '+ New task' }).click();
  const dialog = page.getByRole('dialog', { name: 'New task' });
  await dialog.getByLabel('Title').fill(title);
  if (status) await dialog.getByLabel('Status').selectOption(status);
  await dialog.getByRole('button', { name: 'Create task' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

async function deleteTask(page: Page, title: string) {
  await page.getByRole('button', { name: `Delete ${title}`, exact: true }).click();
  await page
    .getByRole('dialog', { name: 'Delete task?' })
    .getByRole('button', { name: 'Delete' })
    .click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

test('AC19: searching a unique title shows exactly one card, and clearing restores the list', async ({
  page,
}) => {
  const title = uniqueTitle('Searchable');
  await page.goto('/');
  await expect(page.getByRole('list', { name: 'Tasks' })).toBeVisible();
  await createTask(page, title);

  await page.getByLabel('Search tasks').fill(title.toUpperCase());
  const cards = page.getByRole('list', { name: 'Tasks' }).getByRole('article');
  await expect(cards).toHaveCount(1);
  await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();
  await expect(page).toHaveURL(/search=/);

  await page.getByLabel('Search tasks').fill(`${title} no-such-suffix`);
  await expect(page.getByText('No tasks match your filters.')).toBeVisible();

  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(page.getByLabel('Search tasks')).toHaveValue('');
  await expect(cards.first()).toBeVisible();
  await expect(page).not.toHaveURL(/search=/);

  await deleteTask(page, title);
});

test('AC19: the status filter shows only matching badges', async ({ page }) => {
  const title = uniqueTitle('Filter done');
  await page.goto('/');
  await expect(page.getByRole('list', { name: 'Tasks' })).toBeVisible();
  await createTask(page, title, 'done');

  await page.getByLabel('Filter by status').selectOption('done');
  await expect(page).toHaveURL(/status=done/);
  const cards = page.getByRole('list', { name: 'Tasks' }).getByRole('article');
  await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();
  const count = await cards.count();
  expect(count).toBeGreaterThan(0);
  for (let i = 0; i < count; i++) {
    await expect(cards.nth(i).getByText('Done', { exact: true })).toBeVisible();
    await expect(cards.nth(i).getByText('To do', { exact: true })).toHaveCount(0);
    await expect(cards.nth(i).getByText('In progress', { exact: true })).toHaveCount(0);
  }

  // Combined with search, only the new task remains.
  await page.getByLabel('Search tasks').fill(title);
  await expect(cards).toHaveCount(1);

  await page.getByRole('button', { name: 'Clear filters' }).click();
  await deleteTask(page, title);
});

test('AC19: Next and Previous page through the seeded tasks', async ({ page }) => {
  await page.goto('/');
  const nav = page.getByRole('navigation', { name: 'Pagination' });
  await expect(nav).toBeVisible();
  const cards = page.getByRole('list', { name: 'Tasks' }).getByRole('article');
  await expect(cards).toHaveCount(10);
  await expect(nav.getByText(/^Page 1 of \d+$/)).toBeVisible();
  await expect(nav.getByRole('button', { name: 'Previous' })).toBeDisabled();
  const firstOnPage1 = await cards.first().getByRole('heading').textContent();

  await nav.getByRole('button', { name: 'Next' }).click();
  await expect(page).toHaveURL(/page=2/);
  await expect(nav.getByText(/^Page 2 of \d+$/)).toBeVisible();
  await expect(nav.getByRole('button', { name: 'Previous' })).toBeEnabled();
  await expect(cards.first().getByRole('heading')).not.toHaveText(firstOnPage1 ?? '');

  await nav.getByRole('button', { name: 'Previous' }).click();
  await expect(page).not.toHaveURL(/page=/);
  await expect(cards.first().getByRole('heading')).toHaveText(firstOnPage1 ?? '');
});

test('AC19: a filtered URL survives a reload and a page beyond the end is clamped', async ({
  page,
}) => {
  await page.goto('/?status=done');
  await expect(page.getByLabel('Filter by status')).toHaveValue('done');
  await page.reload();
  await expect(page.getByLabel('Filter by status')).toHaveValue('done');

  await page.goto('/?page=999');
  const nav = page.getByRole('navigation', { name: 'Pagination' });
  await expect(nav.getByRole('button', { name: 'Next' })).toBeDisabled();
  await expect(
    page.getByRole('list', { name: 'Tasks' }).getByRole('article').first(),
  ).toBeVisible();
});
