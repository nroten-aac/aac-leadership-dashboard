import { AlertTriangle, Sparkles, Clock3 } from "lucide-react";
import { format, parseISO } from "date-fns";

export interface RepeatAlertItem {
  id: string;
  title: string;
  playCount: number;
  shortestGapDays: number | null;
  lastPlayed: string | null;
}

export interface DustySongItem {
  id: string;
  title: string;
  author: string;
  lastPlayed: string | null;
  daysSinceLastPlayed: number | null;
}

interface Props {
  repeatAlerts: RepeatAlertItem[];
  dustySongs: DustySongItem[];
}

const formatShortDate = (iso: string | null) => {
  if (!iso) return "Never";
  try {
    return format(parseISO(iso), "MMM d, yyyy");
  } catch {
    return iso;
  }
};

const RotationInsights = ({ repeatAlerts, dustySongs }: Props) => {
  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
      <section className="overflow-hidden rounded-3xl border border-border/70 bg-card shadow-soft">
        <div className="h-1 bg-accent" />
        <div className="p-5 sm:p-6">
          <div className="mb-5 flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent/15 text-accent"><AlertTriangle className="h-5 w-5" /></div>
              <div>
                <h3 className="font-display text-lg font-semibold text-foreground">Heavy rotation</h3>
                <p className="mt-0.5 text-xs text-muted-foreground">Frequent songs and repeats within 28 days</p>
              </div>
            </div>
            {repeatAlerts.length > 0 && <span className="rounded-full bg-accent/15 px-2.5 py-1 text-[11px] font-semibold text-accent-foreground">{repeatAlerts.length} to watch</span>}
          </div>

          {repeatAlerts.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border bg-muted/20 py-10 text-center text-sm text-muted-foreground">No repeated songs in this period — great variety!</div>
          ) : (
            <ul className="space-y-2">
              {repeatAlerts.slice(0, 6).map((item, index) => (
                <li key={item.id} className="flex items-center justify-between gap-3 rounded-xl bg-muted/25 px-3 py-3 text-sm transition-colors hover:bg-muted/45">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-card text-[11px] font-bold text-muted-foreground shadow-sm">{index + 1}</span>
                    <div className="min-w-0">
                      <div className="truncate font-medium text-foreground">{item.title}</div>
                      <div className="mt-0.5 text-xs text-muted-foreground">
                        Last played {formatShortDate(item.lastPlayed)}{item.shortestGapDays !== null && <span> · shortest gap {item.shortestGapDays}d</span>}
                      </div>
                    </div>
                  </div>
                  <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${item.shortestGapDays !== null && item.shortestGapDays <= 21 ? "bg-destructive/15 text-destructive" : "bg-accent/15 text-accent-foreground"}`}>{item.playCount}x</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <section className="overflow-hidden rounded-3xl border border-border/70 bg-card shadow-soft">
        <div className="h-1 bg-secondary" />
        <div className="p-5 sm:p-6">
          <div className="mb-5 flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-secondary/10 text-secondary"><Sparkles className="h-5 w-5" /></div>
              <div>
                <h3 className="font-display text-lg font-semibold text-foreground">Ready to bring back</h3>
                <p className="mt-0.5 text-xs text-muted-foreground">Library songs resting for 90+ days</p>
              </div>
            </div>
            <span className="rounded-full bg-secondary/10 px-2.5 py-1 text-[11px] font-semibold text-secondary">{dustySongs.length} available</span>
          </div>

          {dustySongs.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border bg-muted/20 py-10 text-center text-sm text-muted-foreground">Every song in the library has been played recently!</div>
          ) : (
            <ul className="space-y-2">
              {dustySongs.slice(0, 6).map((song) => (
                <li key={song.id} className="flex items-center justify-between gap-3 rounded-xl bg-muted/25 px-3 py-3 text-sm transition-colors hover:bg-muted/45">
                  <div className="min-w-0">
                    <div className="truncate font-medium text-foreground">{song.title}</div>
                    {song.author && <div className="mt-0.5 truncate text-xs text-muted-foreground">{song.author}</div>}
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-card px-2.5 py-1 text-[11px] font-medium text-secondary shadow-sm">
                    <Clock3 className="h-3 w-3" /> {song.daysSinceLastPlayed !== null ? `${song.daysSinceLastPlayed}d ago` : "Not played"}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
};

export default RotationInsights;
