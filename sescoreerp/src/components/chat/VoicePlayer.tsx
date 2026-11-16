import { useEffect, useRef, useState } from "react";
import { Play, Pause } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSignedUrl } from "@/hooks/use-signed-url";

export function VoicePlayer({ path, durationMs }: { path: string; durationMs?: number | null }) {
  const url = useSignedUrl(path);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [pos, setPos] = useState(0);

  useEffect(() => {
    const a = audioRef.current;
    if (!a) return;
    const onTime = () => setPos(a.currentTime * 1000);
    const onEnd = () => { setPlaying(false); setPos(0); };
    a.addEventListener("timeupdate", onTime);
    a.addEventListener("ended", onEnd);
    return () => { a.removeEventListener("timeupdate", onTime); a.removeEventListener("ended", onEnd); };
  }, [url]);

  const toggle = () => {
    const a = audioRef.current;
    if (!a) return;
    if (playing) { a.pause(); setPlaying(false); } else { void a.play(); setPlaying(true); }
  };

  const total = durationMs ?? 0;
  const pct = total > 0 ? Math.min(100, (pos / total) * 100) : 0;

  return (
    <div className="flex items-center gap-2 min-w-[180px]">
      <Button size="icon" variant="secondary" className="h-8 w-8 shrink-0" onClick={toggle} disabled={!url}>
        {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
      </Button>
      <div className="flex-1 h-1.5 rounded-full bg-muted overflow-hidden">
        <div className="h-full bg-primary transition-all" style={{ width: `${pct}%` }} />
      </div>
      <span className="text-[10px] tabular-nums text-muted-foreground w-10 text-right">
        {fmt(playing ? pos : total)}
      </span>
      {url && <audio ref={audioRef} src={url} preload="metadata" className="hidden" />}
    </div>
  );
}

function fmt(ms: number) {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, "0")}`;
}
