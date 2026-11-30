import { useMemo, useState } from "react";
import { WorshipSong } from "@/hooks/useWorshipData";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { differenceInCalendarDays, format, parseISO } from "date-fns";
import { Copy, Check, Plus, X, Shuffle, Sparkles, Tag, ListChecks, Wand2, Loader2, Music2 } from "lucide-react";
import { toast } from "sonner";

interface Props {
  songs: WorshipSong[];
  lastPlayedBySong: Map<string, string | null>;
  draftIds: string[];
  onToggleDraft: (id: string) => void;
  onSetDraft: (ids: string[]) => void;
}

interface AiRecommendation {
  songId: string;
  role: string;
  reason: string;
}

const parseThemes = (raw: string): string[] =>
  raw
    .split(/[,;/]+/)
    .map((t) => t.trim())
    .filter(Boolean);

const WorshipPlanner = ({ songs, lastPlayedBySong, draftIds, onToggleDraft, onSetDraft }: Props) => {
  const [selectedTheme, setSelectedTheme] = useState<string>("");
  const [themeQuery, setThemeQuery] = useState("");
  const [shuffleSeed, setShuffleSeed] = useState(0);
  const [sermonPrompt, setSermonPrompt] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [aiRecs, setAiRecs] = useState<AiRecommendation[]>([]);

  const today = useMemo(() => new Date(), []);

  const enrichedSongs = useMemo(() => {
    return songs.map((s) => {
      const lastPlayed = lastPlayedBySong.get(s.id) ?? (s.lastScheduledAt ? s.lastScheduledAt.slice(0, 10) : null);
      const daysAgo = lastPlayed ? differenceInCalendarDays(today, parseISO(lastPlayed)) : null;
      return {
        ...s,
        themeList: parseThemes(s.themes || ""),
        lastPlayed,
        daysAgo,
      };
    });
  }, [songs, lastPlayedBySong, today]);

  // Build top themes list sorted by song count
  const allThemes = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of enrichedSongs) {
      for (const t of s.themeList) {
        counts.set(t, (counts.get(t) || 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([name, count]) => ({ name, count }));
  }, [enrichedSongs]);

  // Suggestions bar: songs not played in 90+ days (or never), optionally matching selectedTheme
  const suggestions = useMemo(() => {
    const pool = enrichedSongs.filter((s) => {
      const isDue = s.daysAgo === null || s.daysAgo >= 90;
      if (!isDue) return false;
      if (selectedTheme && !s.themeList.some((t) => t.toLowerCase() === selectedTheme.toLowerCase())) {
        return false;
      }
      return !draftIds.includes(s.id);
    });
    if (pool.length <= 5) return pool;
    // Deterministic rotation based on shuffleSeed
    const offset = (shuffleSeed * 5) % pool.length;
    const rotated = [...pool.slice(offset), ...pool.slice(0, offset)];
    return rotated.slice(0, 5);
  }, [enrichedSongs, selectedTheme, draftIds, shuffleSeed]);

  // Theme-matched songs
  const matchedSongs = useMemo(() => {
    const q = themeQuery.trim().toLowerCase();
    if (!selectedTheme && !q) return [];
    return enrichedSongs
      .filter((s) => {
        if (selectedTheme && !s.themeList.some((t) => t.toLowerCase() === selectedTheme.toLowerCase())) {
          return false;
        }
        if (q) {
          const inTheme = s.themeList.some((t) => t.toLowerCase().includes(q));
          const inTitle = s.title.toLowerCase().includes(q);
          if (!inTheme && !inTitle) return false;
        }
        return true;
      })
      .sort((a, b) => {
        // Prioritize songs not played recently (freshness first)
        const aScore = a.daysAgo === null ? 9999 : a.daysAgo;
        const bScore = b.daysAgo === null ? 9999 : b.daysAgo;
        return bScore - aScore;
      });
  }, [enrichedSongs, selectedTheme, themeQuery]);

  const draftSongs = useMemo(
    () => draftIds.map((id) => enrichedSongs.find((s) => s.id === id)).filter(Boolean) as typeof enrichedSongs,
    [draftIds, enrichedSongs]
  );

  const songById = useMemo(() => new Map(enrichedSongs.map((s) => [s.id, s])), [enrichedSongs]);

  const copySetlist = async () => {
    if (draftSongs.length === 0) return;
    const text = draftSongs
      .map((s, i) => {
        const meta = [s.defaultKey ? `Key ${s.defaultKey}` : "", s.bpm ? `${s.bpm} BPM` : ""].filter(Boolean).join(", ");
        return `${i + 1}. ${s.title}${meta ? ` (${meta})` : ""}${s.author ? ` — ${s.author}` : ""}`;
      })
      .join("\n");
    await navigator.clipboard.writeText(text);
    toast.success("Draft setlist copied to clipboard");
  };

  const handleSuggestSetlist = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = sermonPrompt.trim();
    if (!trimmed) return;
    setAiLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke("suggest-worship-setlist", {
        body: {
          prompt: trimmed,
          songs: enrichedSongs.map((s) => ({
            id: s.id,
            title: s.title,
            author: s.author,
            themes: s.themes,
            daysAgo: s.daysAgo,
            defaultKey: s.defaultKey || "",
            bpm: s.bpm ?? null,
          })),
        },
      });
      if (error) throw new Error(error.message);
      if (data?.error) throw new Error(data.error);
      setAiRecs(data?.recommendations ?? []);
      if (!data?.recommendations?.length) toast.info("No matching songs found for that topic.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not generate suggestions");
    } finally {
      setAiLoading(false);
    }
  };

  const formatLast = (iso: string | null, daysAgo: number | null) => {
    if (!iso || daysAgo === null) return "Not played yet";
    try {
      return `${format(parseISO(iso), "MMM d, yyyy")} (${daysAgo}d ago)`;
    } catch {
      return `${daysAgo}d ago`;
    }
  };

  return (
    <div className="space-y-6">
      {/* AI Sermon-to-Setlist Helper */}
      <div className="bg-card rounded-2xl p-5 shadow-soft">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
          <div>
            <h2 className="text-base font-display font-semibold text-foreground flex items-center gap-2">
              <Wand2 className="h-4 w-4 text-primary" />
              AI Sermon-to-Setlist Helper
            </h2>
            <p className="text-xs text-muted-foreground">
              Enter a sermon passage or topic to get a 4–5 song setlist from your PCO library, avoiding recent repeats
            </p>
          </div>
          {aiRecs.length > 0 && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => onSetDraft(aiRecs.map((r) => r.songId))}
              className="rounded-xl text-xs h-8 shrink-0"
            >
              Load All into Setlist
            </Button>
          )}
        </div>

        <form onSubmit={handleSuggestSetlist} className="flex flex-col sm:flex-row gap-2">
          <Input
            placeholder='e.g. "Romans 8 — no condemnation, assurance, Spirit-led life"'
            value={sermonPrompt}
            onChange={(e) => setSermonPrompt(e.target.value)}
            className="rounded-xl flex-1"
          />
          <Button type="submit" disabled={aiLoading || !sermonPrompt.trim()} className="rounded-xl gap-2 shrink-0">
            {aiLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wand2 className="h-4 w-4" />}
            Suggest Setlist
          </Button>
        </form>

        {aiRecs.length > 0 && (
          <div className="mt-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
            {aiRecs.map((rec) => {
              const song = songById.get(rec.songId);
              if (!song) return null;
              const inDraft = draftIds.includes(song.id);
              return (
                <div
                  key={rec.songId}
                  className="rounded-xl border border-border bg-background/60 p-3 flex flex-col justify-between gap-2"
                >
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-primary">
                      {rec.role}
                    </div>
                    <div className="font-medium text-sm text-foreground mt-0.5">{song.title}</div>
                    <div className="text-[11px] text-muted-foreground mt-0.5">
                      {[song.defaultKey ? `Key ${song.defaultKey}` : "", song.bpm ? `${song.bpm} BPM` : "", song.daysAgo !== null ? `${song.daysAgo}d ago` : "Never played"]
                        .filter(Boolean)
                        .join(" · ")}
                    </div>
                    <p className="text-xs text-muted-foreground mt-1.5 leading-snug">{rec.reason}</p>
                  </div>
                  <Button
                    variant={inDraft ? "secondary" : "outline"}
                    size="sm"
                    onClick={() => onToggleDraft(song.id)}
                    className="w-full h-7 text-xs rounded-lg gap-1"
                  >
                    {inDraft ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                    {inDraft ? "Added" : "Add"}
                  </Button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Suggestions Bar: Haven't Been Played in a While */}
      <div className="bg-card rounded-2xl p-5 shadow-soft">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" />
            <h2 className="text-base font-display font-semibold text-foreground">
              Fresh Suggestions{selectedTheme ? ` for “${selectedTheme}”` : " — Not Played Recently"}
            </h2>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setShuffleSeed((s) => s + 1)}
            className="rounded-xl gap-1.5 text-xs h-8"
          >
            <Shuffle className="h-3.5 w-3.5" />
            More ideas
          </Button>
        </div>

        {suggestions.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No overdue songs match this filter right now.
          </p>
        ) : (
          <div className="flex gap-3 overflow-x-auto pb-1">
            {suggestions.map((song) => (
              <div
                key={song.id}
                className="min-w-[210px] max-w-[240px] shrink-0 rounded-xl border border-border bg-background/60 p-3 flex flex-col justify-between gap-2"
              >
                <div>
                  <div className="font-medium text-sm text-foreground truncate" title={song.title}>
                    {song.title}
                  </div>
                  <div className="text-xs text-muted-foreground mt-0.5">
                    {song.daysAgo !== null ? `${song.daysAgo} days ago` : "Never played"}
                    {song.defaultKey ? ` · Key ${song.defaultKey}` : ""}
                    {song.bpm ? ` · ${song.bpm} BPM` : ""}
                  </div>
                  {song.themeList.length > 0 && (
                    <div className="text-[11px] text-muted-foreground truncate mt-1">
                      {song.themeList.slice(0, 2).join(" · ")}
                    </div>
                  )}
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => onToggleDraft(song.id)}
                  className="w-full h-7 text-xs rounded-lg gap-1"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add to Setlist
                </Button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Theme Matcher + Draft Setlist Builder */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-card rounded-2xl p-6 shadow-soft">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-lg font-display font-semibold text-foreground flex items-center gap-2">
                <Tag className="h-4 w-4 text-primary" />
                Match Songs by Theme
              </h2>
              <p className="text-sm text-muted-foreground">
                Pick a sermon theme or search PCO song themes — sorted freshest first
              </p>
            </div>
            <Input
              placeholder="Search theme or title..."
              value={themeQuery}
              onChange={(e) => setThemeQuery(e.target.value)}
              className="w-full sm:w-[220px] rounded-xl"
            />
          </div>

          {allThemes.length > 0 ? (
            <div className="flex flex-wrap gap-1.5 mb-4">
              {selectedTheme && (
                <button
                  onClick={() => setSelectedTheme("")}
                  className="px-2.5 py-1 rounded-full text-xs font-medium bg-destructive/10 text-destructive hover:bg-destructive/20 transition-colors"
                >
                  Clear theme ×
                </button>
              )}
              {allThemes.slice(0, 18).map((t) => {
                const active = selectedTheme.toLowerCase() === t.name.toLowerCase();
                return (
                  <button
                    key={t.name}
                    onClick={() => setSelectedTheme(active ? "" : t.name)}
                    className={`px-2.5 py-1 rounded-full text-xs font-medium transition-colors ${
                      active
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {t.name} <span className="opacity-70">({t.count})</span>
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground mb-4">
              Tip: Add themes to songs in Planning Center Services to unlock one-click theme chips here.
            </p>
          )}

          {!selectedTheme && !themeQuery.trim() ? (
            <p className="text-sm text-muted-foreground py-6 text-center">
              Select a theme above or type a keyword to see matching songs.
            </p>
          ) : matchedSongs.length === 0 ? (
            <p className="text-sm text-muted-foreground py-6 text-center">
              No songs matched that theme.
            </p>
          ) : (
            <ul className="divide-y divide-border/50 max-h-[320px] overflow-y-auto pr-1">
              {matchedSongs.map((song) => {
                const inDraft = draftIds.includes(song.id);
                const isRecent = song.daysAgo !== null && song.daysAgo <= 28;
                return (
                  <li key={song.id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-foreground truncate">{song.title}</span>
                        {isRecent && (
                          <span className="shrink-0 px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-500/15 text-amber-700 dark:text-amber-400">
                            Played recently
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {formatLast(song.lastPlayed, song.daysAgo)}
                        {song.defaultKey ? ` · Key ${song.defaultKey}` : ""}
                        {song.bpm ? ` · ${song.bpm} BPM` : ""}
                        {song.themeList.length > 0 && ` · ${song.themeList.join(", ")}`}
                      </div>
                    </div>
                    <Button
                      variant={inDraft ? "secondary" : "outline"}
                      size="sm"
                      onClick={() => onToggleDraft(song.id)}
                      className="shrink-0 h-7 px-2.5 text-xs rounded-lg gap-1"
                    >
                      {inDraft ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                      {inDraft ? "Added" : "Add"}
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Draft Sunday Setlist */}
        <div className="bg-card rounded-2xl p-6 shadow-soft flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-lg font-display font-semibold text-foreground flex items-center gap-2">
                <ListChecks className="h-4 w-4 text-primary" />
                Draft Setlist
              </h2>
              <span className="text-xs text-muted-foreground">{draftSongs.length} songs</span>
            </div>
            {draftSongs.length === 0 ? (
              <p className="text-sm text-muted-foreground py-8 text-center">
                Click <strong>Add</strong> on any suggestion or theme match to build a Sunday setlist.
              </p>
            ) : (
              <ol className="space-y-2">
                {draftSongs.map((s, idx) => (
                  <li
                    key={s.id}
                    className="flex items-center justify-between gap-2 rounded-xl bg-muted/50 px-3 py-2 text-sm"
                  >
                    <div className="min-w-0">
                      <span className="text-xs text-muted-foreground mr-2">{idx + 1}.</span>
                      <span className="font-medium text-foreground">{s.title}</span>
                      {(s.defaultKey || s.bpm) && (
                        <div className="text-[11px] text-muted-foreground pl-5">
                          {[s.defaultKey ? `Key ${s.defaultKey}` : "", s.bpm ? `${s.bpm} BPM` : ""]
                            .filter(Boolean)
                            .join(" · ")}
                        </div>
                      )}
                    </div>
                    <button
                      onClick={() => onToggleDraft(s.id)}
                      aria-label={`Remove ${s.title}`}
                      className="text-muted-foreground hover:text-destructive"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ol>
            )}
          </div>

          {/* Key & Tempo Flow Summary */}
          {draftSongs.length >= 2 && (draftSongs.some((s) => s.defaultKey) || draftSongs.some((s) => s.bpm)) && (
            <div className="mt-4 rounded-xl bg-muted/40 p-3 text-xs space-y-1">
              <div className="font-semibold text-foreground flex items-center gap-1.5">
                <Music2 className="h-3.5 w-3.5 text-primary" />
                Key &amp; Tempo Flow
              </div>
              {draftSongs.some((s) => s.defaultKey) && (
                <div className="text-muted-foreground">
                  Keys:{" "}
                  <span className="text-foreground font-medium">
                    {draftSongs.map((s) => s.defaultKey || "—").join(" → ")}
                  </span>
                </div>
              )}
              {draftSongs.some((s) => s.bpm) && (
                <div className="text-muted-foreground">
                  Tempo:{" "}
                  <span className="text-foreground font-medium">
                    {draftSongs.map((s) => (s.bpm ? `${s.bpm}` : "—")).join(" → ")} BPM
                  </span>
                </div>
              )}
            </div>
          )}

          {draftSongs.length > 0 && (
            <div className="flex items-center gap-2 mt-4 pt-4 border-t border-border">
              <Button size="sm" onClick={copySetlist} className="flex-1 rounded-xl gap-1.5">
                <Copy className="h-3.5 w-3.5" />
                Copy Setlist
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => onSetDraft([])}
                className="rounded-xl text-xs"
              >
                Clear
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default WorshipPlanner;