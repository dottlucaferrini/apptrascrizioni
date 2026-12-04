import { MAX_AUDIO_FILE_BYTES } from "@/config/audio";
import { getTranscriptionConfig } from "@/config/transcription";
import { validateAudioFile } from "@/lib/audio-file";
import { TranscriptionError, transcribeAudio } from "@/lib/openrouter-transcription";
import { TRANSCRIPTION_ERRORS, type TranscriptionErrorCode } from "@/lib/transcription-errors";

// The service call times out after 100 s; leave margin for reading the upload.
export const maxDuration = 120;

// Room for the multipart envelope around the file.
const MAX_REQUEST_BYTES = MAX_AUDIO_FILE_BYTES + 64 * 1024;

type LogFields = Record<string, string | number | undefined>;

// One JSON line per request in the Vercel logs (docs/decisions.md, D4).
// Never logs the file name or the transcribed text.
function logTranscription(outcome: "success" | "error", fields: LogFields) {
  const line = JSON.stringify({
    event: "transcription",
    timestamp: new Date().toISOString(),
    outcome,
    model: getTranscriptionConfig().model,
    ...fields,
  });
  if (outcome === "success") console.log(line);
  else console.error(line);
}

function errorResponse(code: TranscriptionErrorCode): Response {
  const { status, message } = TRANSCRIPTION_ERRORS[code];
  return Response.json({ error: message }, { status });
}

export async function POST(request: Request): Promise<Response> {
  const startedAt = Date.now();
  const fail = (code: TranscriptionErrorCode, fields: LogFields = {}) => {
    logTranscription("error", { errorCode: code, durationMs: Date.now() - startedAt, ...fields });
    return errorResponse(code);
  };

  // Browsers mark requests sent by other sites: only the app's own page may start a
  // paid transcription. Clients that send no such header (scripts) pass this check.
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite !== null && fetchSite !== "same-origin") return fail("forbidden_request", { fetchSite });

  // Early rejection when the size is declared. Without a valid Content-Length the
  // body is read in full: on Vercel the platform itself caps it at 4.5 MB.
  const declaredBytes = Number(request.headers.get("content-length"));
  if (declaredBytes > MAX_REQUEST_BYTES) return fail("file_too_large", { requestBytes: declaredBytes });

  let file: FormDataEntryValue | null;
  try {
    file = (await request.formData()).get("file");
  } catch {
    return fail("missing_file");
  }
  if (!(file instanceof File)) return fail("missing_file");

  const validation = validateAudioFile(file);
  if (!validation.ok) return fail(validation.error, { fileBytes: file.size });

  const fileFields = { format: validation.format, fileBytes: file.size };
  try {
    const result = await transcribeAudio(await file.arrayBuffer(), validation.format, { signal: request.signal });
    logTranscription("success", {
      ...fileFields,
      durationMs: Date.now() - startedAt,
      audioSeconds: result.audioSeconds,
      costUsd: result.costUsd,
    });
    return Response.json({ text: result.text });
  } catch (error) {
    if (error instanceof TranscriptionError) {
      return fail(error.code, { ...fileFields, upstreamStatus: error.httpStatus, detail: error.message });
    }
    return fail("service_unavailable", { ...fileFields, detail: String(error).slice(0, 300) });
  }
}
