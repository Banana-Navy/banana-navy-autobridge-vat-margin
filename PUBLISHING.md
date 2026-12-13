# Publishing checklist (internal, not shipped to npm)

This file is intentionally excluded from the npm tarball (`files` in
`package.json`). It is for the maintainer only.

## 1. Create the private staging repository

The GitHub repository must stay **private** until Komer explicitly decides
to flip it public.

```bash
gh repo create Banana-Navy/banana-navy-autobridge-vat-margin \
  --private --source . --remote origin --push
```

Nothing else is pushed from the build agent: `root` publishes.

## 2. Before making it public

- [ ] `npm test` green, `npm run build` green, `npm pack --dry-run` contains only
      `dist/`, the three README files and `LICENSE`.
- [ ] `LICENSE` still says `Copyright (c) 2026 Alteratio SRL`.
- [ ] No occurrence of `karafarukomer`, `*.workers.dev`, `Banana Navy` in the
      published files (the org name lives only in this internal file and in the
      repository URL configured by hand).
- [ ] No em dash (U+2014) or en dash (U+2013) anywhere.
- [ ] The three calculator links still return HTTP 200.
- [ ] Repository description: "Pure BE/NL used-car VAT margin formulas, MIT."

## 3. Flip to public and tag

```bash
gh repo edit Banana-Navy/banana-navy-autobridge-vat-margin --visibility public
git tag v0.1.0 && git push origin v0.1.0
```

## 4. Optional npm publication

```bash
npm publish --access public
```

Add a `repository` field to `package.json` at that moment so the npm page
links back to the repository.

## 5. After the flip

- Reference the repository from the three calculator pages on autobridge.be.
- Keep the package version in sync with any change of formula in the app:
  the parity script used at build time compared 500 random cases against
  `autobridge-app/src/lib/marginVatCalculator.ts` with zero difference.
