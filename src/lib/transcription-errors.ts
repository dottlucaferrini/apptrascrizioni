import { ALLOWED_AUDIO_FORMATS, APPROX_MAX_AUDIO_MINUTES, MAX_AUDIO_FILE_BYTES } from "@/config/audio";

const maxMegabytes = MAX_AUDIO_FILE_BYTES / (1024 * 1024);
const formatList = ALLOWED_AUDIO_FORMATS.join(", ");

// Every error the user can see: HTTP status returned by the API and Italian message.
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
    message: `Il file supera ${maxMegabytes} MB (circa ${APPROX_MAX_AUDIO_MINUTES} minuti di audio). Usa un file più piccolo.`,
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
  configuration_error: {
    status: 500,
    message: "Il servizio di trascrizione non è configurato correttamente. Avvisa l'amministratore.",
  },
} as const satisfies Record<string, { status: number; message: string }>;

export type TranscriptionErrorCode = keyof typeof TRANSCRIPTION_ERRORS;
