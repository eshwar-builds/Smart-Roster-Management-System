import { expect, test } from '@playwright/test';

test.describe('Smart Roster Management System — Full E2E Suite', () => {
  test('renders Monthly Roster as home page and verifies 32 employees across 5 Pods, ~80/20 brands, rules, and zero console errors', async ({
    page,
  }) => {
    const consoleErrors = [];
    const pageErrors = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/');
    await expect(page.getByText('Neon DB Connected')).toBeVisible({ timeout: 15000 });

    // Home page lands directly on Monthly Roster with executive health strip
    await expect(page.getByRole('heading', { name: /December 2026 \(v2\)/i })).toBeVisible({
      timeout: 15000,
    });
    await expect(page.getByText('Schedule Coverage')).toBeVisible();
    await expect(page.getByText('Team & Brand Scope')).toBeVisible();
    await expect(page.getByText('30/32')).toBeVisible();
    await expect(page.getByText('5 pods · 9 single / 3 multi')).toBeVisible();

    // Navigate Setup tabs: Team & Pods opens directly onto Employees (32) with clear Pod switcher tab
    await page.getByRole('button', { name: /Team & Pods/i }).click();
    await expect(page.getByRole('heading', { name: /Team Directory & Operational Pods/i })).toBeVisible();
    await expect(page.getByText('EMP-001').first()).toBeVisible();
    await expect(page.getByText('Aarav Mehta').first()).toBeVisible();
    await page.getByRole('tab', { name: /Operational Pods/i }).click();
    await expect(page.getByRole('heading', { name: 'Pod Alpha' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Pod Epsilon' })).toBeVisible();

    // Brands & Shifts opens directly onto D2C Brands (12), with Processes & Shifts sub-tabs
    await page.getByRole('button', { name: /Brands & Shifts/i }).click();
    await expect(page.getByRole('heading', { name: /D2C Brands, Processes & Shifts/i })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'AuraBotanics' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'VoltGear' })).toBeVisible();
    await page.getByRole('tab', { name: /Process Catalog/i }).click();
    await expect(page.getByText('Customer Support').first()).toBeVisible();
    await page.getByRole('tab', { name: /Shift Windows/i }).click();
    await expect(page.getByText(/Standard Day Shift/i).first()).toBeVisible();

    await page.getByRole('button', { name: /Assignments/i }).click();
    await expect(page.getByRole('heading', { name: /Resource Assignments \(/i })).toBeVisible();

    // Rules & Leaves cleanly separates Operating Calendars, Public Holidays, and Leaves into top tabs
    await page.getByRole('button', { name: /Rules & Leaves/i }).click();
    await expect(page.getByText(/Test Any Date Rule/i)).toBeVisible();
    await page.getByRole('tab', { name: /Public Holidays/i }).click();
    await expect(page.getByText(/Christmas/i).first()).toBeVisible();
    await page.getByRole('tab', { name: /Leaves & Approved Comp-Offs/i }).click();
    await expect(page.getByRole('heading', { name: /Planned Leaves & Approved Comp-Offs/i })).toBeVisible();

    expect(consoleErrors, `Console errors: ${consoleErrors.join('; ')}`).toEqual([]);
    expect(pageErrors, `Page errors: ${pageErrors.join('; ')}`).toEqual([]);
  });

  test('verifies priority-ordered Monthly Roster tabs: Schedule Views, Conflicts & Resolution, Day-by-Day Inspector, and Mid-Month Changes', async ({
    page,
  }) => {
    const consoleErrors = [];
    const pageErrors = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/');
    await expect(page.getByText('Neon DB Connected')).toBeVisible({ timeout: 15000 });
    await expect(page.getByRole('heading', { name: /December 2026 \(v2\)/i })).toBeVisible({
      timeout: 15000,
    });
    await expect(page.getByText('86.4%').first()).toBeVisible({ timeout: 15000 });

    // 1. Schedule Views (default active workspace tab): 5 multi-level lenses
    await expect(page.locator('svg.recharts-surface').first()).toBeVisible({ timeout: 15000 });
    await expect(page.getByPlaceholder(/Search employee code, name, or pod/i)).toBeVisible();

    // Pod-Wise lens: all 32 employees grouped into 5 populated Pods (no Unassigned Pod)
    await page.getByRole('button', { name: /Pod-Wise/i }).click();
    await expect(page.getByRole('heading', { name: 'Pod Alpha' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Pod Epsilon' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Unassigned to Pod' })).toHaveCount(0);
    await expect(page.getByLabel('Filter by pod').locator('option')).toHaveCount(6);

    // Brand-Wise, Process-Wise, and Employee-Wise lenses
    await page.getByRole('button', { name: /Brand-Wise/i }).click();
    await expect(page.getByRole('heading', { name: /Process Coverage Across the Month/i })).toBeVisible();

    await page.getByRole('button', { name: /Process-Wise/i }).click();
    await expect(page.getByText(/Brand & Assigned Workers/i)).toBeVisible();

    await page.getByRole('button', { name: /Employee-Wise/i }).click();
    await expect(page.getByLabel(/Select employee/i)).toBeVisible();

    // 2. Conflicts & Resolution (7/5 side-by-side split): Find Cover -> Preview & Assign live modal diff
    await page.getByRole('button', { name: /Conflicts & Resolution/i }).click();
    await expect(page.getByRole('heading', { name: /Conflict Diagnostics/i })).toBeVisible();
    await expect(page.getByRole('heading', { name: /Coverage Gap Resolver \(/i })).toBeVisible();

    await page.getByRole('button', { name: /Find Cover/i }).first().click();
    const previewAssignBtn = page.getByRole('button', { name: /Preview & Assign/i }).first();
    await expect(previewAssignBtn).toBeVisible({ timeout: 10000 });
    await previewAssignBtn.click();

    await expect(page.getByText(/Resolved \(/i).first()).toBeVisible({ timeout: 10000 });
    await page.getByRole('button', { name: /^Cancel$/i }).click();

    // 3. Day-by-Day Inspector: date dropdown & Next button stepper
    await page.getByRole('button', { name: /Day-by-Day Inspector/i }).click();
    const daySelect = page.getByLabel('Inspect Day');
    await expect(daySelect).toHaveValue('2026-12-01');
    await page.getByRole('button', { name: /Next day/i }).click();
    await expect(daySelect).toHaveValue('2026-12-02');

    // 4. Mid-Month Changes (non-mutating): multi-employee absorption check (EMP-013 on 2026-12-01)
    await page.getByRole('button', { name: /Mid-Month Changes/i }).click();
    await expect(page.getByRole('heading', { name: /Mid-Month Change Simulator/i })).toBeVisible();

    const empSelect = page.locator('form select').first();
    const emp013Value = await empSelect.evaluate((el) => {
      const opt = Array.from(el.options).find((o) => o.text.includes('EMP-013'));
      return opt?.value ?? '';
    });
    expect(emp013Value).not.toBe('');
    await empSelect.selectOption(emp013Value);

    const dateInputs = page.locator('form input[type="date"]');
    await dateInputs.nth(0).fill('2026-12-01');
    await dateInputs.nth(1).fill('2026-12-01');
    await page.getByRole('button', { name: /Check Change Impact/i }).click();

    await expect(page.getByText(/31 unaffected employees preserved/i)).toBeVisible({
      timeout: 15000,
    });
    await expect(page.getByText(/Covered by Remaining Team/i)).toBeVisible();

    // 4b. Brand Requirement / Peak Rule Change (non-mutating): raise required staff on 2026-12-01
    await page.getByRole('button', { name: /Brand Requirement \/ Peak Rule/i }).click();
    await page.locator('form input[type="date"]').first().fill('2026-12-01');
    await page.getByLabel('Required staff count').fill('2');
    await page.getByRole('button', { name: /Check Rule Impact/i }).click();
    await expect(page.getByText(/32 unaffected employees preserved/i)).toBeVisible({
      timeout: 15000,
    });
    await expect(page.getByText(/Deficit Dates & Affected Processes/i)).toBeVisible();

    expect(consoleErrors, `Console errors: ${consoleErrors.join('; ')}`).toEqual([]);
    expect(pageErrors, `Page errors: ${pageErrors.join('; ')}`).toEqual([]);
  });

  test('maintains clean responsive mobile layout (390x844) without horizontal page overflow', async ({
    page,
  }) => {
    const consoleErrors = [];
    const pageErrors = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await expect(page.getByRole('heading', { name: /December 2026 \(v2\)/i })).toBeVisible({
      timeout: 15000,
    });

    const homeOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(homeOverflow).toBeLessThanOrEqual(2);

    await page.getByRole('button', { name: /Team & Pods/i }).click();
    await expect(page.getByText('EMP-001').first()).toBeVisible();
    await page.getByRole('tab', { name: /Operational Pods/i }).click();
    await expect(page.getByRole('heading', { name: 'Pod Alpha' })).toBeVisible();

    const teamOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(teamOverflow).toBeLessThanOrEqual(2);

    expect(consoleErrors, `Console errors: ${consoleErrors.join('; ')}`).toEqual([]);
    expect(pageErrors, `Page errors: ${pageErrors.join('; ')}`).toEqual([]);
  });
});
