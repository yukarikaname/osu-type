import { promises as fs } from 'node:fs';
import path from 'node:path';
import type { EditorSettings } from './settings';
import type { PlaybackRequest } from './feedback';

interface AudioOutput {
  appendLine(line: string): void;
}

interface AudioEngineOptions {
  audioRoot: string;
  output?: AudioOutput;
  getSettings: () => EditorSettings;
  sinkId?: { type: 'none' };
}

interface Voice {
  source: AudioBufferSourceNode;
  gain: GainNode;
}

export function clampVolume(value: number): number {
  return Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0.8));
}

export class AudioEngine {
  private context: AudioContext | null = null;
  private contextPromise: Promise<AudioContext> | null = null;
  private master: GainNode | null = null;
  private readonly buffers = new Map<string, Promise<AudioBuffer>>();
  private readonly voices = new Set<Voice>();
  private backendError: Error | null = null;
  private lastErrorReport = 0;
  private readonly sinkId?: { type: 'none' };

  public constructor(private readonly options: AudioEngineOptions) {
    this.sinkId =
      options.sinkId ?? (process.env.OSU_TYPE_AUDIO_SINK === 'none' ? { type: 'none' } : undefined);
  }

  public get backend(): string {
    if (this.backendError) return 'unavailable';
    if (this.context)
      return this.sinkId ? 'node-web-audio-api (silent sink)' : 'node-web-audio-api';
    return 'lazy';
  }

  private async ensureContext(): Promise<AudioContext> {
    if (this.context && this.context.state !== 'closed') return this.context;
    if (this.contextPromise) return this.contextPromise;
    const pending = (async () => {
      try {
        const { AudioContext: NativeAudioContext } = require('node-web-audio-api') as {
          AudioContext: new (options?: AudioContextOptions) => AudioContext;
        };
        const contextOptions = {
          latencyHint: 'interactive',
          ...(this.sinkId ? { sinkId: this.sinkId } : {}),
        } as AudioContextOptions;
        this.context = new NativeAudioContext(contextOptions);
        this.master = this.context.createGain();
        this.master.gain.value = clampVolume(this.options.getSettings().masterVolume);
        this.master.connect(this.context.destination);
        this.backendError = null;
        return this.context;
      } catch (error) {
        this.reportError(error);
        throw error;
      }
    })();
    this.contextPromise = pending;
    try {
      return await pending;
    } finally {
      if (this.contextPromise === pending) this.contextPromise = null;
    }
  }

  public updateVolumes(): void {
    if (!this.context || !this.master) return;
    this.master.gain.setTargetAtTime(
      clampVolume(this.options.getSettings().masterVolume),
      this.context.currentTime,
      0.01,
    );
  }

  public async decode(sample: string): Promise<AudioBuffer> {
    const cached = this.buffers.get(sample);
    if (cached) return cached;
    if (!/^[\w./-]+$/.test(sample) || sample.includes('..'))
      throw new Error(`Invalid sample path: ${sample}`);
    const pending = (async () => {
      const context = await this.ensureContext();
      const bytes = await fs.readFile(path.join(this.options.audioRoot, ...sample.split('/')));
      const arrayBuffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
      return new Promise<AudioBuffer>((resolve, reject) => {
        let settled = false;
        const complete = (buffer: AudioBuffer) => {
          if (!settled) {
            settled = true;
            resolve(buffer);
          }
        };
        const fail = (error: unknown) => {
          if (!settled) {
            settled = true;
            reject(error);
          }
        };
        try {
          const result = context.decodeAudioData(arrayBuffer, complete, fail);
          if (result) result.then(complete, fail);
        } catch (error) {
          fail(error);
        }
      });
    })();
    this.buffers.set(sample, pending);
    try {
      return await pending;
    } catch (error) {
      this.buffers.delete(sample);
      throw error;
    }
  }

  public async play(request: PlaybackRequest): Promise<boolean> {
    const settings = this.options.getSettings();
    if (!settings.enabled || !settings.typingSounds) return false;
    try {
      const context = await this.ensureContext();
      if (context.state === 'suspended') await context.resume();
      const buffer = await this.decode(request.sample);
      const source = context.createBufferSource();
      const gain = context.createGain();
      source.buffer = buffer;
      source.playbackRate.value = request.pitch;
      gain.gain.value = clampVolume(settings.typingVolume);
      source.connect(gain);
      gain.connect(this.master!);
      const voice = { source, gain };
      this.voices.add(voice);
      source.onended = () => {
        this.voices.delete(voice);
        source.disconnect();
        gain.disconnect();
      };
      if (this.voices.size > 32) {
        const oldest = this.voices.values().next().value as Voice | undefined;
        if (oldest && oldest !== voice) {
          this.voices.delete(oldest);
          try {
            oldest.source.stop();
          } catch {
            /* The source already ended. */
          }
        }
      }
      source.start();
      this.backendError = null;
      return true;
    } catch (error) {
      this.reportError(error);
      return false;
    }
  }

  private reportError(error: unknown): void {
    const reason = error instanceof Error ? error : new Error(String(error));
    this.backendError = reason;
    const now = Date.now();
    if (this.options.output && now - this.lastErrorReport > 10000) {
      this.options.output.appendLine(`[audio] ${reason.stack ?? reason.message}`);
      this.lastErrorReport = now;
    }
  }

  public getDiagnostics() {
    return {
      backend: this.backend,
      decodedSamples: this.buffers.size,
      activeVoices: this.voices.size,
      error: this.backendError?.message ?? null,
    };
  }

  public async dispose(): Promise<void> {
    for (const voice of this.voices) {
      try {
        voice.source.stop();
      } catch {
        /* The source already ended. */
      }
    }
    this.voices.clear();
    this.buffers.clear();
    if (this.context && this.context.state !== 'closed') {
      try {
        await this.context.close();
      } catch {
        /* Shutdown is best effort. */
      }
    }
    this.context = null;
    this.master = null;
  }
}
