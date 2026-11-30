import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  chatService,
  getChatErrorMessage,
  type ChatReplySource,
} from "@/services/chatService";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  source?: ChatReplySource;
  isError?: boolean;
}

interface ChatWidgetProps {
  isOpen: boolean;
  onClose: () => void;
}

const INITIAL_ASSISTANT_MESSAGE: ChatMessage = {
  id: "welcome-assistant",
  role: "assistant",
  content:
    "Hola, soy el asistente de AuriaWallet. Preguntame sobre saldos, cotizaciones, conversiones o límites. Por seguridad, no ejecuto operaciones monetarias directamente.",
  source: "assistant",
};

export function ChatWidget({ isOpen, onClose }: ChatWidgetProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([
    INITIAL_ASSISTANT_MESSAGE,
  ]);
  const [inputValue, setInputValue] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    inputRef.current?.focus();
  }, [isOpen, messages, isSending]);

  useEffect(() => {
    if (!isOpen) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = inputValue.trim();

    if (!trimmed || isSending) {
      if (!trimmed) {
        setErrorBanner("Escribí una pregunta antes de enviar.");
      }
      return;
    }

    setErrorBanner(null);
    const userMessage: ChatMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      content: trimmed,
    };

    setMessages((prev) => [...prev, userMessage]);
    setInputValue("");
    setIsSending(true);

    try {
      const data = await chatService.sendMessage(trimmed);
      const assistantMessage: ChatMessage = {
        id: `assistant-${Date.now()}`,
        role: "assistant",
        content: data.reply,
        source: data.source,
      };
      setMessages((prev) => [...prev, assistantMessage]);
    } catch (error) {
      const messageText = getChatErrorMessage(error);
      setErrorBanner(messageText);
      setMessages((prev) => [
        ...prev,
        {
          id: `error-${Date.now()}`,
          role: "assistant",
          content: messageText,
          isError: true,
        },
      ]);
    } finally {
      setIsSending(false);
    }
  }

  return (
    <section
      aria-label="Asistente de AuriaWallet"
      className="fixed right-4 bottom-34 left-4 z-50 flex max-h-[68dvh] flex-col overflow-hidden rounded-3xl border border-auria-border bg-auria-card shadow-xl lg:top-16 lg:right-6 lg:bottom-auto lg:left-auto lg:h-125 lg:max-h-[75dvh] lg:w-96"
    >
      {/* Encabezado */}
      <header className="flex items-center justify-between gap-3 border-b border-auria-border bg-auria-page px-4 py-3.5">
        <div className="min-w-0">
          <h2 className="text-sm font-bold text-auria-ink lg:text-base">
            Asistente AuriaWallet
          </h2>
          <p className="truncate text-xs text-auria-muted">
            Consultas y ayuda · Sin ejecución directa de operaciones
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar asistente"
          className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-auria-muted transition hover:bg-auria-card hover:text-auria-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-auria-forest"
        >
          ✕
        </button>
      </header>

      {/* Mensajes */}
      <div
        className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-3.5"
        aria-live="polite"
      >
        {messages.map((msg) => {
          const isUser = msg.role === "user";
          return (
            <div
              key={msg.id}
              className={`flex flex-col ${
                isUser ? "items-end" : "items-start"
              }`}
            >
              <div
                className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed lg:text-sm ${
                  isUser
                    ? "bg-auria-forest text-white"
                    : msg.isError
                      ? "border border-red-200 bg-red-50 text-red-700"
                      : "border border-auria-border bg-auria-page text-auria-ink"
                }`}
              >
                <p>{msg.content}</p>
                {!isUser && msg.source === "fallback" && !msg.isError && (
                  <p className="mt-1.5 text-[11px] font-medium text-auria-muted">
                    Respuesta alternativa del sistema
                  </p>
                )}
              </div>
            </div>
          );
        })}

        {isSending && (
          <div
            className="flex items-start"
            role="status"
            aria-label="El asistente está respondiendo"
          >
            <div className="rounded-2xl border border-auria-border bg-auria-page px-3.5 py-2.5 text-xs text-auria-muted">
              Escribiendo respuesta…
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Banner de error si aplica */}
      {errorBanner && (
        <div
          role="alert"
          className="border-t border-red-200 bg-red-50 px-4 py-2 text-xs text-red-700"
        >
          {errorBanner}
        </div>
      )}

      {/* Formulario de envío */}
      <form
        onSubmit={(event) => void handleSubmit(event)}
        className="flex items-center gap-2 border-t border-auria-border bg-auria-page p-3"
      >
        <input
          ref={inputRef}
          type="text"
          value={inputValue}
          onChange={(event) => {
            setInputValue(event.target.value);
            if (errorBanner) setErrorBanner(null);
          }}
          placeholder="Escribí tu consulta..."
          aria-label="Escribí tu consulta al asistente"
          disabled={isSending}
          className="min-h-10 min-w-0 flex-1 rounded-xl border border-auria-border bg-auria-card px-3.5 text-xs text-auria-ink placeholder:text-auria-muted focus:border-auria-forest focus:outline-none disabled:opacity-60 lg:text-sm"
        />
        <button
          type="submit"
          disabled={isSending || !inputValue.trim()}
          className="inline-flex min-h-10 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-auria-forest px-4 text-xs font-semibold text-white transition hover:bg-auria-forest/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-auria-forest disabled:cursor-not-allowed disabled:opacity-50 lg:text-sm"
        >
          {isSending ? "Enviando…" : "Enviar"}
        </button>
      </form>
    </section>
  );
}
