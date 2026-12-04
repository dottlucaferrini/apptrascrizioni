import { describe, expect, it } from "vitest";
import { formatFileSize, transcriptFileName } from "./file-display";

describe("formatFileSize", () => {
  it.each([
    [0, "0 KB"],
    [500, "1 KB"],
    [41_213, "40 KB"],
    [1024 * 1024, "1,0 MB"],
    [2.8 * 1024 * 1024, "2,8 MB"],
    [4 * 1024 * 1024, "4,0 MB"],
  ])("formats %i bytes as %s", (bytes, expected) => {
    expect(formatFileSize(bytes)).toBe(expected);
  });
});

describe("transcriptFileName", () => {
  it("replaces the audio extension with -trascrizione.txt", () => {
    expect(transcriptFileName("riunione.m4a")).toBe("riunione-trascrizione.txt");
  });

  it("keeps inner dots and only drops the last extension", () => {
    expect(transcriptFileName("verbale.2026.12.mp3")).toBe("verbale.2026.12-trascrizione.txt");
  });

  it("replaces characters that are unsafe in file names", () => {
    expect(transcriptFileName('a/b\\c:d*e?f"g<h>i|j.mp3')).toBe("a_b_c_d_e_f_g_h_i_j-trascrizione.txt");
  });

  it("falls back to a default name when nothing usable is left", () => {
    expect(transcriptFileName(".mp3")).toBe("trascrizione.txt");
    expect(transcriptFileName("   ")).toBe("trascrizione.txt");
  });

  it("limits very long names", () => {
    const name = transcriptFileName(`${"a".repeat(300)}.mp3`);
    expect(name).toBe(`${"a".repeat(100)}-trascrizione.txt`);
  });
});
