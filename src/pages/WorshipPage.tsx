import { useEffect, useMemo, useState } from "react";
import DashboardSidebar from "@/components/dashboard/DashboardSidebar";
import AIChatPanel from "@/components/dashboard/AIChatPanel";
import WorshipFrequencyChart, { SongFrequencyRow } from "@/components/worship/WorshipFrequencyChart";
import RotationInsights, { DustySongItem, RepeatAlertItem } from "@/components/worship/RotationInsights";
import WorshipPlanner from "@/components/worship/WorshipPlanner";
import TeamCrossPollination from "@/components/worship/TeamCrossPollination";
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
import { RefreshCw, Search, ArrowUpDown, Calendar, ListMusic, Repeat, AlertTriangle } from "lucide-react";
import { differenceInCalendarDays, format, parseISO, subMonths } from "date-fns";

type SortField = "totalPlays" | "title" | "lastPlayed";
type PlayFilter = "all" | "played" | "unplayed";
type PeriodMode = "quarter" | "month" | "rolling";

const getMonthKey = (isoDate: string) => isoDate.slice(0, 7); // YYYY-MM
const getQuarterKey = (isoDate: string) => {
  const year = isoDate.slice(0, 4);
  const month = Number(isoDate.slice(5, 7));
  const q = Math.ceil(month / 3);
  return `${year}-Q${q}`;
};
const formatMonthKey = (key: string) => {
  try {
    return format(parseISO(`${key}-01`), "MMMM yyyy");
  } catch {
    return key;
  }
};
const formatQuarterKey = (key: string) => {
  const [year, q] = key.split("-");
  return `${q} ${year}`;
};

const WorshipPage = () => {
  const [periodMode, setPeriodMode] = useState<PeriodMode>("quarter");
  const [rollingMonths, setRollingMonths] = useState(12);
  const [selectedMonth, setSelectedMonth] = useState<string>("");
  const [selectedQuarter, setSelectedQuarter] = useState<string>("");
  const [selectedTeam, setSelectedTeam] = useState<string>("all");
  const [playFilter, setPlayFilter] = useState<PlayFilter>("played");
  const [search, setSearch] = useState("");
  const [sortField, setSortField] = useState<SortField>("totalPlays");
  const [sortAsc, setSortAsc] = useState(false);
  const [draftIds, setDraftIds] = useState<string[]>([]);

  const toggleDraft = (id: string) => {
    setDraftIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  // Fetch 24 months once so switching months/quarters/rolling is instant
  const { data, isLoading, isFetching, error, refetch } = useWorshipData(24);

  const teamNames = useMemo(() => (data?.teams ?? []).map((t) => t.name), [data?.teams]);

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    for (const p of data?.plans ?? []) {
      if (p.date) set.add(getMonthKey(p.date));
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [data?.plans]);

  const availableQuarters = useMemo(() => {
    const set = new Set<string>();
    for (const p of data?.plans ?? []) {
      if (p.date) set.add(getQuarterKey(p.date));
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [data?.plans]);

  useEffect(() => {
    if (!selectedMonth && availableMonths.length > 0) {
      setSelectedMonth(availableMonths[0]);
    }
  }, [availableMonths, selectedMonth]);

  useEffect(() => {
    if (!selectedQuarter && availableQuarters.length > 0) {
      setSelectedQuarter(availableQuarters[0]);
    }
  }, [availableQuarters, selectedQuarter]);

  const periodLabel = useMemo(() => {
    if (periodMode === "month" && selectedMonth) return formatMonthKey(selectedMonth);
    if (periodMode === "quarter" && selectedQuarter) return formatQuarterKey(selectedQuarter);
    return `Last ${rollingMonths} Months`;
  }, [periodMode, selectedMonth, selectedQuarter, rollingMonths]);

  const matchesPeriod = useMemo(() => {
    const cutoff = format(subMonths(new Date(), rollingMonths), "yyyy-MM-dd");
    return (isoDate: string) => {
      if (periodMode === "month") return selectedMonth ? getMonthKey(isoDate) === selectedMonth : true;
      if (periodMode === "quarter") return selectedQuarter ? getQuarterKey(isoDate) === selectedQuarter : true;
      return isoDate >= cutoff;
    };
  }, [periodMode, selectedMonth, selectedQuarter, rollingMonths]);

  const scopedPlans = useMemo(() => {
    return (data?.plans ?? []).filter(
      (p) => matchesPeriod(p.date) && (selectedTeam === "all" || p.teamName === selectedTeam)
    );
  }, [data?.plans, matchesPeriod, selectedTeam]);

  const scopedPlays = useMemo(() => {
    return (data?.plays ?? []).filter(
      (p) => matchesPeriod(p.planDate) && (selectedTeam === "all" || p.teamName === selectedTeam)
    );
  }, [data?.plays, matchesPeriod, selectedTeam]);

  const songRows = useMemo<SongFrequencyRow[]>(() => {
    if (!data) return [];
    const map = new Map<string, SongFrequencyRow>();
    const playDatesBySong = new Map<string, string[]>();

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
        shortestGapDays: null,
      });
    }

    // Tally plays within the selected period & lead singer
    for (const play of scopedPlays) {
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
          shortestGapDays: null,
        };
        map.set(play.songId, row);
      }
      row.totalPlays += 1;
      row.teamCounts[play.teamName] = (row.teamCounts[play.teamName] || 0) + 1;
      if (!row.lastPlayed || play.planDate > row.lastPlayed) {
        row.lastPlayed = play.planDate;
      }
      const dates = playDatesBySong.get(play.songId) ?? [];
      dates.push(play.planDate);
      playDatesBySong.set(play.songId, dates);
    }

    // Compute shortest gap in days between consecutive plays for each song
    for (const [songId, dates] of playDatesBySong.entries()) {
      if (dates.length < 2) continue;
      const sorted = Array.from(new Set(dates)).sort();
      let minGap: number | null = null;
      for (let i = 1; i < sorted.length; i++) {
        const gap = Math.abs(differenceInCalendarDays(parseISO(sorted[i]), parseISO(sorted[i - 1])));
        if (minGap === null || gap < minGap) minGap = gap;
      }
      const row = map.get(songId);
      if (row) row.shortestGapDays = minGap;
    }

    return Array.from(map.values());
  }, [data, scopedPlays]);

  const lastPlayedBySong = useMemo(() => {
    const map = new Map<string, string | null>();
    for (const s of data?.songs ?? []) {
      map.set(s.id, s.lastScheduledAt ? s.lastScheduledAt.slice(0, 10) : null);
    }
    for (const p of data?.plays ?? []) {
      const prev = map.get(p.songId);
      if (!prev || p.planDate > prev) map.set(p.songId, p.planDate);
    }
    return map;
  }, [data?.songs, data?.plays]);

  const { uniqueSongsPlayed, libraryPct, avgPlaysPerSong, top10SharePct, quickRepeatCount, repeatAlerts, dustySongs } =
    useMemo(() => {
      const played = songRows.filter((r) => r.totalPlays > 0);
      const totalLibrary = data?.songs.length ?? 0;
      const totalPlays = scopedPlays.length;
      const pct = totalLibrary > 0 ? Math.round((played.length / totalLibrary) * 100) : 0;
      const avg = played.length > 0 ? (totalPlays / played.length).toFixed(1) : "0.0";

      const sortedByPlays = [...played].sort((a, b) => b.totalPlays - a.totalPlays);
      const top10Plays = sortedByPlays.slice(0, 10).reduce((sum, r) => sum + r.totalPlays, 0);
      const top10Pct = totalPlays > 0 ? Math.round((top10Plays / totalPlays) * 100) : 0;

      const quickRepeats = played.filter((r) => r.shortestGapDays !== null && r.shortestGapDays <= 28);

      const alerts: RepeatAlertItem[] = played
        .filter((r) => r.totalPlays >= 2)
        .sort((a, b) => {
          const aQuick = a.shortestGapDays !== null && a.shortestGapDays <= 28 ? 1 : 0;
          const bQuick = b.shortestGapDays !== null && b.shortestGapDays <= 28 ? 1 : 0;
          if (bQuick !== aQuick) return bQuick - aQuick;
          return b.totalPlays - a.totalPlays;
        })
        .map((r) => ({
          id: r.id,
          title: r.title,
          playCount: r.totalPlays,
          shortestGapDays: r.shortestGapDays,
          lastPlayed: r.lastPlayed,
        }));

      const today = new Date();
      const dusty: DustySongItem[] = songRows
        .map((r) => {
          const days = r.lastPlayed ? differenceInCalendarDays(today, parseISO(r.lastPlayed)) : null;
          return {
            id: r.id,
            title: r.title,
            author: r.author,
            lastPlayed: r.lastPlayed,
            daysSinceLastPlayed: days,
          };
        })
        .filter((s) => s.daysSinceLastPlayed === null || s.daysSinceLastPlayed >= 90)
        .sort((a, b) => {
          // Show songs that have been played before (oldest first) ahead of never-played
          if (a.daysSinceLastPlayed !== null && b.daysSinceLastPlayed !== null) {
            return b.daysSinceLastPlayed - a.daysSinceLastPlayed;
          }
          if (a.daysSinceLastPlayed !== null) return -1;
          if (b.daysSinceLastPlayed !== null) return 1;
          return a.title.localeCompare(b.title);
        });

      return {
        uniqueSongsPlayed: played.length,
        libraryPct: pct,
        avgPlaysPerSong: avg,
        top10SharePct: top10Pct,
        quickRepeatCount: quickRepeats.length,
        repeatAlerts: alerts,
        dustySongs: dusty,
      };
    }, [songRows, data?.songs.length, scopedPlays.length]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return songRows
      .filter((r) => {
        if (q && !r.title.toLowerCase().includes(q) && !r.author.toLowerCase().includes(q)) {
          return false;
        }
        if (playFilter === "played" && r.totalPlays === 0) return false;
        if (playFilter === "unplayed" && r.totalPlays > 0) return false;
        return true;
      })
      .sort((a, b) => {
        const dir = sortAsc ? 1 : -1;
        if (sortField === "title") return a.title.localeCompare(b.title) * dir;
        if (sortField === "lastPlayed") {
          return (a.lastPlayed || "").localeCompare(b.lastPlayed || "") * dir;
        }
        return (a.totalPlays - b.totalPlays) * dir || a.title.localeCompare(b.title);
      });
  }, [songRows, search, playFilter, sortField, sortAsc]);

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(field === "title");
    }
  };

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
              Track song repetition and library utilization across lead singers
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => refetch()}
            disabled={isFetching}
            className="rounded-xl gap-2 self-start sm:self-auto"
          >
            <RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
            Sync PCO
          </Button>
        </div>

        {/* Global Filter Bar: Time Increment (Month / Quarter / Rolling) + Lead Singer */}
        <div className="bg-card rounded-2xl p-4 shadow-soft mb-6 flex flex-wrap items-center gap-3">
          <div className="inline-flex rounded-xl bg-muted p-1">
            {(["month", "quarter", "rolling"] as PeriodMode[]).map((mode) => (
              <button
                key={mode}
                onClick={() => setPeriodMode(mode)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors capitalize ${
                  periodMode === mode
                    ? "bg-card text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {mode === "rolling" ? "Rolling" : `${mode}s`}
              </button>
            ))}
          </div>

          {periodMode === "month" && (
            <Select value={selectedMonth} onValueChange={setSelectedMonth}>
              <SelectTrigger className="w-[180px] rounded-xl bg-background">
                <SelectValue placeholder="Select month" />
              </SelectTrigger>
              <SelectContent>
                {availableMonths.map((m) => (
                  <SelectItem key={m} value={m}>
                    {formatMonthKey(m)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          {periodMode === "quarter" && (
            <Select value={selectedQuarter} onValueChange={setSelectedQuarter}>
              <SelectTrigger className="w-[160px] rounded-xl bg-background">
                <SelectValue placeholder="Select quarter" />
              </SelectTrigger>
              <SelectContent>
                {availableQuarters.map((q) => (
                  <SelectItem key={q} value={q}>
                    {formatQuarterKey(q)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          {periodMode === "rolling" && (
            <Select value={String(rollingMonths)} onValueChange={(v) => setRollingMonths(Number(v))}>
              <SelectTrigger className="w-[160px] rounded-xl bg-background">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="3">Last 3 Months</SelectItem>
                <SelectItem value="6">Last 6 Months</SelectItem>
                <SelectItem value="12">Last 12 Months</SelectItem>
                <SelectItem value="24">Last 24 Months</SelectItem>
              </SelectContent>
            </Select>
          )}

          <div className="h-6 w-px bg-border hidden sm:block" />

          <Select value={selectedTeam} onValueChange={setSelectedTeam}>
            <SelectTrigger className="w-[200px] rounded-xl bg-background">
              <SelectValue placeholder="All Lead Singers" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Lead Singers</SelectItem>
              {teamNames.map((t) => (
                <SelectItem key={t} value={t}>
                  {t}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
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
                  <span>Library Utilized</span>
                  <ListMusic className="h-4 w-4 text-primary" />
                </div>
                <div className="text-2xl font-display font-bold text-foreground">
                  {libraryPct}%
                </div>
                <div className="text-xs text-muted-foreground mt-1">
                  {uniqueSongsPlayed} of {data?.songs.length ?? 0} songs played
                </div>
              </div>
              <div className="bg-card rounded-2xl p-5 shadow-soft">
                <div className="flex items-center justify-between text-muted-foreground text-sm mb-1">
                  <span>Avg Plays / Song</span>
                  <Repeat className="h-4 w-4 text-secondary" />
                </div>
                <div className="text-2xl font-display font-bold text-foreground">
                  {avgPlaysPerSong}x
                </div>
                <div className="text-xs text-muted-foreground mt-1">
                  Top 10 songs = {top10SharePct}% of plays
                </div>
              </div>
              <div className="bg-card rounded-2xl p-5 shadow-soft">
                <div className="flex items-center justify-between text-muted-foreground text-sm mb-1">
                  <span>Quick Repeats (&le;28d)</span>
                  <AlertTriangle className="h-4 w-4 text-amber-500" />
                </div>
                <div className="text-2xl font-display font-bold text-foreground">
                  {quickRepeatCount}
                </div>
                <div className="text-xs text-muted-foreground mt-1">
                  {scopedPlays.length} total song plays
                </div>
              </div>
              <div className="bg-card rounded-2xl p-5 shadow-soft">
                <div className="flex items-center justify-between text-muted-foreground text-sm mb-1">
                  <span>Services Analyzed</span>
                  <Calendar className="h-4 w-4 text-primary" />
                </div>
                <div className="text-2xl font-display font-bold text-foreground">
                  {scopedPlans.length}
                </div>
                <div className="text-xs text-muted-foreground mt-1">{periodLabel}</div>
              </div>
            </div>

            {/* Sunday Planning Tool: AI Sermon Helper + Fresh Suggestions + Theme Matcher + Draft Setlist */}
            <WorshipPlanner
              songs={data?.songs ?? []}
              lastPlayedBySong={lastPlayedBySong}
              draftIds={draftIds}
              onToggleDraft={toggleDraft}
              onSetDraft={setDraftIds}
            />

            {/* Team Cross-Pollination */}
            <TeamCrossPollination
              teamNames={teamNames}
              plays={scopedPlays}
              songs={data?.songs ?? []}
              draftIds={draftIds}
              onToggleDraft={toggleDraft}
            />

            {/* Rotation Health Insights */}
            <RotationInsights repeatAlerts={repeatAlerts} dustySongs={dustySongs} />

            {/* Grouped Bar Chart */}
            <WorshipFrequencyChart
              rows={songRows}
              teamNames={teamNames}
              selectedTeam={selectedTeam}
              periodLabel={periodLabel}
            />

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
                      {selectedTeam === "all" &&
                        teamNames.map((team) => (
                          <th key={team} className="py-3 px-3 font-medium text-right whitespace-nowrap">
                            {team}
                          </th>
                        ))}
                      <th className="py-3 px-3 font-medium text-right whitespace-nowrap">
                        Shortest Gap
                      </th>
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
                          colSpan={(selectedTeam === "all" ? teamNames.length : 0) + 4}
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
                          {selectedTeam === "all" &&
                            teamNames.map((team) => (
                              <td key={team} className="py-3 px-3 text-right text-muted-foreground">
                                {row.teamCounts[team] || 0}
                              </td>
                            ))}
                          <td className="py-3 px-3 text-right whitespace-nowrap">
                            {row.shortestGapDays !== null ? (
                              <span
                                className={
                                  row.shortestGapDays <= 28
                                    ? "text-destructive font-medium"
                                    : "text-muted-foreground"
                                }
                              >
                                {row.shortestGapDays}d
                              </span>
                            ) : (
                              <span className="text-muted-foreground">—</span>
                            )}
                          </td>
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