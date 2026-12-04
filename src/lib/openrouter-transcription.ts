import "server-only";
import type { AudioFormat } from "@/config/audio";
import { getTranscriptionConfig, isAllowedApiUrl, TRANSCRIPTION_TIMEOUT_MS } from "@/config/transcription";
import type { TranscriptionErrorCode } from "./transcription-errors";

export type TranscribeOptions = {
  fetchImpl?: typeof fetch;
  // Aborted when the user leaves the page: stops the service call too.
  signal?: AbortSignal;
};

export type TranscriptionResult = {
  text: string;
  audioSeconds?: number;
  costUsd?: number;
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
  usage?: { seconds?: unknown; cost?: unknown };
  error?: { message?: unknown; code?: unknown };
};

function describeServiceError(body: ServiceResponse): string {
  const errorMessage = typeof body.error?.message === "string" ? body.error.message : "";
  const errorCode = typeof body.error?.code === "string" || typeof body.error?.code === "number" ? body.error.code : "";
  return `${errorCode} ${errorMessage}`;
}

// Describes an unexpected response by its structure only: the body could hold
// the transcription under another field, and the text must never be logged.
function describeUnexpectedResponse(body: ServiceResponse): string {
  const keys = Object.keys(body).slice(0, 20).join(",");
  return `response has no text field; keys=[${keys}]; error=${describeServiceError(body)}`.slice(0, MAX_DETAIL_LENGTH);
}

// Describes a failed response by its error code and message only: the raw body
// could echo part of the request (the audio).
function describeFailedResponse(rawBody: string): string {
  let payload: unknown;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return `non-JSON error body (${Buffer.byteLength(rawBody)} bytes)`;
  }
  const body: ServiceResponse = payload !== null && typeof payload === "object" ? payload : {};
  return `error=${describeServiceError(body)}`.slice(0, MAX_DETAIL_LENGTH);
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

// Maps an abort to the right reason: the user left (whatever error the framework
// used to abort, e.g. Next.js ResponseAborted), or the service took too long.
function abortError(callerSignal: AbortSignal | undefined, stage: string, error: unknown): TranscriptionError | null {
  if (callerSignal?.aborted) return new TranscriptionError("request_cancelled", undefined, `client disconnected (${stage})`);
  if (isTimeout(error)) return new TranscriptionError("service_timeout", undefined, `${stage} timed out`);
  return null;
}

function optionalNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

// Sends the audio to OpenRouter and returns the text. This is the only place
// that knows the request and response format of the transcription service.
export async function transcribeAudio(
  audio: ArrayBuffer,
  format: AudioFormat,
  { fetchImpl = fetch, signal: callerSignal }: TranscribeOptions = {},
): Promise<TranscriptionResult> {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) throw new TranscriptionError("configuration_error", undefined, "OPENROUTER_API_KEY is not set");

  const { apiUrl, model, provider } = getTranscriptionConfig();
  if (!isAllowedApiUrl(apiUrl)) {
    throw new TranscriptionError("configuration_error", undefined, "TRANSCRIPTION_API_URL is not an OpenRouter URL");
  }
  const timeout = AbortSignal.timeout(TRANSCRIPTION_TIMEOUT_MS);
  const signal = callerSignal ? AbortSignal.any([callerSignal, timeout]) : timeout;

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
      // Never re-send the key and the audio to another address.
      redirect: "error",
      signal,
    });
  } catch (error) {
    throw abortError(callerSignal, "request", error) ??
      new TranscriptionError("service_unavailable", undefined, `network error: ${String(error)}`);
  }

  if (!response.ok) {
    let errorBody = "";
    try {
      errorBody = await response.text();
    } catch (error) {
      const aborted = abortError(callerSignal, "error response", error);
      if (aborted) throw aborted;
    }
    throw new TranscriptionError(errorCodeForStatus(response.status), response.status, describeFailedResponse(errorBody));
  }

  let rawBody: string;
  try {
    rawBody = await response.text();
  } catch (error) {
    throw abortError(callerSignal, "response", error) ??
      new TranscriptionError("service_unavailable", response.status, `body read error: ${String(error)}`);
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
  return result;
}
