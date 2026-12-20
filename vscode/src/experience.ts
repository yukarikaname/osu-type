import * as vscode from 'vscode';
import type { AudioEngine } from './audio-engine';
import type { DecorationEffects } from './decoration-effects';
import {
  SelectionFeedbackTracker,
  classifyDocumentChanges,
  isWordSelection,
  type FeedbackSequencer,
} from './feedback';
import type { CaretPoint } from './caret-model';

interface Snapshot {
  start: number;
  end: number;
  position: CaretPoint;
  caretOffset: number;
  time: number;
}

interface CaretDiagnostic {
  from: CaretPoint | null;
  to: CaretPoint;
  newline: boolean;
}

function point(position: vscode.Position): CaretPoint {
  return { line: position.line, character: position.character };
}

export class EditorExperience {
  private readonly snapshots = new Map<string, Snapshot>();
  private readonly selectionTrackers = new Map<string, SelectionFeedbackTracker>();
  private readonly changedDocuments = new Map<string, { version: number; time: number }>();
  private readonly documentTexts = new Map<string, string>();
  private lastFeedback: string | null = null;
  private lastCaret: CaretDiagnostic | null = null;
  private activeEditor: vscode.TextEditor | undefined;
  private readonly gestureTimer: NodeJS.Timeout;

  public constructor(
    private readonly audio: AudioEngine,
    private readonly sequencer: FeedbackSequencer,
    private readonly decorations: DecorationEffects,
    private readonly getSettings: () => { visualEffects: boolean },
  ) {
    this.gestureTimer = setInterval(() => this.flushSelectionGestures(), 16);
  }

  private key(document: vscode.TextDocument): string {
    return document.uri.toString();
  }

  private snapshot(editor: vscode.TextEditor): Snapshot {
    return {
      start: editor.document.offsetAt(editor.selection.start),
      end: editor.document.offsetAt(editor.selection.end),
      position: point(editor.selection.active),
      caretOffset: editor.document.offsetAt(editor.selection.active),
      time: Date.now(),
    };
  }

  public onActiveEditor(editor: vscode.TextEditor | undefined): void {
    if (this.activeEditor && this.activeEditor !== editor)
      this.decorations.refresh(this.activeEditor, false);
    this.activeEditor = editor;
    if (!editor) return;
    this.snapshots.set(this.key(editor.document), this.snapshot(editor));
    this.documentTexts.set(this.key(editor.document), editor.document.getText());
    this.decorations.refresh(editor);
  }

  public onDocumentChange(event: vscode.TextDocumentChangeEvent): void {
    const editor = vscode.window.activeTextEditor;
    if (!editor || editor.document !== event.document || event.contentChanges.length === 0) return;
    const key = this.key(event.document);
    const previousText = this.documentTexts.get(key) ?? '';
    this.documentTexts.set(key, event.document.getText());
    this.changedDocuments.set(key, {
      version: event.document.version,
      time: Date.now(),
    });
    if (
      event.reason === vscode.TextDocumentChangeReason.Undo ||
      event.reason === vscode.TextDocumentChangeReason.Redo
    ) {
      this.refreshLater(editor, null);
      return;
    }
    for (const change of event.contentChanges) {
      const removedText = previousText.slice(
        change.rangeOffset,
        change.rangeOffset + change.rangeLength,
      );
      if (removedText) this.decorations.showDeleted(editor, change.rangeOffset, removedText);
      if (change.text) this.decorations.showInserted(editor, change.rangeOffset, change.text);
    }
    const feedback = classifyDocumentChanges(event.contentChanges);
    if (!feedback) return;
    const request = this.sequencer.keyboard(feedback);
    if (request) void this.audio.play(request);
    this.lastFeedback = feedback.type;
    this.refreshLater(editor, point(event.contentChanges[0].range.start));
  }

  private refreshLater(editor: vscode.TextEditor, from: CaretPoint | null): void {
    const version = editor.document.version;
    setTimeout(() => {
      if (editor.document.isClosed || editor.document.version !== version) return;
      this.decorations.refresh(editor);
      this.lastCaret = {
        from,
        to: point(editor.selection.active),
        newline: Boolean(from && editor.selection.active.line !== from.line),
      };
      this.snapshots.set(this.key(editor.document), this.snapshot(editor));
    }, 0);
  }

  public onSelectionChange(event: vscode.TextEditorSelectionChangeEvent): void {
    const editor = event.textEditor;
    const key = this.key(editor.document);
    const previous = this.snapshots.get(key);
    const current = this.snapshot(editor);
    this.snapshots.set(key, current);
    const changedDocument = this.changedDocuments.get(key);
    if (
      changedDocument &&
      changedDocument.version === editor.document.version &&
      Date.now() - changedDocument.time < 250
    ) {
      this.changedDocuments.delete(key);
      this.decorations.refresh(editor);
      return;
    }
    if (changedDocument) this.changedDocuments.delete(key);
    this.decorations.refresh(editor);
    if (!previous) return;
    let tracker = this.selectionTrackers.get(key);
    if (!tracker) {
      tracker = new SelectionFeedbackTracker();
      this.selectionTrackers.set(key, tracker);
    }
    const kind = this.selectionKind(previous, current, event.kind, editor.document.getText());
    const feedback = tracker.classify(previous, current, editor.document.getText(), kind);
    if (!feedback) return;
    const request = this.sequencer.keyboard(feedback);
    if (request) void this.audio.play(request);
    this.lastFeedback = feedback.type;
    this.lastCaret = { from: previous.position, to: current.position, newline: false };
  }

  private selectionKind(
    previous: Snapshot,
    current: Snapshot,
    eventKind: vscode.TextEditorSelectionChangeKind | undefined,
    documentText: string,
  ): 'keyboard' | 'mouse' | 'doubleClick' {
    if (eventKind !== vscode.TextEditorSelectionChangeKind.Mouse) return 'keyboard';
    const selectedText = documentText;
    const isDoubleClick =
      previous.start === previous.end &&
      current.end > current.start &&
      previous.caretOffset > current.start &&
      previous.caretOffset < current.end &&
      Date.now() - previous.time <= 500 &&
      isWordSelection(selectedText.slice(current.start, current.end));
    return isDoubleClick ? 'doubleClick' : 'mouse';
  }

  private flushSelectionGestures(): void {
    for (const tracker of this.selectionTrackers.values()) {
      const feedback = tracker.tick();
      if (!feedback) continue;
      const request = this.sequencer.keyboard(feedback);
      if (request) void this.audio.play(request);
      this.lastFeedback = feedback.type;
    }
  }

  public settingsChanged(): void {
    if (!this.getSettings().visualEffects) this.decorations.clearAll();
    else this.decorations.refresh(vscode.window.activeTextEditor);
  }

  public getDiagnostics() {
    return { lastFeedback: this.lastFeedback, lastCaret: this.lastCaret };
  }

  public dispose(): void {
    clearInterval(this.gestureTimer);
    this.snapshots.clear();
    this.selectionTrackers.clear();
    this.changedDocuments.clear();
    this.documentTexts.clear();
  }
}
