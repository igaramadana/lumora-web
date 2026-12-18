# Lumora Roleplay — Unslop Chart

## Platforms & Stack
- Web (Desktop 1280-1440px, Tablet 768px, Mobile 375px)
- React 19, TypeScript, Vite 8, Tailwind CSS v4, Zustand, GSAP, Recharts, Express + MySQL + WebSocket

## Brand (Keep)
- Keep: Lumora Violet accent (`#A78BFA`, `#8B5CF6`, `#7C3AED`) — comes directly from official brand asset `public/brandlogo/logo_lumora_violet.svg` and `lumora_report/DESIGN.md`.
- Keep: Specular Carbon dark theme (`#000000`, `#060608`, `#0B0B0F`, `#141414`) with 1px specular corner catchlight masks and subtle hero/horizon ambient glow — calibrated to requested reference `https://sokudo.dev/`.
- Keep: Gradient wordmarks (`.hero-accent-gradient`, `.step-number-gradient`, `.footer-text-gradient`) — intentional visual signatures from the requested `sokudo.dev` reference adapted to Lumora Violet.
- Keep: Status dots inside `StatusBadge` and player online/offline indicators — always paired with explicit text labels (`Open`, `Claimed`, `Resolved`, `Pending Review`, `Verified`, `Delivered`, `Rejected`, `On Shift`, `Published`, `Draft`, `Online`/`Offline`), never color alone.

## Top Tasks
1. Public visitors inspect live Lumora server telemetry, city leaderboards, published server patch notes, and place/track manual vehicle donation orders (`/`, `/leaderboard`, `/patch-notes`, `/donation`).
2. Staff (Admin & Helper) triage and reply to live in-game `/report` tickets from the browser (`/panel/reports`), inspect staff rankings (`/panel/leaderboard`), and check automatic clock-in/out shifts (`/panel/my-shift`).
3. Superadmin (Founder, Developer, Head Admin) monitor staff payroll KPI analytics (`/panel/admin/staff-kpi`), publish server patch notes synced to Discord (`/panel/admin/patch-notes`), edit Landing Page CMS (`/panel/admin/cms`), and manage vehicle catalog & manual donation verification (`/panel/admin/donation`).
