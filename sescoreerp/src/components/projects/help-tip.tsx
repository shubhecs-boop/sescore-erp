import { Info } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { HELP } from "@/lib/project-help";
import { useLang } from "@/lib/project-i18n";

/** Small ⓘ that explains a KPI or card in plain English + Hinglish. Works on hover and on tap. */
export function HelpTip({ k, className = "" }: { k: keyof typeof HELP | string; className?: string }) {
  const { lang } = useLang();
  const h = HELP[k];
  if (!h) return null;
  const first = lang === "hi" ? h.hi : h.en;
  const second = lang === "hi" ? h.en : h.hi;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={`What is ${k.replace(/_/g, " ")}?`}
          onClick={(e) => e.preventDefault()}
          className={`inline-flex shrink-0 text-muted-foreground/70 hover:text-primary focus:text-primary outline-none ${className}`}
        >
          <Info className="h-3 w-3" />
        </button>
      </TooltipTrigger>
      <TooltipContent side="top" className="max-w-[260px] text-xs leading-snug space-y-1 py-2">
        <p>{first}</p>
        <p className="opacity-80">{second}</p>
      </TooltipContent>
    </Tooltip>
  );
}
