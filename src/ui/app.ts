import { Font } from "../core/font";
import { Machine } from "../core/machine";
import { parseProgram, rk86Checksum, TapeDeck, type Program } from "../core/tape";
import { recordTape } from "../core/tape-encoder";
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

function keyCodeFor(char: string): string | null {
  if (char === " ") return "Space";
  if (char >= "0" && char <= "9") return `Digit${char}`;
  const upper = char.toUpperCase();
  if (upper === "G") return "KeyG";
  if (upper >= "A" && upper <= "F") return `Key${upper}`;
  return null;
}

function baseUrl(): string {
  const base = import.meta.env.BASE_URL;
  return base.endsWith("/") ? base : `${base}/`;
}

export class App {
  private machine?: Machine;
  private renderer?: CanvasRenderer;
  private speaker?: WebAudioSpeaker;
  private rom?: Uint8Array;
  private readonly tape = new TapeDeck();
  private currentProgram: Program | null = null;
  private tapeRecorded = false;
  private tapeArmed = false;
  private tapeProgram: Program | null = null;
  private tapeWasPlaying = false;
  private canvas!: HTMLCanvasElement;
  private screenWrap!: HTMLElement;
  private statusEl!: HTMLElement;
  private stateEl!: HTMLElement;
  private pauseButton!: HTMLButtonElement;
  private soundButton!: HTMLButtonElement;
  private fileInput!: HTMLInputElement;
  private tapeSelect!: HTMLSelectElement;
  private tapeStatusEl!: HTMLElement;
  private runButton!: HTMLButtonElement;
  private paused = false;
  private soundOn = true;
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
      this.rom = rom;
      const machine = new Machine(rom, { speaker, tape: this.tape });
      this.machine = machine;
      this.renderer = new CanvasRenderer(this.canvas, new Font(fontBytes));
      new KeyboardUi(this.canvas, machine.keyboard, () => this.updateState()).attach();

      machine.boot();
      this.renderer.draw(machine);
      this.fitCanvas();
      this.updateState();
      this.setStatus("Монитор загружен. Клик по экрану — захват клавиатуры.");
      this.installLoop();
      if (import.meta.env.DEV) {
        (window as unknown as Record<string, unknown>).__rk86 = { app: this, machine, tape: this.tape };
      }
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
        <section class="cassette">
          <span class="cassette-label">Кассета:</span>
          <select data-tape-select aria-label="Программа для кассеты">
            <option value="" disabled selected>— выберите —</option>
            ${GAMES.map((game) => `<option value="${game.id}">${game.title}</option>`).join("")}
            <option value="current" disabled>Загруженный файл</option>
          </select>
          <button type="button" data-tape="insert">Вставить</button>
          <button type="button" data-tape="play">Пуск</button>
          <button type="button" data-tape="run" disabled>Запустить</button>
          <button type="button" data-tape="stop">Стоп</button>
          <button type="button" data-tape="rewind">В начало</button>
          <span class="tape-status" data-tape-status></span>
          <p class="cassette-hint">Нажмите «Пуск», затем наберите латинскую <code>I</code> и Enter. После загрузки монитор печатает три числа (start, end, сумма); нажмите «Запустить» или наберите <code>G</code> и start.</p>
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
            Лента: «Пуск», затем латинская <code>I</code> и Enter. После загрузки
            монитор печатает start, end и сумму; нажмите «Запустить» или наберите
            <code>G</code> и start (например, <code>G 1100</code>).</p>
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
    this.tapeSelect = this.root.querySelector<HTMLSelectElement>("[data-tape-select]")!;
    this.tapeStatusEl = this.root.querySelector<HTMLElement>("[data-tape-status]")!;
    this.runButton = this.root.querySelector<HTMLButtonElement>('[data-tape="run"]')!;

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
    this.root.querySelector<HTMLButtonElement>('[data-tape="insert"]')!.addEventListener("click", () => void this.insertTape());
    this.root.querySelector<HTMLButtonElement>('[data-tape="play"]')!.addEventListener("click", () => this.playTape());
    this.runButton.addEventListener("click", () => this.runTapeProgram());
    this.root.querySelector<HTMLButtonElement>('[data-tape="stop"]')!.addEventListener("click", () => this.stopTape());
    this.root.querySelector<HTMLButtonElement>('[data-tape="rewind"]')!.addEventListener("click", () => this.rewindTape());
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
      this.currentProgram = program;
      this.tapeRecorded = false;
      this.tapeArmed = false;
      this.tapeWasPlaying = false;
      this.runButton.disabled = true;
      this.machine.onBeforeStep = null;
      this.tape.stop();
      this.tape.rewind();
      const currentOption = this.tapeSelect.querySelector<HTMLOptionElement>('option[value="current"]');
      if (currentOption) {
        currentOption.disabled = false;
        currentOption.textContent = `Загруженный файл (${name})`;
      }
      this.setTapeStatus("Файл готов для записи на кассету.");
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
    this.tapeArmed = false;
    this.tapeWasPlaying = false;
    this.machine.onBeforeStep = null;
    this.tape.stop();
    this.tape.rewind();
    this.runButton.disabled = true;
    this.machine.boot();
    this.accumulator = 0;
    this.renderer.draw(this.machine);
    this.updateState();
    this.setStatus("Монитор загружен.");
    this.setTapeStatus("Лента в начале.");
  }

  private async insertTape(): Promise<void> {
    if (!this.rom) return;
    const value = this.tapeSelect.value;
    try {
      let program: Program;
      if (value === "current") {
        if (!this.currentProgram) throw new Error("сначала загрузите файл");
        program = this.currentProgram;
      } else {
        const game = GAMES.find((item) => item.id === value);
        if (!game) throw new Error("выберите программу для кассеты");
        program = parseProgram(game.file, await fetchBytes(`${baseUrl()}games/${game.file}`));
      }

      this.setTapeStatus(`Запись на ленту: ${program.name}…`);
      await new Promise((resolve) => setTimeout(resolve, 0));
      const edges = recordTape(this.rom, program);
      this.tape.loadEdges(edges);
      this.tapeRecorded = true;
      this.tapeProgram = program;
      this.tapeArmed = false;
      this.tapeWasPlaying = false;
      this.runButton.disabled = true;
      if (this.machine) this.machine.onBeforeStep = null;
      this.setTapeStatus(`Кассета: ${program.name}. Нажмите «Пуск», затем I и Enter.`);
    } catch (error) {
      this.setTapeStatus(`Ошибка: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  private playTape(): void {
    if (!this.machine) return;
    if (!this.tapeRecorded) {
      this.setTapeStatus("Сначала вставьте кассету.");
      return;
    }
    this.tape.stop();
    this.tape.rewind();
    this.tapeArmed = true;
    this.tapeWasPlaying = false;
    this.runButton.disabled = true;
    this.canvas.focus();
    this.setTapeStatus("Ждём команду I и Enter…");
    const machine = this.machine;
    machine.onBeforeStep = (current) => {
      if (!this.tapeArmed || current.cpu.pc !== 0xfb9c) return;
      this.tapeArmed = false;
      current.onBeforeStep = null;
      this.tape.play(current.ticks);
      this.tapeWasPlaying = true;
      this.setTapeStatus("Лента играет.");
    };
  }

  private stopTape(): void {
    this.tapeArmed = false;
    this.tapeWasPlaying = false;
    if (this.machine) this.machine.onBeforeStep = null;
    this.tape.stop();
    this.runButton.disabled = true;
    this.setTapeStatus("Лента остановлена.");
  }

  private rewindTape(): void {
    this.tapeArmed = false;
    this.tapeWasPlaying = false;
    if (this.machine) this.machine.onBeforeStep = null;
    this.tape.rewind();
    this.runButton.disabled = true;
    this.setTapeStatus("Лента в начале.");
  }

  private runTapeProgram(): void {
    if (!this.machine || !this.tapeProgram) return;
    const address = this.tapeProgram.entry & 0xffff;
    const command = `G ${address.toString(16).toUpperCase().padStart(4, "0")}`;
    this.setTapeStatus(`Запуск: ${command}.`);
    this.typeKeys(command);
  }

  private typeKeys(text: string): void {
    const codes: string[] = [];
    for (const char of text) {
      const code = keyCodeFor(char);
      if (code) codes.push(code);
    }
    this.canvas.focus();
    let index = 0;
    const next = () => {
      if (index >= codes.length) return;
      const code = codes[index++];
      this.machine?.keyboard.keyDown(code);
      setTimeout(() => {
        this.machine?.keyboard.keyUp(code);
        setTimeout(next, 70);
      }, 70);
    };
    next();
  }

  private serviceTapeEnd(): void {
    if (!this.machine || !this.tapeWasPlaying || !this.tape.isFinished(this.machine.ticks)) return;
    this.tape.stop();
    this.tapeWasPlaying = false;
    const failed = this.machine.screen().cells.some((cell) => cell.char === 0x3f);
    if (failed) {
      this.runButton.disabled = true;
      this.setTapeStatus("Лента прочитана, но монитор сообщил об ошибке. Проверьте кассету и повторите.");
      return;
    }
    if (this.tapeProgram) {
      const start = this.tapeProgram.start.toString(16).toUpperCase().padStart(4, "0");
      const end = this.tapeProgram.end.toString(16).toUpperCase().padStart(4, "0");
      const sum = rk86Checksum(this.tapeProgram.data).toString(16).toUpperCase().padStart(4, "0");
      this.runButton.disabled = false;
      this.setTapeStatus(`Загружено: ${start}–${end}, сумма ${sum}. Нажмите «Запустить».`);
    }
  }

  private setTapeStatus(text: string): void {
    this.tapeStatusEl.textContent = text;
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
      this.serviceTapeEnd();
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
    const rusLat = this.machine.ppi.rusLat ? "РУС" : "ЛАТ";
    const paused = this.paused ? " · пауза" : "";
    this.stateEl.textContent = `${focus} · ${rusLat}${paused}`;
  }

  private setStatus(text: string): void {
    this.statusEl.textContent = text;
  }
}
