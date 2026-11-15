# Ассеты

Все бинарные файлы лежат локально и загружаются страницей без сетевых запросов.
Источник — публичный архив эмулятора [rk86-js](https://github.com/begoon/rk86-js)
(каталог `static/files`, сайт [rk86.ru](https://rk86.ru/)).

| Файл | Размер | SHA-256 | Что это |
|---|---|---|---|
| `public/rom/mon32.bin` | 2048 | `b52bc01ce40fc03e4c6e2369b74e30ef9e9cebc6db73c03988d76587af3eb946` | ПЗУ-монитор «Радио-86РК» (32 КБ) |
| `public/rom/rk_font.bin` | 2048 | `ce94d5a13e5d1fe4cb3f0047ce16e7bbb851e5eabcb9ca32caeae5aeb63ab2fd` | Знакогенератор, 256 глифов 6×8 |
| `public/games/KLAD.RK` | 13144 | `7cbaecf722c73ce50922f175988b056f706518bfce4cba8a9f5b2a52dc934314` | «Клад» |
| `public/games/PITON.GAM` | 520 | `049e4cfa3a3e8f5e8cdaa7ff61a7db811c1c85921d74cdc256e10620bc30356c` | «Питон» |
| `public/games/PACMAN.GAM` | 4543 | `b54211e1c7d16d564ee16bdff3037bca050ad6ea308467a6486b40d436e81934` | «Пакман» |
| `public/games/TETRIS.RK` | 4362 | `f20b086648d16030b6058ad85450b8a1edf57e09f1ca10d095e5dc900acad88c` | «Тетрис» |
| `public/games/XONIX.GAM` | 1918 | `b08d965f383376e7aedaaedf4c62c655302528860c8b136834d159f5068754a7` | «Ксоникс» |

Права на ПЗУ, шрифт и программы принадлежат их правообладателям. Файлы
используются исключительно для эмуляции исторической машины. Если
правообладатель потребует удалить файл, он удаляется, а игра заменяется
другой из того же публичного архива (с записью здесь).

Тестовые образы для процессора (`tests/fixtures/8080PRE.COM`,
`tests/fixtures/TST8080.COM`) описаны в `tests/fixtures/LICENSES.md`.
