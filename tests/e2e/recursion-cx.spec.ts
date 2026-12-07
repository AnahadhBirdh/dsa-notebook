/// <reference lib="dom" />
// Merge sort in the Playground (recursion fix, 2026-12): main builds a fixed vector and calls
// mergeSort(a, 0, a.size() - 1). The card says O(N log N) ✓ / O(N) ✓; "Iterations it really ran"
// grows mergeSort itself (N random values, r = N − 1); "How we know" shows the recurrence, the
// recursion tree and steps ÷ N·log₂N = 2.00 at N = 8 … 1024 (the counts g++ gives).
import { expect, test } from '@playwright/test';

const CODE = `#include <bits/stdc++.h>
using namespace std;

void merge(vector<int>& a, int l, int mid, int r) {
    vector<int> temp;
    int i = l, j = mid + 1;
    while (i <= mid && j <= r) {
        if (a[i] <= a[j]) temp.push_back(a[i++]);
        else temp.push_back(a[j++]);
    }
    while (i <= mid) temp.push_back(a[i++]);
    while (j <= r) temp.push_back(a[j++]);
    for (int k = l; k <= r; k++) a[k] = temp[k - l];
}

void mergeSort(vector<int>& a, int l, int r) {
    if (l >= r) return;
    int mid = (l + r) / 2;
    mergeSort(a, l, mid);
    mergeSort(a, mid + 1, r);
    merge(a, l, mid, r);
}

int main() {
    vector<int> a = {5, 2, 9, 1, 7, 3, 8, 6};
    mergeSort(a, 0, a.size() - 1);
    for (int x : a) cout << x << " ";
    cout << endl;
    return 0;
}
`;

test('merge sort on a vector: O(N log N) ✓, O(N) ✓, steps ÷ N·log₂N = 2.00 at every N', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/#/playground');
  const editor = page.locator('.pg-editor .cm-content');
  await editor.click();
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.press('Delete');
  await page.keyboard.insertText(CODE);
  await page.getByRole('button', { name: /Run/ }).last().click();

  const card = page.locator('.pg2-cx');
  await expect(card.locator('.pg2-cx__chip').first()).toContainText('O(N log N) ✓', { timeout: 60_000 });
  await expect(card.locator('.pg2-cx__chip').nth(1)).toContainText('O(N) ✓');
  await expect(card.getByLabel('Iterations it really ran')).toContainText('N = the size of a');
  await expect(card.getByLabel('Iterations it really ran')).toContainText('that is N log N');

  await expect(card.locator('.pg2-ratio')).toBeAttached({ timeout: 60_000 });
  await card.locator('summary').click();
  const ratio = card.locator('.pg2-ratio');
  const cells = await ratio.locator('tbody tr td:nth-child(3)').allInnerTexts();
  expect(cells).toEqual(Array(8).fill('2.00'));
  await expect(ratio.locator('tbody tr td:nth-child(2)')).toHaveText(['48', '128', '320', '768', '1,792', '4,096', '9,216', '20,480']);
  await expect(ratio).toContainText('The ratio stays flat → the steps grow like N·log₂N: O(N log N).');
  const details = card.locator('details');
  await expect(details).toContainText('T(N) = 2T(N/2) + N → O(N log N) (Master theorem); the stack is log₂N + 1 calls deep');
  await expect(details).toContainText('Recursion tree: level k has 2^k calls on N/2^k elements');
});
