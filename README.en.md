# MsgEater

<p align="center">
  <a href="https://github.com/oscarhenriquezg/msgeater/actions/workflows/ci.yml"><img src="https://github.com/oscarhenriquezg/msgeater/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="https://github.com/oscarhenriquezg/msgeater/actions/workflows/codeql.yml"><img src="https://github.com/oscarhenriquezg/msgeater/actions/workflows/codeql.yml/badge.svg" alt="CodeQL" /></a>
  <a href="https://scorecard.dev/viewer/?uri=github.com/oscarhenriquezg/msgeater"><img src="https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fapi.scorecard.dev%2Fprojects%2Fgithub.com%2Foscarhenriquezg%2Fmsgeater&label=openssf%20scorecard&query=%24.score&suffix=%2F10" alt="OpenSSF Scorecard" /></a>
  <a href="https://www.bestpractices.dev/projects/14357"><img src="https://www.bestpractices.dev/projects/14357/badge" alt="OpenSSF Best Practices" /></a>
  <a href="https://github.com/oscarhenriquezg/msgeater/releases/latest"><img src="https://img.shields.io/github/v/release/oscarhenriquezg/msgeater" alt="Latest release" /></a>
  <a href="LICENSE.md"><img src="https://img.shields.io/github/license/oscarhenriquezg/msgeater" alt="License" /></a>
</p>

<p align="center">
  <a href="README.md">Español</a> · <b>English</b>
</p>

<p align="center">
  <a href="https://oscarhenriquezg.github.io/msgeater/"><b>oscarhenriquezg.github.io/msgeater</b></a>
</p>

<p align="center">
  <img src="assets/icon-source/png/MsgEater-256x256.png" alt="MsgEater icon" width="128" />
</p>

Open Outlook messages (`.msg`), Internet email (`.eml`) and Apple Mail files (`.emlx`) on **Linux and macOS** without installing Outlook or uploading messages to a server.

- **Light** is for reading a single email. Check where links lead and choose which images to download. A portable HTML viewer is also available.
- **Full** is for working with messages. Choose it to save an attachment, export a PDF, inspect headers or review a whole folder.

> **Availability.** Light and Full are preview editions on the `main` branch. The [stable v0.8.0 release](https://github.com/oscarhenriquezg/msgeater/releases/tag/v0.8.0) predates the split. [Get the right edition](#installation).

## Features by edition

### Reading and attachments

| Feature | Light | Full |
|---|---|---|
| Formats | MSG, EML and EMLX, up to 50 MiB per file | Same formats. Up to 500 MiB for MSG and 128 MiB for the MIME content of EML and EMLX |
| Message body | **Reader** simplifies the layout. **Original layout** keeps supported styling | Formatted view, in-message search, zoom and a dark mode for the message body |
| Message details | Subject, sender, recipients and date sent | Also shows the date received when available and copies metadata as text or JSON |
| Attachments | File names and sizes | Open, save, drag out, save all and open supported attached messages in separate windows |
| Recent files | No in-app history | Up to 10 recent paths in the File menu |

Both editions detect formats by content, display plain text, HTML and embedded images, and recover Outlook RTF bodies when possible. Converting RTF without embedded HTML can change the layout. The interface is available in English and Spanish.

### Images, links and privacy

| Control | Light | Full |
|---|---|---|
| Remote images | **Choose images** lets you select some or all available images. Public HTTPS only, up to 5 MiB each, without redirects | Click each placeholder and confirm the download. HTTP and HTTPS, up to 25 MiB per image |
| Links | Blocked for each new message. **View links** lists destinations. **Enable links** lets you open a link after confirmation | Shows the destination and asks for confirmation. **Disable links in message** blocks all links |
| Possible impersonation | Warns when you open the message and lists suspicious destinations | Warns when you follow a link. Turn on **Highlight misleading links** to flag them in the message body |

You can read and analyze messages offline. Both editions filter HTML and block remote images by default. Neither app sends telemetry. **Downloading an image can reveal your IP address and confirm that you opened the email.** Opening a link connects your browser to the destination.

Warnings flag differences between the displayed and actual domains or characters that resemble those in another domain. Legitimate tracking links may trigger a warning. A message can still be unsafe even when no warnings appear.

### Analysis and export

| Feature | Light | Full |
|---|---|---|
| Transport headers | No | Search by field or value, copy visible fields and view SPF, DKIM, DMARC and ARC results when present |
| Technical analysis | No | Delivery route, IP addresses, domains, URLs, SHA-256 attachment hashes and VBA macro detection |
| Source view | No | Syntax highlighting, MSG MAPI properties, HTML filter changes, and base64 and quoted-printable decoding |
| Batch review | No | Up to 5,000 files per batch, filters and a JSON report of processed files |
| Command-line analysis | No | One or more files, with text or JSON output |
| Printing and export | No built-in tools | Printing, rich copy and export to PDF, EML, PNG, HTML, TXT, Markdown, MHT, JSON and ZIP |

<details>
<summary>Reading and export limits</summary>

- Outlook appointments, contacts and tasks are outside the scope of the message viewer. Encrypted S/MIME messages must be decrypted first.
- Full limits the headers panel to 262,144 characters and warns if the content may be truncated.
- Full limits PNG height to 20,000 pixels. Use PDF for longer messages.

</details>

## Installation

### Try Light or Full

In [GitHub Actions](https://github.com/oscarhenriquezg/msgeater/actions/workflows/ci.yml?query=branch%3Amain), open a successful **CI** run on `main`. Under **Artifacts**, download and extract the package for your system. Preview artifacts can expire.

| Platform | Light | Full |
|---|---|---|
| Linux · `linux-packages` | `MsgEater-Light-…` as DEB or AppImage | `MsgEater-<version>-…` as DEB, RPM or AppImage |
| macOS · `macos-packages` | `MsgEater Light.app` in a DMG or ZIP | `MsgEater.app` in a universal DMG or ZIP |
| Browser · `msgeater-light` | Open `MsgEater-Light.html` directly from disk | Desktop only |

The **portable HTML version of Light** lets you read messages and inspect links without installing an app. Selective image downloads and the system **Open With** menu require the desktop app.

On Linux, install your distribution's package or mark the AppImage as executable. If FUSE 2 is missing, start the AppImage with `--appimage-extract-and-run`. On macOS, drag the app to **Applications**. Light and Full can coexist. **Full keeps the original MsgEater app name and identifier**, so Finder may offer to replace the previous version.

The preview packages for macOS are not notarized by Apple. If macOS reports that the app is damaged, discard that copy. You can [build on your Mac](#development) and verify the local signature with the system tools.

### Previous stable release

The [v0.8.0 installers](https://github.com/oscarhenriquezg/msgeater/releases/tag/v0.8.0) contain the original viewer. The [installation script](scripts/install.sh) downloads the latest stable release and has no edition selector. On macOS the script also removes the app's quarantine attribute. To check the file before installing it, follow the [release verification guide](docs/VERIFY-RELEASE.md).

## Usage

### Light · read an email attached to a support ticket

1. Drop the file into the viewer or click **Choose file**.
2. If the text is hard to read, use **Reader**. Switch to **Original layout** to check the placement of a table or image.
3. Inspect destinations with **View links**. If you need an external image, click **Choose images** and then **Load selected**. Closing or switching messages resets permissions.

### Full · review a folder of emails

1. Click **Review batch**, then **Choose files** or **Open folder**. The viewer skips subfolders. If a file fails, it records the error and moves on.
2. Filter by severity, signals, attachments or errors. Open a subject and click **Headers**. Search for `Received` to see the delivery hops. Some MSG files lack transport headers.
3. Press `Esc` to close the headers and return to **Review batch**. **Save batch as JSON** includes all processed messages, even when a filter is active. The report includes file names, subjects and senders. It omits message bodies and attachment contents.

Full displays authentication results reported by mail servers in the message. It does not recheck signatures or query DNS. A single result cannot establish whether an email is legitimate.

![Message view with the export menu available in Full](assets/screenshots/main-window.png)

To analyze multiple files without a window, use the [Full command-line analyzer](docs/USER-GUIDE.md#11-analizador-de-línea-de-comandos-sin-ventana). With `msgeater` on your `PATH`, run this command to generate a report.

```bash
msgeater --analyze --json message.msg notice.eml > report.json
```

Exit codes are `0` when no signals were detected, `1` when at least one signal was found and `2` for analysis errors.

See the [edition guide](docs/EDICIONES.md) and the [Full reference for actions, shortcuts and file formats](docs/USER-GUIDE.md), both in Spanish. When exporting an MSG to EML, Full reconstructs the message from its MAPI properties. To keep the original file, use **Save as** and select the original format.

<a id="security--trust"></a>

## Security and verification

| Control | What you can check |
|---|---|
| [CI](https://github.com/oscarhenriquezg/msgeater/actions/workflows/ci.yml) | Unit and interface tests, production dependency audits and packaging on Linux and macOS |
| [CodeQL](https://github.com/oscarhenriquezg/msgeater/security/code-scanning), Dependabot and Dependency Review | Static analysis and dependency checks |
| [Release verification](docs/VERIFY-RELEASE.md) | SHA-256 checksums, an SPDX dependency inventory and binary provenance via GitHub Artifact Attestations |
| **VirusTotal scan** | **0 malicious / 0 suspicious** out of 75 engines on v0.8.0 (latest scanned version) — [see report](https://www.virustotal.com/gui/file/7aad4bc40c02a7b009fef477c46f9e35b36c8b4ec5a8a1eecaf0950d0d296262) · [How to check](docs/VERIFY-RELEASE.md#5-consultar-el-escaneo-de-virustotal-opcional-señal-adicional) |

The VirusTotal result applies to the installers for the specified release. It does not cover later Light or Full builds or the emails you open. See the [security model](docs/SECURITY-ARCHITECTURE.md) for details and limitations.

## Development

From the repository root, use a compatible version of Node.js 22.12 or later and npm to install dependencies and generate synthetic test messages.

```bash
npm ci
npm run fixtures
```

| Task | Light | Full |
|---|---|---|
| Run in development | `npm run start:light` | `npm run dev` |
| Build | `npm run build:light` | `npm run build:full` |
| Package on Linux | `npm run build:light:linux` | `npm run build:linux` |
| Package on macOS | `npm run build:light:mac` | `npm run build:mac` |
| Build and verify the local signature on this Mac | `npm run build:light:mac:local` | `npm run build:full:mac:local` |

`npm run build:light` produces a portable viewer at `dist/MsgEater-Light.html` and a desktop app in `dist/light-app/`. Full builds into `out/`. Run its analyzer from the compiled code with `npm run analyze -- --json message.eml`.

### Check both editions

```bash
npm run lint
npm run typecheck
npm test
npm run build
npx playwright install chromium --only-shell
npm run test:e2e
```

Electron tests require a graphical session. On headless Linux use `xvfb-run -a npm run test:e2e`. Run `npm run test:coverage` for a coverage report.

### Architecture

Both desktop apps use Electron and TypeScript. They share the MSG reader, RTF conversion and HTML filtering with DOMPurify. Light processes messages in a Web Worker and uses PostalMime for EML and EMLX. Full uses mailparser in Node.js and a separate worker thread for batch review.

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md) before submitting changes. Report bugs or suggest features in [Issues](https://github.com/oscarhenriquezg/msgeater/issues) in English or Spanish. Use synthetic or anonymized messages. To report a vulnerability privately, follow [SECURITY.en.md](SECURITY.en.md).

## License

© 2026 Oscar Henríquez. [GNU General Public License v3.0 or later](LICENSE.md).

### Third-party software

These are the main libraries used by MsgEater. Each retains its license and copyright.

| Dependency | Use | License |
| --- | --- | --- |
| [Electron](https://github.com/electron/electron) | Desktop runtime | MIT |
| [@kenjiuno/msgreader](https://github.com/HiraokaHyperTools/msgreader) | Reading `.msg` files (CFBF/MAPI) | Apache-2.0 |
| [@kenjiuno/decompressrtf](https://github.com/HiraokaHyperTools/decompressRTF) | Decompressing compressed RTF | BSD-2-Clause |
| [rtf-stream-parser](https://github.com/mazira/rtf-stream-parser) | HTML/RTF de-encapsulation | MIT |
| [PostalMime](https://github.com/postalsys/postal-mime) | EML and EMLX parsing in Light | MIT-0 |
| [ipaddr.js](https://github.com/whitequark/ipaddr.js) | IP address checks for remote images in Light | MIT |
| [mailparser](https://github.com/nodemailer/mailparser) | EML and EMLX parsing in Full | MIT |
| [DOMPurify](https://github.com/cure53/DOMPurify) | Sanitizing the email's HTML | MPL-2.0 OR Apache-2.0 |
| [jsdom](https://github.com/jsdom/jsdom) | DOM for DOMPurify in the main process | MIT |
| [iconv-lite](https://github.com/ashtuchkin/iconv-lite) | Decoding legacy character sets | MIT |
| [archiver](https://github.com/archiverjs/node-archiver) | Generating ZIP exports | MIT |
| [Lucide](https://lucide.dev) (`lucide-static`) | UI icons (inlined at build time) | ISC |
