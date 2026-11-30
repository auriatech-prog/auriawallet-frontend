import { ApiError, apiClient } from "@/services/apiClient";

export type ChatReplySource = "assistant" | "fallback";

export interface SendChatMessageResponse {
  reply: string;
  source?: ChatReplySource;
}

export function getChatErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) {
    return "No pudimos enviar tu consulta. Intentá nuevamente.";
  }

  if (error.status === 0) {
    return "Sin conexión con el servidor. Revisá tu red e intentá de nuevo.";
  }

  if (error.status === 400) {
    return "Escribí un mensaje válido para consultar al asistente.";
  }

  if (error.status === 401) {
    return "Tu sesión venció. Volvé a iniciar sesión para usar el chat.";
  }

  if (error.status === 503) {
    return "El asistente no está disponible en este momento. Probá más tarde.";
  }

  return error.message || "No pudimos obtener una respuesta del asistente.";
}

export const chatService = {
  async sendMessage(message: string): Promise<SendChatMessageResponse> {
    const trimmedMessage = message.trim();
    const response = await apiClient.post<SendChatMessageResponse>(
      "/api/chat",
      { message: trimmedMessage },
    );

    return {
      reply:
        response.reply?.trim() ||
        "El asistente no está disponible. Podés consultar las opciones de ayuda.",
      source: response.source === "fallback" ? "fallback" : "assistant",
    };
  },
};
