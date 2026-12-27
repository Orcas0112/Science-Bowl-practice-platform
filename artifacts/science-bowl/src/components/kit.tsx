import { isRefusal } from "@workspace/api-client-react";
import type { ReactNode, SelectHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export function Seg<T extends string>({
  value,
  options,
  onChange,
  testid,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  testid?: string;
}) {
  return (
    <div className="inline-flex border border-input rounded-sm overflow-hidden" role="radiogroup">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          data-testid={testid ? `${testid}-${o.value}` : undefined}
          onClick={() => onChange(o.value)}
          className={cn(
            "px-2.5 h-8 text-[13px] border-r border-input last:border-r-0 whitespace-nowrap",
            value === o.value ? "bg-primary text-primary-foreground" : "bg-card hover:bg-muted",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Chip({ on, onClick, children, testid }: { on: boolean; onClick: () => void; children: ReactNode; testid?: string }) {
  return (
    <button
      type="button"
      data-testid={testid}
      onClick={onClick}
      aria-pressed={on}
      className={cn(
        "h-7 px-2 text-[12.5px] border rounded-sm font-mono",
        on ? "bg-primary text-primary-foreground border-primary" : "bg-card border-input text-muted-foreground hover:text-foreground",
      )}
    >
      {children}
    </button>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <div className="grid gap-1.5">
      <div className="label-caps">{label}</div>
      {children}
      {hint && <div className="text-[11.5px] text-muted-foreground">{hint}</div>}
    </div>
  );
}

export function NativeSelect({ className, ...p }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...p}
      className={cn("h-8 px-2 bg-card border border-input rounded-sm text-[13px] focus:outline-none focus:ring-2 focus:ring-ring", className)}
    />
  );
}

export function Panel({ title, action, children, className }: { title?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn("border bg-card", className)}>
      {title && (
        <div className="flex items-center justify-between px-4 h-10 border-b">
          <h2 className="label-caps !text-foreground">{title}</h2>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function Btn({
  variant = "solid",
  className,
  ...p
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "solid" | "line" | "ghost" | "danger" }) {
  return (
    <button
      type="button"
      {...p}
      className={cn(
        "inline-flex items-center justify-center gap-1.5 h-9 px-3.5 text-[13.5px] font-medium rounded-sm disabled:opacity-45 disabled:pointer-events-none",
        variant === "solid" && "bg-primary text-primary-foreground hover:opacity-90",
        variant === "line" && "border border-input bg-card hover:bg-muted",
        variant === "ghost" && "hover:bg-muted text-muted-foreground hover:text-foreground",
        variant === "danger" && "border border-destructive/50 text-destructive hover:bg-destructive/10",
        className,
      )}
    />
  );
}

export function pct(correct: number, attempts: number) {
  if (!attempts) return "—";
  return `${((correct / attempts) * 100).toFixed(1)}%`;
}

export function Meter({ value, className }: { value: number; className?: string }) {
  return (
    <div className={cn("h-1.5 bg-muted w-full", className)}>
      <div className="h-full bg-foreground/80 origin-left" style={{ transform: `scaleX(${Math.max(0, Math.min(1, value))})` }} />
    </div>
  );
}

export function Empty({ title, children }: { title?: string; children?: ReactNode }) {
  return (
    <div className="px-4 py-8 text-sm">
      {title && <div className="font-medium">{title}</div>}
      {children && <div className={cn("text-muted-foreground", title && "mt-1")}>{children}</div>}
    </div>
  );
}

/** `error`: where our server refused, its own message says why and how long to wait. */
export function ErrorRow({ onRetry, what = "data", error }: { onRetry: () => void; what?: string; error?: unknown }) {
  return (
    <div className="px-4 py-6 text-sm flex items-center gap-3">
      <span className="text-destructive">{(isRefusal(error) && (error as { data?: { error?: string } }).data?.error) || `Could not load ${what}.`}</span>
      <Btn variant="line" onClick={onRetry} data-testid="button-retry">
        Retry
      </Btn>
    </div>
  );
}
