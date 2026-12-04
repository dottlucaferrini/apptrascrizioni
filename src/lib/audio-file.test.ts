import { describe, expect, it } from "vitest";
import { APPROX_MAX_AUDIO_MINUTES, MAX_AUDIO_FILE_BYTES } from "@/config/audio";
import { validateAudioFile } from "./audio-file";

describe("validateAudioFile", () => {
  it.each([
    ["voice.mp3", "mp3"],
    ["voice.m4a", "m4a"],
    ["voice.wav", "wav"],
    ["voice.webm", "webm"],
    ["voice.ogg", "ogg"],
  ])("accepts %s and returns format %s", (name, format) => {
    expect(validateAudioFile({ name, size: 1000 })).toEqual({ ok: true, format });
  });

  it("ignores the case of the extension", () => {
    expect(validateAudioFile({ name: "VOICE.MP3", size: 1000 })).toEqual({ ok: true, format: "mp3" });
  });

  it("uses only the last extension", () => {
    expect(validateAudioFile({ name: "notes.txt.mp3", size: 1000 })).toEqual({ ok: true, format: "mp3" });
    expect(validateAudioFile({ name: "voice.mp3.exe", size: 1000 })).toEqual({
      ok: false,
      error: "unsupported_format",
    });
  });

  it.each(["document.pdf", "voice", "voice.", ".mp3x", ""])("rejects unsupported name %j", (name) => {
    expect(validateAudioFile({ name, size: 1000 })).toEqual({ ok: false, error: "unsupported_format" });
  });

  it("rejects an empty file", () => {
    expect(validateAudioFile({ name: "voice.mp3", size: 0 })).toEqual({ ok: false, error: "empty_file" });
  });

  it("accepts a file exactly at the size limit", () => {
    expect(validateAudioFile({ name: "voice.mp3", size: MAX_AUDIO_FILE_BYTES })).toEqual({
      ok: true,
      format: "mp3",
    });
  });

  it("rejects a file one byte over the size limit", () => {
    expect(validateAudioFile({ name: "voice.mp3", size: MAX_AUDIO_FILE_BYTES + 1 })).toEqual({
      ok: false,
      error: "file_too_large",
    });
  });

  it("ignores spaces around the file name", () => {
    expect(validateAudioFile({ name: " voice.mp3 ", size: 1000 })).toEqual({ ok: true, format: "mp3" });
  });

  it("sets the size limit to 4 MiB, about 4 minutes of mp3 at 128 kbit/s", () => {
    expect(MAX_AUDIO_FILE_BYTES).toBe(4 * 1024 * 1024);
    expect(APPROX_MAX_AUDIO_MINUTES).toBe(4);
  });
});
