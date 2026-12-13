# Design System (v0.1)

Tone: intimate, warm, premium — not CRM. Hebrew-first; physical gestures never mirrored for RTL.

| Token | Light | Dark |
|---|---|---|
| ivory (bg) | #FBF8F2 | #161513 |
| warm-white (surface) | #FFFDF9 | #1E1C1A |
| champagne | #EADBC4 | #3A332A |
| gold / gold-deep | #B8975A / #8C6F3E | same |
| sage (positive) | #8A9A7B | same |
| charcoal (text) | #2B2A28 | #F1ECE3 |
| muted | #6E6A63 | #A9A296 |
| line | #E8E1D5 | #2F2B26 |
| danger | #A2463B | same |

Type: Frank Ruhl Libre (display/serif, names & numbers) + Heebo (UI). Radii 12/16/20/28, pills 999. Shadow: soft 2-layer. Motion: 180–220ms ease-out for state, 700ms rise for entrance, spring for card return; respects reduced-motion.
Status colors: attending=sage, maybe=gold, declined=danger, pending=muted/champagne.
Rule: always show households ("הזמנות") and people ("אורחים") as distinct labelled numbers.

Built so far: RSVP page (card, countdown, choice buttons, stepper, thanks), dashboard (hero number, ring, tiles, bars, lists, skeleton), Swipe card stack + stamps + round action buttons. Screens in docs/screenshots/.
Not done: logo/app icon, onboarding, the other 17 screens from Phase 24, component library package (`packages/ui`).
