# MsgEater

**MsgEater 0.10.0** · [One-line install](#installation) · [Compare editions (Spanish)](docs/EDICIONES.md) · [Changes](CHANGELOG.md)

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

Read `.msg`, `.eml` and `.emlx` files on Linux and macOS. **Light** opens one message and lets you inspect its links. **Full** adds analysis, searchable headers, batch review of up to 5,000 files and export. Messages are processed locally.

![MsgEater main window showing an email and the export menu](assets/screenshots/main-window.png)

## Motivation

On macOS and Linux there is no native way to open a `.msg` file received from a
corporate Windows/Outlook environment. The scenario is common: a support
ticket, an email forwarded by a colleague, an attachment in a work management
system… and there it is, a `.msg` your system cannot open.

Existing alternatives don't solve the problem well:

- **Installing Outlook** is not an option on Linux, and on macOS it means a
  Microsoft 365 subscription just to read a single file.
- The **desktop viewers** that do exist tend to break the message formatting
  (they lose the original HTML, show partial headers), fail to display
  attachments properly, or are abandoned/unsafe projects that execute the
  email's content without sanitizing it.
- **Online converters and viewers** are arguably the worst option: you upload
  an email — sometimes confidential, with customer or company data — to a
  third-party server you know nothing about. What do they do with the content?
  How long do they keep it? The addresses they extract likely end up feeding
  spam databases, attachments are exposed to being copied or leaked, and the
  message body — which may contain sensitive information — becomes accessible
  to whoever operates that service. On top of that, uploading corporate mail to
  an unauthorized tool usually violates company data-handling policies outright,
  and many of these sites are sustained by aggressive advertising or are simply
  a front to install other software: the "free viewer" is, in fact, the product
  that monetizes your email.

MsgEater was born out of frustration with all of this: distrust of a closed,
proprietary format like `.msg`, and the lack of a decent, open and safe
alternative to read it without handing control of that data to anyone. Hence
the name and the icon too: a Tux that eats `.msg` files to digest them — parse
them, sanitize them — and display them without letting them leave your machine.

## Full features

### 📬 Viewing

| Feature | Detail |
|---|---|
| **Input formats** | `.msg` (Outlook), `.eml` (RFC 5322) and `.emlx` (Apple Mail), with **content-based detection** (a renamed extension still opens) |
| **Complete metadata** | Subject, sender, recipients (To/CC/BCC), sent and received dates |
| **Body fallback chain** | Native HTML → de-encapsulated RTF (recovers Outlook's original HTML) → approximate RTF → plain text |
| **Embedded images** | `cid:` images render in place; remote ones are blocked (placeholder) and only load on click, after a tracking warning |
| **Nested messages** | An attached `.msg`/`.eml` opens in **its own window** for side-by-side comparison |
| **Exchange addresses** | Resolves the real SMTP address instead of the internal X.500 DN (`/o=ExchangeLabs/...`) |
| **Language and theme** | Spanish/English following the system · automatic light/dark |

### 🔒 Security and privacy

| Feature | Detail |
|---|---|
| **Hostile content** | The body is sanitized (DOMPurify) and isolated in a sandboxed iframe with no scripts + a restrictive CSP |
| **No network** | Zero automatic outbound traffic: blocked at the session layer (verifiable with `tcpdump`), zero telemetry. The only exception is downloading a remote image you explicitly ask for |
| **Remote images** | Blocked by default. Clicking the placeholder shows a warning explaining the tracking (tracking pixel: IP, date/time of reading) before downloading it |
| **Anti-phishing** | Every link's real URL is shown on hover; clicking requires confirmation before leaving to the browser, and if the link is deceptive the warning itself explains why |
| **Deceptive links** | When a link advertises one domain and points to another, the panel, batch report and CLI flag the same mismatch. In-message highlighting is optional. |
| **Unlink** | One button renders every link inert (struck through) so you can inspect suspicious mail safely |
| **Office macros** | Flags a `.docm`/`.xls`/… carrying a VBA project, without opening or running it |
| **Delivery route** | The `Received` chain as a readable timeline (origin, hops, IPs and delays), with the caveat that the sender can fabricate the earliest hops |
| **Command-line analysis** | `msgeater --analyze mail.eml`: the same analysis with no window and no display server (`--json` to pipe it). Triaging a whole mailbox is not done one message at a time. [Guide](docs/USER-GUIDE.md#11-analizador-de-línea-de-comandos-sin-ventana) |
| **Attachments under control** | Only written to disk on an explicit action; temporary files from "Open" are purged on exit |

### 🛠️ Actions and export

| Feature | Detail |
|---|---|
| **Reading view** | In Full and Light, use **Find** (Ctrl/Cmd+F) and **Review without opening** to compare domains when a warning appears. Esc closes the details. |
| **Full toolbar** | Open, Find, Batches and Export stay visible. **More** contains Save as, Copy, zoom, dark background, link controls, analysis, headers, source and Close message. |
| **Export** (9 formats) | **PDF** (A4/Letter), **EML**, **PNG** (+copy to clipboard), **HTML**, **TXT**, **Markdown**, **MHT** (web page with embedded images), **JSON** (pipelines) and **ZIP** (message + metadata + bodies + attachments) |
| **Local paths** | JSON and ZIP omit the source path by default. Use `--json --include-path` in the CLI when you need the path. |
| **Save as…** | A dialog with **the same formats as Export** (plus the original); the format follows the chosen extension (Ctrl+S) |
| **Copy with formatting** | Copies the selection (or the whole body) preserving rich text and images |
| **Draggable attachments** | Drag an attachment out of the app to drop it in your file manager or a new email |
| **Accessibility** | Body zoom and high-contrast mode (dark background, light text) independent of the window |
| **Print** | System dialog for the message and its headers (Ctrl+P) |
| **Search** | In the body (Ctrl+F): highlighting, match counter and scroll to match |
| **Attachments** | Open or save a file. **Save all** preserves existing files and numbers duplicates. |
| **Copy** | Addresses with one click (or all of a field) · metadata as text or JSON |
| **Recent files** | Last 10, persistent, in the File menu |
| **OS association** | In the Full and Light desktop apps, use **Associate files** to choose which formats each viewer opens on double-click (`.msg`, `.eml`, `.emlx`) on macOS and Linux. |

### 🔬 Technical analysis (source view)

| Feature | Detail |
|---|---|
| **Syntax highlighting** | Headers, HTML tags/attributes and base64 blocks, with search, copy, print and export |
| **Message path** | Chronological `Received` chain with the **delay between hops** and **SPF/DKIM/DMARC** results |
| **Decoder** | Select base64 or quoted-printable and decode it in place |
| **Raw MAPI properties** | Full PidTag table of the `.msg` (forensic) |
| **Sanitization diff** | Exact list of the scripts/handlers the email carried and that were removed |

## Installation

### One-line installation

Choose an edition. The installer detects your platform, verifies the package SHA-256 checksum and updates only the selected edition. Full and Light can coexist.

The installer shows the installed version and asks before replacing it. Declining keeps your installation. After installation, a separate prompt offers to remove additional copies of the same edition. On macOS it checks `~/Applications` and `/Applications` and offers to move the system-wide copy to Trash. On Linux it checks DEB, RPM and the installer's AppImage. Use `--replace` to automate an update or reinstall in the same location. This option does not authorize duplicate removal or downgrades.

**Full** includes analysis, batch review, the command line and export.

```bash
bash -c "$(curl -fsSL https://raw.githubusercontent.com/oscarhenriquezg/msgeater/main/scripts/install.sh)"
```

**Light** opens every message in **Original layout** with scripts and remote downloads blocked. Select **Reader** for a simplified view.

```bash
bash -c "$(curl -fsSL https://raw.githubusercontent.com/oscarhenriquezg/msgeater/main/scripts/install.sh)" -- --light
```

[Review the script](scripts/install.sh) before running it. These commands use the [latest stable release](https://github.com/oscarhenriquezg/msgeater/releases/latest). Light requires a release containing its packages, starting with 0.9.0. The installer stops if the selected edition is missing.

- **Linux x86_64** uses DEB on Debian and derivatives, RPM for Full on Fedora and compatible distributions, and AppImage elsewhere. Native packages require `sudo`. For a root-free AppImage, append `-- --appimage` to the Full command or `--appimage` to the Light command. The executable goes in `~/.local/bin`. If FUSE is unavailable, the menu entry uses `--appimage-extract-and-run`.
- **Intel and Apple Silicon Macs** use the universal ZIP. The installer checks the bundle before replacing `MsgEater.app` or `MsgEater Light.app` in `~/Applications`. Version 0.10.0 is ad hoc signed and lacks Apple notarization. The installer preserves macOS quarantine settings.

From a repository checkout, you can preview the selected package or install from a trusted local release directory.

```bash
bash scripts/install.sh --dry-run
bash scripts/install.sh --light --dry-run
bash scripts/install.sh --from release/0.10.0
bash scripts/install.sh --from release/0.10.0 --light
```

### Manual download and verification

Download a package and the corresponding `SHA256SUMS` from the same [release](https://github.com/oscarhenriquezg/msgeater/releases). [Verify the download and its provenance](docs/VERIFY-RELEASE.md).

- On Linux, open the DEB or RPM with your package manager, or mark the AppImage as executable and open it.
- On macOS, open the DMG and drag the app to Applications. If macOS blocks the package, check its provenance or [build a local copy](docs/EDICIONES.md#arquitectura-y-compilación).
- To read without installing, open `MsgEater-Light.html` in a browser. This variant keeps remote images blocked.

## Security & Trust

> Security should be verifiable, not assumed.

MsgEater is built to open potentially hostile email, so the chain from source
code to the binary you run is designed so a third party can check it — not so
you take the author's word for it:

| Control | What it provides |
| --- | --- |
| **Open source (GPL-3.0)** | All code, including build and CI, is auditable |
| **100% offline, no telemetry** | Network blocking at the session layer (NFR-03), covered by an e2e test |
| **CI on every commit** | Lint, typecheck, unit and e2e tests, `npm audit` for production deps |
| **[CodeQL](https://github.com/oscarhenriquezg/msgeater/security/code-scanning)** | GitHub's official static analysis (SAST) over the TS/JS code |
| **Dependabot + Dependency Review** | Dependencies watched both once installed and when a PR adds a new one |
| **[OpenSSF Scorecard](https://scorecard.dev/viewer/?uri=github.com/oscarhenriquezg/msgeater)** | Independent assessment of the repository's security practices |
| **[OpenSSF Best Practices](https://www.bestpractices.dev/projects/14357)** | *Passing* badge: meets the OpenSSF set of good development practices (process, testing, vulnerability reporting, documentation) |
| **SHA-256 (`SHA256SUMS`)** | Every release lets you check the downloaded file is *byte for byte* the published one |
| **SBOM (SPDX)** | Signed inventory of what each release depends on, with versions |
| **GitHub Artifact Attestations** | Cryptographic proof (Sigstore) that the binary came from this repo and this commit — not from a third party |
| **VirusTotal scan** | **1 malicious / 0 suspicious** out of 74 engines on v0.10.0 (latest scanned version) — [see report](https://www.virustotal.com/gui/file/9fb5be632302ae0ac1747107994551b7e4da8e6c51ec8e39423c8070040a883f) · [all 5 installers + how to check it yourself](docs/VERIFY-RELEASE.md) |

None of these controls on its own — not even all of them together — means
"100% secure"; each one demonstrates something specific and verifiable. What
each one proves is detailed in
**[docs/VERIFY-RELEASE.md](docs/VERIFY-RELEASE.md)**, and the runtime
protection model (sandbox, sanitization, network blocking) is in
**[SECURITY.en.md](SECURITY.en.md)**.

### Trusted redirects and VirusTotal

In **Full**, open **More → Trusted redirects**. In **Light**, select **Redirects** at the bottom of the message. Each edition starts with an empty list stored locally. The standalone HTML viewer relies on browser storage.

1. Select **Add intermediary** from a warning or enter an exact domain such as `nam01.safelinks.protection.outlook.com`. The Safe Links option covers all Microsoft regions.
2. Leave the parameter as `url` for Outlook. For a custom intermediary, enter the parameter containing the HTTP or HTTPS address. Save changes. You can disable or remove rules later.
3. The shield and arrow identify an authorized intermediary. Hover to see the declared destination. Opening still uses the original corporate link. The reader interprets up to five HTTPS wrappers offline. Opaque, ambiguous or mismatched destinations still trigger warnings. This does not verify site safety.
4. Full supports copying and pasting JSON rules. Batches use the rules in effect when started. Run a new batch after changes. The CLI does not use personal rules.

Select **SHA-256** beside an attachment to copy the digest or look up its VirusTotal report in your browser. Confirmation shares only the digest, never the file. An absent report does not imply safety. **VirusTotal** in the footer also lists links. Copy an address and open the blank URL form. Check before pasting. Queried indicators may become public. Avoid internal URLs, personal data and access tokens. [VirusTotal guidance](https://docs.virustotal.com/docs/searching)

## Known limitations (by design)

| | |
|---|---|
| Approximate RTF→HTML | If the message only carries pure RTF (no native or encapsulated HTML), the conversion is an approximation. |
| Reconstructed EML | The EML is generated from MAPI properties; it is not byte-equivalent to the original SMTP message. |
| Remote images | Blocked by default (placeholder); loadable with one click after a tracking warning. Embedded ones are displayed. |
| PNG ≤ 20,000 px | For longer emails, the app offers to truncate or suggests PDF instead. |
| Unsupported types | Calendar invites, contacts and tasks are reported as unsupported; encrypted S/MIME cannot be displayed; signatures are flagged but not verified. |

## Usage

Full external-interface reference — command-line invocation, accepted inputs,
every action and keyboard shortcut, and the output schema of each export
format — is in **[docs/USER-GUIDE.md](docs/USER-GUIDE.md)**.

## Development

```bash
npm ci
npm run fixtures      # generates the synthetic .msg test corpus
npm run dev           # start with hot reload
npm test              # unit tests (parser, EML, adversarial corpus)
npm run test:coverage # unit tests with a coverage report
npm run build && npx playwright test   # E2E over the built app
npm run package:linux # after build, package both editions for Linux x86_64
npm run package:mac   # after build, create universal DMG and ZIP files on macOS
```

To test with real email, copy `.msg` files into `tests/fixtures/real/`
(a git-ignored directory): the suite picks them up automatically and
`npx vite-node scripts/report-real.ts` produces a parsing report.

### Architecture

Electron + TypeScript. Parsing (`@kenjiuno/msgreader` behind a custom adapter)
happens in a worker thread of the main process; the renderer receives a
serialized document with already-sanitized HTML and displays the body in a
sandboxed iframe with no script execution. Network blocking, native dialogs and
disk writes live exclusively in main. Full specification (in Spanish) in
[SRS-visor-msg-v0.2.md](SRS-visor-msg-v0.2.md).

## Contributing

Contributions are welcome, in English or Spanish. **Bugs and feature requests**
go to [Issues](https://github.com/oscarhenriquezg/msgeater/issues); **security
vulnerabilities do not** — those follow the private procedure in
[SECURITY.en.md](SECURITY.en.md).

Before opening a pull request, read **[CONTRIBUTING.md](CONTRIBUTING.md)**: it
covers the flow (fork → branch → PR against `main`, which is protected and
requires checks to pass), the lint/typecheck/test requirements, and the policy
that every functional change comes with its tests.

## License

© 2026 Oscar Henríquez. Released under the **GNU General Public License v3.0
(or later)**. Full text in [LICENSE.md](LICENSE.md).

Security policy and vulnerability reporting: [SECURITY.en.md](SECURITY.en.md).

### Third-party software

MsgEater uses the following open-source libraries. All of their licenses are
GPL-3.0 compatible. Each keeps its original license and copyright.

| Dependency | Use | License |
| --- | --- | --- |
| [Electron](https://github.com/electron/electron) | Desktop runtime | MIT |
| [@kenjiuno/msgreader](https://github.com/HiraokaHyperTools/msgreader) | Reading `.msg` files (CFBF/MAPI) | Apache-2.0 |
| [@kenjiuno/decompressrtf](https://github.com/HiraokaHyperTools/decompressRTF) | Decompressing compressed RTF | BSD-2-Clause |
| [rtf-stream-parser](https://github.com/mazira/rtf-stream-parser) | HTML/RTF de-encapsulation | MIT |
| [mailparser](https://github.com/nodemailer/mailparser) | Reading `.eml`/`.emlx` files (MIME) | MIT |
| [DOMPurify](https://github.com/cure53/DOMPurify) | Sanitizing the email's HTML | MPL-2.0 OR Apache-2.0 |
| [jsdom](https://github.com/jsdom/jsdom) | DOM for DOMPurify in the main process | MIT |
| [iconv-lite](https://github.com/ashtuchkin/iconv-lite) | Decoding legacy character sets | MIT |
| [archiver](https://github.com/archiverjs/node-archiver) | Generating ZIP exports | MIT |
| [parse5](https://parse5.js.org/) | HTML parsing for link analysis | MIT |
| [ipaddr.js](https://github.com/whitequark/ipaddr.js) | Address checks for external images | MIT |
| [PostalMime](https://postal-mime.postalsys.com/) | MIME parsing in Light | MIT-0 |
| [Lucide](https://lucide.dev) (`lucide-static`) | UI icons (inlined at build time) | ISC |

> The complete license list for the whole dependency chain — including dev
> dependencies — can be generated with `npx license-checker --production`.
