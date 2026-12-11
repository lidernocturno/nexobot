"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ClientChatStream } from "@/lib/client-chat-stream";

type Sector = "restaurantes" | "clinicas" | "inmobiliarias";
type Message = {
  id: string;
  role: "assistant" | "user";
  text: string;
  queued?: string;
  streaming?: boolean;
  networkDone?: boolean;
};
type CatalogPlan = {
  id: string;
  name: string;
  summary: string;
  plan_id: string;
  plan_name: string;
  price_usd_cents: number | null;
  price_mxn_cents: number | null;
  billing_period: string | null;
  limits_text: string;
  cta: string;
};

const sectors = {
  restaurantes: {
    label: "Restaurantes",
    eyebrow: "Reservaciones y pedidos",
    title: "Convierte preguntas en mesas ocupadas",
    prompt: "¿Pueden atender reservaciones fuera de horario?",
    bullets: ["Responde menú, horarios y ubicación", "Califica eventos y grupos", "Escala solicitudes especiales"],
  },
  clinicas: {
    label: "Clínicas",
    eyebrow: "Información y agenda",
    title: "Orienta sin sustituir al profesional",
    prompt: "Quiero conocer horarios y servicios disponibles",
    bullets: ["Explica servicios aprobados", "Reduce llamadas repetitivas", "Deriva temas clínicos al equipo"],
  },
  inmobiliarias: {
    label: "Inmobiliarias",
    eyebrow: "Calificación de prospectos",
    title: "Detecta intención antes de la llamada",
    prompt: "Busco una propiedad con tres habitaciones",
    bullets: ["Pregunta zona y presupuesto", "Presenta opciones vigentes", "Entrega leads con contexto"],
  },
} satisfies Record<Sector, { label: string; eyebrow: string; title: string; prompt: string; bullets: string[] }>;

const makeId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;

function Mark({ small = false }: { small?: boolean }) {
  return <span className={`mark ${small ? "mark-small" : ""}`} aria-hidden="true"><i /><i /><i /></span>;
}

function Arrow() {
  return <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10h11M11 6l4 4-4 4" /></svg>;
}

function Check() {
  return <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m4 10 3.5 3.5L16 5.5" /></svg>;
}

function Reveal({
  children,
  className = "",
  id,
  role,
  ariaLabelledby,
}: {
  children: React.ReactNode;
  className?: string;
  id?: string;
  role?: string;
  ariaLabelledby?: string;
}) {
  const reduced = useReducedMotion();
  return (
    <motion.div
      id={id}
      role={role}
      aria-labelledby={ariaLabelledby}
      className={className}
      initial={reduced ? false : { opacity: 0, y: 24 }}
      whileInView={reduced ? undefined : { opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.16 }}
      transition={{ duration: 0.62, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}

function ChatWidget({ suggestion }: { suggestion: string }) {
  const reduced = useReducedMotion();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const [showJump, setShowJump] = useState(false);
  const [messages, setMessages] = useState<Message[]>([
    { id: "welcome", role: "assistant", text: "Hola, soy Nexo. Cuéntame qué negocio tienes y qué te gustaría automatizar." },
  ]);
  const sessionRef = useRef<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const autoScrollRef = useRef(true);
  const announcedRef = useRef(new Set<string>());

  useEffect(() => {
    const revealNext = () => {
      setMessages((items) => {
        let changed = false;
        const next = items.map((item) => {
          if (!item.streaming || !item.queued) return item;
          changed = true;
          const count = reduced ? item.queued.length : 1;
          return {
            ...item,
            text: item.text + item.queued.slice(0, count),
            queued: item.queued.slice(count),
          };
        });
        return changed ? next : items;
      });
    };

    revealNext();
    const timer = window.setInterval(revealNext, reduced ? 1 : 18);
    return () => window.clearInterval(timer);
  }, [reduced]);

  useEffect(() => {
    const finished = messages.find((item) =>
      item.role === "assistant"
      && item.streaming
      && item.networkDone
      && !item.queued
      && !announcedRef.current.has(item.id));
    if (!finished) return;
    announcedRef.current.add(finished.id);
    setMessages((items) => items.map((item) => item.id === finished.id ? { ...item, streaming: false } : item));
    setAnnouncement(finished.text || "Nexo terminó de responder.");
    setBusy(false);
  }, [messages]);

  useEffect(() => {
    if (!autoScrollRef.current || !listRef.current) return;
    listRef.current.scrollTo({ top: listRef.current.scrollHeight, behavior: "auto" });
  }, [messages, busy]);
  useEffect(() => () => abortRef.current?.abort(), []);
  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => inputRef.current?.focus());
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const enqueue = (id: string, text: string) =>
    setMessages((items) => items.map((item) => item.id === id ? { ...item, queued: (item.queued ?? "") + text } : item));

  const finishTyping = (id: string, completedText?: string) =>
    setMessages((items) => items.map((item) => {
      if (item.id !== id) return item;
      const received = item.text + (item.queued ?? "");
      const missing = completedText?.startsWith(received) ? completedText.slice(received.length) : "";
      return { ...item, queued: (item.queued ?? "") + missing, networkDone: true };
    }));

  const send = async (raw: string) => {
    const text = raw.trim();
    if (!text || busy) return;
    const assistantId = makeId();
    setInput("");
    setAnnouncement("");
    setBusy(true);
    setMessages((items) => [...items, { id: makeId(), role: "user", text }, { id: assistantId, role: "assistant", text: "", queued: "", streaming: true, networkDone: false }]);
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      if (!sessionRef.current) {
        const sessionResponse = await fetch("/api/chat/session", {
          method: "POST",
          signal: controller.signal,
        });
        if (!sessionResponse.ok) throw new Error("No pudimos iniciar la conversación.");
        const session = await sessionResponse.json() as { id?: string };
        if (!session.id) throw new Error("La conversación no devolvió un identificador.");
        sessionRef.current = session.id;
      }

      const response = await fetch(`/api/chat/${sessionRef.current}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
        body: JSON.stringify({ message: text, clientMessageId: makeId() }),
        signal: controller.signal,
      });
      if (!response.ok || !response.body) throw new Error("No pudimos conectar con el asistente.");

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let ended = false;
      const stream = new ClientChatStream();

      const consume = (block: string) => {
        const result = stream.consume(block);
        if (result.delta) enqueue(assistantId, result.delta);
        if (result.completedText !== undefined) {
          ended = true;
          finishTyping(assistantId, result.completedText);
        }
      };

      while (!ended) {
        const { value, done } = await reader.read();
        buffer += decoder.decode(value, { stream: !done });
        const blocks = buffer.split(/\r?\n\r?\n/);
        buffer = blocks.pop() ?? "";
        blocks.forEach(consume);
        if (done) break;
      }
      if (buffer.trim()) consume(buffer);
      stream.finish();
      finishTyping(assistantId, "¿Qué proceso te quita más tiempo hoy?");
    } catch (error) {
      if (!controller.signal.aborted) {
        const message = error instanceof Error ? `${error.message} Inténtalo de nuevo en un momento.` : "No pudimos responder.";
        setMessages((items) => items.map((item) => item.id === assistantId
          ? { ...item, text: "", queued: message, streaming: true, networkDone: true }
          : item));
      }
    } finally {
      if (controller.signal.aborted) setBusy(false);
    }
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void send(input);
  };

  return (
    <div className="chat-shell">
      <p className="sr-only" aria-live="polite">{announcement}</p>
      {open && (
        <motion.section id="nexobot-chat-panel" className="chat-panel" role="dialog" aria-modal="false" aria-label="Chat con NexoBot AI" initial={{ opacity: 0, y: 18, scale: .97 }} animate={{ opacity: 1, y: 0, scale: 1 }}>
          <header className="chat-head">
            <div><Mark small /><span><strong>Nexo</strong><small><i /> Asesor disponible</small></span></div>
            <button onClick={() => { setOpen(false); triggerRef.current?.focus(); }} aria-label="Cerrar chat">×</button>
          </header>
          <div
            className="chat-messages"
            ref={listRef}
            aria-busy={busy}
            onScroll={(event) => {
              const element = event.currentTarget;
              const nearBottom = element.scrollHeight - element.scrollTop - element.clientHeight < 72;
              autoScrollRef.current = nearBottom;
              setShowJump(!nearBottom);
            }}
          >
            {messages.map((message) => (
              <div key={message.id} className={`message message-${message.role}`}>
                {message.text ? message.text : message.streaming ? <span className="dots"><i /><i /><i /></span> : null}
                {message.streaming && message.text && <span className="typing-cursor" aria-hidden="true" />}
              </div>
            ))}
          </div>
          {showJump && <button className="jump-latest" onClick={() => {
            autoScrollRef.current = true;
            setShowJump(false);
            listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: reduced ? "auto" : "smooth" });
          }}>Ir al mensaje más reciente ↓</button>}
          {messages.length === 1 && <button className="suggestion" onClick={() => void send(suggestion)}>{suggestion}</button>}
          <form className="chat-form" onSubmit={submit}>
            <label className="sr-only" htmlFor="chat-input">Escribe tu mensaje</label>
            <input ref={inputRef} id="chat-input" value={input} onChange={(event) => setInput(event.target.value)} maxLength={500} placeholder="Escribe tu pregunta…" autoComplete="off" />
            <button disabled={!input.trim() || busy} aria-label="Enviar mensaje"><Arrow /></button>
          </form>
          <p className="chat-note">Información aprobada · Sin precios inventados</p>
        </motion.section>
      )}
      <button ref={triggerRef} className="chat-trigger" aria-label={open ? "Cerrar chat" : "Hablar con Nexo"} aria-controls="nexobot-chat-panel" onClick={() => setOpen((value) => !value)} aria-expanded={open}>
        {open ? <b>×</b> : <><Mark small /><span>Hablar con Nexo</span></>}
      </button>
    </div>
  );
}

export function NexoBotLanding() {
  const [sector, setSector] = useState<Sector>("restaurantes");
  const [catalog, setCatalog] = useState<CatalogPlan[] | null>(null);
  const active = sectors[sector];
  const reduced = useReducedMotion();
  const openChat = () => document.querySelector<HTMLButtonElement>(".chat-trigger")?.click();

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/catalog", { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error("Catálogo no disponible");
        return response.json() as Promise<{ products?: CatalogPlan[] }>;
      })
      .then((payload) => setCatalog((payload.products ?? []).filter((item) => item.plan_id)))
      .catch(() => {
        if (!controller.signal.aborted) setCatalog([]);
      });
    return () => controller.abort();
  }, []);

  return (
    <main className="site-shell">
      <div className="ambient ambient-one" aria-hidden="true" />
      <div className="ambient ambient-two" aria-hidden="true" />
      <nav className="nav" aria-label="Navegación principal">
        <a className="logo" href="#inicio"><Mark /><span>NexoBot <b>AI</b></span></a>
        <div className="nav-links"><a href="#soluciones">Soluciones</a><a href="#ventajas">Ventajas</a><a href="#precios">Precios</a></div>
        <a className="button button-quiet" href="#precios">Ver planes <Arrow /></a>
      </nav>

      <section className="hero section" id="inicio">
        <motion.div className="hero-copy" initial={reduced ? false : { opacity: 0, y: 22 }} animate={reduced ? undefined : { opacity: 1, y: 0 }} transition={{ duration: .7 }}>
          <span className="eyebrow"><i /> Ventas y atención, incluso cuando tu equipo descansa</span>
          <h1>Convierte conversaciones en <em>clientes reales.</em></h1>
          <p>NexoBot AI entiende tu catálogo, orienta a cada prospecto y conduce la conversación hacia el siguiente paso correcto, las 24 horas.</p>
          <div className="actions"><a className="button button-primary" href="#soluciones">Explorar soluciones <Arrow /></a><button className="button button-ghost" onClick={openChat}>Probar el chatbot</button></div>
          <div className="proof"><div className="avatars"><span>R</span><span>C</span><span>I</span><span>+</span></div><p><strong>Diseñado para negocios que venden confianza</strong><small>Respuestas consistentes · Leads con contexto</small></p></div>
        </motion.div>
        <motion.div className="hero-visual" initial={reduced ? false : { opacity: 0, scale: .94 }} animate={reduced ? undefined : { opacity: 1, scale: 1 }} transition={{ duration: .8, delay: .12 }}>
          <div className="orbit orbit-one" /><div className="orbit orbit-two" />
          <div className="demo-window">
            <header><span><i /><i /><i /></span><small>Conversación en vivo</small><b>● Activo</b></header>
            <div className="demo-body">
              <div className="demo-message demo-user">Busco automatizar la atención sin perder el trato humano.</div>
              <div className="demo-message demo-bot"><Mark small /><span>Perfecto. Para recomendarte algo útil, ¿qué consultas recibe más tu equipo y por qué canal?</span></div>
              <div className="insight"><span>✓</span><p><strong>Intención detectada</strong><small>Automatización · Interés alto</small></p></div>
              <div className="compose"><span>Haz una pregunta…</span><b><Arrow /></b></div>
            </div>
          </div>
          <motion.div className="float-card float-top" animate={reduced ? undefined : { y: [0, -8, 0] }} transition={{ duration: 4, repeat: Infinity }}><span>↗</span><p><strong>Lead calificado</strong><small>con necesidad y contexto</small></p></motion.div>
          <motion.div className="float-card float-bottom" animate={reduced ? undefined : { y: [0, 8, 0] }} transition={{ duration: 4.6, repeat: Infinity }}><span>24/7</span><p><strong>Siempre disponible</strong><small>con escalamiento humano</small></p></motion.div>
        </motion.div>
      </section>

      <section className="trust"><span>Atención inteligente</span><i /><span>Catálogo verificable</span><i /><span>Captura de leads</span><i /><span>Escalamiento humano</span></section>

      <section className="section solutions" id="soluciones">
        <Reveal className="heading"><span className="kicker">Una experiencia, distintos rubros</span><h2>Tu mejor vendedor aprende <em>cómo funciona tu negocio.</em></h2><p>No es un árbol de respuestas. Nexo consulta información aprobada, descubre la necesidad y adapta la conversación sin improvisar datos.</p></Reveal>
        <div className="tabs" role="tablist" aria-label="Seleccionar rubro">
          {(Object.keys(sectors) as Sector[]).map((key, index, keys) => <button
            id={`sector-tab-${key}`}
            key={key}
            role="tab"
            aria-controls="sector-panel"
            aria-selected={sector === key}
            tabIndex={sector === key ? 0 : -1}
            onClick={() => setSector(key)}
            onKeyDown={(event) => {
              const direction = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
              if (!direction) return;
              event.preventDefault();
              const next = keys[(index + direction + keys.length) % keys.length];
              setSector(next);
              document.getElementById(`sector-tab-${next}`)?.focus();
            }}
          >{sectors[key].label}</button>)}
        </div>
        <Reveal className="sector-stage" id="sector-panel" role="tabpanel" ariaLabelledby={`sector-tab-${sector}`}>
          <div className="sector-copy"><span className="eyebrow">{active.eyebrow}</span><h3>{active.title}</h3><ul>{active.bullets.map((item) => <li key={item}><Check />{item}</li>)}</ul><button className="text-link" onClick={openChat}>Ver cómo respondería Nexo <Arrow /></button></div>
          <div className="sector-chat"><small>Ejemplo de conversación</small><p className="bubble bubble-user">{active.prompt}</p><p className="bubble bubble-bot"><Mark small /><span>Claro. Puedo orientarte con la información vigente y ayudarte a dar el siguiente paso. Cuéntame un poco más.</span></p><div><span>Información verificada</span><span>CTA contextual</span></div></div>
        </Reveal>
      </section>

      <section className="section advantages" id="ventajas">
        <Reveal className="heading heading-left"><span className="kicker">Más capacidad, mejor consistencia</span><h2>Amplía a tu equipo sin convertir la atención en algo frío.</h2></Reveal>
        <div className="adv-grid">
          {[
            ["01", "Responde al instante", "Atiende preguntas y detecta intención mientras tu equipo se concentra en casos de mayor valor."],
            ["02", "Trabaja con evidencia", "Usa productos, precios y políticas aprobadas. Si falta información, lo reconoce y escala."],
            ["03", "Entrega contexto útil", "Cada lead llega con necesidad, rubro, objeciones y siguiente paso sugerido."],
            ["04", "Mantiene la consistencia", "Conserva el tono y el proceso las 24 horas; tu equipo mantiene control y supervisión."],
          ].map(([number, title, copy], index) => <Reveal className={`adv-card ${index === 0 ? "adv-featured" : ""}`} key={number}><span>{number}</span><h3>{title}</h3><p>{copy}</p></Reveal>)}
        </div>
      </section>

      <section className="section comparison"><Reveal className="comparison-card"><div><span className="kicker">El mejor resultado combina ambos</span><h2>La IA abre la conversación. Tu equipo cierra lo importante.</h2><p>Nexo resuelve lo repetitivo, identifica oportunidades y sabe cuándo debe intervenir una persona.</p></div><div className="compare-list"><p><span>Chatbot tradicional</span><b>Respuestas rígidas y menús</b></p><p className="active"><span>NexoBot AI</span><b>Descubre, orienta y convierte</b></p><p><span>Equipo humano</span><b>Negocia y atiende excepciones</b></p></div></Reveal></section>

      <section className="section pricing" id="precios">
        <Reveal className="heading"><span className="kicker">Precios ficticios para esta demostración</span><h2>Empieza pequeño. Escala cuando <em>veas resultados.</em></h2><p>Sin créditos confusos. El alcance final se confirma después de entender tu proceso y volumen.</p></Reveal>
        <div className="price-grid">
          {catalog === null && <p className="catalog-state">Cargando planes aprobados…</p>}
          {catalog?.length === 0 && <p className="catalog-state">El catálogo se está actualizando. Nexo puede ayudarte a solicitar una cotización.</p>}
          {catalog?.map((plan, index) => {
            const featured = index === Math.floor(catalog.length / 2);
            const usd = plan.price_usd_cents == null ? null : plan.price_usd_cents / 100;
            const mxn = plan.price_mxn_cents == null ? null : plan.price_mxn_cents / 100;
            return <Reveal key={plan.plan_id} className={`price-card ${featured ? "price-featured" : ""}`}>
              {featured && <span className="popular">Más elegido</span>}
              <h3>{plan.plan_name}</h3><p>{plan.summary}</p>
              <div className="price">
                <strong>{usd == null ? "Cotizar" : usd.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 })}</strong>
                {mxn != null && <span>USD/{plan.billing_period === "month" || plan.billing_period === "monthly" ? "mes" : plan.billing_period || "mes"}<small>≈ {mxn.toLocaleString("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: 0 })} MXN</small></span>}
              </div>
              <a className={`button ${featured ? "button-primary" : "button-ghost"}`} href="#contacto">{plan.cta || `Elegir ${plan.plan_name}`} <Arrow /></a>
              <ul>{(plan.limits_text || "").split(/[;\n]/).filter(Boolean).map((feature) => <li key={feature}><Check />{feature.trim()}</li>)}</ul>
            </Reveal>;
          })}
        </div>
        <p className="price-note">Los montos USD y MXN provienen del catálogo vigente aprobado para esta demostración.</p>
      </section>

      <section className="section final-cta" id="contacto"><Reveal><Mark /><span className="kicker">Tu próxima conversación puede ser una venta</span><h2>Descubre qué puede automatizar Nexo en tu negocio.</h2><p>Prueba una conversación o solicita una evaluación ficticia del proceso comercial.</p><div><button className="button button-light" onClick={openChat}>Hablar con Nexo <Arrow /></button><a className="button button-outline" href="mailto:demo@nexobot.example">Solicitar evaluación</a></div></Reveal></section>
      <footer><a className="logo" href="#inicio"><Mark small /><span>NexoBot <b>AI</b></span></a><p>Demostración ficticia creada para evaluar capacidades de agentes.</p><div><a href="#soluciones">Soluciones</a><a href="#precios">Precios</a><a href="#inicio">Privacidad</a></div></footer>
      <ChatWidget suggestion={active.prompt} />
    </main>
  );
}
