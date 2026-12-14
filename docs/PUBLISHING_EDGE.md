# Publishing AetherTab to Microsoft Edge Add-ons ($0)

Microsoft Edge Add-ons has **no developer registration fee ($0)**, accepts the exact same Manifest V3 codebase as Chrome, and handles automatic browser updates seamlessly.

## 1. Register Free Developer Account
1. Open [Microsoft Partner Center](https://partner.microsoft.com/dashboard/microsoftedge/overview).
2. Sign in with a Microsoft Account and enroll in the **Microsoft Edge** program (individual account verification, `$0` fee).

## 2. Build Clean Store Zip
Run from PowerShell inside the `aethertab` folder:

```powershell
.\scripts\build-store-zip.ps1
```

This creates `dist\AetherTab-edge-store-v1.0.4.zip` with `manifest.json` at the zip root and excludes `.git`, `docs`, and helper scripts.
*(Also remember to add `dist/` to `.gitignore` before committing if you keep local build artifacts.)*

## 3. Store Submission Checklist & Permission Justifications
Copy these justifications cleanly during submission:

- **`bookmarks`**: Read/create/edit/delete user Chrome/Edge bookmarks in the built-in Bookmarks Hub drawer.
- **`storage`**: Persist settings, dock shortcuts, notes, todos, and cached OTA catalog metadata across sessions.
- **`favicon`**: Render crisp native site icons (`/_favicon/`) on speed-dial dock shortcuts and bookmarks.
- **`geolocation`**: Optional local coordinates lookup when the Weather widget is set to Auto GPS.
- **`host_permissions`**:
  - `https://wallhaven.cc/*`, `https://w.wallhaven.cc/*`: Fetch SFW static anime wallpapers chosen by user tags.
  - `https://cdn.jsdelivr.net/*`, `https://raw.githubusercontent.com/*`: Fetch curated 1080p/4K MP4 wallpaper loops, `data/catalog.json` OTA catalog updates, and `manifest.json` version status.
  - `https://api.open-meteo.com/*`, `https://geocoding-api.open-meteo.com/*`: City search and weather forecast for the minimal Weather widget.

## 4. Privacy Note
AetherTab includes zero telemetry, ads, or analytics. All settings, bookmarks, todos, notes, and cached media stay strictly on the user's device.
