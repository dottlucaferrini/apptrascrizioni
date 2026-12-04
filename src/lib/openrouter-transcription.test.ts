import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TranscriptionError, transcribeAudio } from "./openrouter-transcription";

const audio = new TextEncoder().encode("fake audio bytes").buffer as ArrayBuffer;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

async function expectErrorCode(promise: Promise<unknown>, code: string) {
  await expect(promise).rejects.toBeInstanceOf(TranscriptionError);
  await expect(promise).rejects.toMatchObject({ code });
}

describe("transcribeAudio", () => {
  beforeEach(() => {
    vi.stubEnv("OPENROUTER_API_KEY", "test-key");
    vi.stubEnv("TRANSCRIPTION_MODEL", "");
    vi.stubEnv("TRANSCRIPTION_API_URL", "");
    vi.stubEnv("TRANSCRIPTION_PROVIDER", "");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("sends the audio as base64 JSON with model and provider, and returns text, cost and seconds", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({
        text: "  Buongiorno a tutti.  ",
        provider: "Mistral",
        usage: { seconds: 9.2, cost: 0.000508 },
      }),
    );

    const result = await transcribeAudio(audio, "mp3", fetchMock);

    expect(result).toEqual({
      text: "Buongiorno a tutti.",
      audioSeconds: 9.2,
      costUsd: 0.000508,
      servedBy: "Mistral",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://openrouter.ai/api/v1/audio/transcriptions");
    expect(init.method).toBe("POST");
    expect(init.headers.Authorization).toBe("Bearer test-key");
    expect(init.headers["Content-Type"]).toBe("application/json");
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(JSON.parse(init.body)).toEqual({
      model: "mistralai/voxtral-mini-transcribe",
      input_audio: { data: Buffer.from("fake audio bytes").toString("base64"), format: "mp3" },
      provider: { only: ["mistral"], allow_fallbacks: false },
    });
  });

  it("reads model, URL and provider from environment variables when set", async () => {
    vi.stubEnv("TRANSCRIPTION_MODEL", "other/model");
    vi.stubEnv("TRANSCRIPTION_API_URL", "https://eu.openrouter.ai/api/v1/audio/transcriptions");
    vi.stubEnv("TRANSCRIPTION_PROVIDER", "other-provider");
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ text: "ok" }));

    await transcribeAudio(audio, "wav", fetchMock);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://eu.openrouter.ai/api/v1/audio/transcriptions");
    const body = JSON.parse(init.body);
    expect(body.model).toBe("other/model");
    expect(body.provider).toEqual({ only: ["other-provider"], allow_fallbacks: false });
  });

  it("omits usage fields when the service does not return them", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ text: "ciao" }));
    await expect(transcribeAudio(audio, "mp3", fetchMock)).resolves.toEqual({ text: "ciao" });
  });

  it("fails with configuration_error and makes no call when the API key is missing", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "");
    const fetchMock = vi.fn();
    await expectErrorCode(transcribeAudio(audio, "mp3", fetchMock), "configuration_error");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    [400, "service_rejected_audio"],
    [401, "configuration_error"],
    [402, "service_quota_exceeded"],
    [403, "configuration_error"],
    [404, "configuration_error"],
    [408, "service_timeout"],
    [413, "service_rejected_audio"],
    [415, "service_rejected_audio"],
    [422, "service_rejected_audio"],
    [429, "service_unavailable"],
    [500, "service_unavailable"],
    [503, "service_unavailable"],
  ])("maps HTTP %i to %s and keeps the status", async (status, code) => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ error: { message: "boom" } }, status));
    const promise = transcribeAudio(audio, "mp3", fetchMock);
    await expectErrorCode(promise, code);
    await expect(promise).rejects.toMatchObject({ httpStatus: status });
  });

  it("maps a network failure to service_unavailable", async () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError("fetch failed"));
    await expectErrorCode(transcribeAudio(audio, "mp3", fetchMock), "service_unavailable");
  });

  it("maps a timeout to service_timeout", async () => {
    const fetchMock = vi.fn().mockRejectedValue(new DOMException("timed out", "TimeoutError"));
    await expectErrorCode(transcribeAudio(audio, "mp3", fetchMock), "service_timeout");
  });

  it("maps a response without text to service_unavailable and keeps the body in the detail", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ error: { message: "bad input_audio" } }));
    const promise = transcribeAudio(audio, "mp3", fetchMock);
    await expectErrorCode(promise, "service_unavailable");
    await expect(promise).rejects.toThrow(/bad input_audio/);
  });

  it("never puts transcribed text from an unexpected response shape in the error detail", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ transcript: "Testo segreto" }));
    const promise = transcribeAudio(audio, "mp3", fetchMock);
    await expectErrorCode(promise, "service_unavailable");
    await expect(promise).rejects.toThrow(/keys=\[transcript\]/);
    await expect(promise).rejects.not.toThrow(/Testo segreto/);
  });

  it.each([null, 42, "text"])("maps a non-object JSON payload %j to service_unavailable", async (payload) => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(payload));
    await expectErrorCode(transcribeAudio(audio, "mp3", fetchMock), "service_unavailable");
  });

  it("maps a timeout while reading the response body to service_timeout", async () => {
    const response = new Response("{}", { status: 200 });
    vi.spyOn(response, "text").mockRejectedValue(new DOMException("timed out", "TimeoutError"));
    const fetchMock = vi.fn().mockResolvedValue(response);
    await expectErrorCode(transcribeAudio(audio, "mp3", fetchMock), "service_timeout");
  });

  it("maps a non-JSON response to service_unavailable", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("<html>", { status: 200 }));
    await expectErrorCode(transcribeAudio(audio, "mp3", fetchMock), "service_unavailable");
  });

  it("maps a blank transcription to empty_transcription", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ text: "   " }));
    await expectErrorCode(transcribeAudio(audio, "mp3", fetchMock), "empty_transcription");
  });
});
