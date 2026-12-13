# AetherTab

Minimal dark-glass New Tab extension for Chrome and Edge (Manifest V3). Pure HTML, CSS, and vanilla ES modules — no bundler or build step.

![AetherTab Desktop](docs/desktop.png)

## What it does

- **Anime wallpapers**: Pulls 16:9 / 16:10 SFW wallpapers from Wallhaven, caches blobs in IndexedDB, extracts an accent color, and lets you filter by tags, pin, change rotation cadence, or upload your own image.
- **Clock & greeting**: Four clock font styles, 12h/24h toggle, optional seconds, and click-to-edit greeting name.
- **Search bar**: Quick switch or `!bang` prefixes for Google (`!g`), DuckDuckGo (`!d`), YouTube (`!y`), GitHub (`!gh`), Perplexity (`!p`), and Brave (`!b`).
- **Bookmarks & dock**: Syncs with Chrome bookmarks (`chrome.bookmarks`), folder filtering, sorting (`Default`, `A–Z`, `By Site`), grid/list views, drag-to-folder, and a customizable bottom dock.
- **Movable widgets (`Alt+L`)**: Drag any widget around the screen with alignment guides, resize via corner handles, nudge with arrow keys, or reset anytime.
- **Weather, notes & timer**: Weather via geolocation or Open-Meteo city search with a 3-day forecast popover, synced tasks/scratchpad, and a 25/5 Pomodoro timer.
- **Settings & Zen mode (`Alt+Z`)**: Presets + sliders for blur/opacity/dimness, JSON export/import backup, and `Alt+Z` to hide all UI over the wallpaper.

| Bookmarks | Settings |
| --- | --- |
| ![Bookmarks](docs/bookmarks.png) | ![Settings](docs/settings.png) |

## Install

1. Download the repo (**Code → Download ZIP** and extract it) or clone it:
   ```bash
   git clone https://github.com/Ghost4786/AetherTab-Anime.git
   ```
2. Open `chrome://extensions` (or `edge://extensions`) and enable **Developer mode**.

   <details>
   <summary>Click to expand</summary>

   - **Chrome / Brave**: Turn on the **Developer mode** switch in the top-right corner.
   - **Edge**: Turn on the **Developer mode** switch in the left sidebar (or click the top-left `≡` menu if collapsed).

   ![Enable Developer mode](docs/dev-mode.png)

   </details>

3. Click **Load unpacked** and select this folder.

## Shortcuts

- `/` — Focus search bar
- `Alt + B` — Toggle bookmarks
- `Alt + L` — Arrange and resize widgets (`Arrow` keys nudge, `Esc` exits)
- `Alt + Z` — Zen mode
- `Ctrl/Cmd + Enter` — Open search in a new tab
- `Esc` — Close open panels

## Permissions

- `bookmarks` — Read and edit Chrome bookmarks in the extension.
- `storage` — Save settings, dock shortcuts, tasks, and notes.
- `favicon` — Load site icons via `/_favicon/`.
- `geolocation` — Optional GPS lookup when no weather city is set.
- Host access (`wallhaven.cc`, `w.wallhaven.cc`, `api.open-meteo.com`, `geocoding-api.open-meteo.com`) — Fetch wallpapers and Open-Meteo weather/city data directly from the browser.
