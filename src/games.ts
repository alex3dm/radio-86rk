export const GAMES = [
  { id: "klad", title: "Клад", file: "KLAD.RK" },
  { id: "piton", title: "Питон", file: "PITON.GAM" },
  { id: "pacman", title: "Пакман", file: "PACMAN.GAM" },
  { id: "tetris", title: "Тетрис", file: "TETRIS.RK" },
  { id: "xonix", title: "Ксоникс", file: "XONIX.GAM" },
] as const;

export type Game = (typeof GAMES)[number];
