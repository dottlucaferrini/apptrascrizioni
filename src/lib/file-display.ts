// Helpers for showing and naming files in the page.

const KILOBYTE = 1024;
const MEGABYTE = 1024 * 1024;
const MAX_BASE_NAME_LENGTH = 100;

// Italian formatting: "40 KB", "2,8 MB".
export function formatFileSize(bytes: number): string {
  if (bytes < MEGABYTE) {
    const kilobytes = bytes === 0 ? 0 : Math.max(1, Math.round(bytes / KILOBYTE));
    return `${kilobytes} KB`;
  }
  return `${(bytes / MEGABYTE).toFixed(1).replace(".", ",")} MB`;
}

// Name of the downloaded text file, derived from the audio file name.
export function transcriptFileName(audioFileName: string): string {
  const trimmed = audioFileName.trim();
  const dotIndex = trimmed.lastIndexOf(".");
  const baseName = (dotIndex >= 0 ? trimmed.slice(0, dotIndex) : trimmed)
    .replace(/[/\\:*?"<>|\u0000-\u001f]/g, "_")
    .slice(0, MAX_BASE_NAME_LENGTH);
  return baseName ? `${baseName}-trascrizione.txt` : "trascrizione.txt";
}
