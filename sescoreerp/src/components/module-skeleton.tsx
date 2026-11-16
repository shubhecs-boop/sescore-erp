import { ReactNode } from "react";
import { PageHeader } from "@/components/app-shell";
import { Card, CardContent } from "@/components/ui/card";
import { Construction } from "lucide-react";

export function ModuleSkeleton({
  title, subtitle, features,
}: { title: string; subtitle: string; features: string[] }) {
  return (
    <div>
      <PageHeader title={title} subtitle={subtitle} />
      <Card>
        <CardContent className="p-8">
          <div className="flex items-start gap-4">
            <div className="grid h-12 w-12 place-items-center rounded-lg bg-amber-500/10 text-amber-600 shrink-0">
              <Construction className="h-6 w-6" />
            </div>
            <div className="flex-1">
              <h3 className="text-lg font-semibold mb-1">Module ready — depth lands in Phase 2</h3>
              <p className="text-sm text-muted-foreground mb-4">
                Tables and access rules are live in your backend. Below are the features being built next for this module.
              </p>
              <ul className="grid sm:grid-cols-2 gap-x-6 gap-y-1.5 text-sm">
                {features.map((f) => (
                  <li key={f} className="flex items-start gap-2"><span className="text-primary mt-1.5">•</span><span>{f}</span></li>
                ))}
              </ul>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export function ListPageShell({ title, subtitle, action, children }: {
  title: string; subtitle: string; action?: ReactNode; children: ReactNode;
}) {
  return (
    <div>
      <PageHeader title={title} subtitle={subtitle} action={action} />
      {children}
    </div>
  );
}
