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
import {
  RefreshCw,
  Search,
  ArrowUpDown,
  Calendar,
  ListMusic,
  Repeat,
  AlertTriangle,
  Music2,
  SlidersHorizontal,
  Sparkles,
  Library,
  type LucideIcon,
} from "lucide-react";
import { differenceInCalendarDays, format, parseISO, subMonths } from "date-fns";

type SortField = "totalPlays" | "title" | "lastPlayed";
type PlayFilter = "all" | "played" | "unplayed";
type PeriodMode = "quarter" | "month" | "rolling";

const getMonthKey = (isoDate: string) => isoDate.slice(0, 7);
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

interface MetricCardProps {
  label: string;
  value: string;
  detail: string;
  icon: LucideIcon;
  tone?: "primary" | "secondary" | "accent";
}

const MetricCard = ({ label, value, detail, icon: Icon, tone = "primary" }: MetricCardProps) => {
  const iconStyles = {
    primary: "bg-primary/10 text-primary",
    secondary: "bg-secondary/10 text-secondary",
    accent: "bg-accent/15 text-accent",
  };

  return (
    <article className="group relative overflow-hidden rounded-2xl border border-border/70 bg-card p-5 shadow-soft transition-all duration-300 hover:-translate-y-0.5 hover:shadow-card-hover">
      <div className="absolute -right-8 -top-8 h-24 w-24 rounded-full bg-primary/[0.025] transition-transform duration-300 group-hover:scale-125" />
      <div className="relative">
        <div className="mb-5 flex items-start justify-between gap-3">
          <span className="text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">{label}</span>
          <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${iconStyles[tone]}`}>
            <Icon className="h-4 w-4" />
          </div>
        </div>
        <div className="font-display text-3xl font-bold tracking-tight text-foreground">{value}</div>
        <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{detail}</p>
      </div>
    </article>
  );
};

const SectionHeading = ({ eyebrow, title, description }: { eyebrow: string; title: string; description: string }) => (
  <div className="flex items-end justify-between gap-4 px-1 pt-2">
    <div>
      <div className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-secondary">{eyebrow}</div>
      <h2 className="font-display text-xl font-bold tracking-tight text-foreground">{title}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{description}</p>
    </div>
    <div className="hidden h-px flex-1 bg-border/70 sm:block" />
  </div>
);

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
    if (!selectedMonth && availableMonths.length > 0) setSelectedMonth(availableMonths[0]);
  }, [availableMonths, selectedMonth]);

  useEffect(() => {
    if (!selectedQuarter && availableQuarters.length > 0) setSelectedQuarter(availableQuarters[0]);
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
      if (!row.lastPlayed || play.planDate > row.lastPlayed) row.lastPlayed = play.planDate;
      const dates = playDatesBySong.get(play.songId) ?? [];
      dates.push(play.planDate);
      playDatesBySong.set(play.songId, dates);
    }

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
    for (const s of data?.songs ?? []) map.set(s.id, s.lastScheduledAt ? s.lastScheduledAt.slice(0, 10) : null);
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
        if (q && !r.title.toLowerCase().includes(q) && !r.author.toLowerCase().includes(q)) return false;
        if (playFilter === "played" && r.totalPlays === 0) return false;
        if (playFilter === "unplayed" && r.totalPlays > 0) return false;
        return true;
      })
      .sort((a, b) => {
        const dir = sortAsc ? 1 : -1;
        if (sortField === "title") return a.title.localeCompare(b.title) * dir;
        if (sortField === "lastPlayed") return (a.lastPlayed || "").localeCompare(b.lastPlayed || "") * dir;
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
    <div className="flex min-h-screen bg-background">
      <DashboardSidebar />
      <main className="ml-[72px] min-w-0 flex-1">
        <div className="mx-auto max-w-[1500px] p-4 sm:p-6 lg:p-8">
          <section className="relative overflow-hidden rounded-[28px] bg-primary px-6 pb-20 pt-7 text-primary-foreground shadow-card sm:px-8 sm:pt-8">
            <div className="pointer-events-none absolute -right-16 -top-24 h-80 w-80 rounded-full border-[44px] border-primary-foreground/[0.045]" />
            <div className="pointer-events-none absolute -bottom-32 right-36 h-72 w-72 rounded-full border border-primary-foreground/10" />
            <Music2 className="pointer-events-none absolute right-16 top-16 h-24 w-24 rotate-12 text-primary-foreground/[0.06]" />
            <div className="relative z-10 flex flex-col justify-between gap-6 md:flex-row md:items-start">
              <div className="max-w-2xl">
                <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-primary-foreground/15 bg-primary-foreground/[0.08] px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-primary-foreground/80">
                  <Sparkles className="h-3.5 w-3.5 text-accent" />
                  Sunday worship workspace
                </div>
                <h1 className="font-display text-3xl font-bold leading-[1.08] tracking-[-0.035em] sm:text-4xl lg:text-[42px]">
                  Plan with purpose.
                  <span className="mt-1 block text-accent">Keep every song fresh.</span>
                </h1>
                <p className="mt-4 max-w-xl text-sm leading-relaxed text-primary-foreground/70 sm:text-[15px]">
                  Build thoughtful setlists, discover underused songs, and give both worship teams a healthy, shared repertoire.
                </p>
              </div>
              <div className="flex shrink-0 flex-col items-start gap-3 md:items-end">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => refetch()}
                  disabled={isFetching}
                  className="h-10 gap-2 rounded-xl border-primary-foreground/20 bg-primary-foreground/10 text-primary-foreground shadow-none hover:bg-primary-foreground/20 hover:text-primary-foreground"
                >
                  <RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
                  {isFetching ? "Syncing…" : "Sync Planning Center"}
                </Button>
                <span className="inline-flex items-center gap-1.5 text-[11px] text-primary-foreground/55">
                  <span className="h-1.5 w-1.5 rounded-full bg-accent" />
                  Live song library &amp; service history
                </span>
              </div>
            </div>
          </section>

          <section className="relative z-20 -mt-12 mx-3 rounded-2xl border border-border/70 bg-card p-4 shadow-card-hover sm:mx-6 sm:p-5">
            <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
              <div className="flex flex-wrap items-end gap-3">
                <div>
                  <label className="mb-2 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                    <Calendar className="h-3 w-3" /> Time period
                  </label>
                  <div className="inline-flex rounded-xl bg-muted/70 p-1">
                    {(["month", "quarter", "rolling"] as PeriodMode[]).map((mode) => (
                      <button
                        key={mode}
                        onClick={() => setPeriodMode(mode)}
                        className={`rounded-lg px-3.5 py-2 text-xs font-semibold capitalize transition-all ${
                          periodMode === mode
                            ? "bg-card text-primary shadow-sm"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {mode === "rolling" ? "Rolling" : `${mode}s`}
                      </button>
                    ))}
                  </div>
                </div>

                {periodMode === "month" && (
                  <div>
                    <label className="mb-2 block text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground">Month</label>
                    <Select value={selectedMonth} onValueChange={setSelectedMonth}>
                      <SelectTrigger className="h-[42px] w-[180px] rounded-xl border-border/70 bg-background">
                        <SelectValue placeholder="Select month" />
                      </SelectTrigger>
                      <SelectContent>
                        {availableMonths.map((m) => <SelectItem key={m} value={m}>{formatMonthKey(m)}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                )}

                {periodMode === "quarter" && (
                  <div>
                    <label className="mb-2 block text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground">Quarter</label>
                    <Select value={selectedQuarter} onValueChange={setSelectedQuarter}>
                      <SelectTrigger className="h-[42px] w-[160px] rounded-xl border-border/70 bg-background">
                        <SelectValue placeholder="Select quarter" />
                      </SelectTrigger>
                      <SelectContent>
                        {availableQuarters.map((q) => <SelectItem key={q} value={q}>{formatQuarterKey(q)}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                )}

                {periodMode === "rolling" && (
                  <div>
                    <label className="mb-2 block text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground">Window</label>
                    <Select value={String(rollingMonths)} onValueChange={(v) => setRollingMonths(Number(v))}>
                      <SelectTrigger className="h-[42px] w-[170px] rounded-xl border-border/70 bg-background"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="3">Last 3 Months</SelectItem>
                        <SelectItem value="6">Last 6 Months</SelectItem>
                        <SelectItem value="12">Last 12 Months</SelectItem>
                        <SelectItem value="24">Last 24 Months</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                )}

                <div>
                  <label className="mb-2 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                    <SlidersHorizontal className="h-3 w-3" /> Lead singer
                  </label>
                  <Select value={selectedTeam} onValueChange={setSelectedTeam}>
                    <SelectTrigger className="h-[42px] w-[200px] rounded-xl border-border/70 bg-background">
                      <SelectValue placeholder="All Lead Singers" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Lead Singers</SelectItem>
                      {teamNames.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="flex items-center gap-3 border-t border-border/70 pt-3 xl:border-l xl:border-t-0 xl:pl-5 xl:pt-0">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-secondary/10 text-secondary"><Music2 className="h-4 w-4" /></div>
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Now viewing</div>
                  <div className="text-sm font-semibold text-foreground">{periodLabel}</div>
                </div>
              </div>
            </div>
          </section>

          {error && (
            <div className="mt-6 rounded-2xl border border-destructive/20 bg-destructive/10 p-4 text-sm text-destructive">
              Could not load Planning Center Services data: {error instanceof Error ? error.message : "Unknown error"}
            </div>
          )}

          {isLoading ? (
            <div className="mt-7 space-y-6">
              <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                {[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-40 rounded-2xl" />)}
              </div>
              <Skeleton className="h-[360px] rounded-3xl" />
              <Skeleton className="h-[400px] rounded-3xl" />
            </div>
          ) : (
            <div className="mt-7 space-y-7">
              <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
                <MetricCard
                  label="Library utilized"
                  value={`${libraryPct}%`}
                  detail={`${uniqueSongsPlayed} of ${data?.songs.length ?? 0} songs played`}
                  icon={ListMusic}
                />
                <MetricCard
                  label="Avg plays / song"
                  value={`${avgPlaysPerSong}x`}
                  detail={`Top 10 songs account for ${top10SharePct}% of plays`}
                  icon={Repeat}
                  tone="secondary"
                />
                <MetricCard
                  label="Quick repeats"
                  value={String(quickRepeatCount)}
                  detail={`Repeated within 28 days · ${scopedPlays.length} total plays`}
                  icon={AlertTriangle}
                  tone="accent"
                />
                <MetricCard
                  label="Services analyzed"
                  value={String(scopedPlans.length)}
                  detail={periodLabel}
                  icon={Calendar}
                  tone="secondary"
                />
              </div>

              <SectionHeading
                eyebrow="Plan the service"
                title="From passage to setlist"
                description="Find the right songs, rediscover forgotten favorites, and shape a thoughtful flow."
              />
              <WorshipPlanner
                songs={data?.songs ?? []}
                lastPlayedBySong={lastPlayedBySong}
                draftIds={draftIds}
                onToggleDraft={toggleDraft}
                onSetDraft={setDraftIds}
              />

              <SectionHeading
                eyebrow="Rotation health"
                title="Share songs. Avoid ruts."
                description="Spot repetition early and help both teams learn from one another."
              />
              <TeamCrossPollination
                teamNames={teamNames}
                plays={scopedPlays}
                songs={data?.songs ?? []}
                draftIds={draftIds}
                onToggleDraft={toggleDraft}
              />
              <RotationInsights repeatAlerts={repeatAlerts} dustySongs={dustySongs} />

              <SectionHeading
                eyebrow="Song library"
                title="Know your repertoire"
                description="Compare team tendencies and explore the complete history behind every song."
              />
              <WorshipFrequencyChart
                rows={songRows}
                teamNames={teamNames}
                selectedTeam={selectedTeam}
                periodLabel={periodLabel}
              />

              <section className="overflow-hidden rounded-3xl border border-border/70 bg-card shadow-soft">
                <div className="border-b border-border/70 p-5 sm:p-6">
                  <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
                    <div className="flex items-start gap-3">
                      <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><Library className="h-5 w-5" /></div>
                      <div>
                        <h2 className="font-display text-lg font-semibold text-foreground">Song Frequency Breakdown</h2>
                        <p className="mt-0.5 text-sm text-muted-foreground">Showing {filteredRows.length} of {songRows.length} songs</p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="relative">
                        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                        <Input
                          placeholder="Search songs or authors…"
                          value={search}
                          onChange={(e) => setSearch(e.target.value)}
                          className="h-10 w-full rounded-xl border-border/70 bg-background pl-9 sm:w-[240px]"
                        />
                      </div>
                      <Select value={playFilter} onValueChange={(v) => setPlayFilter(v as PlayFilter)}>
                        <SelectTrigger className="h-10 w-[160px] rounded-xl border-border/70 bg-background"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="played">Played Songs</SelectItem>
                          <SelectItem value="unplayed">Not Played</SelectItem>
                          <SelectItem value="all">All Library Songs</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                </div>

                <div className="overflow-x-auto p-2 sm:p-3">
                  <table className="w-full border-separate border-spacing-0 text-sm">
                    <thead>
                      <tr className="text-left text-muted-foreground">
                        <th className="rounded-l-xl bg-muted/45 px-4 py-3 text-[11px] font-semibold uppercase tracking-wider">
                          <button onClick={() => toggleSort("title")} className="inline-flex items-center gap-1.5 hover:text-foreground">
                            Song <ArrowUpDown className="h-3.5 w-3.5" />
                          </button>
                        </th>
                        <th className="bg-muted/45 px-3 py-3 text-right text-[11px] font-semibold uppercase tracking-wider">
                          <button onClick={() => toggleSort("totalPlays")} className="inline-flex items-center gap-1.5 hover:text-foreground">
                            Total <ArrowUpDown className="h-3.5 w-3.5" />
                          </button>
                        </th>
                        {selectedTeam === "all" && teamNames.map((team) => (
                          <th key={team} className="whitespace-nowrap bg-muted/45 px-3 py-3 text-right text-[11px] font-semibold uppercase tracking-wider">{team}</th>
                        ))}
                        <th className="whitespace-nowrap bg-muted/45 px-3 py-3 text-right text-[11px] font-semibold uppercase tracking-wider">Shortest Gap</th>
                        <th className="whitespace-nowrap rounded-r-xl bg-muted/45 px-4 py-3 text-right text-[11px] font-semibold uppercase tracking-wider">
                          <button onClick={() => toggleSort("lastPlayed")} className="inline-flex items-center gap-1.5 hover:text-foreground">
                            Last Played <ArrowUpDown className="h-3.5 w-3.5" />
                          </button>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredRows.length === 0 ? (
                        <tr>
                          <td colSpan={(selectedTeam === "all" ? teamNames.length : 0) + 4} className="py-12 text-center text-muted-foreground">
                            No songs match your current filters.
                          </td>
                        </tr>
                      ) : (
                        filteredRows.map((row) => (
                          <tr key={row.id} className="group transition-colors hover:bg-primary/[0.025]">
                            <td className="border-b border-border/50 px-4 py-3.5">
                              <div className="font-medium text-foreground">{row.title}</div>
                              {row.author && <div className="mt-0.5 text-xs text-muted-foreground">{row.author}</div>}
                            </td>
                            <td className="border-b border-border/50 px-3 py-3.5 text-right">
                              <span className="inline-flex min-w-7 justify-center rounded-lg bg-primary/[0.07] px-2 py-1 text-xs font-bold text-primary">{row.totalPlays}</span>
                            </td>
                            {selectedTeam === "all" && teamNames.map((team) => (
                              <td key={team} className="border-b border-border/50 px-3 py-3.5 text-right text-muted-foreground">{row.teamCounts[team] || 0}</td>
                            ))}
                            <td className="whitespace-nowrap border-b border-border/50 px-3 py-3.5 text-right">
                              {row.shortestGapDays !== null ? (
                                <span className={row.shortestGapDays <= 28 ? "font-semibold text-destructive" : "text-muted-foreground"}>{row.shortestGapDays}d</span>
                              ) : <span className="text-muted-foreground">—</span>}
                            </td>
                            <td className="whitespace-nowrap border-b border-border/50 px-4 py-3.5 text-right text-muted-foreground">{formatDate(row.lastPlayed)}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}
        </div>
      </main>
      <AIChatPanel />
    </div>
  );
};

export default WorshipPage;
