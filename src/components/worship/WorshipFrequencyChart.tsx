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
    .map((r) => ({
      ...r,
      scopedPlays: selectedTeam === "all" ? r.totalPlays : r.teamCounts[selectedTeam] || 0,
    }))
    .filter((r) => r.scopedPlays > 0)
    .sort((a, b) => b.scopedPlays - a.scopedPlays)
    .slice(0, 12)
    .map((r) => {
      const entry: Record<string, string | number> = {
        name: r.title.length > 22 ? `${r.title.slice(0, 21)}…` : r.title,
        fullTitle: r.title,
      };
      for (const team of visibleTeams) {
        entry[team] = r.teamCounts[team] || 0;
      }
      return entry;
    });

  if (topSongs.length === 0) {
    return (
      <div className="bg-card rounded-2xl p-6 shadow-soft text-center text-muted-foreground">
        No song plays found in this timeframe.
      </div>
    );
  }

  return (
    <div className="bg-card rounded-2xl p-6 shadow-soft">
      <div className="mb-4">
        <h2 className="text-lg font-display font-semibold text-foreground">
          Top Played Songs{selectedTeam !== "all" ? ` — ${selectedTeam}` : " by Lead Singer"}
        </h2>
        <p className="text-sm text-muted-foreground">
          {selectedTeam === "all"
            ? `Comparison of how often each lead singer has led the most-played songs (${periodLabel})`
            : `Most frequently led songs by ${selectedTeam} (${periodLabel})`}
        </p>
      </div>
      <div className="h-[380px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={topSongs} margin={{ top: 10, right: 20, left: 0, bottom: 70 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
            <XAxis
              dataKey="name"
              angle={-32}
              textAnchor="end"
              interval={0}
              tick={{ fontSize: 12, fill: "hsl(var(--muted-foreground))" }}
              height={80}
            />
            <YAxis
              allowDecimals={false}
              tick={{ fontSize: 13, fill: "hsl(var(--muted-foreground))" }}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: "hsl(var(--card))",
                border: "1px solid hsl(var(--border))",
                borderRadius: "12px",
                fontSize: "13px",
              }}
              labelFormatter={(_, payload) => payload?.[0]?.payload?.fullTitle || ""}
            />
            <Legend wrapperStyle={{ fontSize: "14px", paddingTop: "8px" }} />
            {visibleTeams.map((team) => {
              const colorIdx = Math.max(0, teamNames.indexOf(team));
              return (
              <Bar
                key={team}
                dataKey={team}
                fill={TEAM_COLORS[colorIdx % TEAM_COLORS.length]}
                radius={[6, 6, 0, 0]}
                maxBarSize={28}
              />
              );
            })}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};

export default WorshipFrequencyChart;