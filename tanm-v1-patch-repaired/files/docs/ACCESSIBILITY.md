# Accessibility notes

## Colour contrast (computed, WCAG 2.x; AA needs 4.5:1 for normal text)

| Combination | Ratio | Result |
|---|---|---|
| Body text on background (light) | 16.88 | PASS |
| Muted text on white / on soft (light) | 6.32 / 5.90 | PASS |
| White on solid red button | 5.88 | PASS |
| Red text on white | 5.88 | PASS |
| Blue text on white | 10.37 | PASS |
| Dark ink on yellow button | 10.81 | PASS |
| White on blue (hero) | 10.37 | PASS |
| Body text on background (dark mode) | 16.29 | PASS |
| Muted text on background / card (dark) | 8.47 / 7.86 | PASS |
| Light-red text on dark background | 5.93 | PASS |
| Light-blue text on dark background | 9.11 | PASS |
| Dark ink on yellow (dark mode) | 11.57 | PASS |

Two defects found and fixed during this review: (1) in dark mode the red button background (a light red meant for text) gave white text only 3.12:1, so buttons now use a fixed solid red; (2) the hero gradient used a blue that turns pale in dark mode, so its colours are now fixed. A white-on-white "secondary" button inside the hero was also fixed.

## Implemented
Skip-to-content link; semantic `header`/`nav`/`main`/`footer`; labelled form controls and `alt` text (checked on every page render); `aria-expanded` on menu toggles; `role="alert"/"status"` on messages; visible 3px focus ring; `lang="en"`; honeypot field hidden from assistive technology.

## NOT TESTED
Screen-reader use, keyboard-only walk-through of every flow, zoom/reflow at 400%, real devices and browsers, Lighthouse/axe audits, reduced-motion preferences. The responsive layout uses Tailwind breakpoints but has not been viewed on any device.
