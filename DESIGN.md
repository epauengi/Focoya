---
name: Focoya
description: Existing Landing/Auth identity plus the FE TEST room interface.
colors:
  brand-primary: "#2563EB"
  brand-text: "#15243B"
  brand-surface: "#FFFFFF"
  rooms-blue: "#1D4ED8"
  rooms-ink: "#151B29"
  rooms-muted: "#4C566C"
  rooms-ground: "#EEF0FB"
  rooms-card: "#FFFFFFA3"
  rooms-line: "#FFFFFFB3"
  focus-ground: "#121026"
  settings-ground: "#1B1E26"
  settings-text: "#F1F5F9"
typography:
  rooms-heading:
    fontFamily: "Newsreader"
    fontSize: "clamp(34px, 4.2vw, 48px)"
    fontWeight: 500
    lineHeight: 1.1
    letterSpacing: "-0.028em"
  room-title:
    fontFamily: "Newsreader"
    fontSize: "19px"
    fontWeight: 500
    lineHeight: 1.25
    letterSpacing: "-0.02em"
  rooms-body:
    fontFamily: "Manrope Variable"
    fontSize: "15px"
    lineHeight: 1.65
rounded:
  action: "11px"
  input: "12px"
  room-card: "16px"
  settings-dialog: "20px"
spacing:
  compact: "8px"
  control: "12px"
  page-inline: "20px"
  grid: "24px"
components:
  room-action:
    backgroundColor: "{colors.rooms-blue}"
    textColor: "{colors.brand-surface}"
    rounded: "{rounded.action}"
    padding: "12px 22px"
  room-card:
    backgroundColor: "{colors.rooms-card}"
    textColor: "{colors.rooms-ink}"
    rounded: "{rounded.room-card}"
    padding: "10px"
---

# Design System: Focoya

## Overview

Existing visual systems coexist; no new brand identity introduced. Landing/Auth retain their global blue/slate palette. Rooms inherit the supplied `FE TEST/` prototype: pastel image-backed gallery, photographic focus scene, dark settings. This document records implementation, not a mandate to restyle unrelated routes.

Sources: `frontend/src/styles/globals.css`, `frontend/src/features/rooms/{rooms,focus-room,settings}.css`. Surface intent: `.impeccable/surfaces/frontend-src-features-rooms-roomslayout-tsx.md`.

## Colors

Global tokens remain in `:root`. Room tokens stay under `.rooms-shell`; do not hoist them globally. Explore uses ink/muted text over pastel artwork and translucent white surfaces. Blue indicates selected navigation, filters, focus and primary actions. Focus uses a dark photographic overlay with white controls. Settings uses a dark surface and light text; its scrollbar and form color scheme are dark-scoped.

## Typography

Self-hosted `@fontsource-variable/manrope` (`--font-manrope`) paired with `Newsreader` (loaded in `frontend/index.html`) for room display headings and titles. Explore headings use the recorded heading role; at ≤640px they become 34px. Room card titles are 19px `Newsreader`. Live clock/countdown remain the dominant focus content. Timer and slot numerals use tabular figures.

## Layout

- Explore/header: centered `min(1152px, 100%)`, 20px inline padding. Gallery: three columns, 24px gap; two at ≤1000px, one at ≤640px.
- Search: 300px desktop; full width on mobile. Theme chips wrap rather than clip.
- Preview: `1.15fr 1fr`, 24px gap; one column at ≤1000px. Desktop scene minimum height 480px; stacked scene 16:9.
- Focus: minimum `100svh`; top identity/room badge, centered clock or timer, bottom tasks/tools. Mobile tools remain reachable; task panel scrolls within the viewport.
- Settings: 220px sidebar plus `minmax(0, 1fr)` content, width up to 864px, height up to `min(840px, 90dvh)`. At ≤640px, full viewport with horizontally scrollable navigation above independently scrolling content.

## Elevation & Depth

Explore uses translucent fills and light borders over the supplied background. Room-card hover moves up 4px without adding a shadow. Account menu shadow: `0 18px 40px #1e1b4b26`. Settings shadow: `0 25px 60px -12px rgba(0,0,0,0.7)`; backdrop uses `rgba(8,11,18,0.75)` and 6px blur. Focus uses a dark scene overlay for legibility.

## Shapes

Room cards: 16px; image corners: 11px; search: 12px; room actions: 11px. Filter chips use pill corners. Settings dialog: 20px desktop, square full-screen mobile. Existing Landing/Auth shapes remain unchanged.

## Components

- **Room card:** full-card link to preview; 16:10 image, theme badge, title, capacity. Preview/private cards show the last known REST online count, never a seat reservation.
- **Search/filter:** URL-backed query and theme; selected buttons expose `aria-pressed`; unmatched search offers reset.
- **Primary action:** minimum 48px height, blue fill, white text; hover `#1E40AF`. Focus-visible ring: 3px blue, 4px offset.
- **Focus tools:** clock/Pomodoro switch, 25/5/15-minute modes, start/pause/reset, temporary tasks, wallpaper, tips, fullscreen. Audio remains unavailable with an honest message.
- **Settings:** native modal dialog; theme/toggles/ambient volume, Pomodoro durations, read-only account summary (`profileQuery`), help. Unavailable notification chimes are omitted honestly.
- **Motion:** card lift and short control transitions; reduced-motion disables transitions/animations within the room shell. No new animation dependency.

## Do's and Don'ts

- Preserve `FE TEST/` artwork and composition; asset origin/rights documented in `frontend/public/room-assets/README.md`.
- Keep Landing/Auth and backend independent from room styling.
- Mark attendance placeholders honestly; tasks are temporary session state and room/Pomodoro preferences are per-browser local state, not synchronized user data.
- Retain keyboard labels, visible focus, 44px utility targets, scrollable modal content and useful empty/not-found states.
- Focus Room uses the supplied scene artwork, a dark legibility overlay and sparse scene-specific decoration. Reduced motion keeps only the static scene. The cloud control opens a dark popover for locally controlled ambience; nothing plays by default.
- Focus Room shows up to three confirmed avatar seats below the clock, then a `+N` button for the full list. Each seat has a name and a written study status; the current user has a blue ring and a text label. Join/leave transitions use opacity and translate for 200 ms, absent under reduced motion.
- Task list remains temporary. Focus uses StudySession REST; only confirmed backend duration/XP may be shown as recorded. Never infer XP from the countdown.

## TSK-21 · Pomodoro behavior

- Preserve immersive scenes, clock/timer hierarchy, audio, avatar seats and reduced motion. No room-wide countdown.
- Defaults Focus/Short/Long: 25/5/15 minutes. Integer ranges 5–60 / 1–15 / 5–30; settings apply at idle or next timer, never alter active deadlines. Inline errors, reset defaults, pending-operation disabling.
- Lifecycle: idle, starting, running, paused, finishing, completed, error, uncertain. Result displays backend minutes and XP, including CANCELLED / zero XP.
- Pause freezes only the local countdown. Visible guidance explains server elapsed time continues until End Session (60-minute cap). Reset/mode switch confirms before finishing active Focus.
- Focus requires authenticated, confirmed room presence. Running Focus sends STUDYING; breaks BREAK; pause/end/reset IDLE. Manual status disabled during timer ownership; avatars remain snapshot-authoritative.
- Toast always provides completion fallback. Native notification permission requires explicit settings interaction. Denied/unsupported guidance; no closed-tab delivery promise.
- Controlled navigation offers End then Leave. Ambiguous responses never show success or blind replay. Refresh warning cannot guarantee completion; no backend ownership restored from storage.
- Existing user-scoped profile query refreshes XP/level/hours without optimistic increments. Cross-tab/backend limits: rooms README.

## TSK-22 · Private room behavior

- `/my-rooms` extends the pastel gallery with owned private cards, count out of two, blue Create action, inline Join by Code, and separate Explore link. Native labelled fields and bundled scene radio previews; inline validation, pending, empty, retry and uncertain-create states. No new UI dependency.
- Owner cards/preview expose selectable invite code and Clipboard sharing with verified success/fallback. Guest metadata hides the code. Preview distinguishes REST last-known online from confirmed realtime membership.
- Guests validate a code explicitly then preview before entering. Metadata/credential remain room/user/auth-generation scoped in memory only. Refresh/direct private UUID shows protected code re-entry, not metadata or a focus session.
- Admission errors offer retry, code re-entry, My Rooms and Explore. Seats/Pomodoro remain gated by confirmed JOIN; no autoplay ambience or optimistic attendance. Full behavior and tests: `frontend/src/features/rooms/PRIVATE-ROOMS.md`.

## TSK-30 · Room Chat

- Bottom-dock chat toggle opens a compact dark `#1b1e26` panel; mobile uses a fixed drawer within the viewport. Manrope, existing blue actions, `ProfileAvatar`, readable sender/time/content; plain text only.
- One existing STOMP lifecycle. History is not unread activity; only live messages from others increment the badge. New-message control preserves scroll position while reading older messages; live announcements exclude history replay.
- Enter sends, Shift+Enter inserts newline, IME composition never submits; Escape restores toggle focus. Pending confirmation, validation, cooldown, unavailable/reconnecting and empty states remain separate from Presence/Pomodoro errors. Draft survives rejected/uncertain send; no optimistic accepted message or automatic retry.

## TSK-29 · Room Settings

- Native dark `<dialog>` modal (`Manrope`, 220px sidebar + scrolling content on desktop, horizontal tab strip at `<=640px`, >=44px targets) with Theme, Timer, Account, and Help tabs; removes fake demo stats and unsupported notification chime controls.
- Theme tab binds `BUNDLED_WALLPAPERS` (`Theo phòng` `''` + `roomScene` assets), browser notification toggle (explicit permission prompt only from `default`; retains necessary in-app StudySession result/error feedback), shared ambient volume slider (`focoya:room-audio:volume:v1`, default `35`, no autoplay/reinit), and safe browser-local reset (preserves active timer durations/autoStart when `timerPending`).
- Account tab reads live `profileQuery(userId)` (`ProfileAvatar`, display name, email, bio, real level/XP when loaded) read-only, closes modal on `<Link to="/profile">` so `useBlocker` warning flow stays reachable, and keeps modal open if guarded `onSignOut` cancels.

## Room Media Player

- Bottom-dock media toggle opens a smoked-glass panel (`focoya:room-media:state:v1` in `localStorage`) for personal playback from curated study presets or pasted YouTube, Spotify, and SoundCloud links (`POST /api/media/resolve`, `GET /api/media/presets`).
- Coexists independently with `AmbientAudioControls` so users can mix ambient textures with music. Zero autoplay on room entry: saved items restore only as a manual resume prompt until explicit play.
- Single persistent `position: fixed` surface transitions between the expanded panel and a top-right docked mini-player without remounting the active iframe; YouTube viewports stay visible and `>= 200x200px` (`youtube-nocookie.com`) to comply with YouTube Terms of Service.
