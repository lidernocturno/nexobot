# Investigación de catálogo y chatbot comercial

## Patrones útiles del mercado

Fin, Tidio y Zendesk convergen en una propuesta parecida: conectar conocimiento del negocio, atender preguntas en varios canales, escalar a personas y mantener controles sobre el comportamiento.[1][2][3] NexoBot debe tomar ese patrón funcional, no sus cifras, logos, testimonios ni frases.

Fin presenta la disponibilidad continua junto con transferencia al equipo humano, pruebas de regresión e inspección antes de publicar cambios.[1] Tidio destaca reglas de handoff, monitoreo de conversaciones y control del tono; también permite probar el agente antes de comprometerse.[2] Zendesk pone énfasis en preguntas aclaratorias, políticas, visibilidad y QA incorporado.[3]

Decisión para la demo: vender disponibilidad y velocidad para lo repetitivo, pero mostrar desde el principio que existe escalación. La comparación con una jornada humana debe ser explícita, sin denigrar a trabajadores ni prometer uptime que la infraestructura todavía no garantiza.

## Psicología de venta aplicada

La página debe empezar por el problema y el resultado. Los nombres de herramientas quedan fuera del hero. Cada servicio responde cuatro cosas: para quién es, qué resultado entrega, qué queda fuera y qué pregunta permite saber si encaja.

El chatbot hace como máximo dos preguntas seguidas antes de devolver una recomendación tentativa. Esto evita que la demo se sienta como un formulario disfrazado. Después puede profundizar, pero cada pregunta adicional debe tener una razón visible.

La reducción de riesgo sustituye la presión comercial: alcance, prueba de aceptación, límites y siguiente paso. No se usan urgencia, porcentajes, testimonios o logos inventados.

## UX conversacional

La investigación cualitativa de NN/G, publicada en 2018 y realizada con 8 participantes, observó dos ventajas y dos riesgos que siguen siendo pertinentes para esta demo: los usuarios valoraron la rapidez, pero también el acceso a una persona; agradecieron saber que hablaban con un bot; y la combinación de texto libre con opciones funcionó mejor que obligarlos a usar un solo mecanismo.[4] El estudio también documentó que los flujos lineales fallaban cuando la persona se desviaba de las respuestas previstas.[4]

Aplicación:

- identificar a NexoBot como chatbot;
- mantener texto libre y quick replies;
- aceptar lenguaje fuera del guion y resumir lo entendido;
- ofrecer escalación;
- no simular personalidad humana ni escribir `un asesor está escribiendo` cuando es el bot.

## Accesibilidad del streaming

WCAG 2.2, criterio 4.1.3, pide que los mensajes de estado puedan ser determinados por tecnologías asistivas sin mover el foco, y explica que las actualizaciones no deben interrumpir innecesariamente.[5] Para el typewriter, la región visible puede actualizarse con el stream. Usar una región `aria-live="polite"` separada que anuncie por frase o al final, así como respetar `prefers-reduced-motion`, son decisiones de diseño complementarias para evitar anuncios fragmentados y movimiento innecesario; no son exigencias literales del criterio 4.1.3. También debe informarse el estado ocupado de forma accesible.

## Seguridad del contenido

OWASP distingue prompt injection directa e indirecta, incluyendo instrucciones ocultas en contenido remoto, HTML/Markdown, extracción del prompt y exfiltración de datos.[6] Entre las defensas que enumera están validación y sanitización de entrada, separación estructurada de instrucciones/datos, validación de salida, controles humanos, mínimo privilegio y monitoreo.[6]

Aplicación:

- tratar mensajes, documentos y URLs como datos no confiables;
- no concatenar contenido del usuario como instrucciones privilegiadas;
- limitar el chatbot a catálogo, descubrimiento y captura de lead;
- no conceder herramientas de publicación, pagos o secretos;
- escapar HTML y parametrizar SQLite;
- validar salida y registrar decisiones sin guardar secretos;
- exigir autorización humana para cualquier acción sensible.

## Abogado del diablo

1. Diez servicios en portada pueden parecer una agencia que hace de todo. Agruparlos y mostrar detalle progresivo.
2. La comparación contra una persona puede llamar la atención, pero también provocar rechazo si parece celebrar despidos. Hablar de jornada, descansos y enfermedades como límites normales; el bot cubre disponibilidad y volumen.
3. Dos preguntas pueden ser insuficientes para cotizar. No se cotiza: se devuelve una recomendación preliminar y se explica qué falta.
4. SQLite es correcto para esta demo de una instancia, pero el copy no debe presentarla como plataforma multiusuario lista para producción.
5. Un chatbot bonito puede fallar por prompt injection, rate limits o streaming. La aceptación debe incluir seguridad y degradación, no sólo animación.
6. Las referencias comerciales hacen afirmaciones propias. No trasladarlas a NexoBot sin evidencia de NexoBot.

## Sources

Fuentes consultadas el 2026-08-08.

[1] https://fin.ai — Fin customer agent
[2] https://www.tidio.com/ai-agent — Tidio Lyro AI Agent
[3] https://www.zendesk.com.mx/service/ai/ai-agents — Zendesk AI agents
[4] https://www.nngroup.com/articles/chatbots — NN/G: The User Experience of Chatbots
[5] https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html — W3C WCAG 2.2 status messages
[6] https://cheatsheetseries.owasp.org/cheatsheets/LLM_Prompt_Injection_Prevention_Cheat_Sheet.html — OWASP LLM Prompt Injection Prevention Cheat Sheet
