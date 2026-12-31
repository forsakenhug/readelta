# ReaDelta

**Know what changed in your REAPER sessions.** Compare two project files visually, without opening your DAW.

[Try the live demo](https://forsakenhug.github.io/readelta/) | [Download the offline demo](https://github.com/forsakenhug/readelta/releases/latest) | [Contributing](CONTRIBUTING.md) | [Roadmap](ROADMAP.md)

![Actual browser screenshot with synthetic session data](docs/preview.png)

ReaDelta is a local-first, read-only project comparison tool. Compare two RPP files, see changes to tracks and arrangement, expand the metadata changes, and export notes. The sample uses invented tracks and placeholder media; no audio is included.

## Why?

Project backups get confusing. A raw text diff is noisy, particularly when effects serialize opaque state. ReaDelta groups changes around musical tracks and the shared timeline.

- Track additions/removals/renames, matched by unique GUID where available.
- Volume, pan, mute, solo, raw receive records, main send and FX chains.
- Item addition/removal, position, length, and other supported fields.
- Before/after timelines, track filters, and project tempo/marker comparison.
- Opaque FX state change detection when the chain is unchanged; no parameter decoding.
- Text notes with optional name redaction; JSON via the CLI.

No account, dependencies or upload in the browser; no writes to original project files.

## Try it

Serve the static files from this repository:

```sh
python -m http.server 8080 --directory docs --bind 127.0.0.1
```

Visit http://127.0.0.1:8080. Alternatively, download and open the self-contained demo.html in a normal browser (no HTTP server needed). Click **Try a sample session** or select two RPP files. The browser only reads local files. Node.js 20+ provides a zero-dependency CLI:

```sh
node cli.mjs fixtures/mix-v1.rpp fixtures/mix-v2.rpp
node cli.mjs fixtures/mix-v1.rpp fixtures/mix-v2.rpp --json
node cli.mjs fixtures/mix-v1.rpp fixtures/mix-v2.rpp --redact --fail-on-change
npm test
```

Exit codes: 0 compared successfully, 1 differences with --fail-on-change, 2 invalid input. JSON contains metadata and paths. Redacted text still reveals edit patterns and numeric values. Review before sharing.

## Limitations

This is an early release. RPP varies by REAPER version; unknown fields are ignored. Ambiguous IDs or names aren't guessed. Track index changes aren't evidence of intentional movement. Items moved between tracks appear as removal/addition. Multiple takes, nested FX containers, routing semantics, automation, master FX, media existence and audio differences aren't fully interpreted. The clips show item positions/durations, not waveforms. No reported differences does **not** mean identical audio or identical project. Files are limited to 50 MiB.

## Feedback

We want minimal, sanitized examples of real comparison problems. Please do not share private sessions, compositions, media paths or proprietary plug-in state. Read [Contributing](CONTRIBUTING.md) and the [roadmap](ROADMAP.md).

Independent tool, not affiliated with Cockos. MIT licensed.
