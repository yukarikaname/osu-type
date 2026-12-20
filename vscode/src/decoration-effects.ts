import * as vscode from 'vscode';
import { CaretModel, type Rgb } from './caret-model';
import { FallingDownAnimation, FallingKind } from './falling-down';
import type { EditorSettings } from './settings';

interface ActiveFalling {
  animation: FallingDownAnimation;
  text: string;
  offset: number;
  type?: vscode.TextEditorDecorationType;
}

export function rgba(color: Rgb, alpha: number): string {
  return `rgba(${color.join(',')},${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
}

export class DecorationEffects {
  private readonly models = new Map<vscode.TextEditor, CaretModel>();
  private readonly types = new Map<vscode.TextEditor, vscode.TextEditorDecorationType>();
  private readonly falling = new Map<vscode.TextEditor, ActiveFalling[]>();
  private timer: NodeJS.Timeout | undefined;
  private disposed = false;

  public constructor(private readonly getSettings: () => EditorSettings) {}

  private modelFor(editor: vscode.TextEditor): CaretModel {
    let model = this.models.get(editor);
    if (!model) {
      model = new CaretModel();
      this.models.set(editor, model);
    }
    return model;
  }

  public refresh(editor: vscode.TextEditor | undefined, visible?: boolean): void {
    if (!editor || this.disposed) return;
    const selection = editor.selection;
    const hasSelection = !selection.isEmpty;
    const position = hasSelection ? selection.start : selection.active;
    const selectionWidth = hasSelection
      ? editor.document.offsetAt(selection.end) - editor.document.offsetAt(selection.start)
      : 0;
    const caretVisible =
      visible ??
      (editor === vscode.window.activeTextEditor &&
        (vscode.window.state?.focused !== false || hasSelection));
    this.modelFor(editor).update({
      position: { line: position.line, character: position.character },
      selection: hasSelection,
      selectionWidth,
      visible: caretVisible,
    });
    this.start();
  }

  public refreshAll(): void {
    for (const editor of this.models.keys()) this.refresh(editor);
  }

  public showInserted(editor: vscode.TextEditor, offset: number, text: string): void {
    this.addFalling(editor, offset, text, FallingKind.Insert);
  }

  public showDeleted(editor: vscode.TextEditor, offset: number, text: string): void {
    this.addFalling(editor, offset, text, FallingKind.Delete);
  }

  private addFalling(
    editor: vscode.TextEditor,
    offset: number,
    text: string,
    kind: FallingKind,
  ): void {
    if (
      this.disposed ||
      !this.getSettings().enabled ||
      !this.getSettings().visualEffects ||
      this.getSettings().reducedMotion
    )
      return;
    const startedAt = Date.now();
    let characterOffset = offset;
    const entries = this.falling.get(editor) ?? [];
    for (const character of text) {
      if (!/[\p{Cc}\p{Zs}]/u.test(character)) {
        entries.push({
          animation: new FallingDownAnimation(kind, startedAt),
          text: character,
          offset: characterOffset,
        });
      }
      characterOffset += character.length;
    }
    while (entries.length > 64) entries.shift()?.type?.dispose();
    if (entries.length > 0) {
      this.falling.set(editor, entries);
      this.start();
    }
  }

  private start(): void {
    if (this.timer || this.disposed) return;
    this.render();
    this.timer = setInterval(() => this.render(), 16);
  }

  private render(): void {
    if (this.disposed) return;
    for (const [editor, model] of this.models) this.renderCaret(editor, model);
    for (const [editor, entries] of this.falling) this.renderFalling(editor, entries);
  }

  private renderCaret(editor: vscode.TextEditor, model: CaretModel): void {
    if (editor.document.isClosed) {
      this.clearEditor(editor);
      this.models.delete(editor);
      return;
    }
    const frame = model.frame(Date.now(), this.getSettings().reducedMotion);
    const previous = this.types.get(editor);
    if (previous) editor.setDecorations(previous, []);
    if (
      this.getSettings().enabled &&
      this.getSettings().visualEffects &&
      frame.visibility > 0.001
    ) {
      const position = editor.document.validatePosition(
        new vscode.Position(
          Math.max(0, Math.round(frame.position.line)),
          Math.max(0, Math.round(frame.position.character)),
        ),
      );
      const type = vscode.window.createTextEditorDecorationType({
        before: {
          contentText: ' ',
          width: frame.selection ? `calc(${Math.max(0, frame.width - 1.5)}ch + 1.5px)` : '3px',
          height: '90%',
          margin: frame.selection ? '0' : '0 0 0 -1.5px',
          backgroundColor: rgba(frame.color, frame.alpha * frame.visibility),
          textDecoration:
            'none; display: inline-block; border-radius: 1px; position: relative; top: 5%;',
        },
      });
      editor.setDecorations(type, [new vscode.Range(position, position)]);
      this.types.set(editor, type);
      if (previous) previous.dispose();
    } else if (previous) {
      previous.dispose();
      this.types.delete(editor);
    }
  }

  private renderFalling(editor: vscode.TextEditor, entries: ActiveFalling[]): void {
    if (editor.document.isClosed) {
      this.clearEditor(editor);
      this.falling.delete(editor);
      return;
    }
    const now = Date.now();
    const lineHeight = this.lineHeight(editor);
    const remaining: ActiveFalling[] = [];
    for (const entry of entries) {
      const frame = entry.animation.frame(now, lineHeight);
      if (
        frame.done ||
        !this.getSettings().enabled ||
        !this.getSettings().visualEffects ||
        this.getSettings().reducedMotion
      ) {
        entry.type?.dispose();
        continue;
      }
      const previous = entry.type;
      if (previous) editor.setDecorations(previous, []);
      const position = editor.document.positionAt(entry.offset);
      const attachment: vscode.ThemableDecorationAttachmentRenderOptions = {
        contentText: entry.text,
        color: new vscode.ThemeColor('editor.foreground'),
        width: '1ch',
        margin: '0 0 0 -1ch',
        textDecoration: `none; display: inline-block; position: relative; top: ${frame.offsetY.toFixed(2)}px; opacity: ${frame.opacity.toFixed(3)};`,
      };
      const options: vscode.DecorationRenderOptions = { before: attachment };
      let range: vscode.Range;
      if (entry.animation.kind === FallingKind.Insert) {
        options.color = 'transparent';
        range = new vscode.Range(
          position,
          editor.document.positionAt(entry.offset + entry.text.length),
        );
      } else {
        range = new vscode.Range(position, position);
      }
      const type = vscode.window.createTextEditorDecorationType(options);
      editor.setDecorations(type, [range]);
      entry.type = type;
      if (previous) previous.dispose();
      remaining.push(entry);
    }
    if (remaining.length > 0) this.falling.set(editor, remaining);
    else this.falling.delete(editor);
  }

  private lineHeight(editor: vscode.TextEditor): number {
    const options = editor.options as vscode.TextEditorOptions & {
      lineHeight?: number;
      fontSize?: number;
    };
    return options.lineHeight ?? options.fontSize ?? 16;
  }

  private clearEditor(editor: vscode.TextEditor): void {
    const type = this.types.get(editor);
    if (type) {
      editor.setDecorations(type, []);
      type.dispose();
    }
    this.types.delete(editor);
    for (const entry of this.falling.get(editor) ?? []) entry.type?.dispose();
    this.falling.delete(editor);
  }

  public clearAll(): void {
    for (const editor of new Set([...this.models.keys(), ...this.falling.keys()]))
      this.clearEditor(editor);
    this.models.clear();
    this.falling.clear();
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
  }

  public getDiagnostics() {
    let fallingCharacters = 0;
    let visibleCarets = 0;
    for (const entries of this.falling.values()) fallingCharacters += entries.length;
    for (const model of this.models.values()) {
      if (
        model.frame().visibility > 0.001 &&
        this.getSettings().enabled &&
        this.getSettings().visualEffects
      ) {
        visibleCarets += 1;
      }
    }
    return { caretAnimations: this.models.size, fallingCharacters, visibleCarets };
  }

  public dispose(): void {
    this.disposed = true;
    this.clearAll();
  }
}
