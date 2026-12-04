# Selfound — Design Direction

## 1. Aesthetic Identity & Creative Direction

The design brief: an attendee searching for their event photos should feel as though they have stepped into a private members' lounge or high-end gallery, rather than executing a transactional cloud utility.

Translated into core design principles:
- **Calm Inevitability:** No aggressive CTAs shouting *"UPLOAD NOW"* or frantic progress bars. The experience feels effortless and inevitable.
- **Restraint Over Decoration:** Luxury is communicated through generous negative space, refined typography, and precision alignments.
- **The Photography is the Hero:** All interface elements, navigation bars, and buttons recede into a dark palette so the vibrant event photos command visual attention.

---

## 2. Color Palette

A near-monochrome foundation accented with a warm brass/gold accent:

| Role | Color Value | Description |
|---|---|---|
| **Background (Primary)** | `#0A0A0A` | Deep near-black providing contrast and eliminating visual noise. |
| **Background (Cards & Modals)** | `#141414` | Subtle elevation from the primary background with soft borders. |
| **Text (Primary)** | `#F5F5F0` | Warm off-white; softer and more sophisticated than harsh pure white. |
| **Text (Muted & Secondary)** | `#8A8A85` | Refined gray for metadata, timestamps, and secondary labels. |
| **Accent / Highlight** | `#C9A867` | Muted antique gold/brass, used sparingly for active states and primary actions. |
| **Borders & Dividers** | `#232323` | Delicate separation that defines structure without visual clutter. |
| **Destructive / Error** | `#C4574A` | Muted terracotta red; alerts without inducing panic. |

---

## 3. Typography

- **Headings & Display:** Refined serif or high-contrast editorial font, evoking fashion publications and art catalogs rather than sterile SaaS dashboards.
- **UI & Body Text:** Clean, humanist sans-serif (`Inter` / system-ui) optimized for legibility at small sizes across dashboard tables and form inputs.
- **Tabular Figures:** Monospaced numerals applied to event invite codes (`761786`), photo counts, and countdown clocks to prevent layout shifts.

---

## 4. Spacing, Layout & Grids

- **Generous Whitespace:** Generous margins and breathing room define the layout hierarchy.
- **Gallery Grid:** Responsive masonry/grid layout with generous gutters. Photos are presented with rounded corners and subtle hover elevation.
- **Operational Density:** Public and attendee galleries emphasize open, relaxed spacing. The Organizer and Super Admin dashboards provide clean, high-density data tables for efficient administration.

---

## 5. Motion & Transitions

- **Physics-Based Transitions:** Subtle Framer Motion animations for modal entries, tab switches, and dropdown menus.
- **Calm Skeletons:** Instead of frantic spinning loaders, content loading states use gentle shimmer pulses matching `#141414`.
- **The "Match Reveal":** When an attendee joins an event and photos are loaded, the gallery transitions into view with a smooth staggered fade-in.

---

## 6. Key Interface Components

- **Terms & Conditions Modal (`TermsModal.jsx`):** An elegant, scrollable legal agreement modal with clear headings explaining biometric vector extraction, data ownership, and privacy safeguards.
- **Organizer Dashboard Tabs:** Clean segmented controls toggling between **Events** and **End-Users Data** with real-time quota indicators.
- **Super Admin Dashboard:** Segmented tabs for **Organizers**, **Events**, **Extension Requests**, and **Quotes**.
- **Gallery Actions:** Floating action buttons for one-click **"Download All as ZIP"** and interactive heart icons for favoriting photos.
