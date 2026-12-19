# Twitch Dual Stream & Merged Chat

![Version](https://img.shields.io/badge/version-1.0.0-9146FF?style=flat-square)
![Manifest V3](https://img.shields.io/badge/Chrome-Manifest%20V3-4285F4?style=flat-square&logo=googlechrome&logoColor=white)
![License: MIT](https://img.shields.io/badge/license-MIT-green?style=flat-square)

A lightweight Google Chrome extension (Manifest V3) that lets you watch **two Twitch streams side by side** in the same tab with a **real-time merged chat**.

---

## Features

- **Native Split-Screen**
  - Keeps Twitch's original player on the left with full native controls (video quality, subtitles, clips).
  - Embeds a second official Twitch player on the right (`parent=twitch.tv`).
- **Real-Time Merged Chat**
  - Connects anonymously via **Twitch IRC WebSocket** (`wss://irc-ws.chat.twitch.tv:443`) to both channels simultaneously.
  - Displays messages from both chats in a single chronological feed.
  - Color-coded channel badges make it easy to tell which stream each message belongs to.
  - Quick filters: view **All** messages, only **Stream 1**, or only **Stream 2**.
  - Automatic scroll that pauses when you scroll up to read older messages.
  - Keeps at most 200 messages in the DOM for low memory usage and smooth scrolling.
- **Quick Controls**
  - **Mute Stream 1:** Quickly toggle audio for the primary stream.
  - **Swap Streams:** Switch Stream 1 and Stream 2 in one click.
  - **Dual Fullscreen:** Expand both players side by side into fullscreen mode.
- **SPA Navigation & Persistence**
  - Automatically detects channel changes while browsing Twitch.
  - Remembers your last secondary channel using `chrome.storage.local`.

---

## Project Structure

```text
twitch-dual-stream/
├── .github/
│   └── ISSUE_TEMPLATE/
│       ├── bug_report.md
│       └── feature_request.md
├── icons/
│   ├── icon16.png
│   ├── icon48.png
│   └── icon128.png
├── .gitignore
├── CHANGELOG.md
├── content.js
├── CONTRIBUTING.md
├── LICENSE
├── manifest.json
├── README.md
└── styles.css
```

---

## Installation

1. Clone this repository (or download and extract the ZIP):
   ```bash
   git clone https://github.com/<your-username>/twitch-dual-stream.git
   ```
2. Open Google Chrome and navigate to:
   ```text
   chrome://extensions/
   ```
3. Enable **Developer mode** in the top-right corner.
4. Click **Load unpacked** in the top-left corner.
5. Select the `twitch-dual-stream` folder.

---

## Usage

1. Open any live channel on [Twitch.tv](https://www.twitch.tv).
2. Click the purple **"Dual Stream"** button near the top-right corner.
3. Your current channel is pre-filled as **Streamer 1**.
4. Enter the username of the second channel you want to watch alongside it.
5. Click to activate Dual Stream — both streams will appear side by side and the merged chat will start streaming messages from both channels.

---

## Permissions & Privacy

| Permission | Purpose |
| --- | --- |
| `storage` | Saves the last secondary channel locally in your browser (`chrome.storage.local`). |
| `https://*.twitch.tv/*` | Injects the split-screen layout, controls, and merged chat UI on Twitch pages. |

- **No tracking or analytics:** The extension does not collect or send personal data to any third-party server.
- **Read-only anonymous chat:** Chat messages are read via Twitch's public IRC WebSocket using a temporary anonymous `justinfan` nick. Incoming messages are HTML-escaped before rendering.

---

## Troubleshooting

- **Second player does not load:** Make sure the channel username is spelled correctly and that the streamer is currently live.
- **Layout looks off after a Twitch update:** Refresh the page or reload the extension in `chrome://extensions/`. Twitch periodically changes its DOM structure and class names.
- **No chat messages appearing:** Check DevTools (`F12` → Console) for any WebSocket connection errors, and verify your network/firewall allows `wss://irc-ws.chat.twitch.tv:443`.

---

## Contributing

Contributions are welcome! Please read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request or issue.

---

## License

This project is licensed under the [MIT License](LICENSE).
