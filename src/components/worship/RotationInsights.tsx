import { AlertTriangle, Sparkles } from "lucide-react";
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
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* Heavy Rotation / Repeat Alerts */}
      <div className="bg-card rounded-2xl p-6 shadow-soft">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-lg font-display font-semibold text-foreground flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-500" />
              Heavy Rotation &amp; Quick Repeats
            </h2>
            <p className="text-sm text-muted-foreground">
              Songs played most frequently or repeated within 28 days
            </p>
          </div>
        </div>

        {repeatAlerts.length === 0 ? (
          <p className="text-sm text-muted-foreground py-6 text-center">
            No repeated songs in this period — great variety!
          </p>
        ) : (
          <ul className="divide-y divide-border/50">
            {repeatAlerts.slice(0, 6).map((item) => (
              <li key={item.id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                <div className="min-w-0">
                  <div className="font-medium text-foreground truncate">{item.title}</div>
                  <div className="text-xs text-muted-foreground">
                    Last played {formatShortDate(item.lastPlayed)}
                    {item.shortestGapDays !== null && (
                      <span> · shortest gap {item.shortestGapDays}d</span>
                    )}
                  </div>
                </div>
                <span
                  className={`shrink-0 px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                    item.shortestGapDays !== null && item.shortestGapDays <= 21
                      ? "bg-destructive/15 text-destructive"
                      : "bg-amber-500/15 text-amber-700 dark:text-amber-400"
                  }`}
                >
                  {item.playCount}x
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Ready to Bring Back (Dusty Library Songs) */}
      <div className="bg-card rounded-2xl p-6 shadow-soft">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-lg font-display font-semibold text-foreground flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-primary" />
              Ready to Rotate Back In
            </h2>
            <p className="text-sm text-muted-foreground">
              Library songs not played in the last 90+ days
            </p>
          </div>
          <span className="text-xs font-medium text-muted-foreground">
            {dustySongs.length} available
          </span>
        </div>

        {dustySongs.length === 0 ? (
          <p className="text-sm text-muted-foreground py-6 text-center">
            Every song in the library has been played recently!
          </p>
        ) : (
          <ul className="divide-y divide-border/50">
            {dustySongs.slice(0, 6).map((song) => (
              <li key={song.id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                <div className="min-w-0">
                  <div className="font-medium text-foreground truncate">{song.title}</div>
                  {song.author && (
                    <div className="text-xs text-muted-foreground truncate">{song.author}</div>
                  )}
                </div>
                <span className="shrink-0 text-xs text-muted-foreground whitespace-nowrap">
                  {song.daysSinceLastPlayed !== null
                    ? `${song.daysSinceLastPlayed}d ago`
                    : "Not played"}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};

export default RotationInsights;