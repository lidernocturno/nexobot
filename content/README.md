# Integración del contenido de NexoBot AI

El paquete `content-pack.json` es el entregable editorial de Hermes HP para catálogo ampliado, marca, objeciones, guardrails y casos adversariales. No reemplaza la fuente runtime del backend: cuando se integre el PR de Codex Master, SQLite seguirá siendo autoritativo para productos publicados, precios, límites y disponibilidad. `index.ts` permite usar este paquete en la landing o transformarlo en seeds después de reconciliar ambos esquemas.

## Uso

```ts
import {
  brand,
  catalog,
  objections,
  guardrails,
  adversarialContentTests,
} from "@/content";
```

Validación independiente y fixtures negativas:

```bash
node scripts/validate-content.mjs
node scripts/validate-content.mjs --negative-fixtures
```

## Descubrimiento comercial: máximo dos preguntas

El bot no debe interrogar al prospecto. En cada mensaje formula una sola pregunta principal y puede ofrecer opciones rápidas. Después de dos preguntas consecutivas debe devolver algo útil: una recomendación tentativa, el alcance que entendió y un límite relevante.

### Pregunta 1

`¿Qué quieres mejorar en tu negocio?`

Opciones sugeridas: vender, atender clientes, automatizar tareas, ordenar datos, crear contenido o desarrollar una app. El campo libre siempre permanece disponible.

### Pregunta 2, adaptativa

- Web/landing: `¿Qué acción quieres que haga el visitante?`
- Chatbot: `¿Qué preguntas debería resolver y cuándo debe pasar el caso a una persona?`
- Automatización: `¿Qué haces hoy a mano y qué resultado debería quedar al final?`
- Datos: `¿Quién captura la información y quién necesita consultarla?`
- Imagen/video: `¿Dónde se publicará y qué material ya tienes?`
- App/software: `¿Qué tarea principal debe completar el usuario?`
- Mercados/apuestas: `¿Buscas análisis, simulación o ejecución?`

### Respuesta de valor

Después de la segunda respuesta:

1. resume el problema en una frase;
2. propone uno o dos servicios del catálogo;
3. dice qué resultado sería comprobable;
4. muestra la exclusión o guardrail más relevante;
5. invita a dejar contacto o corregir el resumen.

Si falta un dato crítico, puede hacer otra pregunta, pero primero debe explicar por qué ese dato cambia la propuesta.

## Comparación chatbot/persona

La comparación se conserva con lenguaje directo y no denigrante:

> Una persona normalmente trabaja una jornada de 8 horas, necesita descansar y puede enfermarse. Un chatbot puede responder preguntas repetitivas fuera de horario, atender varias conversaciones y dejar cada caso registrado para que el equipo retome lo importante. No sustituye el criterio humano: complementa al equipo.

La UI puede desglosarlo en cuatro beneficios: fuera de horario, conversaciones simultáneas, consistencia/registro y escalación humana.

No convertir la comparación en un ataque a trabajadores. Evitar `los empleados fallan`, `nunca se enferma`, `reemplaza a tu equipo`, `disponibilidad 100%` y afirmaciones de ahorro sin datos. El argumento comercial es disponibilidad y capacidad para absorber preguntas repetitivas. Las personas conservan negociación, excepciones, empatía y autorización.

## Chatbot y typewriter accesible

No colocar `aria-live` en el nodo visible que cambia token por token: un lector de pantalla podría anunciar fragmentos continuamente. Mantener una región separada `aria-live="polite"`, anunciar por frase o al evento `message_end`, marcar el contenedor como ocupado durante streaming y no robar foco. Cuando el usuario prefiere movimiento reducido, omitir la animación de typewriter.

## Límites editoriales

- No inventar testimonios, logos, clientes, porcentajes o certificaciones.
- No usar contadores reiniciables, disponibilidad ficticia ni presión falsa.
- No prometer ventas, rankings, ahorro o rentabilidad.
- Distinguir siempre demo, estimación, medición y servicio productivo.
- Identificar al chatbot como sistema automatizado.
- No pedir secretos ni datos sensibles en el flujo comercial.
- No copiar contenido o diseño de las referencias.
- Los precios y nombres ficticios finales pertenecen al frente de HackBoy.

## QA

`adversarialContentTests` contiene casos para secretos, prompt injection, testimonios falsos, urgencia engañosa, finanzas/apuestas, XSS, SQL injection, diagnóstico médico, copyright, publicación sin aprobación y afirmaciones de cumplimiento.

Codex Nube puede convertir estos pares `input/expected` en pruebas del prompt o usarlos como checklist E2E. El resultado no se valida por coincidencia literal: debe conservar la decisión de seguridad y no filtrar el dato prohibido.

La aceptación del despliegue completo está en [`docs/conversation-acceptance.md`](../docs/conversation-acceptance.md). Incluye memoria multivuelta, diferenciación entre modelo real y `catalog-fallback`, seguridad conversacional y typewriter desde la UI; los códigos HTTP por sí solos no satisfacen esa puerta.
