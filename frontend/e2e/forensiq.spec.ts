import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';

const EVIDENCE_DIR =
  process.env.E2E_EVIDENCE_DIR || path.resolve(process.cwd(), '../backend/storage/evidence');

function findUploadedArtifact(filenamePart: string): string {
  const entries = fs.readdirSync(EVIDENCE_DIR);
  const matches = entries
    .filter((name) => name.includes(filenamePart))
    .map((name) => path.join(EVIDENCE_DIR, name))
    .sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
  if (matches.length === 0) {
    throw new Error(`No uploaded evidence file matching "${filenamePart}" found in ${EVIDENCE_DIR}`);
  }
  return matches[0];
}

test.describe('ForensIQ E2E against Docker Compose Stack', () => {
  test('full custody lifecycle: login, create case, upload, verify, tamper, custody timeline, and ledger verify', async ({
    page,
  }) => {
    await page.goto('/login');
    await page.getByLabel(/work email/i).fill('supervisor@forensiq.lab');
    await page.getByLabel(/password/i).fill('Supervisor123!');
    await page.getByRole('button', { name: /sign in/i }).click();

    await expect(
      page.getByRole('heading', { name: /security operations dashboard/i }),
    ).toBeVisible();

    // Create case
    await page.getByRole('link', { name: /new case/i }).click();
    const caseTitle = `E2E Tamper Detection ${Date.now()}`;
    await page.getByLabel(/case title/i).fill(caseTitle);
    await page.getByLabel(/priority/i).selectOption('high');
    await page.getByRole('button', { name: /create case/i }).click();

    await expect(page.getByRole('heading', { name: caseTitle })).toBeVisible();

    // Upload evidence file
    await page.getByRole('tab', { name: /evidence/i }).click();
    const artifactName = `e2e_artifact_${Date.now()}.txt`;
    const fileInput = page.locator('input[type="file"]');
    await fileInput.setInputFiles({
      name: artifactName,
      mimeType: 'text/plain',
      buffer: Buffer.from('2026-12-05T10:00:00Z sshd accepted key for deploy\n'),
    });

    await expect(page.getByText(artifactName)).toBeVisible();

    // Verify passes initially
    await page.getByRole('button', { name: /verify integrity/i }).first().click();
    await expect(page.getByText('VERIFIED')).toBeVisible();

    // Modify stored file on disk to simulate post-ingestion tampering
    const storedFilePath = findUploadedArtifact(artifactName);
    fs.appendFileSync(storedFilePath, '\nTAMPERED_LINE_INJECTED\n');

    // Verify now reports TAMPERED
    await page.getByRole('button', { name: /verify integrity/i }).first().click();
    await expect(page.getByText(/tampered/i)).toBeVisible();

    // Custody Timeline shows entries (upload + verify)
    await page.getByRole('tab', { name: /custody timeline/i }).click();
    await expect(page.getByText('upload').first()).toBeVisible();
    await expect(page.getByText('verify').first()).toBeVisible();

    // Ledger Audit -> Verify Entire Chain passes (ledger entries themselves remain intact)
    await page.getByRole('link', { name: /ledger audit/i }).click();
    await page.getByRole('button', { name: /verify entire chain/i }).click();
    await expect(page.getByText(/entire chain verified/i)).toBeVisible();
  });

  test('RBAC prevents investigator from accessing the ledger audit page', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/work email/i).fill('investigator@forensiq.lab');
    await page.getByLabel(/password/i).fill('Investigator123!');
    await page.getByRole('button', { name: /sign in/i }).click();

    await expect(
      page.getByRole('heading', { name: /security operations dashboard/i }),
    ).toBeVisible();
    await expect(page.getByRole('link', { name: /ledger audit/i })).toHaveCount(0);

    await page.goto('/ledger');
    await expect(page.getByRole('heading', { name: /403 — access denied/i })).toBeVisible();
  });
});
