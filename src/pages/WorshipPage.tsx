import { useMemo, useState } from "react";
import DashboardSidebar from "@/components/dashboard/DashboardSidebar";
import AIChatPanel from "@/components/dashboard/AIChatPanel";
import WorshipFrequencyChart, { SongFrequencyRow } from "@/components/worship/WorshipFrequencyChart";
import { useWorshipData } from "@/hooks/useWorshipData";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Music, RefreshCw, Search, ArrowUpDown, Calendar, ListMusic, Users } from "lucide-react";
import { format, parseISO } from "date-fns";

type SortField = "totalPlays" | "title" | "lastPlayed";
type PlayFilter = "all" | "played" | "unplayed";

const WorshipPage = () => {
  const [months, setMonths] = useState(12);
  const [selectedTeam, setSelectedTeam] = useState<string>("all");
  const [playFilter, setPlayFilter] = useState<PlayFilter>("played");
  const [search, setSearch] = useState("");
  const [sortField, setSortField] = useState<SortField>("totalPlays");
  const [sortAsc, setSortAsc] = useState(false);

  const { data, isLoading, isFetching, error, refetch } = useWorshipData(months);

  const teamNames = useMemo(() => (data?.teams ?? []).map((t) => t.name), [data?.teams]);

  const songRows = useMemo<SongFrequencyRow[]>(() => {
    if (!data) return [];
    const map = new Map<string, SongFrequencyRow>();

    // Seed with full PCO song database
    for (const song of data.songs) {
      map.set(song.id, {
        id: song.id,
        title: song.title,
        author: song.author,
        ccliNumber: song.ccliNumber,
        totalPlays: 0,
        teamCounts: {},
        lastPlayed: song.lastScheduledAt ? song.lastScheduledAt.slice(0, 10) : null,
      });
    }

    // Tally plays from Sunday services
    for (const play of data.plays) {
      let row = map.get(play.songId);
      if (!row) {
        row = {
          id: play.songId,
          title: play.songTitle,
          author: play.author,
          ccliNumber: play.ccliNumber,
          totalPlays: 0,
          teamCounts: {},
          lastPlayed: null,
        };
        map.set(play.songId, row);
      }
      row.totalPlays += 1;
      row.teamCounts[play.teamName] = (row.teamCounts[play.teamName] || 0) + 1;
      if (!row.lastPlayed || play.planDate > row.lastPlayed) {
        row.lastPlayed = play.planDate;
      }
    }

    return Array.from(map.values());
  }, [data]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return songRows
      .filter((r) => {
        if (q && !r.title.toLowerCase().includes(q) && !r.author.toLowerCase().includes(q)) {
          return false;
        }
        const relevantPlays = selectedTeam === "all" ? r.totalPlays : (r.teamCounts[selectedTeam] || 0);
        if (playFilter === "played" && relevantPlays === 0) return false;
        if (playFilter === "unplayed" && relevantPlays > 0) return false;
        return true;
      })
      .sort((a, b) => {
        const dir = sortAsc ? 1 : -1;
        if (sortField === "title") return a.title.localeCompare(b.title) * dir;
        if (sortField === "lastPlayed") {
          return (a.lastPlayed || "").localeCompare(b.lastPlayed || "") * dir;
        }
        const aCount = selectedTeam === "all" ? a.totalPlays : (a.teamCounts[selectedTeam] || 0);
        const bCount = selectedTeam === "all" ? b.totalPlays : (b.teamCounts[selectedTeam] || 0);
        return (aCount - bCount) * dir || a.title.localeCompare(b.title);
      });
  }, [songRows, search, selectedTeam, playFilter, sortField, sortAsc]);

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(field === "title");
    }
  };

  const uniqueSongsPlayed = useMemo(
    () => songRows.filter((r) => r.totalPlays > 0).length,
    [songRows]
  );

  const formatDate = (iso: string | null) => {
    if (!iso) return "—";
    try {
      return format(parseISO(iso), "MMM d, yyyy");
    } catch {
      return iso;
    }
  };

  return (
    <div className="min-h-screen bg-background flex">
      <DashboardSidebar />
      <main className="flex-1 ml-[72px] p-6 md:p-8 max-w-[1400px] min-w-0">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
          <div>
            <h1 className="text-2xl font-display font-bold text-foreground">
              Worship &amp; Song Frequency
            </h1>
            <p className="text-sm text-muted-foreground">
              Song usage per worship team synced from Planning Center Services
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Select value={String(months)} onValueChange={(v) => setMonths(Number(v))}>
              <SelectTrigger className="w-[160px] rounded-xl bg-card">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="3">Last 3 Months</SelectItem>
                <SelectItem value="6">Last 6 Months</SelectItem>
                <SelectItem value="12">Last 12 Months</SelectItem>
                <SelectItem value="24">Last 24 Months</SelectItem>
              </SelectContent>
            </Select>
            <Button
              variant="outline"
              size="sm"
              onClick={() => refetch()}
              disabled={isFetching}
              className="rounded-xl gap-2"
            >
              <RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
              Sync PCO
            </Button>
          </div>
        </div>

        {error && (
          <div className="bg-destructive/10 text-destructive rounded-2xl p-4 mb-6 text-sm">
            Could not load Planning Center Services data: {error instanceof Error ? error.message : "Unknown error"}
          </div>
        )}

        {isLoading ? (
          <div className="space-y-6">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[1, 2, 3, 4].map((i) => (
                <Skeleton key={i} className="h-24 rounded-2xl" />
              ))}
            </div>
            <Skeleton className="h-[420px] rounded-2xl" />
            <Skeleton className="h-[400px] rounded-2xl" />
          </div>
        ) : (
          <div className="space-y-6">
            {/* KPI Summary Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-card rounded-2xl p-5 shadow-soft">
                <div className="flex items-center justify-between text-muted-foreground text-sm mb-1">
                  <span>Song Library</span>
                  <ListMusic className="h-4 w-4 text-primary" />
                </div>
                <div className="text-2xl font-display font-bold text-foreground">
                  {data?.songs.length ?? 0}
                </div>
              </div>
              <div className="bg-card rounded-2xl p-5 shadow-soft">
                <div className="flex items-center justify-between text-muted-foreground text-sm mb-1">
                  <span>Unique Songs Played</span>
                  <Music className="h-4 w-4 text-secondary" />
                </div>
                <div className="text-2xl font-display font-bold text-foreground">
                  {uniqueSongsPlayed}
                </div>
              </div>
              <div className="bg-card rounded-2xl p-5 shadow-soft">
                <div className="flex items-center justify-between text-muted-foreground text-sm mb-1">
                  <span>Total Song Plays</span>
                  <Users className="h-4 w-4 text-accent-foreground" />
                </div>
                <div className="text-2xl font-display font-bold text-foreground">
                  {data?.plays.length ?? 0}
                </div>
              </div>
              <div className="bg-card rounded-2xl p-5 shadow-soft">
                <div className="flex items-center justify-between text-muted-foreground text-sm mb-1">
                  <span>Services Analyzed</span>
                  <Calendar className="h-4 w-4 text-primary" />
                </div>
                <div className="text-2xl font-display font-bold text-foreground">
                  {data?.plans.length ?? 0}
                </div>
              </div>
            </div>

            {/* Grouped Bar Chart */}
            <WorshipFrequencyChart rows={songRows} teamNames={teamNames} />

            {/* Song Frequency Table */}
            <div className="bg-card rounded-2xl p-6 shadow-soft">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-4">
                <div>
                  <h2 className="text-lg font-display font-semibold text-foreground">
                    Song Frequency Breakdown
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    Showing {filteredRows.length} of {songRows.length} songs
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                    <Input
                      placeholder="Search songs or authors..."
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      className="pl-9 w-[220px] rounded-xl"
                    />
                  </div>
                  <Select value={selectedTeam} onValueChange={setSelectedTeam}>
                    <SelectTrigger className="w-[180px] rounded-xl">
                      <SelectValue placeholder="All Teams" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Worship Teams</SelectItem>
                      {teamNames.map((t) => (
                        <SelectItem key={t} value={t}>
                          {t}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Select value={playFilter} onValueChange={(v) => setPlayFilter(v as PlayFilter)}>
                    <SelectTrigger className="w-[150px] rounded-xl">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="played">Played Songs</SelectItem>
                      <SelectItem value="unplayed">Not Played</SelectItem>
                      <SelectItem value="all">All Library Songs</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-left text-muted-foreground">
                      <th className="py-3 pr-4 font-medium">
                        <button
                          onClick={() => toggleSort("title")}
                          className="inline-flex items-center gap-1 hover:text-foreground"
                        >
                          Song <ArrowUpDown className="h-3.5 w-3.5" />
                        </button>
                      </th>
                      <th className="py-3 px-3 font-medium text-right">
                        <button
                          onClick={() => toggleSort("totalPlays")}
                          className="inline-flex items-center gap-1 hover:text-foreground"
                        >
                          Total <ArrowUpDown className="h-3.5 w-3.5" />
                        </button>
                      </th>
                      {teamNames.map((team) => (
                        <th key={team} className="py-3 px-3 font-medium text-right whitespace-nowrap">
                          {team}
                        </th>
                      ))}
                      <th className="py-3 pl-4 font-medium text-right whitespace-nowrap">
                        <button
                          onClick={() => toggleSort("lastPlayed")}
                          className="inline-flex items-center gap-1 hover:text-foreground"
                        >
                          Last Played <ArrowUpDown className="h-3.5 w-3.5" />
                        </button>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredRows.length === 0 ? (
                      <tr>
                        <td
                          colSpan={teamNames.length + 3}
                          className="py-8 text-center text-muted-foreground"
                        >
                          No songs match your current filters.
                        </td>
                      </tr>
                    ) : (
                      filteredRows.map((row) => (
                        <tr
                          key={row.id}
                          className="border-b border-border/50 hover:bg-muted/40 transition-colors"
                        >
                          <td className="py-3 pr-4">
                            <div className="font-medium text-foreground">{row.title}</div>
                            {row.author && (
                              <div className="text-xs text-muted-foreground">{row.author}</div>
                            )}
                          </td>
                          <td className="py-3 px-3 text-right font-semibold text-foreground">
                            {row.totalPlays}
                          </td>
                          {teamNames.map((team) => (
                            <td key={team} className="py-3 px-3 text-right text-muted-foreground">
                              {row.teamCounts[team] || 0}
                            </td>
                          ))}
                          <td className="py-3 pl-4 text-right text-muted-foreground whitespace-nowrap">
                            {formatDate(row.lastPlayed)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </main>
      <AIChatPanel />
    </div>
  );
};

export default WorshipPage;