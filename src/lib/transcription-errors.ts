import { ALLOWED_AUDIO_FORMATS, APPROX_MAX_AUDIO_MINUTES, MAX_AUDIO_FILE_MEGABYTES } from "@/config/audio";

const formatList = ALLOWED_AUDIO_FORMATS.join(", ");

// Every error the user can see: Italian message and, for API errors, the HTTP status
// the API returns. Client-only entries are marked as such.
export const TRANSCRIPTION_ERRORS = {
  missing_file: {
    status: 400,
    message: "Nessun file ricevuto. Seleziona un file audio e riprova.",
  },
  empty_file: {
    status: 400,
    message: "Il file selezionato è vuoto. Scegli un altro file audio.",
  },
  unsupported_format: {
    status: 415,
    message: `Formato non supportato. Usa un file ${formatList}.`,
  },
  file_too_large: {
    status: 413,
    message: `Il file supera ${MAX_AUDIO_FILE_MEGABYTES} MB (circa ${APPROX_MAX_AUDIO_MINUTES} minuti di audio in mp3). Usa un file più piccolo.`,
  },
  service_rejected_audio: {
    status: 422,
    message:
      "Il servizio non è riuscito a elaborare questo audio. Riprova con un altro file; " +
      "se l'errore si ripete, avvisa l'amministratore.",
  },
  empty_transcription: {
    status: 422,
    message: "Nel file non è stato riconosciuto alcun parlato.",
  },
  service_timeout: {
    status: 504,
    message: "La trascrizione sta impiegando troppo tempo. Riprova tra poco o usa un file più corto.",
  },
  service_unavailable: {
    status: 502,
    message: "Il servizio di trascrizione non risponde. Riprova tra qualche minuto.",
  },
  service_quota_exceeded: {
    status: 503,
    message: "È stato raggiunto il limite di spesa del servizio. Avvisa l'amministratore.",
  },
  // Request sent from another site (Sec-Fetch-Site): never from the app's own page.
  forbidden_request: {
    status: 403,
    message: "Richiesta non consentita.",
  },
  // The user left the page during the transcription: nobody reads this response.
  request_cancelled: {
    status: 499,
    message: "Richiesta annullata.",
  },
  // Shown by the page when the request cannot reach the server; never returned by the API.
  connection_failed: {
    status: 503,
    message: "Impossibile contattare il server. Controlla la connessione e riprova.",
  },
  configuration_error: {
    status: 500,
    message: "Il servizio di trascrizione non è configurato correttamente. Avvisa l'amministratore.",
  },
} as const satisfies Record<string, { status: number; message: string }>;

export type TranscriptionErrorCode = keyof typeof TRANSCRIPTION_ERRORS;
