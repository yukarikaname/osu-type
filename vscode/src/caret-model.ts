export interface CaretPoint {
  line: number;
  character: number;
}

export type Rgb = readonly [number, number, number];

export const WHITE: Rgb = [255, 255, 255];
export const SELECTION: Rgb = [249, 90, 255];

export interface CaretUpdate {
  position: CaretPoint;
  selection: boolean;
  selectionWidth?: number;
  visible?: boolean;
}

export interface CaretFrame {
  position: CaretPoint;
  selection: boolean;
  width: number;
  color: Rgb;
  alpha: number;
  visibility: number;
  moved: boolean;
}

export function clamp(value: number): number {
  return Math.max(0, Math.min(1, value));
}

export function easeOut(value: number): number {
  return value * (2 - value);
}

function mix(from: number, to: number, amount: number): number {
  return from + (to - from) * amount;
}

function mixColor(from: Rgb, to: Rgb, amount: number): Rgb {
  return from.map((value, index) => Math.round(mix(value, to[index], amount))) as unknown as Rgb;
}

function samePoint(from: CaretPoint, to: CaretPoint): boolean {
  return from.line === to.line && from.character === to.character;
}

export class CaretModel {
  private from: CaretPoint = { line: 0, character: 0 };
  private to: CaretPoint = { line: 0, character: 0 };
  private selection = false;
  private selectionWidth = 0;
  private startedAt = 0;
  private colorStartedAt = 0;
  private fromColor: Rgb = WHITE;
  private color: Rgb = WHITE;
  private fromAlpha = 0.7;
  private fromWidth = 3;
  private visible = true;
  private visibilityStartedAt = 0;
  private fromVisibility = 1;
  private visibility = 1;

  public constructor(private readonly now: () => number = () => Date.now()) {}

  public update(update: CaretUpdate): void {
    const now = this.now();
    const selectionWidth = update.selectionWidth ?? 0;
    const visible = update.visible ?? true;
    const current = this.frame(now);
    if (
      !samePoint(this.to, update.position) ||
      this.selection !== update.selection ||
      this.selectionWidth !== selectionWidth
    ) {
      if (this.startedAt === now) current.position = { ...this.to };
      this.from = current.position;
      this.to = { ...update.position };
      this.startedAt = now;
      this.fromColor = current.color;
      this.colorStartedAt = now;
      this.fromAlpha = current.alpha;
      this.fromWidth = current.width;
    }
    this.selection = update.selection;
    this.selectionWidth = selectionWidth;
    if (this.visible !== visible) {
      this.visible = visible;
      this.visibilityStartedAt = now;
      this.fromVisibility = current.visibility;
    }
  }

  public frame(now = this.now(), reducedMotion = false): CaretFrame {
    const movement = reducedMotion ? 1 : easeOut(clamp((now - this.startedAt) / 60));
    const colorProgress = reducedMotion ? 1 : easeOut(clamp((now - this.colorStartedAt) / 200));
    const pulseTime = Math.max(0, now % 300) / 300;
    const pulse = reducedMotion ? 0.55 : 0.7 - 0.3 * (0.5 - Math.cos(Math.PI * pulseTime) * 0.5);
    const targetAlpha = this.selection ? 0.5 : pulse;
    const visibilityProgress = reducedMotion ? 1 : clamp((now - this.visibilityStartedAt) / 200);
    this.visibility = mix(this.fromVisibility, this.visible ? 1 : 0, visibilityProgress);
    this.color = mixColor(this.fromColor, this.selection ? SELECTION : WHITE, colorProgress);
    return {
      position: {
        line: mix(this.from.line, this.to.line, movement),
        character: mix(this.from.character, this.to.character, movement),
      },
      selection: this.selection,
      width: mix(this.fromWidth, this.selection ? this.selectionWidth + 1.5 : 3, movement),
      color: this.color,
      alpha: mix(this.fromAlpha, targetAlpha, colorProgress),
      visibility: this.visibility,
      moved: movement >= 1,
    };
  }
}
