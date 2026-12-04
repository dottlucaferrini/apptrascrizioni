import "server-only";
import type { AudioFormat } from "@/config/audio";
import { getTranscriptionConfig, TRANSCRIPTION_TIMEOUT_MS } from "@/config/transcription";
import type { TranscriptionErrorCode } from "./transcription-errors";

export type TranscriptionResult = {
  text: string;
  audioSeconds?: number;
  costUsd?: number;
  // Provider that actually served the request, to confirm EU routing in the logs.
  servedBy?: string;
};

export class TranscriptionError extends Error {
  constructor(
    readonly code: TranscriptionErrorCode,
    readonly httpStatus?: number,
    detail?: string,
  ) {
    super(detail ?? code);
    this.name = "TranscriptionError";
  }
}

const MAX_DETAIL_LENGTH = 300;

type ServiceResponse = {
  text?: unknown;
  provider?: unknown;
  usage?: { seconds?: unknown; cost?: unknown };
  error?: { message?: unknown; code?: unknown };
};

// Describes an unexpected response by its structure only: the body could hold
// the transcription under another field, and the text must never be logged.
function describeUnexpectedResponse(body: ServiceResponse): string {
  const keys = Object.keys(body).slice(0, 20).join(",");
  const errorMessage = typeof body.error?.message === "string" ? body.error.message : "";
  const errorCode = typeof body.error?.code === "string" || typeof body.error?.code === "number" ? body.error.code : "";
  return `response has no text field; keys=[${keys}]; error=${errorCode} ${errorMessage}`.slice(0, MAX_DETAIL_LENGTH);
}

function errorCodeForStatus(status: number): TranscriptionErrorCode {
  if (status === 401 || status === 403 || status === 404) return "configuration_error";
  if (status === 402) return "service_quota_exceeded";
  if (status === 408) return "service_timeout";
  // 400 can also mean our request format is wrong: the logged detail tells which.
  if (status === 400 || status === 413 || status === 415 || status === 422) return "service_rejected_audio";
  return "service_unavailable";
}

function isTimeout(error: unknown): boolean {
  return error instanceof DOMException && (error.name === "TimeoutError" || error.name === "AbortError");
}

function optionalNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

// Sends the audio to OpenRouter and returns the text. This is the only place
// that knows the request and response format of the transcription service.
export async function transcribeAudio(
  audio: ArrayBuffer,
  format: AudioFormat,
  fetchImpl: typeof fetch = fetch,
): Promise<TranscriptionResult> {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) throw new TranscriptionError("configuration_error", undefined, "OPENROUTER_API_KEY is not set");

  const { apiUrl, model, provider } = getTranscriptionConfig();

  let response: Response;
  try {
    response = await fetchImpl(apiUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        input_audio: { data: Buffer.from(audio).toString("base64"), format },
        provider: { only: [provider], allow_fallbacks: false },
      }),
      signal: AbortSignal.timeout(TRANSCRIPTION_TIMEOUT_MS),
    });
  } catch (error) {
    if (isTimeout(error)) throw new TranscriptionError("service_timeout", undefined, "request timed out");
    throw new TranscriptionError("service_unavailable", undefined, `network error: ${String(error)}`);
  }

  if (!response.ok) {
    const detail = (await response.text().catch(() => "")).slice(0, MAX_DETAIL_LENGTH);
    throw new TranscriptionError(errorCodeForStatus(response.status), response.status, detail);
  }

  let rawBody: string;
  try {
    rawBody = await response.text();
  } catch (error) {
    if (isTimeout(error)) throw new TranscriptionError("service_timeout", undefined, "response timed out");
    throw new TranscriptionError("service_unavailable", response.status, `body read error: ${String(error)}`);
  }

  let payload: unknown;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    throw new TranscriptionError("service_unavailable", response.status, "response is not JSON");
  }

  const body: ServiceResponse = payload !== null && typeof payload === "object" ? payload : {};
  if (typeof body.text !== "string") {
    throw new TranscriptionError("service_unavailable", response.status, describeUnexpectedResponse(body));
  }

  const text = body.text.trim();
  if (!text) throw new TranscriptionError("empty_transcription", response.status);

  const result: TranscriptionResult = { text };
  const audioSeconds = optionalNumber(body.usage?.seconds);
  const costUsd = optionalNumber(body.usage?.cost);
  if (audioSeconds !== undefined) result.audioSeconds = audioSeconds;
  if (costUsd !== undefined) result.costUsd = costUsd;
  if (typeof body.provider === "string") result.servedBy = body.provider.slice(0, 100);
  return result;
}
