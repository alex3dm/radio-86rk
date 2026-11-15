import { KEY_MAP, MODIFIER_MAP, type Keyboard } from "../core/keyboard";

export class KeyboardUi {
  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly keyboard: Keyboard,
    private readonly onState: () => void,
  ) {}

  attach(): void {
    this.canvas.tabIndex = 0;
    this.canvas.addEventListener("mousedown", () => this.canvas.focus());
    this.canvas.addEventListener("focus", () => this.onState());
    this.canvas.addEventListener("blur", () => {
      this.keyboard.releaseAll();
      this.onState();
    });
    window.addEventListener("keydown", this.handleKeyDown);
    window.addEventListener("keyup", this.handleKeyUp);
    window.addEventListener("blur", this.releaseAll);
    document.addEventListener("visibilitychange", this.releaseAll);
  }

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (!this.isActive() || !this.isCaptured(event.code)) return;
    event.preventDefault();
    if (event.repeat) return;
    this.keyboard.keyDown(event.code);
    this.onState();
  };

  private readonly handleKeyUp = (event: KeyboardEvent): void => {
    if (!this.isActive() || !this.isCaptured(event.code)) return;
    event.preventDefault();
    this.keyboard.keyUp(event.code);
    this.onState();
  };

  private readonly releaseAll = (): void => {
    this.keyboard.releaseAll();
    this.onState();
  };

  private isActive(): boolean {
    return document.activeElement === this.canvas;
  }

  private isCaptured(code: string): boolean {
    return KEY_MAP[code] !== undefined || MODIFIER_MAP[code] !== undefined;
  }
}
