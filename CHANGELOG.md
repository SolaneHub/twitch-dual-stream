# Changelog

All notable changes to **Twitch Dual Stream & Merged Chat** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.0] - 2026-11-17

### Added
- Google Chrome extension built on **Manifest V3**.
- Floating **"Dual Stream"** launcher button and quick control panel on `twitch.tv`.
- **Split-screen layout** keeping the native Twitch player on the left alongside an embedded second official Twitch player (`parent=twitch.tv`) on the right.
- **Real-time merged chat** using an anonymous Twitch IRC WebSocket connection (`wss://irc-ws.chat.twitch.tv:443`) for both channels simultaneously.
- Per-channel color-coded badges and quick filters (`All`, Stream 1, Stream 2).
- Auto-scroll with pause-on-scroll-up and a 200-message DOM cap for smooth performance.
- HTML escaping on incoming IRC messages to prevent XSS.
- Quick controls to mute Stream 1, swap both streams, and toggle dual fullscreen mode.
- Local persistence of the last secondary channel via `chrome.storage.local`.
- Automatic SPA navigation detection on Twitch.tv.
