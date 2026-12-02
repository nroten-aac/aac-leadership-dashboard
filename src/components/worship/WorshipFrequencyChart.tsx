import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";
import { BarChart3, Calendar } from "lucide-react";

export interface SongFrequencyRow {
  id: string;
  title: string;
  author: string;
  ccliNumber: string;
  totalPlays: number;
  teamCounts: Record<string, number>;
  lastPlayed: string | null;
  shortestGapDays: number | null;
}

interface Props {
  rows: SongFrequencyRow[];
  teamNames: string[];
  selectedTeam: string;
  periodLabel: string;
}

const TEAM_COLORS = [
  "hsl(var(--primary))",
  "hsl(var(--secondary))",
  "hsl(var(--accent))",
  "hsl(var(--muted-foreground))",
];

const WorshipFrequencyChart = ({ rows, teamNames, selectedTeam, periodLabel }: Props) => {
  const visibleTeams = selectedTeam === "all" ? teamNames : [selectedTeam];
  const topSongs = rows
    .map((r) => ({ ...r, scopedPlays: selectedTeam === "all" ? r.totalPlays : r.teamCounts[selectedTeam] || 0 }))
    .filter((r) => r.scopedPlays > 0)
    .sort((a, b) => b.scopedPlays - a.scopedPlays)
    .slice(0, 12)
    .map((r) => {
      const entry: Record<string, string | number> = {
        name: r.title.length > 22 ? `${r.title.slice(0, 21)}…` : r.title,
        fullTitle: r.title,
      };
      for (const team of visibleTeams) entry[team] = r.teamCounts[team] || 0;
      return entry;
    });

  if (topSongs.length === 0) {
    return <div className="rounded-3xl border border-dashed border-border bg-card p-12 text-center text-muted-foreground shadow-soft">No song plays found in this timeframe.</div>;
  }

  return (
    <section className="rounded-3xl border border-border/70 bg-card p-5 shadow-soft sm:p-6">
      <div className="mb-6 flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><BarChart3 className="h-5 w-5" /></div>
          <div>
            <h3 className="font-display text-lg font-semibold text-foreground">Top played songs{selectedTeam !== "all" ? ` · ${selectedTeam}` : " by lead singer"}</h3>
            <p className="mt-0.5 text-xs text-muted-foreground sm:text-sm">
              {selectedTeam === "all" ? "A side-by-side look at each lead singer's most-used songs" : `Most frequently led songs by ${selectedTeam}`}
            </p>
          </div>
        </div>
        <span className="inline-flex self-start items-center gap-1.5 rounded-full bg-muted/60 px-3 py-1.5 text-[11px] font-medium text-muted-foreground sm:self-auto"><Calendar className="h-3 w-3" />{periodLabel}</span>
      </div>
      <div className="h-[380px] w-full rounded-2xl bg-muted/[0.12] px-1 pt-4">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={topSongs} margin={{ top: 10, right: 20, left: 0, bottom: 70 }} barGap={4}>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
            <XAxis dataKey="name" angle={-32} textAnchor="end" interval={0} tick={{ fontSize: 12, fill: "hsl(var(--muted-foreground))" }} height={80} axisLine={false} tickLine={false} />
            <YAxis allowDecimals={false} tick={{ fontSize: 13, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} />
            <Tooltip
              cursor={{ fill: "hsl(var(--muted) / 0.25)" }}
              contentStyle={{ backgroundColor: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: "14px", fontSize: "13px", boxShadow: "var(--shadow-card-hover)" }}
              labelFormatter={(_, payload) => payload?.[0]?.payload?.fullTitle || ""}
            />
            <Legend wrapperStyle={{ fontSize: "14px", paddingTop: "8px" }} iconType="circle" iconSize={9} />
            {visibleTeams.map((team) => {
              const colorIdx = Math.max(0, teamNames.indexOf(team));
              return <Bar key={team} dataKey={team} fill={TEAM_COLORS[colorIdx % TEAM_COLORS.length]} radius={[6, 6, 0, 0]} maxBarSize={32} />;
            })}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
};

export default WorshipFrequencyChart;
