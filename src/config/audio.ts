// Upload rules shared by the browser and the server.

// Vercel accepts request bodies up to 4.5 MB: 4 MiB leaves room for the
// multipart envelope (see docs/decisions.md, D2).
export const MAX_AUDIO_FILE_MEGABYTES = 4;
export const MAX_AUDIO_FILE_BYTES = MAX_AUDIO_FILE_MEGABYTES * 1024 * 1024;

// Rough duration that fits in the limit, for user messages (mp3 at 128 kbit/s).
const TYPICAL_BYTES_PER_SECOND = 128_000 / 8;
export const APPROX_MAX_AUDIO_MINUTES = Math.floor(MAX_AUDIO_FILE_BYTES / TYPICAL_BYTES_PER_SECOND / 60);

export const ALLOWED_AUDIO_FORMATS = ["mp3", "m4a", "wav", "webm", "ogg"] as const;

export type AudioFormat = (typeof ALLOWED_AUDIO_FORMATS)[number];
