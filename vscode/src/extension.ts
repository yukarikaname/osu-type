import * as vscode from 'vscode';
import path from 'node:path';
import { AudioEngine } from './audio-engine';
import { DecorationEffects } from './decoration-effects';
import { EditorExperience } from './experience';
import { FeedbackSequencer } from './feedback';
import type { EditorSettings } from './settings';

let activeRuntime: { audio: AudioEngine } | null = null;

function readSettings(): EditorSettings {
  const config = vscode.workspace.getConfiguration('osuType');
  const number = (name: string, fallback: number): number => {
    const value = config.get<number>(name, fallback);
    return Number.isFinite(value) ? value : fallback;
  };
  return {
    enabled: config.get('enabled', true),
    typingSounds: config.get('typingSounds', true),
    visualEffects: config.get('visualEffects', true),
    reducedMotion: config.get('reducedMotion', false),
    masterVolume: number('masterVolume', 0.8),
    typingVolume: number('typingVolume', 0.9),
  };
}

export function activate(context: vscode.ExtensionContext) {
  const output = vscode.window.createOutputChannel('osu! Type');
  const getSettings = readSettings;
  const audio = new AudioEngine({
    audioRoot: path.join(context.extensionPath, 'media', 'audio', 'Samples'),
    output,
    getSettings,
  });
  const sequencer = new FeedbackSequencer();
  const decorations = new DecorationEffects(getSettings);
  const status = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
  status.command = 'osuType.toggle';
  status.name = 'osu! Type';
  const experience = new EditorExperience(audio, sequencer, decorations, getSettings);

  function updateStatus(): void {
    const settings = getSettings();
    status.text = settings.enabled ? '$(unmute) osu!' : '$(mute) osu!';
    status.tooltip = settings.enabled ? 'Disable osu! Type feedback' : 'Enable osu! Type feedback';
    status.color = settings.enabled ? '#ff99c7' : undefined;
    status.show();
    audio.updateVolumes();
    experience.settingsChanged();
  }

  async function toggle(): Promise<void> {
    await vscode.workspace
      .getConfiguration('osuType')
      .update('enabled', !getSettings().enabled, vscode.ConfigurationTarget.Global);
    updateStatus();
  }

  const api = {
    playSample(sample: string): Promise<boolean> {
      if (!/^[\w./-]+$/.test(sample) || sample.includes('..'))
        throw new Error('Invalid sample path');
      return audio.play({ sample, pitch: 1, category: 'typing', type: 'preview' });
    },
    getDiagnostics() {
      return {
        ...experience.getDiagnostics(),
        ...decorations.getDiagnostics(),
        audio: audio.getDiagnostics(),
        settings: getSettings(),
      };
    },
  };

  context.subscriptions.push(
    output,
    status,
    experience,
    decorations,
    vscode.commands.registerCommand('osuType.toggle', toggle),
    vscode.commands.registerCommand('osuType.diagnostics', () => api.getDiagnostics()),
    vscode.window.onDidChangeActiveTextEditor((editor) => experience.onActiveEditor(editor)),
    vscode.workspace.onDidChangeTextDocument((event) => experience.onDocumentChange(event)),
    vscode.window.onDidChangeTextEditorSelection((event) => experience.onSelectionChange(event)),
    vscode.window.onDidChangeWindowState(() => decorations.refreshAll()),
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration('osuType')) updateStatus();
    }),
  );
  activeRuntime = { audio };
  experience.onActiveEditor(vscode.window.activeTextEditor);
  updateStatus();
  output.appendLine('osu! Type activated with OsuTextBox keyboard and caret feedback.');
  return api;
}

export async function deactivate(): Promise<void> {
  if (activeRuntime) {
    await activeRuntime.audio.dispose();
    activeRuntime = null;
  }
}
