# Эмулятор «Радио-86РК» — план реализации v1

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Браузерный эмулятор «Радио-86РК» с честным i8080, настоящим ПЗУ-монитором, экраном 78×30, клавиатурой, звуком и загрузкой программ через монитор с ленты.

**Architecture:** Своё ядро на TypeScript: `Cpu8080` + `Machine` (шина и планировщик), устройства `Memory`, `Ppi8255`, `Crtc8275`, `Dma8257`, `Keyboard`, `TapeDeck`, `Sound`. UI — ванильный DOM и Canvas 2D; ассеты (ПЗУ, шрифт, игры) лежат в `public/` и грузятся локально. Тесты — Vitest, включая внешние 8080-exerciser через минимальный CP/M-ханесс.

**Tech Stack:** TypeScript (strict), Vite, Vitest, Canvas 2D, WebAudio, npm. Без UI-фреймворков.

**Spec:** `docs/superpowers/specs/2026-11-15-radio86rk-emulator-design.md`

## Global Constraints

- Node 26 / npm 11; `bun` в системе нет, использовать только npm.
- TypeScript strict; никаких UI-фреймворков; сборка Vite, тесты Vitest (`npm test`), сборка `npm run build`.
- Код и идентификаторы — на английском; тексты интерфейса и ошибок — на русском.
- CPU: 1 780 000 Гц, i8080 (КР580ВМ80А), такты 4–18, флаги S/Z/A/P/C.
- ОЗУ 32 КБ (0x0000–0x7FFF), ПЗУ 2 КБ (`mon32.bin`, адрес 0xF800, зеркала в 0xE000–0xFFFF), оверлей ПЗУ на 0x0000–0x07FF на время первой команды после сброса.
- Экран: 78×30 знакомест, знакоместо 6×10, глиф 6×8; видеобаза и длина — из регистров ПДП; кадр — поток байтов, не карта 1:1.
- Видео: у монитора база 0x76D0, длина 2340 (счётчик 0x4923: младшие 14 бит + 1).
- Клавиатура: матрица 8×8, активный низкий уровень; модификаторы Shift=0x20, Ctrl=0x40, РУС/ЛАТ=0x80 на порту C, тоже активный низкий.
- Порта C: PC0 — выход на ленту, PC3 — выход РУС/ЛАТ, PC4 — вход с ленты, PC5–PC7 — модификаторы.
- Лента: волна снимается с собственной процедуры сохранения монитора; блок: 256×0x00, 0xE6, start hi/lo, end hi/lo, данные, 0x00 0x00, 0xE6, checksum hi/lo. Checksum — алгоритм `entry_chksum`: младший байт += байт; при переносе старший += байт + 1; последний байт добавляется только в младший.
- Команда загрузки с ленты в мониторе — латинская **`I`** (код 0x49), в режиме ЛАТ; кириллическая «И» даёт другой код. Смещение можно не вводить: `I` и Enter; при желании `I 0000`.
- Форматы файлов: `.rk`/`.rkr`/`.gam` — необязательный 0xE6, start hi/lo, end hi/lo, данные (big-endian; лишние хвостовые байты игнорируются); `.bin` — сырой образ с 0x0000. Пользовательские `mon*.bin` отклоняются.
- Ассеты в `public/rom` и `public/games`, загружаются локально; сетевых запросов в рантайме нет.
- Источники ассетов и лицензии — в `ASSETS.md`; игра может быть заменена только с записью в `ASSETS.md`.
- UI: тёмная страница, белый текст на чёрном, целочисленный масштаб, без корпуса/сканлайнов; звук включается после первого жеста; при скрытой вкладке эмуляция пауза.
- Не делать: отладчик, дизассемблер, сохранения, каталог, 16 КБ, WAV, перемотку/поиск по ленте, мобильную клавиатуру.
- Коммиты после каждой задачи, сообщения в стиле Conventional Commits.

## Review Focus

Пять классов входов/условий, которые спецификация подразумевает, но которые легко сломать незаметно. Тесты на каждый — в задаче, владеющей кодом.

1. **Поток видео с атрибутами:** FA-байты сдвигают поток, ранний конец строки, 0xF8 конец кадра, счётчик ПДП меньше/больше кадра — экран не должен «съезжать» и не должен падать (Task 6).
2. **Файлы программ:** отсутствующий/присутствующий 0xE6, обрезанные данные, `start > end`, загрузка за 0x7FFF, хвостовые байты — понятная ошибка вместо порчи памяти (Task 9).
3. **Клавиатура:** залипшие Shift/Ctrl/РУС-ЛАТ, потеря фокуса, автоповтор браузера — матрица должна отпускать всё и не залипать (Task 5, проверка в Task 8).
4. **Лента:** остановка посреди загрузки, неверная сумма, отсутствие синхронизации — монитор не зависает навсегда и не портит память (Task 11).
5. **Браузер:** звук до первого жеста, скрытая вкладка, возврат фокуса — нет ошибок и «убежавшего» звука (Task 10, проверка в Task 12).

---

### Task 1: Каркас проекта, git и ассеты

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `.gitignore`, `src/main.ts`, `src/style.css`, `ASSETS.md`, `tests/assets.test.ts`
- Create (бинарные): `public/rom/mon32.bin`, `public/rom/rk_font.bin`, `public/games/KLAD.RK`, `public/games/PITON.GAM`, `public/games/PACMAN.GAM`, `public/games/TETRIS.RK`, `public/games/XONIX.GAM`

**Interfaces:**
- Consumes: ничего.
- Produces: рабочая команда `npm test`; файлы ассетов с известными размерами и SHA-256.

- [ ] **Step 1: Инициализировать репозиторий и каркас**

```bash
git init
```

`.gitignore`:
```
node_modules/
dist/
.DS_Store
```

`package.json`:
```json
{
  "name": "radio-86rk",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc && vite build",
    "preview": "vite preview",
    "test": "vitest run",
    "test:watch": "vitest"
  }
}
```

`tsconfig.json`: `target: "ES2022"`, `module: "ESNext"`, `moduleResolution: "Bundler"`, `strict: true`, `noEmit: true`, `lib: ["ES2022", "DOM"]`, `types: ["vite/client", "node"]`, `include: ["src", "tests", "vite.config.ts"]`.

`vite.config.ts`:
```ts
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: { environment: "node", include: ["tests/**/*.test.ts"] },
});
```

`index.html` — пустая страница с `<div id="app"></div>` и `<script type="module" src="/src/main.ts"></script>`. `src/main.ts` пока: `console.log("radio-86rk");`. `src/style.css` — пустой файл.

- [ ] **Step 2: Установить зависимости**

Run: `npm install -D vite typescript vitest @types/node`
Expected: `node_modules` создан, `package-lock.json` появился.

- [ ] **Step 3: Написать падающий тест ассетов**

`tests/assets.test.ts`:
```ts
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";

const ASSETS: Record<string, { bytes: number; sha256: string }> = {
  "rom/mon32.bin": { bytes: 2048, sha256: "b52bc01ce40fc03e4c6e2369b74e30ef9e9cebc6db73c03988d76587af3eb946" },
  "rom/rk_font.bin": { bytes: 2048, sha256: "ce94d5a13e5d1fe4cb3f0047ce16e7bbb851e5eabcb9ca32caeae5aeb63ab2fd" },
  "games/KLAD.RK": { bytes: 13144, sha256: "7cbaecf722c73ce50922f175988b056f706518bfce4cba8a9f5b2a52dc934314" },
  "games/PITON.GAM": { bytes: 520, sha256: "049e4cfa3a3e8f5e8cdaa7ff61a7db811c1c85921d74cdc256e10620bc30356c" },
  "games/PACMAN.GAM": { bytes: 4543, sha256: "b54211e1c7d16d564ee16bdff3037bca050ad6ea308467a6486b40d436e81934" },
  "games/TETRIS.RK": { bytes: 4362, sha256: "f20b086648d16030b6058ad85450b8a1edf57e09f1ca10d095e5dc900acad88c" },
  "games/XONIX.GAM": { bytes: 1918, sha256: "b08d965f383376e7aedaaedf4c62c655302528860c8b136834d159f5068754a7" },
};

describe("vendor assets", () => {
  for (const [rel, expected] of Object.entries(ASSETS)) {
    it(`has ${rel}`, () => {
      const bytes = readFileSync(new URL(`../public/${rel}`, import.meta.url));
      expect(bytes.length).toBe(expected.bytes);
      expect(createHash("sha256").update(bytes).digest("hex")).toBe(expected.sha256);
    });
  }

  it("has the monitor entry vector at the start of the ROM", () => {
    const rom = readFileSync(new URL("../public/rom/mon32.bin", import.meta.url));
    expect(rom.subarray(0, 3).toString("hex")).toBe("c336f8");
  });
});
```

- [ ] **Step 4: Убедиться, что тест падает**

Run: `npm test`
Expected: FAIL с `ENOENT` на `public/rom/mon32.bin`.

- [ ] **Step 5: Скачать ассеты**

```bash
mkdir -p public/rom public/games
base=https://raw.githubusercontent.com/begoon/rk86-js/master/static/files
curl -fsSL -o public/rom/mon32.bin "$base/mon32.bin"
curl -fsSL -o public/rom/rk_font.bin "$base/rk_font.bin"
for f in KLAD.RK PITON.GAM PACMAN.GAM TETRIS.RK XONIX.GAM; do
  curl -fsSL -o "public/games/$f" "$base/$f"
done
shasum -a 256 public/rom/* public/games/*
```

Expected: суммы совпадают с таблицей в тесте. В `ASSETS.md` записать источник (rk86-js / rk86.ru), назначение и то, что права принадлежат правообладателям, а ассеты можно заменить.

- [ ] **Step 6: Прогнать тесты**

Run: `npm test`
Expected: 8 PASS.

- [ ] **Step 7: Коммит**

```bash
git add .
git commit -m "chore: scaffold project and vendor RK-86 assets"
```

---

### Task 2: Процессор — регистры, флаги, 8-битная арифметика, DAA

**Files:**
- Create: `src/core/cpu8080.ts`
- Create: `tests/helpers/cpu.ts`
- Test: `tests/cpu_arith.test.ts`

**Interfaces:**
- Consumes: ничего.
- Produces:
```ts
export interface CpuBus { read(addr: number): number; write(addr: number, value: number): void; }
export const FLAG_S = 0x80, FLAG_Z = 0x40, FLAG_A = 0x10, FLAG_P = 0x04, FLAG_C = 0x01;
export class Cpu8080 {
  constructor(bus: CpuBus);
  a: number; b: number; c: number; d: number; e: number; h: number; l: number;
  sp: number; pc: number; flags: number; iff: boolean; halted: boolean;
  reset(): void;
  step(): number; // возвращает число тактов
}
```

- [ ] **Step 1: Написать тестовый хелпер**

`tests/helpers/cpu.ts`:
```ts
import { Cpu8080, type CpuBus } from "../../src/core/cpu8080";

export class FlatBus implements CpuBus {
  mem = new Uint8Array(0x10000);
  read(addr: number) { return this.mem[addr & 0xffff]; }
  write(addr: number, value: number) { this.mem[addr & 0xffff] = value & 0xff; }
}

export function run(code: number[], steps: number, data: Record<number, number> = {}) {
  const bus = new FlatBus();
  code.forEach((byte, i) => (bus.mem[i] = byte));
  for (const [addr, value] of Object.entries(data)) bus.mem[Number(addr)] = value;
  const cpu = new Cpu8080(bus);
  for (let i = 0; i < steps; i++) cpu.step();
  return { cpu, bus };
}
```

- [ ] **Step 2: Написать падающие тесты арифметики и флагов**

`tests/cpu_arith.test.ts` — минимум:
- `MVI A,0x0F` / `ADI 0x01` → A=0x10, AC=1, C=0, Z=0, P=0 (0x10 — один бит, чётность нечётная).
- `MVI A,0xFF` / `ADI 0x01` → A=0x00, C=1, Z=1, AC=1.
- `MVI A,0x00` / `SUI 0x01` → A=0xFF, C=1, S=1, AC=1.
- `MVI A,0x80` / `ADD A` (A=0x80+0x80) → A=0x00, C=1, Z=1, AC=0, P=1.
- `MVI A,0x3C` / `CPI 0x3C` → Z=1, C=0.
- `MVI A,0x55` / `ANI 0x0F` → A=0x05, C=0, AC=1 (8080: ANA устанавливает AC).
- `INR A` при A=0x0F → 0x10, AC=1; `DCR A` при A=0x10 → 0x0F, AC=1; C не меняется.
- Флаги S/Z/P для 0x80, 0x00, 0x7F.
- DAA (после ADI, чтобы флаги были осмысленными):
  - `MVI A,0x15; ADI 0x27; DAA` → A=0x42, C=0.
  - `MVI A,0x99; ADI 0x01; DAA` → A=0x00, C=1, Z=1.
  - `MVI A,0x99; ADI 0x99; DAA` → A=0x98, C=1.
  - `MVI A,0x19; ADI 0x28; DAA` → A=0x47, C=0.
  - AC после DAA не проверять: на 8080 его поведение неоднозначно.

- [ ] **Step 3: Убедиться, что тесты падают**

Run: `npm test -- tests/cpu_arith.test.ts`
Expected: FAIL — `Cpu8080` не существует/инструкции не реализованы.

- [ ] **Step 4: Реализовать CPU-каркас, MOV/MVI/LXI, 8-битные операции и DAA**

В `src/core/cpu8080.ts`:
- Флаги — байт, бит 0x02 всегда 1.
- `MVI r,d` (7 тактов), `MVI M,d` (10), `MOV r,r` (5), `MOV r,M`/`MOV M,r` (7), `LXI rp,data` (10).
- `ADD/ADC/SUB/SBB/ANA/XRA/ORA/CMP r` (4) и `ADI/ACI/SUI/SBI/ANI/XRI/ORI/CPI d` (7).
- `INR/DCR r` (5) и `INR/DCR M` (10) — адрес HL.
- `DAA` (4) — алгоритм по флагам: коррекция младшей тетрады (+6 при AC или >9), затем старшей (+0x60 при C или >9), C выставляется, если коррекция старшей тетрады была; S/Z/P — по результату.
- `RLC/RRC/RAL/RAR` (4), `CMA/STC/CMC` (4).
- Для нереализованных кодов — `throw new Error(\`opcode 0x${opcode.toString(16)} not implemented\`)`.

- [ ] **Step 5: Прогнать тесты**

Run: `npm test -- tests/cpu_arith.test.ts`
Expected: PASS.

- [ ] **Step 6: Коммит**

```bash
git add src/core/cpu8080.ts tests/helpers/cpu.ts tests/cpu_arith.test.ts
git commit -m "feat(cpu): add registers, flags, 8-bit alu and daa"
```

---

### Task 3: Процессор — память, переходы, стек, 16 бит, I/O, такты

**Files:**
- Modify: `src/core/cpu8080.ts`
- Test: `tests/cpu_control.test.ts`, `tests/cpu_timing.test.ts`

**Interfaces:**
- Consumes: `Cpu8080`, `CpuBus` из Task 2.
- Produces: все 256 кодов; `step()` возвращает точные такты; `reset()`; `EI/DI` меняют `iff`; `HLT` ставит `halted`.

- [ ] **Step 1: Написать падающие тесты**

`tests/cpu_control.test.ts`:
- `LXI SP,0x8000; LXI H,0x1234; PUSH H; POP B` → B=0x12, C=0x34, SP=0x8000, байты в памяти на 0x7FFE/0x7FFF.
- `JMP 0x0010` → PC=0x0010; `JZ` не берётся при Z=0 и берётся при Z=1 (проверить такты отдельно).
- `CALL 0x0100` кладёт адрес возврата, `RET` возвращает.
- `XCHG`, `XTHL`, `SPHL`, `DAD B`, `INX/DCX`.
- `LDA/STA/LHLD/SHLD/LDAX/STAX` с данными в памяти.
- `IN 0x12` / `OUT 0x34` вызывают `bus.read/write` (FlatBus считает обращения).
- `EI` → iff=true; `DI` → false; `reset()` → все регистры 0, pc=0, iff=false, halted=false.
- Полный свип: для каждого кода 0x00…0xFF новый CPU, все байты памяти 0, один `step()` не бросает, возвращает 4…18. Для `HLT` (0x76) — 7 тактов и `halted=true`.

`tests/cpu_timing.test.ts` — таблица:
`NOP=4`, `MVI A,d=7`, `MVI M,d=10`, `MOV A,B=5`, `MOV A,M=7`, `MOV M,A=7`, `LXI H,d16=10`, `LDA=13`, `STA=13`, `ADD B=4`, `ADD M=7`, `ADI d=7`, `JMP=10`, `JZ taken=10`, `JZ not taken=10`, `CALL=17`, `CZ taken=17`, `CZ not taken=11`, `RET=10`, `RZ taken=11`, `RZ not taken=5`, `PUSH B=11`, `POP B=10`, `IN=10`, `OUT=10`, `EI=4`, `DI=4`, `HLT=7`, `DAD B=10`, `XTHL=18`, `XCHG=4`.

- [ ] **Step 2: Убедиться, что тесты падают**

Run: `npm test -- tests/cpu_control.test.ts tests/cpu_timing.test.ts`
Expected: FAIL на нереализованных кодах/тактах.

- [ ] **Step 3: Реализовать остальные инструкции**

- Переходы: `JMP`, `Jcc` (7 условий), `CALL`, `Ccc`, `RET`, `Rcc`, `PCHL`, `RST n`.
- Стек: `PUSH/POP` для BC/DE/HL/PSW (PSW: flags с битом 0x02).
- 16-битные: `LXI`, `INX/DCX`, `DAD`, `LHLD/SHLD`, `XCHG`, `XTHL`, `SPHL`.
- Загрузка/запись: `LDA/STA`, `LDAX/STAX`.
- `IN/OUT` через `bus.read/write`.
- `EI/DI`, `HLT`; при `halted` повторный `step()` — 4 такта без изменений.
- Нелегальные коды 0xCB/D9/DD/ED/FD: 0xCB — `JMP` (16-битный адрес), остальные — `NOP` (4 такта), чтобы свип и реальные программы не падали.
- Точные такты по таблице; условные переходы/вызовы/возвраты — по взятому/невзятому пути.

- [ ] **Step 4: Прогнать тесты**

Run: `npm test -- tests/cpu_control.test.ts tests/cpu_timing.test.ts`
Expected: PASS.

- [ ] **Step 5: Коммит**

```bash
git add src/core/cpu8080.ts tests/cpu_control.test.ts tests/cpu_timing.test.ts
git commit -m "feat(cpu): implement control flow, stack, 16-bit ops and timings"
```

---

### Task 4: Проверка CPU внешними exerciser'ами

**Files:**
- Create: `tests/fixtures/8080PRE.COM`, `tests/fixtures/TST8080.COM`, `tests/fixtures/LICENSES.md`
- Create: `tests/helpers/cpm.ts`
- Test: `tests/cpu_exerciser.test.ts`

**Interfaces:**
- Consumes: `Cpu8080`, `FlatBus`.
- Produces: `runCpm(program: Uint8Array, maxSteps?: number): { output: string; reason: "exit" | "halt" | "limit" }`.

- [ ] **Step 1: Скачать тестовые программы**

```bash
mkdir -p tests/fixtures
base=https://raw.githubusercontent.com/superzazu/8080/master/cpu_tests
curl -fsSL -o tests/fixtures/8080PRE.COM "$base/8080PRE.COM"
curl -fsSL -o tests/fixtures/TST8080.COM "$base/TST8080.COM"
shasum -a 256 tests/fixtures/*.COM
```

Ожидаемые суммы: `8080PRE.COM` — `18eb3c79cba42c0718f160be6a1853cb64cdce7aa47d65780189a57bdd98c4e0`, `TST8080.COM` — `9561c6fb6c99efe3de00eb77e4044fd102151058b39ac2d7bce10483838a08e7`. В `LICENSES.md` указать источник (MIT-репозиторий superzazu/8080) и авторов тестов.

- [ ] **Step 2: Написать CP/M-ханесс**

`tests/helpers/cpm.ts`: загружает `.COM` в память с 0x0100, ставит PC=0x0100, SP=0xFF00. Если `pc === 0x0005` — обработать BDOS и вернуться:
- C=9: печатать символы по адресу DE до `$`.
- C=2: печатать символ E.
- C=0: завершить с `reason: "exit"`.
- C=1: вернуть 0x1A (EOF), если тестовая программа запросит ввод.
- иначе: `throw new Error(\`BDOS function ${c}\`)`.
Возврат: снять адрес со стека (SP+2) и поставить PC.
Если `pc === 0` — `exit`; если CPU halted — `halt`; если шагов больше лимита (по умолчанию 20 000 000) — `limit`.

- [ ] **Step 3: Написать падающий тест**

`tests/cpu_exerciser.test.ts`:
```ts
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { runCpm } from "./helpers/cpm";

const fixture = (name: string) => new Uint8Array(readFileSync(new URL(`./fixtures/${name}`, import.meta.url)));

describe("8080 exercisers", () => {
  it("passes 8080PRE", () => {
    const r = runCpm(fixture("8080PRE.COM"));
    expect(r.reason).toBe("exit");
    expect(r.output).toContain("8080 Preliminary tests complete");
  }, 60_000);

  it("passes TST8080", () => {
    const r = runCpm(fixture("TST8080.COM"));
    expect(r.reason).toBe("exit");
    expect(r.output).toContain("CPU IS OPERATIONAL");
  }, 60_000);
});
```

Run: `npm test -- tests/cpu_exerciser.test.ts`
Expected: FAIL — программа не доходит до конца или вывод не совпадает.

- [ ] **Step 4: Починить CPU по результатам**

Типичные места: DAA, AC у INR/DCR, паритет, PSW, порядок байтов в стеке, такты. Каждую правку подтверждать повторным прогоном.

- [ ] **Step 5: Прогнать тесты**

Run: `npm test -- tests/cpu_exerciser.test.ts`
Expected: оба PASS.

- [ ] **Step 6: Коммит**

```bash
git add tests/fixtures tests/helpers/cpm.ts tests/cpu_exerciser.test.ts src/core/cpu8080.ts
git commit -m "test(cpu): verify 8080 core with external exercisers"
```

---

### Task 5: Клавиатурная матрица и ППА КР580ВВ55

**Files:**
- Create: `src/core/keyboard.ts`, `src/core/ppi8255.ts`
- Test: `tests/keyboard.test.ts`, `tests/ppi.test.ts`

**Interfaces:**
- Consumes: ничего.
- Produces:
```ts
export class Keyboard {
  rows: Uint8Array; // 8, 0xFF = все отпущены
  modifiers: number; // 0xFF, биты Shift=0x20, Ctrl=0x40, РУС/ЛАТ=0x80
  reset(): void;
  keyDown(code: string): void;
  keyUp(code: string): void;
  releaseAll(): void;
  readColumns(selectedRows: number): number; // selectedRows = значение порта A
}
export interface TapeLine { levelAt(tick: number): 0 | 1; writeBit(bit: number): void; }
export const NULL_TAPE: TapeLine; // levelAt → 0, writeBit — no-op
export class Ppi8255 {
  constructor(keyboard: Keyboard, tape: TapeLine);
  portA: number; portC: number; control: number;
  get rusLat(): boolean;
  read(reg: number, tick: number): number;
  write(reg: number, value: number): void;
  reset(): void;
}
```

- [ ] **Step 1: Написать падающие тесты клавиатуры**

`tests/keyboard.test.ts`:
- после `reset()` `rows` = восемь 0xFF, `modifiers` = 0xFF.
- `keyDown("KeyA")` → строка 4, бит 0x02 снят; `readColumns(0xEF)` (выбрана строка 4) → 0xFD; `readColumns(0xFF)` → 0xFF.
- `keyDown("KeyB")` → строка 4, бит 0x04; `keyUp("KeyB")` возвращает 0xFF.
- ShiftLeft/ShiftRight снимают 0x20; ControlLeft — 0x40; F10 — 0x80.
- `releaseAll()` возвращает всё в 0xFF.
- `keyDown` для неизвестного кода ничего не делает.
- повторный `keyDown` той же клавиши и один `keyUp` не оставляют её зажатой (автоповтор браузера безопасен).

- [ ] **Step 2: Написать падающие тесты ППА**

`tests/ppi.test.ts` (TapeLine-заглушка: `levelAt: () => tick % 2 as 0|1`, `writeBit: vi.fn()`):
- запись port A 0xEF, KeyA нажата → чтение port B = 0xFD.
- port C по умолчанию: `0xE0 | 0x10` (модификаторы подняты, лента = 1) = 0xF0; Shift → 0xD0.
- запись control 0x8A сохраняется; `write(3, 0x07)` ставит PC3, `rusLat === true`; `write(3, 0x06)` снимает.
- запись port C 0x01 вызывает `tape.writeBit(1)`, 0x00 — `writeBit(0)`.
- port A читается обратно как защёлка.

- [ ] **Step 3: Убедиться, что тесты падают**

Run: `npm test -- tests/keyboard.test.ts tests/ppi.test.ts`
Expected: FAIL — модулей нет.

- [ ] **Step 4: Реализовать клавиатуру и ППА**

`src/core/keyboard.ts` — таблица `KEY_MAP` (PC `event.code` → [строка, бит]):
- строка 0: `F8`=0x01, `F9`=0x02, `F5`=0x04, `F1`=0x08, `F2`=0x10, `F3`=0x20, `F4`=0x40;
- строка 1: `Tab`=0x01, `Backquote`=0x02, `Enter`=0x04, `Backspace`=0x08, `ArrowLeft`=0x10, `ArrowUp`=0x20, `ArrowRight`=0x40, `ArrowDown`=0x80;
- строка 2: `Digit0`…`Digit7` = 0x01…0x80;
- строка 3: `Digit8`=0x01, `Digit9`=0x02, `F6`=0x04, `Semicolon`=0x08, `Comma`=0x10, `Minus`=0x20, `Period`=0x40, `Slash`=0x80;
- строка 4: `F7`=0x01, `KeyA`=0x02, `KeyB`=0x04, `KeyC`=0x08, `KeyD`=0x10, `KeyE`=0x20, `KeyF`=0x40, `KeyG`=0x80;
- строка 5: `KeyH`=0x01, `KeyI`=0x02, `KeyJ`=0x04, `KeyK`=0x08, `KeyL`=0x10, `KeyM`=0x20, `KeyN`=0x40, `KeyO`=0x80;
- строка 6: `KeyP`=0x01, `KeyQ`=0x02, `KeyR`=0x04, `KeyS`=0x08, `KeyT`=0x10, `KeyU`=0x20, `KeyV`=0x40, `KeyW`=0x80;
- строка 7: `KeyX`=0x01, `KeyY`=0x02, `KeyZ`=0x04, `BracketLeft`=0x08, `Backslash`=0x10, `BracketRight`=0x20, `Quote`=0x40, `Space`=0x80.

`readColumns(portA)`: `selected = ~portA & 0xFF`; вернуть `0xFF & rows[0] | ...` только для выбранных строк (побитовое И, активный низкий). Если ни одна строка не выбрана — 0xFF.

`src/core/ppi8255.ts`:
- `read(0, tick)` → `portA`; `read(1, tick)` → `keyboard.readColumns(portA)`; `read(2, tick)` → `(keyboard.modifiers & 0xE0) | (tape.levelAt(tick) ? 0x10 : 0) | (portC & 0x0F)`; `read(3, tick)` → `control`.
- `write(0)` → portA; `write(2)` → portC = value & 0x0F, `tape.writeBit(value & 1)`; `write(3)` → control; если бит 7 = 0 (bit set/reset), то бит `(value >> 1) & 7` ставится/снимается в portC по `value & 1`.
- `rusLat` = `(portC & 0x08) !== 0`.

- [ ] **Step 5: Прогнать тесты**

Run: `npm test -- tests/keyboard.test.ts tests/ppi.test.ts`
Expected: PASS.

- [ ] **Step 6: Коммит**

```bash
git add src/core/keyboard.ts src/core/ppi8255.ts tests/keyboard.test.ts tests/ppi.test.ts
git commit -m "feat: add keyboard matrix and 8255 ppi"
```

---

### Task 6: ВГ75, ВТ57 и декодер экрана

**Files:**
- Create: `src/core/crtc8275.ts`, `src/core/dma8257.ts`, `src/core/screen.ts`
- Test: `tests/crtc.test.ts`, `tests/dma.test.ts`, `tests/screen.test.ts`

**Interfaces:**
- Consumes: ничего (только `read(addr)` у памяти в декодере).
- Produces:
```ts
export class Crtc8275 {
  charsPerRow: number; rows: number; charHeight: number; underline: number;
  hrtc: number; transparentAttrs: boolean; vrtcRows: number;
  cursorX: number; cursorY: number;
  reset(): void;
  write(reg: number, value: number): void; // reg 0 = параметр, 1 = команда
  read(reg: number, tick: number, frameTicks: number): number;
}
export class Dma8257 {
  mode: number; base: number; count: number; // count — уже число байтов
  reset(): void;
  write(reg: number, value: number): void;
}
export interface ScreenCell { char: number; attrs: number; blink: boolean; }
export interface ScreenFrame { width: number; height: number; cells: ScreenCell[]; cursorX: number; cursorY: number; }
export function decodeScreen(memory: { read(addr: number): number }, crtc: Crtc8275, dma: Dma8257): ScreenFrame;
```

- [ ] **Step 1: Написать падающие тесты ВГ75 и ВТ57**

`tests/crtc.test.ts`:
- последовательность монитора `write(1,0x00); write(0,0x4D); write(0,0x1D); write(0,0x99); write(0,0x93)` → `charsPerRow=78`, `rows=30`, `charHeight=10`, `underline=9`, `hrtc=8`, `vrtcRows=1`, `transparentAttrs=true`.
- курсор: `write(1,0x80); write(0,0x05); write(0,0x02)` → cursorX=5, cursorY=2.
- статус: при `frameTicks=1000`, tick=0 → 0x00; tick=950 → 0x20; бит 0x10 всегда 0.

`tests/dma.test.ts`:
- `write(8,0x80); write(4,0xD0); write(4,0x76); write(5,0x23); write(5,0x49)` → base=0x76D0, count=2340.
- `write(8,0xA4)` не меняет base/count.
- прямой сценарий без 0x80: `write(4,0xD0); write(4,0x76); write(5,0x23); write(5,0x49)` тоже даёт 2340 (два байта в little-endian).

- [ ] **Step 2: Написать падающие тесты декодера**

`tests/screen.test.ts` — синтетическая память 0x10000, `Crtc8275` с 4×2 знакоместами (charsPerRow=4, rows=2) и `Dma8257` с base=0x1000, count=8:
- 8 символов 'A' (0x41) → 8 клеток 'A', attrs=0.
- FA: поток `0x41, 0x90, 0x42, 0x43` → клетка 0 = 'A'; клетка 1 = 'B' (0x42) с attrs=0x90; клетка 2 = 'C'; оставшиеся пустые.
- 0xC0–0xEF: клетка пустая, attrs не меняются.
- ранний конец строки: `0x41,0xF1` в первой строке, `0x5A` по смещению 4 (номинальная граница) → во второй строке клетка 0 = 'Z'.
- FA-сдвиг: первая строка `0x90,0x42,0x43,0x44,0x45` (5 байтов) → вторая строка начинается с байта 5, а не 4.
- 0xF8 — конец кадра: последующие клетки пустые.
- `count` меньше полного экрана → остаток пустой; больше — чтение не выходит за 0xFFFF и не падает.
- атрибуты: FA 0x90 → `attrs=0x90` у последующих клеток, `blink` = `(attrs & 0x02) !== 0`.

- [ ] **Step 3: Убедиться, что тесты падают**

Run: `npm test -- tests/crtc.test.ts tests/dma.test.ts tests/screen.test.ts`
Expected: FAIL — модулей нет.

- [ ] **Step 4: Реализовать устройства и декодер**

`Crtc8275`: команда 0x00 — четыре параметра (SCN1: `chars=(v&0x7F)+1`; SCN2: `rows=(v&0x3F)+1`, `vrtcRows=((v>>6)&3)+1`; SCN3: `charHeight=(v&0x0F)+1`, `underline=(v>>4)&0x0F`; SCN4: `hrtc=((v&0x0F)+1)*2`, `transparentAttrs=(v&0x40)===0`). Команда 0x80 — два параметра X/Y. 0x60 — световое перо (не поддерживаем). Остальные команды игнорировать. Статус: 0x20 в последних 10% кадра, 0x10 = 0.

`Dma8257`: режим 0x80 включает ожидание адреса/счётчика; запись reg 4 — два байта little-endian; reg 5 — два байта little-endian, `count = (raw & 0x3FFF) + 1`; режим 0xA4 завершает. Поддержать и прямые записи reg 4/5 без 0x80 (тот же latch).

`decodeScreen`: алгоритм из спеки §5.4. Внутренний указатель `pos` в потоке; для каждой строки — до 78 клеток; FA (0x80–0xBF) занимает клетку и в прозрачном режиме берёт ещё один байт в FIFO (в видимом режиме клетка пустая, лишний байт не читается); 0xC0–0xEF — пустая клетка; 0xF0–0xF7 — конец строки; 0xF8–0xFF — конец кадра; после строки, если `pos < rowIndex*width + width`, `pos = (rowIndex+1)*width`; иначе оставить фактическую позицию. Не выходить за пределы 0xFFFF.

- [ ] **Step 5: Прогнать тесты**

Run: `npm test -- tests/crtc.test.ts tests/dma.test.ts tests/screen.test.ts`
Expected: PASS.

- [ ] **Step 6: Коммит**

```bash
git add src/core/crtc8275.ts src/core/dma8257.ts src/core/screen.ts tests/crtc.test.ts tests/dma.test.ts tests/screen.test.ts
git commit -m "feat: add 8275 crtc, 8257 dma and screen decoder"
```

---

### Task 7: Память, шина Machine и загрузка монитора

**Files:**
- Create: `src/core/memory.ts`, `src/core/machine.ts`, `src/core/sound.ts`
- Test: `tests/memory.test.ts`, `tests/machine.test.ts`, `tests/boot.test.ts`

**Interfaces:**
- Consumes: `Cpu8080`, `Keyboard`, `Ppi8255`, `Crtc8275`, `Dma8257`, `TapeLine`.
- Produces:
```ts
export class Memory {
  constructor(rom: Uint8Array); // 2048 байт
  overlay: boolean;
  read(addr: number): number;
  write(addr: number, value: number): void;
  readRom(addr: number): number;
  load(addr: number, bytes: Uint8Array): void;
  reset(): void;
}
export interface SpeakerSink { setLevel(level: 0 | 1, tick: number): void; }
export class Machine implements CpuBus {
  constructor(rom: Uint8Array, opts?: { tape?: TapeLine; speaker?: SpeakerSink });
  memory: Memory; cpu: Cpu8080; keyboard: Keyboard; ppi: Ppi8255;
  crtc: Crtc8275; dma: Dma8257; tape: TapeLine; speaker: SpeakerSink;
  ticks: number;
  read(addr: number): number;
  write(addr: number, value: number): void;
  reset(): void;
  step(): number;
  runTicks(ticks: number): void;
  frameTicks(): number;
  boot(): void; // reset + 3 кадра
}
```

- [ ] **Step 1: Написать падающие тесты памяти**

`tests/memory.test.ts`:
- запись/чтение ОЗУ; запись в 0x8000+ не проходит через `Memory.write` (шина решает);
- `readRom(0xF800)` = первый байт ПЗУ (0xC3), `readRom(0xE000)` — тоже 0xC3 (зеркало), `readRom(0xFFFF)` = последний байт;
- после `reset()` `overlay=true`, `read(0x0000)` = 0xC3 (из ПЗУ), `read(0x0700)` = ПЗУ; после `overlay=false` `read(0x0000)` = 0x00 (ОЗУ);
- `load(0x100, [1,2,3])` пишет ОЗУ, даже если это адрес ПЗУ? Нет: `load` для программ, адреса < 0x8000; тест на 0x100.

- [ ] **Step 2: Написать падающие тесты шины и сброса**

`tests/machine.test.ts`:
- `read(0x8000)` идёт в ППА (после нажатия KeyA и записи port A 0xEF — 0xFD);
- `write(0xC001, 0x00)` не бросает; `read(0xC001)` возвращает статус;
- `write(0xE004, 0xD0); write(0xE004,0x76); write(0xE005,0x23); write(0xE005,0x49)` → `dma.base=0x76D0`, `dma.count=2340` (при предварительной `write(0xE008,0x80)`);
- `read(0xE000)` = 0xC3 (ПЗУ), `write(0xE004, ...)` не пишет в ОЗУ;
- сброс: RAM обнулена, ticks=0, PC=0, overlay=true.
- Оверлей: ПЗУ с `[0x0000]=0xC3, [0x0001]=0x36, [0x0002]=0xF8`, `[0x0036]=0x76`; после `reset(); step()` PC=0xF836, overlay=false; второй `step()` выполняет HLT (7 тактов, halted).

- [ ] **Step 3: Написать падающий тест загрузки монитора**

`tests/boot.test.ts`:
```ts
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Machine } from "../src/core/machine";
import { decodeScreen } from "../src/core/screen";

const rom = new Uint8Array(readFileSync(new URL("../public/rom/mon32.bin", import.meta.url)));

describe("monitor boot", () => {
  it("prints the radio-86rk title", () => {
    const machine = new Machine(rom);
    machine.boot();
    const frame = decodeScreen(machine.memory, machine.crtc, machine.dma);
    const title = frame.cells.slice(3 * 78 + 8, 3 * 78 + 18).map((c) => c.char);
    expect(String.fromCharCode(...title)).toBe("radio-86rk");
    const prompt = frame.cells.slice(4 * 78 + 8, 4 * 78 + 11).map((c) => c.char);
    expect(String.fromCharCode(...prompt)).toBe("-->");
    expect(machine.crtc.charsPerRow).toBe(78);
    expect(machine.crtc.rows).toBe(30);
    expect(machine.dma.base).toBe(0x76d0);
    expect(machine.dma.count).toBe(2340);
    expect(machine.frameTicks()).toBeGreaterThan(35_000);
    expect(machine.frameTicks()).toBeLessThan(36_500);
  });
});
```

- [ ] **Step 4: Убедиться, что тесты падают**

Run: `npm test -- tests/memory.test.ts tests/machine.test.ts tests/boot.test.ts`
Expected: FAIL — `Machine`/`Memory` нет; затем после реализации — падение на неверном экране.

- [ ] **Step 5: Реализовать память и шину**

`Memory`: `Uint8Array(0x10000)` под ОЗУ, отдельный `Uint8Array` ПЗУ; `read` с оверлеем; `readRom(addr) = rom[addr & 0x7FF]`; `reset()` обнуляет ОЗУ и ставит overlay=true.

`Machine`: маршрутизация из спеки §5.3; если `tape` не передан, использовать `NULL_TAPE`. Важно: `read(0x8000–0xBFFF)` вызывает `ppi.read(addr & 3, this.ticks)`, `read(0xC000–0xDFFF)` — `crtc.read(addr & 1, this.ticks, this.frameTicks())`; иначе ППА не увидит уровень ленты и модификаторы. `step()`: сохранить `wasIff`, выполнить команду, добавить такты, снять оверлей после первой команды, при смене iff вызвать `speaker.setLevel(iff ? 1 : 0, ticks)`. `frameTicks()`: `(chars+hrtc)*(rows+vrtcRows)*charHeight / (8_000_000/6) * 1_780_000`, округлить; до инициализации ВГ75 — 35 600. `runTicks(n)`: до `ticks+n`, при `halted` досрочно завершить. `boot()`: `reset(); runTicks(10 * frameTicks());` — монитор сначала очищает 2341 знакоместо, трёх кадров не хватает.

`src/core/sound.ts`: интерфейс `SpeakerSink` и `NullSpeaker` (пустой `setLevel`).

- [ ] **Step 6: Прогнать тесты**

Run: `npm test -- tests/memory.test.ts tests/machine.test.ts tests/boot.test.ts`
Expected: PASS. Если экран не совпал — сверить с эталонным эмулятором rk86.ru, исправить маршрутизацию/ВГ75/ППА.

- [ ] **Step 7: Коммит**

```bash
git add src/core/memory.ts src/core/machine.ts src/core/sound.ts tests/memory.test.ts tests/machine.test.ts tests/boot.test.ts
git commit -m "feat: wire memory, bus and boot the rk86 monitor"
```

---

### Task 8: Шрифт, рендер, каркас UI и клавиатура

**Files:**
- Create: `src/core/font.ts`, `src/ui/renderer.ts`, `src/ui/keyboard-ui.ts`, `src/ui/app.ts`
- Modify: `src/main.ts`, `src/style.css`, `index.html`
- Test: `tests/font.test.ts`

**Interfaces:**
- Consumes: `Machine`, `decodeScreen`, `Keyboard`.
- Produces:
```ts
export class Font {
  constructor(bytes: Uint8Array); // 2048
  rows(code: number, bank?: number): Uint8Array; // 8 байт, 1 = пиксель
  pixel(code: number, x: number, y: number, bank?: number): boolean;
}
export class CanvasRenderer {
  constructor(canvas: HTMLCanvasElement, font: Font);
  draw(machine: Machine): void;
}
```

- [ ] **Step 1: Написать падающий тест шрифта**

`tests/font.test.ts`:
```ts
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { Font } from "../src/core/font";

const font = new Font(new Uint8Array(readFileSync(new URL("../public/rom/rk_font.bin", import.meta.url))));

it("maps A exactly like the reference glyph", () => {
  expect(Array.from(font.rows(0x41))).toEqual([0x04, 0x0a, 0x11, 0x11, 0x1f, 0x11, 0x11, 0x00]);
});

it("maps Cyrillic Р (lowercase code 0x72)", () => {
  expect(Array.from(font.rows(0x72)).slice(0, 4)).toEqual([0x1e, 0x11, 0x11, 0x1e]);
});
```
(Байты ПЗУ инвертированы: `0xFB` → `0x04`; пиксели — младшие биты 5…0, биты 7…6 — padding.)

- [ ] **Step 2: Убедиться, что тест падает**

Run: `npm test -- tests/font.test.ts`
Expected: FAIL — `Font` нет.

- [ ] **Step 3: Реализовать шрифт**

`rows(code, bank=0)`: смещение `((bank * 128 + (code & 0x7F)) * 8)`; каждый байт инвертировать (`~b & 0xFF`); банк 0 — стандартный набор. `pixel`: `(rows(code)[y] >> (7 - x)) & 1` для x=0…5.

- [ ] **Step 4: Реализовать рендер и UI-каркас**

`CanvasRenderer`: канвас 468×300; атлас глифов 128×(8×8) один раз; `draw` берёт `decodeScreen`, рисует фон/глиф, инверсию/подчёркивание, курсор (линия внизу знакоместа, мигание по `machine.ticks`, 2 Гц). CSS масштабирует канвас целочисленно (`image-rendering: pixelated`).

`src/ui/app.ts` — класс `App`:
- грузит `rom/mon32.bin` и `rom/rk_font.bin` через `fetch(\`${import.meta.env.BASE_URL}...\`)`;
- создаёт `Machine`, `CanvasRenderer`, вешает клавиатуру;
- строит панель: заголовок, кнопки «Сброс», «Открыть файл», «Звук», «Пауза»; канвас; строка статуса; блок помощи;
- кнопка «Сброс» вызывает `machine.boot()`; цикл `requestAnimationFrame` с аккумулятором тактов (не больше 3 кадров догона), пауза при `document.hidden`;
- клик по канвасу — фокус; `keydown`/`keyup` на `window` при фокусе; `preventDefault` для клавиш из `KEY_MAP` и модификаторов; `blur`/`visibilitychange` — `keyboard.releaseAll()`.

`src/ui/keyboard-ui.ts` — захват и отпускание, подсказка «Клик по экрану — захват клавиатуры», индикатор РУС/ЛАТ (по `machine.ppi.rusLat`).

`src/main.ts` — `new App(document.querySelector("#app")!).start()`.

- [ ] **Step 5: Прогнать тест шрифта и собрать**

Run: `npm test -- tests/font.test.ts`
Expected: PASS.

Run: `npm run build`
Expected: успешная сборка без ошибок TypeScript.

- [ ] **Step 6: Проверить экран в браузере**

Run: `npm run dev` (в фоне), открыть `http://localhost:5173`.
Expected: на экране «РАДИО-86РК», строка `-->`, курсор; клик по экрану и нажатие клавиш меняет курсор/эхо; Shift/Ctrl/РУС-ЛАТ не залипают после переключения вкладки. Снять скриншот для сравнения с эталоном.

- [ ] **Step 7: Коммит**

```bash
git add src/core/font.ts src/ui src/main.ts src/style.css index.html tests/font.test.ts
git commit -m "feat(ui): render rk86 screen and capture keyboard"
```

---

### Task 9: Загрузка файлов и пять игр

**Files:**
- Create: `src/games.ts`
- Modify: `src/core/tape.ts` (создать), `src/core/machine.ts`, `src/ui/app.ts`, `src/ui/file-actions.ts`
- Test: `tests/program.test.ts`, `tests/games.test.ts`

**Interfaces:**
- Consumes: `Machine`, ассеты.
- Produces:
```ts
export interface Program { name: string; start: number; end: number; data: Uint8Array; entry: number; }
export function parseProgram(name: string, bytes: Uint8Array): Program; // бросает Error с русским текстом
export function isRomImage(name: string): boolean; // /^mon.*\.bin$/i
// Machine:
loadProgram(program: Program): void; // пишет данные, ставит PC=entry, overlay=false
```

- [ ] **Step 1: Написать падающие тесты разбора**

`tests/program.test.ts`:
- `KLAD.RK` (без 0xE6) → start=0x0000, end=0x334F, data.length=0x3350, entry=0.
- `PITON.GAM` (с 0xE6) → start=0x1100, end=0x12FF, data.length=512.
- `TETRIS.RK` → start=0x6400, entry=0x6400.
- `.bin` → start=0, entry=0, data=все байты.
- хвостовые байты после данных игнорируются (KLAD: данных 13136, файл 13144).
- ошибки: пустой файл, start > end, данных меньше, чем `end-start+1`, размер > 0x10000 — `Error` с понятным текстом.
- `isRomImage("mon32.bin") === true`, `isRomImage("KLAD.RK") === false`.

- [ ] **Step 2: Написать падающий тест загрузки и игр**

`tests/games.test.ts`:
- `machine.boot(); machine.loadProgram(parseProgram("KLAD.RK", bytes))` → PC=0, память 0…0x334F совпадает с данными.
- `loadProgram` с программой, выходящей за 0x7FFF, бросает ошибку.
- для каждой из пяти игр: boot → load → `runTicks(60 * frameTicks())` без исключения; игра не halted; в кадре больше 20 непустых клеток. PC может быть в ПЗУ: игры ждут ввода через мониторные процедуры.
- KLAD после 30 кадров содержит непустой экран (игра рисует поле).

- [ ] **Step 3: Убедиться, что тесты падают**

Run: `npm test -- tests/program.test.ts tests/games.test.ts`
Expected: FAIL — `parseProgram`/`loadProgram` нет.

- [ ] **Step 4: Реализовать разбор, загрузку и запуск**

`parseProgram` по спеке §6; `loadProgram` пишет в `machine.memory` (адреса < 0x8000), проверяет границы, ставит PC и снимает оверлей.

`src/ui/file-actions.ts`: `readFile(file): Promise<{name, bytes}>`, `isRomImage`; в `App` — кнопка «Открыть файл» (`<input type=file>`), drag&drop на страницу, отказ для `mon*.bin`, ошибки в статус-строке.

`src/games.ts`:
```ts
export const GAMES = [
  { id: "klad", title: "Клад", file: "KLAD.RK" },
  { id: "piton", title: "Питон", file: "PITON.GAM" },
  { id: "pacman", title: "Пакман", file: "PACMAN.GAM" },
  { id: "tetris", title: "Тетрис", file: "TETRIS.RK" },
  { id: "xonix", title: "Ксоникс", file: "XONIX.GAM" },
] as const;
```
В App — кнопки игр: fetch из `games/`, `boot()`, `loadProgram`, запуск.

- [ ] **Step 5: Прогнать тесты**

Run: `npm test -- tests/program.test.ts tests/games.test.ts`
Expected: PASS.

- [ ] **Step 6: Проверить в браузере**

Run: `npm run dev`, открыть страницу, нажать «Клад».
Expected: игра запускается, экран рисует поле, клавиши управления доходят. Загрузить `KLAD.RK` через drag&drop — тот же результат. Попробовать `mon32.bin` — сообщение «это образ ПЗУ».

- [ ] **Step 7: Коммит**

```bash
git add src/core/tape.ts src/core/machine.ts src/games.ts src/ui tests/program.test.ts tests/games.test.ts
git commit -m "feat: load program files and bundle five games"
```

---

### Task 10: Звук

**Files:**
- Modify: `src/core/sound.ts`, `src/core/machine.ts`, `src/ui/app.ts`
- Create: `src/ui/web-audio.ts`
- Test: `tests/sound.test.ts`

**Interfaces:**
- Consumes: `Machine`, `SpeakerSink`.
- Produces: `Machine.step()` вызывает `speaker.setLevel(level, tick)` на каждом изменении IFF; `WebAudioSpeaker` реализует `SpeakerSink`.

- [ ] **Step 1: Написать падающий тест**

`tests/sound.test.ts`:
```ts
const events: Array<[number, number]> = [];
const machine = new Machine(rom, { speaker: { setLevel: (l, t) => events.push([l, t]) } });
machine.reset();
// EI; DI; EI в памяти по адресу 0
machine.memory.load(0, new Uint8Array([0xfb, 0xf3, 0xfb])); // EI, DI, EI
machine.memory.overlay = false;
machine.step(); machine.step(); machine.step();
expect(events.map(([l]) => l)).toEqual([1, 0, 1]);
expect(events[0][1]).toBeGreaterThan(0);
```
Дополнительно: `HLT` и обычные команды не порождают событий.

- [ ] **Step 2: Убедиться, что тест падает**

Run: `npm test -- tests/sound.test.ts`
Expected: FAIL — Machine не вызывает speaker.

- [ ] **Step 3: Реализовать**

В `Machine.step()` сравнить `cpu.iff` до/после и вызвать `speaker.setLevel(iff ? 1 : 0, ticks)` (после увеличения ticks). При `reset()` — `setLevel(0, 0)`.

`src/ui/web-audio.ts`: `WebAudioSpeaker` создаёт `AudioContext` при первом `setLevel`/жесте; DC-буфер → `GainNode` → destination; `setLevel` планирует `gain.setValueAtTime(level ? 0.1 : 0, audioTime)`, где `audioTime` пересчитывается из tick / 1 780 000 с ресинком при дрейфе > 0.1 с. Кнопка «Звук» выключает/включает (gain 0).

- [ ] **Step 4: Прогнать тест**

Run: `npm test -- tests/sound.test.ts`
Expected: PASS.

- [ ] **Step 5: Проверить в браузере**

Открыть игру со звуком, кликнуть по экрану, убедиться, что звук появляется и кнопка «Звук» его выключает; при скрытии вкладки звук не «убегает».

- [ ] **Step 6: Коммит**

```bash
git add src/core/sound.ts src/core/machine.ts src/ui/web-audio.ts src/ui/app.ts tests/sound.test.ts
git commit -m "feat: drive the rk86 speaker from cpu inte"
```

---

### Task 11: Лента — сигнал, плеер и загрузка через монитор

**Files:**
- Modify: `src/core/tape.ts`, `src/core/machine.ts`
- Create: `src/core/tape-encoder.ts`
- Test: `tests/tape.test.ts`, `tests/tape-integration.test.ts`

**Interfaces:**
- Consumes: `Program`, `TapeLine`.
- Produces:
```ts
export function tapeBlock(program: Program): Uint8Array; // байты блока с лидером и суммой
export function recordTape(rom: Uint8Array, program: Program, checksumOverride?: number): TapeEdge[];
export class TapeDeck implements TapeLine {
  load(program: Program): void;      // простой тайминг, для тестов/резерва
  loadEdges(edges: TapeEdge[]): void; // точная волна монитора
  play(startTick: number): void;
  stop(): void;
  rewind(): void;
  levelAt(tick: number): 0 | 1;
  writeBit(bit: number): void; // v1: no-op
}
```

- [ ] **Step 1: Написать падающие тесты кодировщика**

`tests/tape.test.ts`:
- `tapeBlock(PITON)` начинается с 256 нулей, затем 0xE6, start hi/lo (0x11,0x00), end hi/lo (0x12,0xFF), 512 данных, 0x00 0x00, 0xE6, checksum hi/lo.
- checksum = алгоритм `entry_chksum`; для PITON ожидается 0xDA47.
- `TapeDeck.loadEdges` принимает список фронтов и корректно отдаёт уровень до первого фронта/после последнего.
- `TapeDeck.levelAt`: до `play` — 0; после `play(1000)` первые 1000 тактов — 0, затем последовательность уровней; `stop()` — 0; `rewind()` + `play` снова с начала.

- [ ] **Step 2: Написать падающий интеграционный тест**

`tests/tape-integration.test.ts`:
- загрузить `mon32.bin`, собрать `Machine` с `TapeDeck`;
- `const edges = recordTape(rom, program); deck.loadEdges(edges); deck.play(machine.ticks);` — точная волна, снятая с процедуры сохранения монитора;
- `machine.boot()`; набрать `I 0000` (KeyI, пробел, Digit0×4, Enter) — латинская I, режим ЛАТ, с удержанием по 2 кадра;
- крутить `runTicks(frameTicks())` до 12 000 000 тактов, пока `memory` на 0x1100…0x12FF не совпадёт с данными;
- ожидать совпадение, отсутствие исключений, экран не пуст; таймаут теста 30 000 мс.
- негативный сценарий: `recordTape(rom, program, wrongChecksum)` → монитор загружает данные, печатает «?» и возвращается к приглашению (не зависает). Данные в памяти при этом уже загружены — это поведение монитора, а не ошибка эмулятора.

- [ ] **Step 3: Убедиться, что тесты падают**

Run: `npm test -- tests/tape.test.ts tests/tape-integration.test.ts`
Expected: FAIL — `TapeDeck`/`tapeBlock` нет.

- [ ] **Step 4: Реализовать кодировщик и плеер**

`tapeBlock`: лидер 256×0, sync 0xE6, start/end (hi/lo), данные, 0x00 0x00, 0xE6, checksum (hi/lo).

`recordTape(rom, program, checksumOverride?)`: запускает собственную процедуру сохранения монитора (0xFB49) на отдельной Machine, кладёт программу в ОЗУ, задаёт HL/DE/BC, крутит до 0xFACE и снимает фронты PC0 с тактовыми метками. Это источник боевой волны для кассеты.

`TapeDeck`: играет список фронтов `{tick, level}`; в v1 использует `loadEdges` с фронтами, снятыми процедурой сохранения монитора (`src/core/tape-encoder.ts`, `recordTape`). Простой `tapeBlock` остаётся для проверки структуры и как резервный формат. `levelAt(tick)`: 0 до старта/после конца, иначе бинарный поиск/указатель. `play(startTick)` запоминает старт; `stop()` и `rewind()` сбрасывают.

- [ ] **Step 5: Прогнать тесты**

Run: `npm test -- tests/tape.test.ts tests/tape-integration.test.ts`
Expected: PASS. Если монитор не видит синхронизацию — сверить снятую волну с `recordTape` и порядок байтов.

- [ ] **Step 6: Коммит**

```bash
git add src/core/tape.ts src/core/tape-encoder.ts src/core/machine.ts tests/tape.test.ts tests/tape-integration.test.ts
git commit -m "feat(tape): encode rk86 signal and load via the monitor"
```

---

### Task 12: Панель кассеты, помощь, README и финальная проверка

**Files:**
- Modify: `src/ui/app.ts`, `src/ui/keyboard-ui.ts`, `src/style.css`, `README.md`, `ASSETS.md`
- Test: ручная проверка в браузере (шаги ниже) + `npm test`, `npm run build`

**Interfaces:**
- Consumes: всё предыдущее.
- Produces: законченная страница эмулятора.

- [ ] **Step 1: Добавить панель «Кассета»**

В App: `const tape = new TapeDeck();` передать в `new Machine(rom, { tape, speaker })`. При «Вставить» вызывать `recordTape(rom, program)` и `tape.loadEdges(edges)` (с индикатором «запись на ленту…»), затем «Пуск». Панель:
кнопки «Вставить» (load выбранного файла/игры), «Пуск» (взводит; `tape.play(machine.ticks)` вызывается на входе в 0xFB9C через `Machine.onBeforeStep`), «Стоп», «В начало», индикатор состояния; подсказка:
> Нажмите «Пуск», затем наберите латинскую `I` и Enter. Лента стартует, когда монитор начнёт читать.

Выбор файла для кассеты — из пяти игр или загруженного файла (общий state с «Открыть файл»). Не автоматизировать ввод команды.

- [ ] **Step 2: Добавить помощь и статус**

Блок `<details>` с таблицей: PC → РК (буквы/цифры/стрелки/F1–F4/F5/F6/F7/F8/F9/F10), команда `И` для ленты, «Клик по экрану — захват клавиатуры», индикатор РУС/ЛАТ, имя загруженного файла.

- [ ] **Step 3: README**

`README.md`: что это, запуск (`npm install`, `npm run dev`), тесты (`npm test`), сборка (`npm run build`), управление, откуда ассеты, ограничения v1, ссылка на дизайн и план.

- [ ] **Step 4: Прогнать все тесты и сборку**

Run: `npm test`
Expected: все PASS (включая exerciser и загрузку с ленты).

Run: `npm run build`
Expected: сборка без ошибок.

- [ ] **Step 5: Проверить в браузере по чеклисту**

1. Открыть страницу — экран «РАДИО-86РК», `-->`, курсор; нет ошибок в консоли.
2. Клик по экрану, ввести несколько букв — эхо в мониторе; Shift/Ctrl/РУС-ЛАТ не залипают; после переключения вкладки клавиши отпущены.
3. «Клад» — игра запускается, управление работает; «Сброс» возвращает монитор.
4. Перетащить `KLAD.RK` на страницу — игра запускается; `mon32.bin` отклоняется с сообщением.
5. Кассета: «Вставить» PITON, «Пуск», в мониторе `I` и Enter — монитор печатает start/end/сумму; нажмите «Запустить» (G start) и убедитесь, что игра стартовала.
6. Звук: включить, запустить игру со звуком, выключить кнопкой; при скрытой вкладке звук останавливается.
7. Масштабирование окна: пиксели чёткие, целочисленный масштаб.
8. `npm run preview` — production-сборка работает так же.

- [ ] **Step 6: Коммит**

```bash
git add README.md ASSETS.md src/ui src/style.css
git commit -m "feat(ui): add cassette panel, help and final polish"
```

---

## Self-Review

- **Spec coverage:** все цели спеки разложены по задачам: CPU (2–4), память/шина/сброс (7), ВГ75/ВТ57/экран (6), клавиатура/ППА (5), файлы и игры (9), звук (10), лента (11), UI (8, 12), тесты (каждая задача). Не-цели не реализуются.
- **Step scan:** каждый шаг — одно действие с проверяемым результатом; тесты задают значения, реализация — сигнатуры и правила; код не переписан целиком.
- **Type consistency:** `Ppi8255.read(reg, tick)`, `Crtc8275.read(reg, tick, frameTicks)`, `Dma8257.write(reg, value)`, `decodeScreen(memory, crtc, dma)`, `Machine(rom, opts)`, `TapeDeck` implements `TapeLine` — имена совпадают во всех задачах.
- **Review Focus:** каждый пункт привязан к тестам: видео — Task 6, файлы — Task 9, клавиатура — Task 5/8, лента — Task 11, браузер — Task 10/12.
- **Proportion:** план длиннее спеки, но не является расшифровкой программы: тела функций не приводятся, кроме алгоритма декодера и формата ленты, где без этого нельзя.
