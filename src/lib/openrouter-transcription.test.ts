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
        usage: { seconds: 9.2, cost: 0.000508 },
      }),
    );

    const result = await transcribeAudio(audio, "mp3", { fetchImpl: fetchMock });

    expect(result).toEqual({
      text: "Buongiorno a tutti.",
      audioSeconds: 9.2,
      costUsd: 0.000508,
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

    await transcribeAudio(audio, "wav", { fetchImpl: fetchMock });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://eu.openrouter.ai/api/v1/audio/transcriptions");
    const body = JSON.parse(init.body);
    expect(body.model).toBe("other/model");
    expect(body.provider).toEqual({ only: ["other-provider"], allow_fallbacks: false });
  });

  it.each([
    "https://example.com/api/v1/audio/transcriptions",
    "http://openrouter.ai/api/v1/audio/transcriptions",
    "https://openrouter.ai.example.com/api/v1/audio/transcriptions",
    "https://user:pass@openrouter.ai/api/v1/audio/transcriptions",
    "https://openrouter.ai:8443/api/v1/audio/transcriptions",
    "https://openrouter.ai./api/v1/audio/transcriptions",
    "https://openrouter.ai@evil.example/api/v1/audio/transcriptions",
    "not a url",
  ])("refuses to send the key to a URL outside OpenRouter: %s", async (url) => {
    vi.stubEnv("TRANSCRIPTION_API_URL", url);
    const fetchMock = vi.fn();
    await expectErrorCode(transcribeAudio(audio, "mp3", { fetchImpl: fetchMock }), "configuration_error");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("accepts the OpenRouter host written in uppercase", async () => {
    vi.stubEnv("TRANSCRIPTION_API_URL", "https://EU.OPENROUTER.AI/api/v1/audio/transcriptions");
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ text: "ok" }));
    await transcribeAudio(audio, "mp3", { fetchImpl: fetchMock });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("never follows redirects, so the key and audio cannot be re-sent elsewhere", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ text: "ok" }));
    await transcribeAudio(audio, "mp3", { fetchImpl: fetchMock });
    expect(fetchMock.mock.calls[0][1].redirect).toBe("error");
  });

  it("aborts the service call when the user leaves, and reports request_cancelled whatever the abort reason (Next.js ResponseAborted)", async () => {
    const controller = new AbortController();
    class ResponseAborted extends Error {}
    const fetchMock = vi.fn((_url: string | URL | Request, init?: RequestInit) => {
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
      });
    });
    const promise = transcribeAudio(audio, "mp3", { fetchImpl: fetchMock, signal: controller.signal });
    controller.abort(new ResponseAborted());
    await expectErrorCode(promise, "request_cancelled");
  });

  it("reports service_timeout, not request_cancelled, when the service is slow and the user is still there", async () => {
    const controller = new AbortController();
    const fetchMock = vi.fn().mockRejectedValue(new DOMException("timed out", "TimeoutError"));
    await expectErrorCode(
      transcribeAudio(audio, "mp3", { fetchImpl: fetchMock, signal: controller.signal }),
      "service_timeout",
    );
  });

  it("reports request_cancelled when the user leaves while an error response is being read", async () => {
    const controller = new AbortController();
    const response = new Response("{}", { status: 502 });
    vi.spyOn(response, "text").mockImplementation(() => {
      controller.abort();
      return Promise.reject(new Error("ResponseAborted"));
    });
    const fetchMock = vi.fn().mockResolvedValue(response);
    await expectErrorCode(
      transcribeAudio(audio, "mp3", { fetchImpl: fetchMock, signal: controller.signal }),
      "request_cancelled",
    );
  });

  it("keeps only the error code and message of a failed response in the error detail, never the raw body", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({ error: { code: 400, message: "invalid audio" }, input_audio: { data: "AUDIOBASE64" } }, 400),
    );
    const promise = transcribeAudio(audio, "mp3", { fetchImpl: fetchMock });
    await expectErrorCode(promise, "service_rejected_audio");
    await expect(promise).rejects.toThrow(/400 invalid audio/);
    await expect(promise).rejects.not.toThrow(/AUDIOBASE64/);
  });

  it("keeps only the size of a failed response that is not JSON in the error detail", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("<html>secret page</html>", { status: 502 }));
    const promise = transcribeAudio(audio, "mp3", { fetchImpl: fetchMock });
    await expectErrorCode(promise, "service_unavailable");
    await expect(promise).rejects.toThrow(/non-JSON error body \(24 bytes\)/);
    await expect(promise).rejects.not.toThrow(/secret page/);
  });

  it("omits usage fields when the service does not return them", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ text: "ciao" }));
    await expect(transcribeAudio(audio, "mp3", { fetchImpl: fetchMock })).resolves.toEqual({ text: "ciao" });
  });

  it("fails with configuration_error and makes no call when the API key is missing", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "");
    const fetchMock = vi.fn();
    await expectErrorCode(transcribeAudio(audio, "mp3", { fetchImpl: fetchMock }), "configuration_error");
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
    const promise = transcribeAudio(audio, "mp3", { fetchImpl: fetchMock });
    await expectErrorCode(promise, code);
    await expect(promise).rejects.toMatchObject({ httpStatus: status });
  });

  it("maps a network failure to service_unavailable", async () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError("fetch failed"));
    await expectErrorCode(transcribeAudio(audio, "mp3", { fetchImpl: fetchMock }), "service_unavailable");
  });

  it("maps a timeout to service_timeout", async () => {
    const fetchMock = vi.fn().mockRejectedValue(new DOMException("timed out", "TimeoutError"));
    await expectErrorCode(transcribeAudio(audio, "mp3", { fetchImpl: fetchMock }), "service_timeout");
  });

  it("maps a response without text to service_unavailable and keeps the body in the detail", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ error: { message: "bad input_audio" } }));
    const promise = transcribeAudio(audio, "mp3", { fetchImpl: fetchMock });
    await expectErrorCode(promise, "service_unavailable");
    await expect(promise).rejects.toThrow(/bad input_audio/);
  });

  it("never puts transcribed text from an unexpected response shape in the error detail", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ transcript: "Testo segreto" }));
    const promise = transcribeAudio(audio, "mp3", { fetchImpl: fetchMock });
    await expectErrorCode(promise, "service_unavailable");
    await expect(promise).rejects.toThrow(/keys=\[transcript\]/);
    await expect(promise).rejects.not.toThrow(/Testo segreto/);
  });

  it.each([null, 42, "text"])("maps a non-object JSON payload %j to service_unavailable", async (payload) => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(payload));
    await expectErrorCode(transcribeAudio(audio, "mp3", { fetchImpl: fetchMock }), "service_unavailable");
  });

  it("maps a timeout while reading the response body to service_timeout", async () => {
    const response = new Response("{}", { status: 200 });
    vi.spyOn(response, "text").mockRejectedValue(new DOMException("timed out", "TimeoutError"));
    const fetchMock = vi.fn().mockResolvedValue(response);
    await expectErrorCode(transcribeAudio(audio, "mp3", { fetchImpl: fetchMock }), "service_timeout");
  });

  it("maps a non-JSON response to service_unavailable", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("<html>", { status: 200 }));
    await expectErrorCode(transcribeAudio(audio, "mp3", { fetchImpl: fetchMock }), "service_unavailable");
  });

  it("maps a blank transcription to empty_transcription", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ text: "   " }));
    await expectErrorCode(transcribeAudio(audio, "mp3", { fetchImpl: fetchMock }), "empty_transcription");
  });
});
