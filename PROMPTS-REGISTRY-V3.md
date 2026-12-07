# Registry Update — Full v3 (Both Semesters)

## What's new vs v2
| | v1 | v2 | v3 (this kit) |
|---|---|---|---|
| Prev Sem classes | ~38 | 50 | **66** (Class 0–65) |
| This Sem classes | 0 | 0 | **44** (Stacks → Backtracking) |
| Total problems | ~209 | 272 | **528** |
| Schema version | 1 | 1 | **2** |

## Schema change (v1 → v2)
Each class now has two new fields:
- `batch`: `"prev"` or `"curr"`
- `batchLabel`: `"Prev Sem (Class 0–65)"` or `"This Sem"`

The top-level registry also has a `batches` array describing the two groups.

## Steps

### Step 1 — Replace the registry file
Copy `src/data/practice-registry.json` from this kit into your repo, overwriting the old file.

### Step 2 — Update TypeScript type (if you have one)
If you have a type for the registry (e.g. `PracticeRegistry`), add the new fields:
```ts
interface PracticeClass {
  id: string
  batch: 'prev' | 'curr'
  batchLabel: string
  seqInBatch: number
  rawTitle: string
  title: string
  problems: PracticeProblem[]
}

interface PracticeRegistry {
  schemaVersion: number
  batches: { id: string; label: string; classCount: number }[]
  totalClasses: number
  classesWithProblems: number
  totalProblems: number
  classes: PracticeClass[]
}
```

### Step 3 — Update the Practice page UI
The Practice page should now show two sections:
1. **"Prev Sem"** — filter `batch === 'prev'` → 66 classes
2. **"This Sem"** — filter `batch === 'curr'` → 44 classes (and growing)

Add a simple tab or toggle at the top to switch between the two batches.
Inside each section, show classes with 0 problems as greyed-out/disabled rows.

### Step 4 — Verify
```bash
npm run dev
```
- Practice page should show "Prev Sem" with 66 classes and "This Sem" with 44 classes
- Total problems across both: 528

### Step 5 — Commit & deploy
```bash
git add src/data/practice-registry.json src/types/ src/pages/
git commit -m "feat: practice registry v3 — both semesters (110 classes, 528 problems)"
git push origin main
```
