import { TRANSCRIPTION_ERRORS } from "./transcription-errors";

export type TranscriptionOutcome = { ok: true; text: string } | { ok: false; message: string };

async function readJson(response: Response): Promise<Record<string, unknown> | null> {
  try {
    const body: unknown = await response.json();
    return body !== null && typeof body === "object" ? (body as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

// Sends the audio file to our API and turns any answer into text or an Italian message.
export async function requestTranscription(
  file: File,
  fetchImpl: typeof fetch = fetch,
): Promise<TranscriptionOutcome> {
  const formData = new FormData();
  formData.append("file", file);

  let response: Response;
  try {
    response = await fetchImpl("/api/transcribe", { method: "POST", body: formData });
  } catch {
    return { ok: false, message: TRANSCRIPTION_ERRORS.connection_failed.message };
  }

  const body = await readJson(response);
  if (response.ok && typeof body?.text === "string") return { ok: true, text: body.text };
  if (typeof body?.error === "string") return { ok: false, message: body.error };
  // The hosting platform rejects oversized uploads with its own non-JSON 413.
  if (response.status === 413) return { ok: false, message: TRANSCRIPTION_ERRORS.file_too_large.message };
  return { ok: false, message: TRANSCRIPTION_ERRORS.service_unavailable.message };
}
