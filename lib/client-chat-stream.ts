export type ClientChatEvent = {
  schemaVersion?: number;
  type?: "message_start" | "text_delta" | "message_end" | "error";
  messageId?: string;
  seq?: number;
  text?: string;
  code?: string;
  recoverable?: boolean;
};

export type ClientStreamUpdate = {
  delta?: string;
  completedText?: string;
};

export class ClientChatStream {
  private messageId: string | null = null;
  private nextSeq = 0;
  private completed = false;

  consume(block: string): ClientStreamUpdate {
    const data = block
      .split(/\r?\n/)
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).trimStart())
      .join("\n");
    if (!data || data === "[DONE]") return {};

    const event = JSON.parse(data) as ClientChatEvent;
    if (!event.type || !event.messageId || typeof event.seq !== "number") {
      throw new Error("El stream devolvió un evento incompleto.");
    }
    if (event.seq !== this.nextSeq) {
      throw new Error(`La respuesta perdió una parte (esperada ${this.nextSeq}, recibida ${event.seq}).`);
    }
    if (this.messageId && event.messageId !== this.messageId) {
      throw new Error("La respuesta cambió de identidad durante el stream.");
    }
    if (this.completed) throw new Error("El stream envió datos después de finalizar.");

    if (event.type === "message_start") {
      if (this.messageId) throw new Error("El stream inició el mismo mensaje dos veces.");
      this.messageId = event.messageId;
    } else if (!this.messageId) {
      throw new Error("El stream envió texto antes de iniciar el mensaje.");
    }

    this.nextSeq += 1;
    if (event.type === "error") {
      throw new Error(event.recoverable ? "El asistente tuvo un problema recuperable." : "El asistente no pudo responder.");
    }
    if (event.type === "message_end") {
      this.completed = true;
      return { completedText: event.text ?? "" };
    }
    return event.type === "text_delta" ? { delta: event.text ?? "" } : {};
  }

  finish() {
    if (!this.completed) throw new Error("La respuesta terminó antes de completarse.");
  }
}
