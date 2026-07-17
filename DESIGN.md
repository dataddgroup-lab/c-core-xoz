# Design Brief — C-CORE OS Production Hardening

## Direction

Premium professional SaaS platform refined for production. Light mode with refined sidebar depth, Teams-quality collaboration space, glassmorphic CARA interface. Purpose: create a world-class professional services platform with clean, organized, confidence-inspiring UI across all screens.

## Tone

Refined confidence. Minimal clutter, maximum clarity. Teams-inspired collaboration with threaded conversations and unread context. CARA as a calm, modern intelligence layer. Trust through organization and data clarity.

## Differentiation

Dark collaborative sidebar (Teams-style) with threaded messages and unread badges. Firm Playbook section as organized knowledge base. CARA as modern geometric floating interface (blue/indigo pulsing orb, never creepy). Clean card hierarchy with production-grade surfaces everywhere. Every screen decluttered and organized.

## Color Palette — Light + Dark Mode

| Token       | Light OKLCH      | Dark OKLCH      | Role                          |
| ----------- | ---------------- | --------------- | ----------------------------- |
| background  | 0.97 0.005 240   | 0.12 0.006 240  | Canvas foundation             |
| foreground  | 0.12 0.01 240    | 0.94 0.01 240   | Primary text                  |
| card        | 1 0 0            | 0.18 0.008 240  | Surface elevation             |
| primary     | 0.45 0.16 240    | 0.62 0.16 240   | Trust, CTAs, interaction      |
| muted       | 0.91 0.006 240   | 0.25 0.01 240   | Subtle backgrounds            |
| sidebar     | 0.15 0.01 240    | 0.1 0.005 240   | Dark collab sidebar           |
| accent      | 0.42 0.15 200    | 0.68 0.14 180   | Highlights, alerts            |
| success     | 0.5 0.15 142     | 0.62 0.15 142   | On-track, confidence          |

## Typography

Display: Space Grotesk (headings, emphasis, hero). Body: DM Sans (all content, labels, forms). Mono: Geist Mono (numbers, code, tables). Scale: h1 `text-4xl font-bold`, h2 `text-2xl font-semibold`, body `text-sm`, small `text-xs`.

## Elevation & Depth

**Light mode:** subtle multi-tier surfaces (background < muted < card < elevated). **Glassmorphism reserved for CARA only** (`.glass-card` with backdrop blur on overlay). **Collaboration sidebar** uses dark indigo (0.15 0.01 240) with clean borders. **Cards** render clean and minimal elsewhere with `shadow-sm` only.

## Structural Zones

| Zone          | Background           | Treatment                     | Notes                        |
| ------------- | -------------------- | ----------------------------- | ---------------------------- |
| Collab Sidebar| sidebar (dark indigo) | 0.15 0.01 240, border-right   | Teams-style thread list      |
| Collab Thread | background           | Clean white/dark, threaded    | Message bubbles, timestamps  |
| Home Cards    | background           | 3–4 smart action cards, clean | Decluttered, role-aware      |
| Firm Playbook | background           | Section hierarchy, search     | Knowledge base organization  |
| CARA Overlay  | glass-card           | Glassmorphism + blur          | Frosted surface, pulsing orb |

## Components

`.collab-sidebar`, `.collab-thread`, `.collab-message-bubble-user`, `.collab-message-bubble-other`, `.collab-unread-badge` (red badge on threads), `.playbook-section`, `.playbook-article`, `.playbook-article-active`.

## Motion & Animation

CARA orb pulsing (0.2s scale + color glow, 2s cycle). Message bubble entrance (fade-in-up, 200ms). Thread unread badge pulse. Smooth transitions on all interactive elements (300ms cubic-bezier). No animations on prefers-reduced-motion.

## Dark Mode Strategy

Full light + dark support. Light mode for onboarding/marketing, dark mode in-app dashboard (user preference in settings). Dark sidebar always dark (for collab space), ensures contrast. All tokens tuned for 7:1+ contrast in both modes.

## Constraints

Clean, minimal surfaces. No gradients except glassmorphism on CARA. High contrast text everywhere. WCAG AA compliance. Mobile-first responsive. Pulsing CARA orb centered in bottom toolbar on mobile. Glassmorphism only on CARA overlays, not dashboard. Firm Playbook sections collapsible for mobile.

## Signature Detail

Dark collaborative sidebar with unread badges provides immediate context (Teams-like). CARA pulsing geometric orb in bottom toolbar center (modern, not creepy). Clean card stacking with minimal shadows. Playbook search + filtered sections enable knowledge discovery without clutter.



