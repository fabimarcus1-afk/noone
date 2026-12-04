import { useEffect, useState } from "react";
import { CheckCircle2, Clock3, ShieldCheck } from "lucide-react";
import { getHalisiStatus } from "@/lib/halisi.functions";
import type { HalisiPreparationResult } from "@/lib/halisi.contracts";

const operations = [
  {
    step: "1. Inscription biométrique",
    detail: "Capture JPEG carrée et création de la référence 1:1 (POST /biometric-enrollment).",
  },
  {
    step: "2. Vérification faciale 1:1",
    detail: "Contrôle obligatoire (match = true) avant toute demande (POST /biometric-verification).",
  },
  {
    step: "3. Évaluation du risque",
    detail: "Questionnaire q001–q010 et calcul indicatif en USD (POST /credit-risk-assessment).",
  },
] as const;

export function HalisiReadinessCard({ compact = false }: { compact?: boolean }) {
  const [serverStatus, setServerStatus] = useState<HalisiPreparationResult | null>(null);

  useEffect(() => {
    let cancelled = false;
    void getHalisiStatus()
      .then((res) => {
        if (!cancelled) setServerStatus(res);
      })
      .catch(() => {
        // fallback cleanly to default status
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const isReady = serverStatus?.code === "HALISI_READY";
  const badgeLabel =
    serverStatus === null
      ? "Vérification serveur…"
      : isReady
        ? "API Halisi connectées (v1.0)"
        : "HALISI_API_KEY requise côté serveur";

  return (
    <aside className="rounded-2xl border border-border bg-secondary/45 p-4 text-xs">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-center gap-2 font-semibold text-foreground">
          <ShieldCheck size={16} className="shrink-0 text-primary" />
          <span>Passerelle HALISI Finance API v1.0</span>
        </div>
        <span
          className={`inline-flex shrink-0 items-center gap-1 font-medium ${
            isReady ? "text-primary" : "text-muted-foreground"
          }`}
        >
          {isReady ? <CheckCircle2 size={13} /> : <Clock3 size={13} />}
          {badgeLabel}
        </span>
      </div>
      {serverStatus?.message && (
        <p className={`mt-2 text-[11px] leading-relaxed ${isReady ? "text-primary" : "text-muted-foreground"}`}>
          {serverStatus.message}
        </p>
      )}
      {!compact && (
        <ul className="mt-3 space-y-2 text-muted-foreground">
          {operations.map((item) => (
            <li key={item.step} className="flex items-start gap-2">
              <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-primary" />
              <span>
                <strong className="text-foreground">{item.step}</strong> · {item.detail}
              </span>
            </li>
          ))}
        </ul>
      )}
    </aside>
  );
}
