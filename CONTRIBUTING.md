# Contributing to Twitch Dual Stream & Merged Chat

Thank you for your interest in contributing to this project! Bug reports, feature ideas, and pull requests are welcome.

## Reporting Bugs or Suggesting Features

Before opening a new issue, please check if a similar one already exists. You can use the templates in `.github/ISSUE_TEMPLATE/`:

- **Bug Report** for layout, merged chat, or player issues.
- **Feature Request** for new functionality or UX improvements.

## Pull Request Workflow

1. **Fork** the repository.
2. Create a feature branch:
   ```bash
   git checkout -b feat/your-feature-name
   ```
3. Make your changes following the existing code style (vanilla JavaScript and CSS prefixed with `tw-dual-` / `tw-chat-` to avoid collisions with Twitch's native styles).
4. Test the extension locally in Chrome:
   - Open `chrome://extensions/` and enable **Developer mode**.
   - Click **Load unpacked** and select the project folder.
   - After editing, click the reload icon on the extension card and refresh your Twitch tab.
5. Commit your changes with a clear message (preferably following [Conventional Commits](https://www.conventionalcommits.org/)):
   ```bash
   git commit -m "feat: short description of your change"
   ```
6. Push your branch and open a **Pull Request**.

## Security Guidelines

- Do not add remote scripts or unnecessary external dependencies (keep Manifest V3 compatibility).
- Always HTML-escape any text received from IRC chat before inserting it into the DOM.
- Only request the minimum required permissions in `manifest.json`.
