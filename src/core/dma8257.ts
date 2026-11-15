export class Dma8257 {
  mode = 0;
  base = 0;
  count = 0;

  private addressLow = 0;
  private addressHighPending = false;
  private countLow = 0;
  private countHighPending = false;

  reset(): void {
    this.mode = 0;
    this.base = 0;
    this.count = 0;
    this.addressLow = 0;
    this.addressHighPending = false;
    this.countLow = 0;
    this.countHighPending = false;
  }

  write(reg: number, value: number): void {
    const byte = value & 0xff;
    switch (reg & 0x0f) {
      case 8:
        this.mode = byte;
        break;
      case 4:
        if (!this.addressHighPending) {
          this.addressLow = byte;
          this.addressHighPending = true;
        } else {
          this.base = ((byte << 8) | this.addressLow) & 0xffff;
          this.addressHighPending = false;
        }
        break;
      case 5:
        if (!this.countHighPending) {
          this.countLow = byte;
          this.countHighPending = true;
        } else {
          const raw = ((byte << 8) | this.countLow) & 0xffff;
          this.count = (raw & 0x3fff) + 1;
          this.countHighPending = false;
        }
        break;
      default:
        break;
    }
  }
}
