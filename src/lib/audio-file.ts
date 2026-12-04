import { ALLOWED_AUDIO_FORMATS, type AudioFormat, MAX_AUDIO_FILE_BYTES } from "@/config/audio";
import type { TranscriptionErrorCode } from "./transcription-errors";

export type AudioValidationResult =
  | { ok: true; format: AudioFormat }
  | { ok: false; error: Extract<TranscriptionErrorCode, "empty_file" | "file_too_large" | "unsupported_format"> };

function isAllowedFormat(value: string): value is AudioFormat {
  return (ALLOWED_AUDIO_FORMATS as readonly string[]).includes(value);
}

// Used by both the upload page and the API route, so the rules exist only once.
export function validateAudioFile(file: { name: string; size: number }): AudioValidationResult {
  const name = file.name.trim();
  const dotIndex = name.lastIndexOf(".");
  const extension = dotIndex >= 0 ? name.slice(dotIndex + 1).toLowerCase() : "";

  if (!isAllowedFormat(extension)) return { ok: false, error: "unsupported_format" };
  if (file.size <= 0) return { ok: false, error: "empty_file" };
  if (file.size > MAX_AUDIO_FILE_BYTES) return { ok: false, error: "file_too_large" };
  return { ok: true, format: extension };
}
