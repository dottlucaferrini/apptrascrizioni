import { describe, expect, it, vi } from "vitest";
import { TRANSCRIPTION_ERRORS } from "./transcription-errors";
import { requestTranscription } from "./transcription-client";

const file = new File([new Uint8Array(10)], "voice.mp3", { type: "audio/mpeg" });

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

describe("requestTranscription", () => {
  it("posts the file as form data to the API and returns the text", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ text: "Buongiorno" }));

    const result = await requestTranscription(file, fetchMock);

    expect(result).toEqual({ ok: true, text: "Buongiorno" });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/transcribe");
    expect(init.method).toBe("POST");
    expect(init.body).toBeInstanceOf(FormData);
    expect((init.body as FormData).get("file")).toBe(file);
  });

  it("returns the Italian message sent by the API on error", async () => {
    const message = TRANSCRIPTION_ERRORS.service_rejected_audio.message;
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ error: message }, 422));
    await expect(requestTranscription(file, fetchMock)).resolves.toEqual({ ok: false, message });
  });

  it("maps a non-JSON 413 from the hosting platform to the file-too-large message", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("Request Entity Too Large", { status: 413 }));
    await expect(requestTranscription(file, fetchMock)).resolves.toEqual({
      ok: false,
      message: TRANSCRIPTION_ERRORS.file_too_large.message,
    });
  });

  it.each([
    ["a non-JSON error page", new Response("<html>error</html>", { status: 500 })],
    ["JSON without text or error", jsonResponse({ something: "else" })],
    ["an error field that is not a string", jsonResponse({ error: { nested: true } }, 500)],
  ])("falls back to the service-unavailable message for %s", async (_label, response) => {
    const fetchMock = vi.fn().mockResolvedValue(response);
    await expect(requestTranscription(file, fetchMock)).resolves.toEqual({
      ok: false,
      message: TRANSCRIPTION_ERRORS.service_unavailable.message,
    });
  });

  it("returns the connection message when the request cannot be sent", async () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));
    await expect(requestTranscription(file, fetchMock)).resolves.toEqual({
      ok: false,
      message: TRANSCRIPTION_ERRORS.connection_failed.message,
    });
  });
});
