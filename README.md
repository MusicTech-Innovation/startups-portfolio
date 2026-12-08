# Startups portfolio page

The portfolio page at **startups.musictech.co.il**: a logo for each startup, a filter by the
Hub's three themes and search, and a one-pager viewer that opens each PDF on its own page.

## How it works

| What | Where |
| --- | --- |
| The page (published as is, no build step) | `site/` |
| Startups list | `site/data/companies.json` |
| Page heading, intro, the three themes, brand colour, header logo | `site/data/site.json` |
| Logos and one-pagers | `site/logos/`, `site/pdfs/` |
| Admin screens (Pages CMS) | `.pages.yml` |
| Publishing to GitHub Pages on every change | `.github/workflows/deploy.yml` |
| One-time copy of logos and PDFs from the old site | `.github/workflows/import-from-old-site.yml` |

**Editing:** sign in at <https://app.pagescms.org> and open this repository. Each save is
published automatically within a minute or two.

**Links you can share:**
- All startups: `https://startups.musictech.co.il/`
- One theme: `https://startups.musictech.co.il/?theme=health` (or `media`, `industry`)
- One company's one-pager: `https://startups.musictech.co.il/?c=staga` (the company name in
  lower case, with spaces as hyphens)

**Themes:** names and descriptions are edited in the admin (Page settings > Themes). The ids
`health`, `media` and `industry` are fixed: companies and links point to them. Adding a fourth
theme means adding it in `site/data/site.json` and to the company dropdown in `.pages.yml`.

Third-party files: PDF.js 3.11.174 (`site/vendor/pdfjs`, Apache 2.0) and the Manrope font
(`site/assets/fonts`, SIL Open Font License).
