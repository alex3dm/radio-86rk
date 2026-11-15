# Test fixtures

| Файл | Источник | Назначение |
|---|---|---|
| `8080PRE.COM` | https://github.com/superzazu/8080 (каталог `cpu_tests`, MIT) | Preliminary 8080 instruction tests (Ian Bartholomew) |
| `TST8080.COM` | https://github.com/superzazu/8080 (каталог `cpu_tests`, MIT) | Microcosm Associates 8080/8085 CPU diagnostic, v1.0 (1980) |

Бинарники используются только в тестах, запускаются на нашем CPU через
минимальный CP/M-ханесс (`tests/helpers/cpm.ts`) и не входят в
production-сборку. Авторские права на тестовые программы принадлежат их
авторам; файлы распространяются публично вместе с исходными текстами.
