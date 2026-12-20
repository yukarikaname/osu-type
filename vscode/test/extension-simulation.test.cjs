'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const path = require('node:path');

let nativeAudio = null;
try {
  nativeAudio = require('node-web-audio-api');
} catch {
  nativeAudio = null;
}

class Emitter {
  constructor() {
    this.listeners = new Set();
  }
  event = (listener) => {
    this.listeners.add(listener);
    return { dispose: () => this.listeners.delete(listener) };
  };
  fire(value) {
    for (const listener of [...this.listeners]) listener(value);
  }
}

class Position {
  constructor(line, character) {
    this.line = line;
    this.character = character;
  }
}
class Range {
  constructor(start, end) {
    this.start = start;
    this.end = end;
  }
}
class ThemeColor {
  constructor(id) {
    this.id = id;
  }
}

class Selection extends Range {
  constructor(anchor, active) {
    super(anchor, active);
    this.anchor = anchor;
    this.active = active;
    this.isEmpty = anchor.line === active.line && anchor.character === active.character;
  }
}

class Document {
  constructor(text) {
    this.text = text;
    this.version = 1;
    this.isClosed = false;
    this.uri = { toString: () => 'untitled:simulation' };
  }
  getText() {
    return this.text;
  }
  offsetAt(position) {
    const lines = this.text.split('\n');
    let offset = 0;
    for (let line = 0; line < position.line && line < lines.length; line += 1)
      offset += lines[line].length + 1;
    return Math.min(this.text.length, offset + position.character);
  }
  positionAt(offset) {
    const safe = Math.max(0, Math.min(this.text.length, offset));
    const before = this.text.slice(0, safe).split('\n');
    return new Position(before.length - 1, before[before.length - 1].length);
  }
  validatePosition(position) {
    const lines = this.text.split('\n');
    const line = Math.max(0, Math.min(lines.length - 1, Math.round(position.line)));
    const character = Math.max(0, Math.min(lines[line].length, Math.round(position.character)));
    return new Position(line, character);
  }
}

class Editor {
  constructor(document) {
    this.document = document;
    this.selection = new Selection(new Position(0, 0), new Position(0, 0));
    this.decorations = new Map();
    this.options = { fontSize: 16, lineHeight: 16 };
  }
  setDecorations(type, ranges) {
    this.decorations.set(type, ranges);
  }
  validatePosition(position) {
    const lines = this.document.text.split('\n');
    const line = Math.max(0, Math.min(lines.length - 1, Math.round(position.line)));
    const character = Math.max(0, Math.min(lines[line].length, Math.round(position.character)));
    return new Position(line, character);
  }
}

function createVscode(document, editor) {
  const events = {
    activeEditor: new Emitter(),
    selection: new Emitter(),
    visibleRanges: new Emitter(),
    document: new Emitter(),
    save: new Emitter(),
    configuration: new Emitter(),
    task: new Emitter(),
    debugStart: new Emitter(),
    debugEnd: new Emitter(),
    windowState: new Emitter(),
  };
  const configValues = new Map();
  const commands = new Map();
  const window = {
    activeTextEditor: editor,
    state: { focused: true },
    onDidChangeWindowState: events.windowState.event,
    onDidChangeActiveTextEditor: events.activeEditor.event,
    onDidChangeTextEditorSelection: events.selection.event,
    onDidChangeTextEditorVisibleRanges: events.visibleRanges.event,
    createOutputChannel: () => ({ appendLine() {}, dispose() {} }),
    createStatusBarItem: () => ({ show() {}, hide() {}, dispose() {} }),
    createTextEditorDecorationType: (options) => ({ options, dispose() {} }),
    registerWebviewViewProvider: () => ({ dispose() {} }),
  };
  const workspace = {
    getConfiguration: () => ({
      get: (name, fallback) => (configValues.has(name) ? configValues.get(name) : fallback),
      update: async (name, value) => {
        configValues.set(name, value);
        events.configuration.fire({ affectsConfiguration: () => true });
      },
    }),
    onDidChangeTextDocument: events.document.event,
    onDidSaveTextDocument: events.save.event,
    onDidChangeConfiguration: events.configuration.event,
  };
  return {
    window,
    workspace,
    events,
    commands: {
      registerCommand: (name, callback) => {
        commands.set(name, callback);
        return { dispose: () => commands.delete(name) };
      },
      executeCommand: async (name, ...args) => {
        if (name === 'type') {
          const change = args[0];
          const start = editor.selection.active;
          const offset = document.offsetAt(start);
          document.text =
            document.text.slice(0, offset) + change.text + document.text.slice(offset);
          document.version += 1;
          const active = document.positionAt(offset + change.text.length);
          editor.selection = new Selection(active, active);
          events.document.fire({
            document,
            contentChanges: [
              {
                text: change.text,
                rangeLength: 0,
                rangeOffset: offset,
                range: new Range(start, start),
              },
            ],
          });
          events.selection.fire({ textEditor: editor });
          return;
        }
        if (name === 'delete') {
          const endOffset = document.offsetAt(editor.selection.active);
          const startOffset = Math.max(0, endOffset - 1);
          const start = document.positionAt(startOffset);
          const end = document.positionAt(endOffset);
          document.text = document.text.slice(0, startOffset) + document.text.slice(endOffset);
          document.version += 1;
          editor.selection = new Selection(start, start);
          events.document.fire({
            document,
            contentChanges: [
              { text: '', rangeLength: 1, rangeOffset: startOffset, range: new Range(start, end) },
            ],
          });
          events.selection.fire({ textEditor: editor });
          return;
        }
        const command = commands.get(name);
        if (command) return command(...args);
        return undefined;
      },
    },
    tasks: { onDidEndTaskProcess: events.task.event },
    debug: {
      onDidStartDebugSession: events.debugStart.event,
      onDidTerminateDebugSession: events.debugEnd.event,
    },
    StatusBarAlignment: { Right: 2 },
    DecorationRangeBehavior: { ClosedOpen: 0, ClosedClosed: 1 },
    TextDocumentChangeReason: { Undo: 1, Redo: 2 },
    ThemeColor,
    TextEditorSelectionChangeKind: {
      Keyboard: 1,
      Mouse: 2,
      Command: 3,
      Undo: 4,
      Redo: 5,
      Other: 6,
    },
    ConfigurationTarget: { Global: 1 },
    Position,
    Range,
    Selection,
  };
}

test(
  'extension activation wires typing, newline, selection and real audio',
  { skip: process.env.OSU_TYPE_AUDIO_SINK !== 'none' },
  async () => {
    const document = new Document('alpha');
    const editor = new Editor(document);
    const vscode = createVscode(document, editor);
    const originalLoad = Module._load;
    Module._load = function patchedLoad(request, parent, isMain) {
      if (request === 'vscode') return vscode;
      return originalLoad.call(this, request, parent, isMain);
    };
    const extensionPath = path.join(__dirname, '..');
    let api;
    let context;
    let extension;
    try {
      extension = require('../dist/extension');
      context = { extensionPath, extensionUri: {}, subscriptions: [] };
      api = extension.activate(context);
      await vscode.commands.executeCommand('type', { text: 'x' });
      assert.equal(api.getDiagnostics().lastFeedback, 'add');
      assert.ok(api.getDiagnostics().fallingCharacters > 0);
      await new Promise((resolve) => setTimeout(resolve, 20));
      await new Promise((resolve) => setTimeout(resolve, 140));
      assert.equal(api.getDiagnostics().fallingCharacters, 0);
      await vscode.commands.executeCommand('type', { text: '\n  ' });
      await new Promise((resolve) => setTimeout(resolve, 40));
      const newline = api.getDiagnostics().lastCaret;
      assert.equal(newline.newline, true);
      assert.equal(newline.from.line, 0);
      assert.equal(newline.to.line, 1);
      assert.equal(newline.to.character, 2);
      const active = new Position(0, 1);
      editor.selection = new Selection(new Position(0, 0), active);
      vscode.events.selection.fire({ textEditor: editor });
      assert.equal(api.getDiagnostics().lastFeedback, 'selectCharacter');
      const played = await api.playSample('Keyboard/select-char.wav');
      const audio = api.getDiagnostics().audio;
      if (nativeAudio) {
        assert.equal(played, true);
        assert.ok(
          [
            'node-web-audio-api (silent sink)',
            'node-web-audio-api (offline fallback)',
          ].includes(audio.backend),
          `unexpected audio backend: ${audio.backend}`,
        );
        assert.ok(audio.decodedSamples > 0);
      } else {
        assert.equal(played, false);
        assert.equal(audio.backend, 'unavailable');
      }
      await vscode.commands.executeCommand('delete');
      assert.equal(api.getDiagnostics().lastFeedback, 'delete');
      assert.ok(api.getDiagnostics().fallingCharacters > 0);
      await new Promise((resolve) => setTimeout(resolve, 20));
      vscode.window.activeTextEditor = undefined;
      vscode.events.activeEditor.fire(undefined);
      await new Promise((resolve) => setTimeout(resolve, 240));
      assert.equal(api.getDiagnostics().visibleCarets, 0);
      vscode.window.activeTextEditor = editor;
      vscode.events.activeEditor.fire(editor);
      await new Promise((resolve) => setTimeout(resolve, 20));
      assert.equal(api.getDiagnostics().visibleCarets, 1);
      for (const disposable of context.subscriptions)
        if (disposable && disposable.dispose) disposable.dispose();
      console.log(
        'VSCODE_SIMULATED_HOST_PASS ' +
          JSON.stringify({ newline, audio: api.getDiagnostics().audio }),
      );
    } finally {
      if (extension) await extension.deactivate();
      if (context)
        for (const disposable of context.subscriptions)
          if (disposable && disposable.dispose) disposable.dispose();
      Module._load = originalLoad;
    }
  },
);
