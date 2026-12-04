import "server-only";

// Single place for the transcription model and service settings (server only).
// Each value can be overridden with an environment variable, without code changes.

const DEFAULTS = {
  // Overridable only to switch to OpenRouter's EU endpoint (eu.openrouter.ai, D9 option 2).
  apiUrl: "https://openrouter.ai/api/v1/audio/transcriptions",
  // Mistral Voxtral Mini Transcribe: EU-based provider (docs/decisions.md, D8).
  model: "mistralai/voxtral-mini-transcribe",
  // Route only to Mistral so the audio is processed in Europe (D9).
  provider: "mistral",
};

// The API key is sent only to these hosts: a wrong TRANSCRIPTION_API_URL cannot leak it.
const ALLOWED_API_HOSTS = ["openrouter.ai", "eu.openrouter.ai"];

export const TRANSCRIPTION_TIMEOUT_MS = 100_000;

export function isAllowedApiUrl(value: string): boolean {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  return (
    url.protocol === "https:" &&
    ALLOWED_API_HOSTS.includes(url.hostname) &&
    url.port === "" &&
    url.username === "" &&
    url.password === ""
  );
}

export function getTranscriptionConfig() {
  return {
    apiUrl: process.env.TRANSCRIPTION_API_URL || DEFAULTS.apiUrl,
    model: process.env.TRANSCRIPTION_MODEL || DEFAULTS.model,
    provider: process.env.TRANSCRIPTION_PROVIDER || DEFAULTS.provider,
  };
}
