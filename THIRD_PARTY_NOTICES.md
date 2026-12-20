# Third-party notices

## osu! resources

The files under `assets/Samples` and `assets/Textures` are unmodified files from
[ppy/osu-resources](https://github.com/ppy/osu-resources), commit
`d8d01c29ce0f298159aea3644b947d8b4a1882a2`.

They were selected to match `ppy.osu.Game.Resources 2026.710.0`, the exact
package referenced by the adjacent `osu` checkout. The NuGet package SHA-256
is `12f731431f4aabff72e68c7b7e6c1549bfc95180dfdc3de3ff7b8e812e0aa5bd`.

These assets are not covered by this project's MIT license. See
`assets/OSU-LICENCE.md`. The osu! resources are primarily licensed under
CC BY-NC 4.0 and must be used non-commercially. Attribution: ppy Pty Ltd,
osu!resources, https://github.com/ppy/osu-resources.

The IntelliJ distribution additionally contains PCM WAV decodes of the original
MP3 keyboard samples. This changes only the container used for JavaSound
playback; the original MP3 files and their checksums remain in `assets`.

## node-web-audio-api

The VS Code extension uses `node-web-audio-api` under its own license. Its
package and license are included unmodified in packaged builds.
