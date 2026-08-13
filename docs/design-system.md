# TradeOS Design System

The React frontend now has a small application design system under `src/design-system/`.

## Primitives

- `Button` and `IconButton`: consistent button sizing, focus states, icons, and variants.
- `TextField`, `SelectField`, and `TextAreaField`: label, hint, error, `aria-describedby`, and `aria-invalid` handling.
- `Dialog` and `ConfirmDialog`: accessible modal pattern with `role="dialog"` and `aria-modal`.
- `ToastProvider` and `useToast`: global success/error/info feedback with `aria-live`.
- `EmptyState`: consistent empty table and panel messaging.
- `DataTable`: shared table wrapper with captions, empty states, and busy state.

## Accessibility Rules

- Every form control must use a field primitive or provide equivalent label and described-by wiring.
- Destructive or approval actions should use `ConfirmDialog`.
- Async success and failure should call `useToast().notify`.
- Interactive controls must preserve visible `:focus-visible` outlines.
- Tables should use `DataTable` for consistent empty and loading behavior.

## Visual Regression

The Playwright visual spec `e2e/react-design-system.spec.js` captures the React FastAPI auth shell.

Run visual coverage with:

```bash
npm run test:visual
```

When intentionally changing layout, update snapshots with:

```bash
npm run test:visual:update
```
