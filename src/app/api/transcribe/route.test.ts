import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MAX_AUDIO_FILE_BYTES } from "@/config/audio";
import { TRANSCRIPTION_ERRORS } from "@/lib/transcription-errors";
import { TranscriptionError, transcribeAudio } from "@/lib/openrouter-transcription";
import { POST } from "./route";

vi.mock("@/lib/openrouter-transcription", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/openrouter-transcription")>();
  return { ...original, transcribeAudio: vi.fn() };
});

const transcribeMock = vi.mocked(transcribeAudio);

function uploadRequest(file?: File, headers: Record<string, string> = {}): Request {
  const formData = new FormData();
  if (file) formData.append("file", file);
  return new Request("http://localhost/api/transcribe", { method: "POST", body: formData, headers });
}

function audioFile(name = "voice.mp3", size = 1000): File {
  return new File([new Uint8Array(size)], name, { type: "audio/mpeg" });
}

describe("POST /api/transcribe", () => {
  let logSpy: ReturnType<typeof vi.spyOn>;
  let errorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    transcribeMock.mockReset();
    logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns the transcription and logs a success line without the text", async () => {
    transcribeMock.mockResolvedValue({ text: "Testo segreto", audioSeconds: 12, costUsd: 0.001 });

    const response = await POST(uploadRequest(audioFile()));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ text: "Testo segreto" });
    expect(transcribeMock).toHaveBeenCalledWith(expect.any(ArrayBuffer), "mp3", { signal: expect.any(AbortSignal) });
    expect(logSpy).toHaveBeenCalledTimes(1);
    const logLine = String(logSpy.mock.calls[0][0]);
    const entry = JSON.parse(logLine);
    expect(entry).toMatchObject({
      event: "transcription",
      outcome: "success",
      model: "mistralai/voxtral-mini-transcribe",
      format: "mp3",
      fileBytes: 1000,
      audioSeconds: 12,
      costUsd: 0.001,
    });
    expect(typeof entry.timestamp).toBe("string");
    expect(typeof entry.durationMs).toBe("number");
    expect(logLine).not.toContain("Testo segreto");
    expect(logLine).not.toContain("voice.mp3");
  });

  it.each(["cross-site", "same-site", "none"])("refuses a request sent from another site (Sec-Fetch-Site: %s)", async (site) => {
    const response = await POST(uploadRequest(audioFile(), { "sec-fetch-site": site }));
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: TRANSCRIPTION_ERRORS.forbidden_request.message });
    expect(transcribeMock).not.toHaveBeenCalled();
    expect(JSON.parse(String(errorSpy.mock.calls[0][0]))).toMatchObject({ errorCode: "forbidden_request" });
  });

  it("accepts a request sent from the app's own page (Sec-Fetch-Site: same-origin)", async () => {
    transcribeMock.mockResolvedValue({ text: "ok" });
    const response = await POST(uploadRequest(audioFile(), { "sec-fetch-site": "same-origin" }));
    expect(response.status).toBe(200);
  });

  it("logs a cancelled request when the user leaves during the transcription", async () => {
    transcribeMock.mockRejectedValue(new TranscriptionError("request_cancelled", undefined, "client disconnected"));
    await POST(uploadRequest(audioFile()));
    expect(JSON.parse(String(errorSpy.mock.calls[0][0]))).toMatchObject({ errorCode: "request_cancelled" });
  });

  it("rejects a request without a file", async () => {
    const response = await POST(uploadRequest());
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: TRANSCRIPTION_ERRORS.missing_file.message });
    expect(transcribeMock).not.toHaveBeenCalled();
  });

  it("rejects a body that is not form data", async () => {
    const request = new Request("http://localhost/api/transcribe", {
      method: "POST",
      body: "not form data",
      headers: { "content-type": "text/plain" },
    });
    const response = await POST(request);
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: TRANSCRIPTION_ERRORS.missing_file.message });
  });

  it("rejects an unsupported format", async () => {
    const response = await POST(uploadRequest(audioFile("document.pdf")));
    expect(response.status).toBe(415);
    expect(await response.json()).toEqual({ error: TRANSCRIPTION_ERRORS.unsupported_format.message });
    expect(transcribeMock).not.toHaveBeenCalled();
  });

  it("rejects an empty file", async () => {
    const response = await POST(uploadRequest(audioFile("voice.mp3", 0)));
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: TRANSCRIPTION_ERRORS.empty_file.message });
  });

  it("does not log the file name when validation fails", async () => {
    await POST(uploadRequest(audioFile("private-meeting.pdf")));
    expect(errorSpy).toHaveBeenCalledTimes(1);
    expect(String(errorSpy.mock.calls[0][0])).not.toContain("private-meeting");
  });

  it.each(["", "not-a-number"])("still checks the file size when content-length is %j", async (value) => {
    const response = await POST(uploadRequest(audioFile("voice.mp3", MAX_AUDIO_FILE_BYTES + 1), { "content-length": value }));
    expect(response.status).toBe(413);
    expect(transcribeMock).not.toHaveBeenCalled();
  });

  it("rejects a file over the limit", async () => {
    const response = await POST(uploadRequest(audioFile("voice.mp3", MAX_AUDIO_FILE_BYTES + 1)));
    expect(response.status).toBe(413);
    expect(await response.json()).toEqual({ error: TRANSCRIPTION_ERRORS.file_too_large.message });
    expect(transcribeMock).not.toHaveBeenCalled();
  });

  it("rejects early when the declared body size is far over the limit", async () => {
    const request = uploadRequest(audioFile(), { "content-length": String(10 * 1024 * 1024) });
    const response = await POST(request);
    expect(response.status).toBe(413);
    expect(transcribeMock).not.toHaveBeenCalled();
  });

  it("returns the Italian message and logs the error code when the service fails", async () => {
    transcribeMock.mockRejectedValue(new TranscriptionError("service_unavailable", 503, "upstream down"));

    const response = await POST(uploadRequest(audioFile()));

    expect(response.status).toBe(TRANSCRIPTION_ERRORS.service_unavailable.status);
    expect(await response.json()).toEqual({ error: TRANSCRIPTION_ERRORS.service_unavailable.message });
    expect(errorSpy).toHaveBeenCalledTimes(1);
    const entry = JSON.parse(String(errorSpy.mock.calls[0][0]));
    expect(entry).toMatchObject({
      event: "transcription",
      outcome: "error",
      errorCode: "service_unavailable",
      upstreamStatus: 503,
      detail: "upstream down",
    });
  });

  it("treats an unexpected exception as service_unavailable without leaking details", async () => {
    transcribeMock.mockRejectedValue(new Error("internal stack detail"));

    const response = await POST(uploadRequest(audioFile()));

    expect(response.status).toBe(TRANSCRIPTION_ERRORS.service_unavailable.status);
    const body = await response.json();
    expect(body).toEqual({ error: TRANSCRIPTION_ERRORS.service_unavailable.message });
    expect(JSON.stringify(body)).not.toContain("internal stack detail");
  });
});
