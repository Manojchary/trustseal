# 03.2 · Design System & Visual Direction

## 1. Direction

**"Official, calm, legible."** The product must feel as trustworthy as a government document and as quick as a payments app. Avoid crypto aesthetics (neon gradients, dark-mode-only, coin imagery). The "seal" motif is a simple circular emblem with a check, used sparingly.

Keywords: institutional, precise, warm-neutral, high-contrast, quiet motion.

## 2. Tokens

### Colour (light theme first; dark theme derived)

| Token | Hex | Use |
|---|---|---|
| `ink-900` | #0F172A | Primary text |
| `ink-600` | #475569 | Secondary text |
| `paper-0` | #FFFFFF | Surfaces |
| `paper-50` | #F8FAF7 | App background (slightly warm) |
| `line-200` | #E2E8F0 | Borders |
| `brand-700` | #1E3A8A | Primary actions, links (indigo, "official") |
| `brand-50` | #EEF2FF | Selected backgrounds |
| `seal-600` | #15803D | VALID |
| `seal-50` | #F0FDF4 | VALID background |
| `amber-600` | #B45309 | VALID_WITH_WARNINGS, SUSPENDED |
| `amber-50` | #FFFBEB | Warning background |
| `danger-600` | #B91C1C | INVALID, REVOKED |
| `danger-50` | #FEF2F2 | Invalid background |
| `slate-500` | #64748B | UNABLE_TO_VERIFY, PENDING |

All text/background pairs must meet WCAG 2.2 AA (4.5:1 body, 3:1 large). (Rec) Verify with a contrast checker when building tokens.

### Typography

| Role | Font | Size/weight |
|---|---|---|
| UI | Inter (variable), with Noto Sans Devanagari / Telugu fallbacks for i18n | 14/16 body, 600 headings |
| Data (hashes, IDs, tx) | JetBrains Mono | 13, truncated middle (`0x9f3c…a71e`) with copy button |
| Display (result headline) | Inter 700 | 28–32 |

### Spacing, radius, elevation
- 4-pt grid; containers 16/24 padding.
- Radius 8 (inputs, buttons), 12 (cards), 999 (pills).
- Elevation: 1 level only (cards) + overlay for dialogs.

### Motion
- 150–200 ms ease-out for state changes; result reveal 300 ms with a single seal "stamp" animation on VALID. Respect `prefers-reduced-motion`.

## 3. Core components (shadcn/ui based)

| Component | Notes |
|---|---|
| **StatusPill** | `ACTIVE`, `SUSPENDED`, `REVOKED`, `PENDING`: icon + text + colour |
| **ResultBanner** | Tri-state + UNABLE; icon (✔ / ⚠ / ✖ / ?), headline, one-line reason, timestamp |
| **CheckList** | 9 verification checks; collapsed to "9 of 9 checks passed" with expand |
| **CredentialCard** | Issuer logo, verified domain, type, issued (anchored) date, status badge; tap to detail |
| **DisclosureToggle** | Claim row with switch; required claims locked-on with a tooltip "Requested as required" |
| **IssuerIdentity** | Name + verified domain + registry status. **Always shown together** (anti-spoofing) |
| **HashChip** | Mono, middle-truncated, copy, link to explorer |
| **TxButton** | Wallet transaction button with states: idle → awaiting signature → submitted (link) → confirmed / failed |
| **Timeline** | Registry events with icons, actor role, reason category, tx link |
| **EmptyState** | Illustration-light (icon + 1 line + 1 CTA) |
| **QRPanel** | QR + short URL + countdown + "Waiting for holder…" |
| **Stepper** | Onboarding & issuance flows |

## 4. Iconography
Lucide icons. Fixed semantic mapping: `ShieldCheck` valid, `ShieldAlert` warning, `ShieldX` invalid, `ShieldQuestion` unable, `KeyRound` keys, `Landmark` council, `Anchor` anchors.

## 5. Accessibility rules (non-negotiable)
1. Result state is conveyed by **icon + text + colour**, never colour alone.
2. All flows keyboard-operable; visible focus ring (2 px `brand-700`).
3. QR flows always offer a copyable link alternative.
4. Live regions (`aria-live="polite"`) announce verification completion.
5. Minimum touch target 44×44 px in the wallet.
6. Plain-language copy at roughly Class 8 reading level for holder screens.
