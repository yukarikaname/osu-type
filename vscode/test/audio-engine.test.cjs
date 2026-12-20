'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { AudioEngine, clampVolume } = require('../dist/audio-engine');

let nativeAudio = null;
try {
  nativeAudio = require('node-web-audio-api');
} catch {
  nativeAudio = null;
}
const nativeSkip = nativeAudio ? false : 'node-web-audio-api native binding unavailable';

test('volume values are clamped', () => {
  assert.equal(clampVolume(-1), 0);
  assert.equal(clampVolume(2), 1);
  assert.equal(clampVolume(0.4), 0.4);
});

test('invalid sample paths are rejected before opening audio', async () => {
  const engine = new AudioEngine({ audioRoot: '/tmp', getSettings: () => ({}) });
  await assert.rejects(() => engine.decode('../outside.wav'), /Invalid sample path/);
  await engine.dispose();
});

test(
  'native engine decodes and starts a source with an optional silent sink',
  {
    skip:
      process.env.OSU_TYPE_AUDIO_SINK !== 'none'
        ? 'set OSU_TYPE_AUDIO_SINK=none'
        : nativeSkip,
  },
  async () => {
    const engine = new AudioEngine({
      audioRoot: require('node:path').join(__dirname, '..', 'media', 'audio', 'Samples'),
      sinkId: { type: 'none' },
      getSettings: () => ({
        enabled: true,
        typingSounds: true,
        visualEffects: true,
        reducedMotion: false,
        masterVolume: 0.8,
        typingVolume: 0.9,
      }),
    });
    assert.equal(
      await engine.play({
        sample: 'Keyboard/select-char.wav',
        category: 'typing',
        type: 'preview',
        pitch: 1,
      }),
      true,
    );
    assert.equal(engine.getDiagnostics().decodedSamples, 1);
    await new Promise((resolve) => setTimeout(resolve, 100));
    await engine.dispose();
  },
);

test('offline fallback decodes and schedules voices without an output device', { skip: nativeSkip }, async () => {
  const previous = process.env.OSU_TYPE_AUDIO_FORCE_OFFLINE;
  process.env.OSU_TYPE_AUDIO_FORCE_OFFLINE = '1';
  const engine = new AudioEngine({
    audioRoot: require('node:path').join(__dirname, '..', 'media', 'audio', 'Samples'),
    sinkId: { type: 'none' },
    getSettings: () => ({ enabled: true, typingSounds: true, visualEffects: true, reducedMotion: false, masterVolume: 0.8, typingVolume: 0.9 }),
  });
  try {
    assert.equal(await engine.play({ sample: 'Keyboard/select-char.wav', category: 'typing', type: 'preview', pitch: 1 }), true);
    assert.equal(engine.getDiagnostics().backend, 'node-web-audio-api (offline fallback)');
    assert.equal(engine.getDiagnostics().decodedSamples, 1);
  } finally {
    if (previous === undefined) delete process.env.OSU_TYPE_AUDIO_FORCE_OFFLINE;
    else process.env.OSU_TYPE_AUDIO_FORCE_OFFLINE = previous;
    await engine.dispose();
  }
});

test('disabled engines do not initialize a native context', async () => {
  const engine = new AudioEngine({ audioRoot: '/tmp', getSettings: () => ({ enabled: false }) });
  assert.equal(
    await engine.play({
      sample: 'Keyboard/select-char.wav',
      category: 'typing',
      type: 'preview',
      pitch: 1,
    }),
    false,
  );
  assert.equal(engine.backend, 'lazy');
});
