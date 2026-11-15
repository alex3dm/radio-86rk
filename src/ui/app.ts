import { Font } from "../core/font";
import { Machine } from "../core/machine";
import { parseProgram } from "../core/tape";
import { GAMES } from "../games";
import { isRomImage, readFile as readFileBytes } from "./file-actions";
import { KeyboardUi } from "./keyboard-ui";
import { CanvasRenderer } from "./renderer";
import { WebAudioSpeaker } from "./web-audio";

const CPU_HZ = 1_780_000;
const SCREEN_WIDTH = 468;
const SCREEN_HEIGHT = 300;

async function fetchBytes(url: string): Promise<Uint8Array> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`не удалось загрузить ${url} (${response.status})`);
  return new Uint8Array(await response.arrayBuffer());
}

function baseUrl(): string {
  const base = import.meta.env.BASE_URL;
  return base.endsWith("/") ? base : `${base}/`;
}

export class App {
  private machine?: Machine;
  private renderer?: CanvasRenderer;
  private speaker?: WebAudioSpeaker;
  private canvas!: HTMLCanvasElement;
  private screenWrap!: HTMLElement;
  private statusEl!: HTMLElement;
  private stateEl!: HTMLElement;
  private pauseButton!: HTMLButtonElement;
  private soundButton!: HTMLButtonElement;
  private fileInput!: HTMLInputElement;
  private paused = false;
  private soundOn = true;
  private pendingFile: { name: string; bytes: Uint8Array } | null = null;
  private lastTime = 0;
  private accumulator = 0;

  constructor(private readonly root: HTMLElement) {}

  async start(): Promise<void> {
    this.build();
    this.setStatus("Загрузка ПЗУ и шрифта…");
    try {
      const [rom, fontBytes] = await Promise.all([
        fetchBytes(`${baseUrl()}rom/mon32.bin`),
        fetchBytes(`${baseUrl()}rom/rk_font.bin`),
      ]);
      const speaker = new WebAudioSpeaker();
      this.speaker = speaker;
      const machine = new Machine(rom, { speaker });
      this.machine = machine;
      this.renderer = new CanvasRenderer(this.canvas, new Font(fontBytes));
      new KeyboardUi(this.canvas, machine.keyboard, () => this.updateState()).attach();

      machine.boot();
      this.renderer.draw(machine);
      this.fitCanvas();
      this.updateState();
      this.setStatus("Монитор загружен. Клик по экрану — захват клавиатуры.");
      this.installLoop();
      window.addEventListener("resize", () => this.fitCanvas());
      const unlock = () => speaker.unlock();
      window.addEventListener("pointerdown", unlock, { once: true });
      window.addEventListener("keydown", unlock, { once: true });
      document.addEventListener("visibilitychange", () => {
        this.lastTime = 0;
        if (document.hidden) speaker.suspend();
        else speaker.resume();
        this.updateState();
      });
    } catch (error) {
      this.setStatus(`Ошибка: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  private build(): void {
    this.root.innerHTML = `
      <div class="app-shell">
        <header class="toolbar">
          <div class="brand">Радио-86РК</div>
          <div class="actions">
            <button type="button" data-action="reset">Сброс</button>
            <button type="button" data-action="open">Открыть файл</button>
            <button type="button" data-action="sound" aria-pressed="true">Звук</button>
            <button type="button" data-action="pause">Пауза</button>
          </div>
        </header>
        <section class="games">
          <span class="games-label">Игры:</span>
          ${GAMES.map((game) => `<button type="button" data-game="${game.id}">${game.title}</button>`).join("")}
        </section>
        <main class="screen-wrap">
          <canvas class="screen" width="${SCREEN_WIDTH}" height="${SCREEN_HEIGHT}" tabindex="0"></canvas>
          <p class="focus-hint">Клик по экрану — захват клавиатуры</p>
        </main>
        <footer class="statusbar">
          <span class="status" data-status></span>
          <span class="state" data-state></span>
        </footer>
        <details class="help">
          <summary>Клавиши и помощь</summary>
          <div class="help-body">
            <p>Клавиатура — как на РК: буквы и цифры по позициям ЙЦУКЕН, стрелки, Enter,
            Backspace, Tab, Space. F1–F4 — Ф1–Ф4, F5 — АП2, F6 — <code>*</code>/<code>:</code>,
            F7 — <code>@</code>/<code>Ю</code>, F8 — домой, F9 — очистка, F10 — РУС/ЛАТ.</p>
            <p>Загрузка файлов: кнопка «Открыть файл» или перетаскивание на страницу.
            Лента: в мониторе наберите латинскую <code>I 0000</code> (режим ЛАТ), Enter, затем запустите кассету.</p>
          </div>
        </details>
        <input class="file-input" type="file" accept=".rk,.rkr,.gam,.bin" hidden />
      </div>
    `;

    this.canvas = this.root.querySelector<HTMLCanvasElement>(".screen")!;
    this.screenWrap = this.root.querySelector<HTMLElement>(".screen-wrap")!;
    this.statusEl = this.root.querySelector<HTMLElement>("[data-status]")!;
    this.stateEl = this.root.querySelector<HTMLElement>("[data-state]")!;
    this.pauseButton = this.root.querySelector<HTMLButtonElement>('[data-action="pause"]')!;
    this.soundButton = this.root.querySelector<HTMLButtonElement>('[data-action="sound"]')!;
    this.fileInput = this.root.querySelector<HTMLInputElement>(".file-input")!;

    this.root.querySelector<HTMLButtonElement>('[data-action="reset"]')!.addEventListener("click", () => this.reset());
    this.root.querySelector<HTMLButtonElement>('[data-action="open"]')!.addEventListener("click", () => this.fileInput.click());
    this.pauseButton.addEventListener("click", () => this.togglePause());
    this.soundButton.addEventListener("click", () => this.toggleSound());
    this.fileInput.addEventListener("change", () => {
      const file = this.fileInput.files?.[0];
      if (file) void this.readFile(file);
    });
    for (const button of this.root.querySelectorAll<HTMLButtonElement>("[data-game]")) {
      button.addEventListener("click", () => void this.loadBundledGame(button.dataset.game ?? ""));
    }
    window.addEventListener("dragover", (event) => event.preventDefault());
    window.addEventListener("drop", (event) => {
      event.preventDefault();
      const file = event.dataTransfer?.files?.[0];
      if (file) void this.readFile(file);
    });
  }

  private async readFile(file: File): Promise<void> {
    try {
      const { name, bytes } = await readFileBytes(file);
      this.loadProgram(name, bytes);
    } catch (error) {
      this.setStatus(`Ошибка: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  private async loadBundledGame(id: string): Promise<void> {
    const game = GAMES.find((item) => item.id === id);
    if (!game) return;
    try {
      const bytes = await fetchBytes(`${baseUrl()}games/${game.file}`);
      this.loadProgram(game.file, bytes, game.title);
    } catch (error) {
      this.setStatus(`Ошибка: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  private loadProgram(name: string, bytes: Uint8Array, title?: string): void {
    if (!this.machine || !this.renderer) return;
    try {
      if (isRomImage(name)) throw new Error("это образ ПЗУ, а не программа");
      const program = parseProgram(name, bytes);
      this.machine.boot();
      this.machine.loadProgram(program);
      this.pendingFile = { name, bytes };
      this.paused = false;
      this.pauseButton.textContent = "Пауза";
      this.accumulator = 0;
      this.lastTime = 0;
      this.renderer.draw(this.machine);
      this.canvas.focus();
      this.updateState();
      this.setStatus(title ? `Запущено: ${title} (${name})` : `Запущено: ${name}`);
    } catch (error) {
      this.setStatus(`Ошибка: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  private reset(): void {
    if (!this.machine || !this.renderer) return;
    this.machine.boot();
    this.accumulator = 0;
    this.renderer.draw(this.machine);
    this.updateState();
    this.setStatus("Монитор загружен.");
  }

  private togglePause(): void {
    this.paused = !this.paused;
    this.pauseButton.textContent = this.paused ? "Продолжить" : "Пауза";
    this.lastTime = 0;
    this.updateState();
  }

  private toggleSound(): void {
    this.soundOn = !this.soundOn;
    this.soundButton.setAttribute("aria-pressed", String(this.soundOn));
    this.speaker?.setEnabled(this.soundOn);
    this.setStatus(this.soundOn ? "Звук включён." : "Звук выключен.");
  }

  private installLoop(): void {
    const tick = (now: number) => {
      requestAnimationFrame(tick);
      if (!this.machine || !this.renderer) return;

      if (this.lastTime === 0) this.lastTime = now;
      const elapsed = Math.min(now - this.lastTime, 50);
      this.lastTime = now;

      if (this.paused || document.hidden) return;

      this.accumulator += (elapsed / 1000) * CPU_HZ;
      const budget = Math.min(this.accumulator, this.machine.frameTicks() * 3);
      this.accumulator -= budget;
      if (budget <= 0) return;

      this.machine.runTicks(Math.floor(budget));
      this.renderer.draw(this.machine);
      this.updateState();
    };

    requestAnimationFrame(tick);
  }

  private fitCanvas(): void {
    const available = Math.max(200, this.screenWrap.clientWidth - 24);
    const scale = Math.max(1, Math.min(4, Math.floor(available / SCREEN_WIDTH)));
    this.canvas.style.width = `${SCREEN_WIDTH * scale}px`;
    this.canvas.style.height = `${SCREEN_HEIGHT * scale}px`;
  }

  private updateState(): void {
    if (!this.machine) return;
    const focus = document.activeElement === this.canvas ? "Клавиатура захвачена" : "Клик по экрану — клавиатура";
    const rusLat = this.machine.ppi.rusLat ? "ЛАТ" : "РУС";
    const paused = this.paused ? " · пауза" : "";
    this.stateEl.textContent = `${focus} · ${rusLat}${paused}`;
  }

  private setStatus(text: string): void {
    this.statusEl.textContent = text;
  }
}
