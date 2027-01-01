![Spicy Lyrics TTML Tool: word-by-word lyrics, timed to the millisecond](docs/readme/banner.webp)

<div align="center">

[![Latest release](https://img.shields.io/github/v/release/spicylyrics/ttml-tool?style=for-the-badge&color=8b5cf6&label=release)](https://github.com/spicylyrics/ttml-tool/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/spicylyrics/ttml-tool/total?style=for-the-badge&color=3ddc84)](https://github.com/spicylyrics/ttml-tool/releases)
[![GitHub stars](https://img.shields.io/github/stars/spicylyrics/ttml-tool?style=for-the-badge&color=f5be31&logo=github)](https://github.com/spicylyrics/ttml-tool/stargazers)
[![License: AGPL-3.0](https://img.shields.io/badge/license-AGPL--3.0-blue?style=for-the-badge)](LICENSE)
[![Discord](https://img.shields.io/badge/Discord-join-5865f2?style=for-the-badge&logo=discord&logoColor=white)](https://discord.com/invite/uqgXU5wh8j)

### [Open in your browser](https://tool.spicylyrics.org/) · [Download](#get-it) · [Guide](https://guides.spicylyrics.org/) · [Report a bug](https://github.com/spicylyrics/ttml-tool/issues) · [简体中文](./docs/README_CN.md)

</div>

The editor for making synced lyrics for [Spicy Lyrics](https://spicylyrics.org/): write the words, tap them to the song, check how they look, export a TTML. It runs in your browser with nothing to install, or as a desktop app.

## Tap along, word by word

Three keys under your left hand: **F** starts a word, **G** moves to the next, **H** ends it. Slow the song down when it gets fast.

![Tapping a line in time with the song](docs/readme/sync.webp)

## See the sound, drag the edges

Every word sits on a spectrogram of the song. Drag an edge until it matches what you hear.

![Dragging the edge of a word on the spectrogram](docs/readme/spectrogram.webp)

## Start from nothing

The Transcribe tab is a text box with the song beside it. Play, pause and jump back without leaving the keyboard. Or bring lyrics in from plain text, LRCLIB or Genius.

![Typing lyrics while pausing the song with Esc](docs/readme/transcribe.webp)

## Preview it before anyone else does

Background vocals sit under their line, duet parts move to the other side, just like in Spicy Lyrics.

![Preview with a background vocal and a duet line](docs/readme/duet.png)

## And the rest

| Also | What you get |
| --- | --- |
| **Syllable splitting** | Engines for English, Polish, Spanish, French, German, Indonesian, Italian, Portuguese, Russian, Japanese and CJK. Your manual splits are remembered. |
| **Romanization** | Japanese, Mandarin, Cantonese, Korean, Cyrillic and Greek, worked out on your device. |
| **Sections** | Rename, move and reuse the timing of a `[Chorus]`. |
| **Fixing timing** | Shift, stretch, snap to the playhead, and checks for untimed or overlapping words. |
| **Formats** | Open TTML, LRC, ESLRC, QRC, YRC, Lyricify Syllable and LRCLIB Lyricsfile YAML. Export to all of them, plus ASS subtitles. |
| **Credits** | Find songwriters on MusicBrainz and Genius. |
| **Your work** | Folder projects on desktop, a list of songs to sync, backup and restore. |
| **Your look** | Themes, custom colors, 16 languages, Discord Rich Presence on desktop. |

## Get it

| Platform | How |
| --- | --- |
| **Web** | [tool.spicylyrics.org](https://tool.spicylyrics.org/). Chrome and Firefox both work. |
| **Windows** | `x64-setup.exe` or `.msi` from the [latest release](https://github.com/spicylyrics/ttml-tool/releases/latest) |
| **macOS** | `.dmg` for Apple Silicon (`aarch64`) or Intel (`x64`) |
| **Linux** | Flatpak, or a `.pkg.tar.zst` for Arch. [Details below](#linux). |

> [!NOTE]
> Made for desktop screens. It gets very cramped on a phone.

## Linux

<details>
<summary><b>Install and troubleshooting</b></summary>

The desktop app on Linux runs on WebKitGTK, which draws this app's effects much slower than Chrome or Firefox do. If it feels laggy on your machine, the [website](https://tool.spicylyrics.org/) in Chrome or Firefox is the smoothest option today.

- **Flatpak (recommended):** download the `.flatpak` file from the [latest release](https://github.com/spicylyrics/ttml-tool/releases/latest), then install it with the Flathub remote added:

  ```sh
  flatpak remote-add --user --if-not-exists flathub https://dl.flathub.org/repo/flathub.flatpakrepo
  flatpak install --user ./Spicy-Lyrics-TTML-Tool_x86_64.flatpak
  ```

  WebKitGTK, GStreamer and GLib come from the GNOME runtime, so the app behaves the same on every distro. Install newer releases the same way; it is not on Flathub yet.
- **Arch Linux and derivatives:** download the `.pkg.tar.zst` file from the [latest release](https://github.com/spicylyrics/ttml-tool/releases/latest) and install it with pacman. It uses your system's WebKitGTK and GStreamer. Install newer releases the same way:

  ```sh
  sudo pacman -U ./amll-ttml-tool-bin-*-x86_64.pkg.tar.zst
  ```

  To build from source instead, use the `amll-ttml-tool-git` AUR package in [`src-tauri/packaging/archlinux`](./src-tauri/packaging/archlinux).
- **AppImage (unsupported):** still published so existing installs keep updating, but it mixes Ubuntu's WebKitGTK and GLib with your system's GStreamer and GPU driver, which breaks on some distros. Move to the Flatpak.

On Linux the app starts with lighter visual effects: no blur, glows, dialog animations or moving preview background. Change it in **Preferences → Appearance → Visual effects**.

If the window stays black or blank on Wayland, try turning off WebKitGTK's compositing:

```sh
flatpak override --user --env=WEBKIT_DISABLE_COMPOSITING_MODE=1 io.github.spicylyrics.TTMLTool
```

</details>

## Help out

Bug reports, ideas, code and translations are all welcome. Start with [CONTRIBUTING.md](./.github/CONTRIBUTING.md), [open an issue](https://github.com/spicylyrics/ttml-tool/issues), or post in [#ttml-tool](https://discord.com/channels/1369992682214264993/1558259984318603334) on the [Discord](https://discord.com/invite/uqgXU5wh8j) (join first, then the channel link works). To add a language, copy [`en-US`](./src/i18n/locales/en-US/translation.json) and register it in [`src/i18n/index.ts`](./src/i18n/index.ts).

## License

[AGPL-3.0](LICENSE). A fork of [AMLL TTML Tool](https://github.com/amll-dev/amll-ttml-tool), which this project is built on.
