"use client";

import { type ChangeEvent, useEffect, useRef, useState } from "react";
import { ALLOWED_AUDIO_FORMATS, APPROX_MAX_AUDIO_MINUTES, MAX_AUDIO_FILE_MEGABYTES } from "@/config/audio";
import { validateAudioFile } from "@/lib/audio-file";
import { formatFileSize, transcriptFileName } from "@/lib/file-display";
import { requestTranscription } from "@/lib/transcription-client";
import { TRANSCRIPTION_ERRORS } from "@/lib/transcription-errors";
import styles from "./transcriber.module.css";

type Status = "idle" | "transcribing" | "done";

const FILE_INPUT_ID = "audio-file";
const ACCEPTED_FILES = ALLOWED_AUDIO_FORMATS.map((format) => `.${format}`).join(",");
const COPY_FEEDBACK_MS = 2500;
const NBSP = " ";

const TEXTS = {
  intro: "Carica un file audio e ottieni il testo.",
  limits: `Formati: ${ALLOWED_AUDIO_FORMATS.join(", ")}. Massimo ${MAX_AUDIO_FILE_MEGABYTES}${NBSP}MB (circa ${APPROX_MAX_AUDIO_MINUTES}${NBSP}minuti in mp3).`,
  chooseFile: "Scegli file audio",
  changeFile: "Cambia file",
  transcribe: "Trascrivi",
  transcribing: "Trascrizione in corso…",
  transcribingHint: "Può richiedere fino a un minuto. Non chiudere la pagina.",
  transcriptionDone: "Trascrizione completata.",
  notSavedWarning: "Il testo non viene salvato: copialo o scaricalo prima di chiudere la pagina.",
  transcriptLabel: "Testo trascritto",
  copy: "Copia",
  copied: "Copiato ✓",
  copiedAnnouncement: "Testo copiato.",
  downloadedAnnouncement: "File scaricato.",
  download: "Scarica .txt",
  newTranscription: "Nuova trascrizione",
  copyFailed: "Copia non riuscita. Seleziona il testo e copialo a mano.",
  confirmDiscard: "Il testo non è stato copiato né scaricato e andrà perso. Vuoi continuare?",
};

export function Transcriber() {
  const [file, setFile] = useState<File | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>("idle");
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSaved, setIsSaved] = useState(false);
  const [showCopied, setShowCopied] = useState(false);
  // Text for the screen-reader live region: set once per action, never re-announced.
  const [announcement, setAnnouncement] = useState("");
  const audioUrlRef = useRef<string | null>(null);
  const transcribeButtonRef = useRef<HTMLButtonElement>(null);
  const transcriptRef = useRef<HTMLDivElement>(null);

  const hasUnsavedWork = status === "transcribing" || (status === "done" && !isSaved);

  // D13: ask before leaving while a transcription is running or its text was not saved.
  // Note: iOS Safari ignores this event; the on-screen notice covers that case.
  useEffect(() => {
    if (!hasUnsavedWork) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [hasUnsavedWork]);

  // Keep keyboard and screen-reader users on the next useful control.
  useEffect(() => {
    if (status === "done") transcriptRef.current?.focus();
    else if (status === "idle" && file) transcribeButtonRef.current?.focus();
  }, [status, file]);

  useEffect(() => () => replaceAudioUrl(null), []);

  useEffect(() => {
    if (!showCopied) return;
    const timer = setTimeout(() => setShowCopied(false), COPY_FEEDBACK_MS);
    return () => clearTimeout(timer);
  }, [showCopied]);

  function replaceAudioUrl(nextFile: File | null) {
    if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
    audioUrlRef.current = nextFile ? URL.createObjectURL(nextFile) : null;
    setAudioUrl(audioUrlRef.current);
  }

  function reset() {
    replaceAudioUrl(null);
    setFile(null);
    setStatus("idle");
    setText("");
    setError(null);
    setIsSaved(false);
    setShowCopied(false);
    setAnnouncement("");
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0];
    // Allow choosing the same file again later.
    event.target.value = "";
    if (!selected) return;

    const validation = validateAudioFile(selected);
    if (!validation.ok) {
      setError(TRANSCRIPTION_ERRORS[validation.error].message);
      return;
    }
    setError(null);
    setFile(selected);
    replaceAudioUrl(selected);
  }

  async function handleTranscribe() {
    if (!file || status === "transcribing") return;
    setError(null);
    setStatus("transcribing");
    setAnnouncement(TEXTS.transcribing);
    const outcome = await requestTranscription(file);
    if (outcome.ok) {
      setText(outcome.text);
      setIsSaved(false);
      setStatus("done");
      setAnnouncement(TEXTS.transcriptionDone);
    } else {
      // The error itself is announced by its role="alert".
      setError(outcome.message);
      setStatus("idle");
      setAnnouncement("");
    }
  }

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(text);
      setError(null);
      setIsSaved(true);
      setShowCopied(true);
      setAnnouncement(TEXTS.copiedAnnouncement);
    } catch {
      setError(TEXTS.copyFailed);
    }
  }

  function handleDownload() {
    if (!file) return;
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = transcriptFileName(file.name);
    document.body.append(link);
    link.click();
    link.remove();
    // Safari starts the download asynchronously: revoke the URL later.
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setError(null);
    setIsSaved(true);
    setAnnouncement(TEXTS.downloadedAnnouncement);
  }

  function handleNewTranscription() {
    if (hasUnsavedWork && !window.confirm(TEXTS.confirmDiscard)) return;
    reset();
  }

  return (
    <div className={styles.transcriber}>
      {status === "done" ? (
        <section className={styles.result}>
          <p className={styles.notice}>{TEXTS.notSavedWarning}</p>
          <div
            ref={transcriptRef}
            className={styles.transcript}
            role="region"
            aria-label={TEXTS.transcriptLabel}
            tabIndex={0}
          >
            {text}
          </div>
        </section>
      ) : (
        <section className={styles.upload}>
          {!file && (
            <>
              <p className={styles.intro}>{TEXTS.intro}</p>
              <p className={styles.limits}>{TEXTS.limits}</p>
            </>
          )}
          {file && audioUrl && (
            <div className={styles.fileCard}>
              <p className={styles.fileName}>{file.name}</p>
              <p className={styles.fileSize}>{formatFileSize(file.size)}</p>
              <audio className={styles.player} controls src={audioUrl} preload="metadata" />
            </div>
          )}
          {status === "transcribing" && (
            <div className={styles.progress}>
              <span className={styles.spinner} aria-hidden="true" />
              <div>
                <p className={styles.progressTitle}>{TEXTS.transcribing}</p>
                <p className={styles.progressHint}>{TEXTS.transcribingHint}</p>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Always rendered so screen readers announce changes. */}
      <p className={styles.visuallyHidden} aria-live="polite">
        {announcement}
      </p>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}

      {/* Rendered once, outside the state branches, so it is never remounted. */}
      <input
        id={FILE_INPUT_ID}
        className={styles.hiddenInput}
        type="file"
        accept={ACCEPTED_FILES}
        onChange={handleFileChange}
        disabled={status !== "idle"}
      />
      <div className={styles.actions}>
        {status === "done" ? (
          <>
            <div className={styles.actionRow}>
              <button type="button" className={styles.primaryButton} onClick={handleCopy}>
                {showCopied ? TEXTS.copied : TEXTS.copy}
              </button>
              <button type="button" className={styles.primaryButton} onClick={handleDownload}>
                {TEXTS.download}
              </button>
            </div>
            <button type="button" className={styles.linkButton} onClick={handleNewTranscription}>
              {TEXTS.newTranscription}
            </button>
          </>
        ) : file ? (
          <>
            <button
              ref={transcribeButtonRef}
              type="button"
              className={styles.primaryButton}
              onClick={handleTranscribe}
              disabled={status === "transcribing"}
            >
              {TEXTS.transcribe}
            </button>
            {status !== "transcribing" && (
              <label htmlFor={FILE_INPUT_ID} className={`${styles.linkButton} ${styles.fileLabel}`}>
                {TEXTS.changeFile}
              </label>
            )}
          </>
        ) : (
          <label htmlFor={FILE_INPUT_ID} className={`${styles.primaryButton} ${styles.fileLabel}`}>
            {TEXTS.chooseFile}
          </label>
        )}
      </div>
    </div>
  );
}
