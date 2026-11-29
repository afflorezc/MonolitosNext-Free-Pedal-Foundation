# Free Pedal design contract

## Direction

Road notebook meets cycle computer: measured, optimistic, and data-led. The pine navigation rail and cycling photography carry the brand; the working surfaces remain quiet and legible.

## Tokens

| Token | Value |
|---|---|
| Canvas | `#F2F4ED` |
| Paper | `#FCFDF9` |
| Ink / pine | `#17352B` |
| Signal | `#BD3F20` |
| Sky | `#B8D8E5` |
| Muted | `#52665D` |
| Control border | `#7B8D83` |
| Decorative line | `#CBD5C8` |

## Typography

- Archivo Variable: body, UI, labels, and data.
- Barlow Condensed: display headings, calendar numerals/date labels, and selected app headings such as page titles, dialogs, conversation headings, and the brand wordmark.
- UI sizes: 14/16/18px. App component headings: 30/36px; page titles: 48/60px. Landing headline: 60/72/96px.
- Tabular numerals for metrics and dates.

## Layout and surfaces

- 4px spacing base; major rhythm 8/12/16/24/32/48/64/96.
- Landing max width 1240px; app shell 1440px; prose 65–75ch; artifacts up to 1120px.
- Desktop navigation rail 288px. Mobile uses an accessible native dialog drawer.
- Radius: 12px controls, 16px artifact frames, 20px empty states, 24px landing panels.
- Flat paper surfaces and 1px borders. `shadow-panel` is used on the landing preview and error surface; `shadow-overlay` is reserved for dialogs and drawers.

## Artifact language

Every artifact has `schemaVersion`, stable `id`, `title`, and `source`. Supported types: `metric_grid`, `chart`, `data_table`, `checklist`, and `calendar_plan`. Charts always expose an equivalent table. Invalid or legacy metadata fails closed to prose.

## Motion and accessibility

- 150–220ms state transitions; no page-load choreography.
- Respect `prefers-reduced-motion`, including Recharts animation.
- 44px minimum targets, visible signal focus ring, semantic landmarks, and focused status announcements.
- Mobile calendar becomes an agenda; desktop uses a captioned week table.

## Imagery

Use local original AI-generated cycling assets through `next/image`. The hero is prioritized and dimensioned; supporting imagery is lazy-loaded. Asset provenance is recorded in `public/images/landing/PROVENANCE.md`.

## Profile and admin surfaces

- Onboarding and profile editing use the same 12px control radius, 16px panel radius, and Archivo UI scale.
- Admin tables scroll inside labeled regions; actions use 44px targets and explicit confirmation for destructive changes.
- Test-profile cards distinguish ownership and default state with text, not color alone.
- Stats show aggregate real/test groups without exposing conversation text.
