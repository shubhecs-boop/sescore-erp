import { useCallback, useEffect, useRef, useState } from "react";

export function useVoiceRecorder() {
  const mediaRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const startedAtRef = useRef<number>(0);
  const [recording, setRecording] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const tickRef = useRef<number | null>(null);

  const stopTick = () => {
    if (tickRef.current) { window.clearInterval(tickRef.current); tickRef.current = null; }
  };

  const start = useCallback(async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : "audio/webm";
      const mr = new MediaRecorder(stream, { mimeType: mime });
      chunksRef.current = [];
      mr.ondataavailable = (e) => { if (e.data.size > 0) chunksRef.current.push(e.data); };
      mr.onstop = () => stream.getTracks().forEach((t) => t.stop());
      mr.start();
      mediaRef.current = mr;
      startedAtRef.current = Date.now();
      setElapsedMs(0);
      setRecording(true);
      tickRef.current = window.setInterval(() => setElapsedMs(Date.now() - startedAtRef.current), 200);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Microphone unavailable");
    }
  }, []);

  const stop = useCallback(async (): Promise<{ blob: Blob; mime: string; durationMs: number } | null> => {
    const mr = mediaRef.current;
    if (!mr) return null;
    const mime = mr.mimeType || "audio/webm";
    const dur = Date.now() - startedAtRef.current;
    return new Promise((resolve) => {
      mr.addEventListener("stop", () => {
        stopTick();
        setRecording(false);
        const blob = new Blob(chunksRef.current, { type: mime });
        chunksRef.current = [];
        mediaRef.current = null;
        resolve({ blob, mime, durationMs: dur });
      }, { once: true });
      mr.stop();
    });
  }, []);

  const cancel = useCallback(() => {
    const mr = mediaRef.current;
    stopTick();
    setRecording(false);
    setElapsedMs(0);
    chunksRef.current = [];
    if (mr && mr.state !== "inactive") mr.stop();
    mediaRef.current = null;
  }, []);

  useEffect(() => () => { stopTick(); if (mediaRef.current && mediaRef.current.state !== "inactive") mediaRef.current.stop(); }, []);

  return { recording, elapsedMs, error, start, stop, cancel };
}
