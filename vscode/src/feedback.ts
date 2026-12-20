import { FeedbackType, Keyboard } from './samples';

export interface DocumentChangeLike {
  text: string;
  rangeLength: number;
}

export interface SelectionSnapshot {
  start: number;
  end: number;
  position?: { line: number; character: number };
}

export interface Feedback {
  type: FeedbackType;
  sample?: string;
  added?: string;
  removed?: number;
  newline?: boolean;
  selectedRatio?: number;
  position?: number;
}

export interface PlaybackRequest {
  sample: string;
  pitch: number;
  category: 'typing';
  type: string;
}

export function hasUppercase(text: string): boolean {
  return Array.from(text).some(
    (character) => character.toUpperCase() === character && character.toLowerCase() !== character,
  );
}

export function classifyDocumentChanges(
  changes: readonly DocumentChangeLike[],
  random: () => number = Math.random,
): Feedback | null {
  const added = changes.map((change) => change.text).join('');
  const removed = changes.reduce((total, change) => total + change.rangeLength, 0);
  if (removed > 0 && added.length === 0) return { type: FeedbackType.Delete, removed };
  if (/\r\n|\r|\n/.test(added))
    return { type: FeedbackType.Confirm, added, removed, newline: true };
  if (added.length > 0) {
    const index = Math.min(3, Math.floor(random() * 4));
    const caps = hasUppercase(added);
    return {
      type: caps ? FeedbackType.Caps : FeedbackType.Add,
      added,
      removed,
      sample: caps ? Keyboard.CAPS : `${Keyboard.ADD}-${index + 1}.mp3`,
    };
  }
  return null;
}

export function isWordSelection(text: string): boolean {
  return text.length > 1 && /^[\p{L}\p{N}_]+$/u.test(text);
}

interface PendingMouseSelection {
  start: number;
  end: number;
  time: number;
  ratio: number;
}

export class SelectionFeedbackTracker {
  private selectionStarted = false;
  private mouseDragging = false;
  private pendingMouse: PendingMouseSelection | undefined;

  public classify(
    previous: SelectionSnapshot | undefined,
    current: SelectionSnapshot,
    documentText: string,
    eventKind: 'keyboard' | 'mouse' | 'doubleClick' = 'keyboard',
    now = Date.now(),
  ): Feedback | null {
    const currentLength = Math.max(0, current.end - current.start);
    const previousLength = previous ? Math.max(0, previous.end - previous.start) : 0;
    if (currentLength === 0) {
      this.pendingMouse = undefined;
      this.mouseDragging = false;
      if (previousLength > 0 && this.selectionStarted) {
        this.selectionStarted = false;
        return { type: FeedbackType.Deselect, position: current.start };
      }
      this.selectionStarted = false;
      if (previous && previous.start !== current.start)
        return { type: FeedbackType.Move, position: current.start };
      return null;
    }
    const ratio = currentLength / Math.max(1, documentText.length);
    if (current.start === 0 && current.end === documentText.length && documentText.length > 0) {
      this.pendingMouse = undefined;
      this.selectionStarted = true;
      this.mouseDragging = eventKind === 'mouse';
      return { type: FeedbackType.SelectAll, selectedRatio: 1, position: current.end };
    }
    if (eventKind === 'doubleClick') {
      this.pendingMouse = undefined;
      this.selectionStarted = true;
      this.mouseDragging = true;
      return { type: FeedbackType.SelectWord, selectedRatio: ratio, position: current.end };
    }
    if (eventKind === 'mouse') {
      if (this.pendingMouse) {
        if (this.pendingMouse.start === current.start && this.pendingMouse.end === current.end) {
          if (now - this.pendingMouse.time < 40) return null;
          return this.tick(now);
        }
        this.pendingMouse = undefined;
        this.selectionStarted = true;
        this.mouseDragging = true;
        return { type: FeedbackType.SelectCharacter, selectedRatio: ratio, position: current.end };
      }
      if (
        !this.mouseDragging &&
        previousLength > 0 &&
        Math.abs(currentLength - previousLength) > 1
      ) {
        this.selectionStarted = true;
        this.mouseDragging = true;
        return { type: FeedbackType.SelectWord, selectedRatio: ratio, position: current.end };
      }
      if (!this.selectionStarted && previousLength === 0 && currentLength > 1) {
        this.pendingMouse = { start: current.start, end: current.end, time: now, ratio };
        this.mouseDragging = true;
        return null;
      }
      this.selectionStarted = true;
      this.mouseDragging = true;
      return { type: FeedbackType.SelectCharacter, selectedRatio: ratio, position: current.end };
    }

    this.pendingMouse = undefined;
    this.mouseDragging = false;
    let type = FeedbackType.SelectCharacter;
    if (Math.abs(currentLength - previousLength) > 1) {
      type = this.selectionStarted ? FeedbackType.SelectCharacter : FeedbackType.SelectWord;
    }
    this.selectionStarted = true;
    return { type, selectedRatio: ratio, position: current.end };
  }

  public tick(now = Date.now()): Feedback | null {
    if (!this.pendingMouse || now - this.pendingMouse.time < 40) return null;
    const pending = this.pendingMouse;
    this.pendingMouse = undefined;
    this.selectionStarted = true;
    this.mouseDragging = true;
    return {
      type: FeedbackType.SelectWord,
      selectedRatio: pending.ratio,
      position: pending.end,
    };
  }
}

export function feedbackSample(
  feedback: Feedback,
  random: () => number = Math.random,
): string | null {
  switch (feedback.type) {
    case FeedbackType.Add:
      return feedback.sample ?? `${Keyboard.ADD}-${Math.min(3, Math.floor(random() * 4)) + 1}.mp3`;
    case FeedbackType.Caps:
      return Keyboard.CAPS;
    case FeedbackType.Delete:
      return Keyboard.DELETE;
    case FeedbackType.Confirm:
      return Keyboard.CONFIRM;
    case FeedbackType.Invalid:
      return Keyboard.INVALID;
    case FeedbackType.Move:
      return Keyboard.MOVE;
    case FeedbackType.SelectCharacter:
      return Keyboard.SELECT_CHARACTER;
    case FeedbackType.SelectWord:
      return Keyboard.SELECT_WORD;
    case FeedbackType.SelectAll:
      return Keyboard.SELECT_ALL;
    case FeedbackType.Deselect:
      return Keyboard.DESELECT;
    default:
      return null;
  }
}

export class FeedbackSequencer {
  private lastPlayback = -Infinity;

  public constructor(
    private readonly now: () => number = () => Date.now(),
    private readonly random: () => number = Math.random,
  ) {}

  public keyboard(feedback: Feedback | null): PlaybackRequest | null {
    const now = this.now();
    if (!feedback || now - this.lastPlayback < 15) return null;
    const sample = feedbackSample(feedback, this.random);
    if (!sample) return null;
    this.lastPlayback = now;
    let pitch = 0.98 + this.random() * 0.04;
    if (feedback.type === FeedbackType.SelectCharacter)
      pitch += (feedback.selectedRatio ?? 0) * 0.15;
    return { sample, pitch, category: 'typing', type: feedback.type };
  }
}
