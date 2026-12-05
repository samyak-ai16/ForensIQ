---
name: "ForensIQ Security Operations"
description: "High-contrast dark security operations design system for AI-assisted digital evidence management and tamper-evident chain-of-custody workflows."
---

## Overview

ForensIQ is built for digital forensics investigators, lab supervisors, and security administrators who work in high-stakes, evidence-critical environments. The interface adopts a disciplined **Security Operations** aesthetic: deep navy-charcoal surfaces (`#0B1220` and `#111A2E`) that minimize eye strain during long case reviews, paired with crisp 1px structural borders, tabular monospaced hashes, and strict semantic color discipline.

Nothing is decorative. Electric teal (`#14B8A6`) marks primary investigative actions and active navigation. Violet (`#8B5CF6`) is reserved exclusively for AI-assisted capabilities so investigators can immediately distinguish algorithmic summaries from cryptographic truth. Green, amber, and red communicate verification, custody pending states, and tamper alerts.

## Colors

The palette anchors on a deep navy-charcoal canvas (`#0B1220`) and elevated card surface (`#111A2E`), avoiding pure `#000000` to prevent light-text halation.

- **Canvas & Surfaces:** `surface` (`#0B1220`) forms the application backdrop; `surface-container` (`#111A2E`) defines cards, tables, and drawers; `surface-container-high` (`#17223B`) handles hover states, table headers, and active inputs.
- **Primary Accent (`#14B8A6`):** Electric teal for primary actions, active sidebar indicators, and focus rings, paired with deep teal-black `on-primary` (`#00201C`) for >7:1 contrast.
- **AI Accent (`#8B5CF6`):** Reserved strictly for the AI Assistant tab, AI summary panels, and source-citation chips.
- **Semantic Integrity:** Green (`#10B981`) for verified hashes and intact chains; amber (`#F59E0B`) for pending transfers and unverified items; red (`#EF4444`) for hash mismatches and tamper alerts.

```yaml
colors:
  surface: "#0B1220"
  on-surface: "#F1F5F9"
  surface-container: "#111A2E"
  on-surface-container: "#F1F5F9"
  surface-container-high: "#17223B"
  on-surface-container-high: "#F1F5F9"
  surface-container-low: "#0E1627"
  on-surface-container-low: "#CBD5E1"
  on-surface-muted: "#94A3B8"
  on-surface-subtle: "#64748B"
  outline: "#334155"
  outline-variant: "#1E293B"
  primary: "#14B8A6"
  on-primary: "#00201C"
  primary-container: "#003731"
  on-primary-container: "#71F8E4"
  ai: "#8B5CF6"
  on-ai: "#050811"
  ai-button: "#6D28D9"
  on-ai-button: "#FFFFFF"
  ai-container: "#23005C"
  on-ai-container: "#D0BCFF"
  success: "#10B981"
  on-success: "#002113"
  success-container: "#003824"
  on-success-container: "#4EDEA3"
  warning: "#F59E0B"
  on-warning: "#1A0D00"
  warning-container: "#472A00"
  on-warning-container: "#FFB95F"
  danger: "#EF4444"
  on-danger: "#1A0002"
  danger-container: "#410004"
  on-danger-container: "#FFB3AD"
```

## Typography

ForensIQ pairs **Inter** for clean, high-legibility UI hierarchy with **JetBrains Mono** for SHA-256 hashes, case IDs, ledger entry hashes, file sizes, and ISO timestamps. All numeric metrics, table columns, and timestamps use `tabular-nums` for vertical alignment.

```yaml
typography:
  display-lg:
    fontFamily: "Inter"
    fontSize: 36px
    fontWeight: 700
    lineHeight: 44px
    letterSpacing: -0.75px
  display-lg-mobile:
    fontFamily: "Inter"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 36px
    letterSpacing: -0.5px
  headline-lg:
    fontFamily: "Inter"
    fontSize: 24px
    fontWeight: 600
    lineHeight: 32px
    letterSpacing: -0.4px
  headline-md:
    fontFamily: "Inter"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 26px
    letterSpacing: -0.2px
  title-md:
    fontFamily: "Inter"
    fontSize: 15px
    fontWeight: 600
    lineHeight: 22px
    letterSpacing: 0px
  body-md:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Inter"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Inter"
    fontSize: 13px
    fontWeight: 500
    lineHeight: 18px
    letterSpacing: 0.1px
  label-sm:
    fontFamily: "Inter"
    fontSize: 11px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.4px
  mono-md:
    fontFamily: "JetBrains Mono"
    fontSize: 13px
    fontWeight: 500
    lineHeight: 20px
    letterSpacing: 0px
  mono-sm:
    fontFamily: "JetBrains Mono"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0px
```

## Layout & Spacing

The application uses a **Desktop-First Responsive Shell**: a collapsible 240px left sidebar (collapsing to 64px icon-rail or slide-over drawer on tablet/mobile), a 64px top bar with global search, notification bell, and role-badged user menu, and a fluid main content area (`max-w-[1440px]`).

All spacing adheres strictly to an **8px base grid** (with 4px half-step for tight inline icon-to-label alignment). Cards use `24px` (`p-6`) internal padding for primary panels and `16px` (`p-4`) for compact metric cards. Grid gutters are `16px` (`gap-4`) on dense data rows and `24px` (`gap-6`) between major page sections.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 40px
  page-margin: 24px
```

## Elevation & Depth

Hierarchy is established through **tonal surface stepping and crisp 1px low-contrast outlines** (`outline-variant` `#1E293B`), rather than heavy drop shadows. Primary cards sit at `surface-container` (`#111A2E`) with a 1px `#1E293B` border and a subtle `0 1px 2px rgba(0, 0, 0, 0.35)` shadow. Interactive focus states use a crisp 2px electric teal ring (`#14B8A6`) with 2px offset so keyboard navigation is unmistakable.

## Shapes

All cards, panels, modals, and data tables use `rounded-lg` (`8px`) corners. Nested interactive elements (buttons, inputs, table row pills) step down to `rounded-md` (`6px`), and status/role chips use `rounded-full` (`9999px`) or `rounded-sm` (`4px`) for monospaced hash tags.

```yaml
rounded:
  sm: 4px
  md: 6px
  DEFAULT: 8px
  lg: 8px
  xl: 12px
  full: 9999px
```

## Motion & Micro-interaction

Motion is crisp, mechanical, and restrained. Hover and focus transitions settle within `120ms` (`ease-out`). Drawers, modals, and sidebar collapse transitions complete in `200ms`. No continuous pulsing animations or decorative loops are used; integrity alerts rely on high-contrast static badges and explicit status icons.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 200ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

- **Tone:** Precise, clinical, and verifiable. Never conversational fluff or marketing buzzwords.
- **Capitalisation:** Sentence case for headings, buttons, and table headers; uppercase monospace or `label-sm` for status badges (`VERIFIED`, `TAMPERED`, `SUPERVISOR`).
- **Terminology:** Always use *Evidence Item* (not "file" or "attachment"), *Custody Ledger* (not "log"), *Integrity Status* (not "health"), and *Transfer Custody* (not "reassign").
- **Action Labels:** Verb-first and explicit: `Verify Integrity`, `Transfer Custody`, `Generate Report`, `Sign in`.
- **AI Framing:** AI outputs always carry the quiet boundary note: `"AI assists; hashes decide authenticity."`
- **Timestamps & Hashes:** ISO-like UTC format (`2026-01-12 14:32:08 UTC`) and truncated SHA-256 (`a3f9c2...8e41b0`) with a one-click copy trigger.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Table** → `@components/table.html` — `table-standard`, `table-interactive`, `table-selectable`
- **Tabs** → `@components/tabs.html` — `tabs-horizontal`, `tabs-with-icon`
