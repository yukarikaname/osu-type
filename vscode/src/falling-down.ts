export enum FallingKind {
  Insert = 'insert',
  Delete = 'delete',
}

export interface FallingFrame {
  opacity: number;
  offsetY: number;
  done: boolean;
}

export class FallingDownAnimation {
  public constructor(
    public readonly kind: FallingKind,
    public readonly startedAt: number,
  ) {}

  public frame(now: number, height: number): FallingFrame {
    const inserting = this.kind === FallingKind.Insert;
    const duration = inserting ? 120 : 200;
    const progress = Math.max(0, Math.min(1, (now - this.startedAt) / duration));
    return {
      opacity: inserting ? progress * (2 - progress) : 1 - progress,
      offsetY: inserting ? 0 : height * progress * progress,
      done: progress >= 1,
    };
  }
}
