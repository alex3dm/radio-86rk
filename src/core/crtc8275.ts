export class Crtc8275 {
  charsPerRow = 0;
  rows = 0;
  charHeight = 0;
  underline = 0;
  hrtc = 0;
  transparentAttrs = false;
  vrtcRows = 0;
  cursorX = 0;
  cursorY = 0;

  private command = -1;
  private paramIndex = 0;

  reset(): void {
    this.charsPerRow = 0;
    this.rows = 0;
    this.charHeight = 0;
    this.underline = 0;
    this.hrtc = 0;
    this.transparentAttrs = false;
    this.vrtcRows = 0;
    this.cursorX = 0;
    this.cursorY = 0;
    this.command = -1;
    this.paramIndex = 0;
  }

  write(reg: number, value: number): void {
    const byte = value & 0xff;
    if ((reg & 1) === 1) {
      this.command = byte;
      this.paramIndex = 0;
      return;
    }

    switch (this.command) {
      case 0x00:
        switch (this.paramIndex) {
          case 0:
            this.charsPerRow = (byte & 0x7f) + 1;
            break;
          case 1:
            this.rows = (byte & 0x3f) + 1;
            this.vrtcRows = ((byte >> 6) & 0x03) + 1;
            break;
          case 2:
            this.charHeight = (byte & 0x0f) + 1;
            this.underline = (byte >> 4) & 0x0f;
            break;
          case 3:
            this.hrtc = ((byte & 0x0f) + 1) * 2;
            this.transparentAttrs = (byte & 0x40) === 0;
            break;
          default:
            break;
        }
        this.paramIndex += 1;
        if (this.paramIndex >= 4) {
          this.paramIndex = 0;
          this.command = -1;
        }
        break;
      case 0x80:
        if (this.paramIndex === 0) this.cursorX = byte;
        else if (this.paramIndex === 1) this.cursorY = byte;
        this.paramIndex += 1;
        if (this.paramIndex >= 2) {
          this.paramIndex = 0;
          this.command = -1;
        }
        break;
      default:
        break;
    }
  }

  read(reg: number, tick: number, frameTicks: number): number {
    if ((reg & 1) !== 1) return 0;
    if (frameTicks > 0 && tick % frameTicks >= frameTicks * 0.9) return 0x20;
    return 0;
  }
}
