#!/bin/sh
set -eu
ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
command -v ffmpeg >/dev/null 2>&1 || { echo 'ffmpeg is required to regenerate JavaSound PCM assets.' >&2; exit 1; }
find "$ROOT/assets/Samples" -type f -name '*.mp3' | while IFS= read -r source; do
  relative=${source#"$ROOT/assets/Samples/"}
  target="$ROOT/idea/src/main/resources/audio/Samples/${relative%.mp3}.wav"
  mkdir -p "$(dirname -- "$target")"
  ffmpeg -v error -y -i "$source" -map_metadata -1 -ar 44100 -ac 2 -c:a pcm_s16le "$target"
done
echo 'Generated PCM playback copies for JavaSound.'
