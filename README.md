# HISAAB

**Split expenses with your squad** — a modern Indian bahi-khata ledger for hostel rooms, trips, and group orders.

Built with React, TypeScript, Vite, and plain CSS design tokens. Zero UI kits, zero backend, and exact integer-paise arithmetic.

## Features

- **Groups & squad management**: Create, switch, rename, and delete groups. Add, rename, and remove people with duplicate/empty name checks. People who appear in any expense can't be removed, with a clear explanation right in the row.
- **Expense ledger**: Add, edit, and delete expenses with description, amount (`₹`, numeric keypad on mobile), payer dropdown, date, and participant checkboxes (everyone selected by default). Includes **Undo** after deleting.
- **Exact Indian money math**: Amounts are stored strictly as integer paise (`1 ₹ = 100 paise`). Leftover paise from uneven splits are distributed one at a time so shares always add up exactly. Formatted with Indian digit grouping (`₹1,25,000.50`).
- **Optimal settlement slips**: Uses `O(n · 2ⁿ)` bitmask DP to partition non-zero balances into the maximum number of zero-sum subgroups (up to 15 people with non-zero balances), then settles each subgroup greedily for the fewest possible transfers. Above 15 active balances, falls back to greedy and labels the plan **Simplified**.
- **Versioned local persistence**: Stores everything in `localStorage` under schema version `1` with validation and recovery if storage is empty, corrupted, or unavailable.
- **Accessible anchored dropdowns**: Open only on click or keyboard activation, stay anchored to their trigger (flipping up or shifting horizontally inside the viewport), enforce a single open menu at a time, and support full arrow-key navigation, typeahead, outside-click, and `Escape`.

## Local development

```bash
npm install
npm run dev
```

Open the local URL printed by Vite.

## Tests & production build

```bash
# Run unit tests (Vitest)
npm test

# Type-check and build for production
npm run build

# Preview the production build locally
npm run preview
```

## Deploy to Netlify

This repository includes a `netlify.toml` configured with:

- Build command: `npm run build`
- Publish directory: `dist`

To deploy:

1. Push the repository to GitHub, GitLab, or Bitbucket.
2. In Netlify, choose **Add new site → Import an existing project** and select the repo.
3. Netlify will detect `netlify.toml` automatically. Click **Deploy site**.

You can also deploy directly via Netlify CLI:

```bash
npm run build
npx netlify-cli deploy --prod --dir=dist
```

## Project structure

```text
src/
├── lib/
│   ├── money.ts         # Pure paise parsing, Indian formatting, equal splitting
│   ├── settlement.ts    # Pure net balances & bitmask DP / greedy settlement
│   ├── groups.ts        # Pure group, member, and expense operations
│   ├── storage.ts       # Versioned localStorage persistence & recovery
│   └── __tests__/       # Vitest unit tests
├── components/          # Accessible UI components & tear-off receipt slips
├── styles/              # Plain CSS design tokens, base, layout, components
├── types.ts             # Shared domain types
└── App.tsx              # Application shell
```
