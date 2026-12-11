# NexoBot AI — demo landing + chatbot de ventas

Proyecto de PRUEBA para el equipo de agentes de Salvador (2026-08-08): landing profesional +
chatbot inteligente de ventas para un **negocio ficticio** (sin datos personales de Salvador).

- Referencia de efectos de scroll: fleetos-landing (Next 16 + Framer Motion), NO reutilizar su
  contenido/datos de negocio, solo el patrón técnico.
- Referencia de typewriter/streaming: MarySal (`internal-chat.tsx`) y SaaS Médico "Isabel"
  (`app/api/public/chat/route.ts` + `public-chat-widget.tsx`).
- DB: SQLite (`better-sqlite3`) embebida en `/data`, sin exponer credenciales reales.
- Local dev: `npm run dev` (port configurable via env).

Ver AGENTS.md para reparto del equipo.

## Instalación de dependencias

`better-sqlite3` no tiene compilador disponible en todas las máquinas del equipo (la HP no trae
`make`/`gcc`). El paquete ya incluye binarios prebuilt para linux-x64/arm64, darwin-x64/arm64 y
win32 dentro de `node_modules/better-sqlite3/prebuilds/`, y su loader los usa automáticamente en
runtime — la compilación con `node-gyp` que dispara `npm install`/`npm ci` por defecto es
innecesaria en este proyecto. Por eso instalen así:

```bash
npm ci --ignore-scripts
```

Verificado (2026-08-08, Node 22.23.1, Ubuntu 24.04 x86_64, sin gcc/make/root): instala limpio,
`require('better-sqlite3')` carga y ejecuta consultas reales, y `npm run build` compila sin error.
