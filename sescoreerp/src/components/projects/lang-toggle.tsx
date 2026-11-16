import { useLang } from "@/lib/project-i18n";

/** EN / हिं switch for the project screens. Persists per browser. */
export function LangToggle({ className = "" }: { className?: string }) {
  const { lang, setLang } = useLang();
  const btn = (l: "en" | "hi", label: string) => (
    <button
      type="button"
      onClick={() => setLang(l)}
      aria-pressed={lang === l}
      className={`px-2 py-0.5 text-xs font-medium rounded-md transition-colors ${lang === l ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
    >{label}</button>
  );
  return (
    <div className={`inline-flex items-center rounded-md border bg-background p-0.5 ${className}`} title="Language / भाषा">
      {btn("en", "EN")}{btn("hi", "हिं")}
    </div>
  );
}
