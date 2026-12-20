# osu-type

osu!-style typing feedback for Visual Studio Code and IntelliJ IDEA.

osu-type is a faithful port of the typing experience from osu!'s
`OsuTextBox`: the original `Keyboard` samples, the same debounce and pitch
rules, and the same `OsuCaret` movement, selection and focus behaviour. It
does not add explosions, combos, screen shake or gameplay effects.

## Reproduced behaviour

The implementation follows `osu.Game/Graphics/UserInterface/OsuTextBox.cs`
and its nested `OsuCaret`, plus the `FallingDownContainer` character drawables.

### Audio

| Feedback | Sample |
| --- | --- |
| Text added | `Keyboard/key-press-1` … `key-press-4` (random) |
| Uppercase added | `Keyboard/key-caps` |
| Text removed | `Keyboard/key-delete` |
| Text committed | `Keyboard/key-confirm` |
| Caret moved | `Keyboard/key-movement` |
| Character selected | `Keyboard/select-char` |
| Word selected | `Keyboard/select-word` |
| All selected | `Keyboard/select-all` |
| Selection cleared | `Keyboard/deselect` |

Rules taken from `OsuTextBox.PlayFeedbackSample`:

- 15 ms debounce between feedback samples.
- Pitch `0.98 + random * 0.04`.
- Character selection adds `selectedLength / textLength * 0.15` to the pitch.
- Undo/Redo is intentionally silent, matching the original TextBox's lack of
  Undo/Redo feedback branches.

### Caret

Taken from `OsuCaret` and `CaretBeatSyncedContainer`:

- 3 px caret, selection colour `rgb(249, 90, 255)`.
- 60 ms position and width transitions with `Out` easing.
- 200 ms colour and visibility transitions; caret hides with a 200 ms fade.
- Selection extends the caret by `selectionWidth + 1.5 px` at 0.5 alpha.
- Idle pulse from 0.7 to 0.4 with `InOutSine`, minimum beat length 300 ms.

### Characters

Taken from `FallingDownContainer`:

- Inserted characters fade in over 120 ms with `Out` easing.
- Deleted characters fade over 200 ms and fall with `InQuad` easing.
- Deleted glyphs are taken from the actual pre-edit document text.

### Selection gestures

- Ordinary mouse dragging is always `Character`.
- A double click or first Shift+click resolves to `Word` through a short
  gesture-resolution window; word-boundary double clicks are included.
- Shift+click after an existing keyboard selection uses the source's
  length-delta rule immediately.
- Selection state follows osu!'s `selectionStarted` transition.

### Focus

- The caret is visible only while the editor has focus.
- Losing focus fades the caret out over 200 ms; restoring focus fades it back.

## Install

### Visual Studio Code

The extension source is TypeScript. VS Code 1.105 or newer and a platform
supported by `node-web-audio-api 2.3.0` are required.

```sh
npm --prefix vscode install
npm --prefix vscode run compile
node scripts/package-vsix.mjs
code --install-extension dist/osu-type-vscode-1.0.0.vsix
```

### IntelliJ IDEA

The plugin source is Kotlin. IntelliJ IDEA 2024.3 or newer is required. The
pinned build uses a local JDK 25 toolchain and emits Java 21-compatible
classes.

```sh
cd idea
./gradlew buildPlugin
```

Install `idea/build/distributions/osu-type-idea-1.0.0.zip` through
**Settings → Plugins → Install Plugin from Disk**.

The plugin descriptor is named `osu Type` because JetBrains does not permit
`!` in a plugin name; UI text keeps `osu! Type`.

## Settings

VS Code settings live under `osuType`:

| Setting | Default | Description |
| --- | --- | --- |
| `osuType.enabled` | `true` | Enable OsuTextBox feedback. |
| `osuType.typingSounds` | `true` | Play original keyboard samples. |
| `osuType.visualEffects` | `true` | Show caret, selection and character animations. |
| `osuType.reducedMotion` | `false` | Reduce caret movement and pulsing. |
| `osuType.masterVolume` | `0.8` | Master playback volume. |
| `osuType.typingVolume` | `0.9` | Keyboard sample volume. |

IDEA settings live under **Settings → Tools → osu! Type**.

## Development

```sh
npm --prefix vscode run compile
OSU_TYPE_AUDIO_SINK=none npm --prefix vscode test
node scripts/verify-assets.mjs

cd idea
./gradlew test buildPlugin verifyPlugin
```

The VS Code suite includes an extension activation test through a VS Code API
simulator, covering document events, selection gestures, newline retargeting,
character animations and native audio decoding.

## Known limitations

- The VS Code selection API does not expose the original mouse gesture, so
  double click and Shift+click are inferred from selection kind, click
  position and timing.
- Host editors render their own text, so character animations are temporary
  decorations or overlay glyphs; document contents are never modified.

## Resources and license

- Code: MIT, see [LICENSE](LICENSE).
- Audio and textures: unmodified files from
  [ppy/osu-resources](https://github.com/ppy/osu-resources), pinned to
  `ppy.osu.Game.Resources 2026.710.0` (commit `d8d01c29ce0f298159aea3644b947d8b4a1882a2`),
  matching the package referenced by the osu! checkout used for porting.
  These assets are licensed CC BY-NC 4.0 and require non-commercial use.
  See [assets/OSU-LICENCE.md](assets/OSU-LICENCE.md).
- `node-web-audio-api` is used under its own license; packaged builds include
  it unmodified.

Attribution: osu! resources by ppy Pty Ltd,
<https://github.com/ppy/osu-resources>.
