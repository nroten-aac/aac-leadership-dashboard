import { useMemo, useState } from "react";
import { WorshipSong } from "@/hooks/useWorshipData";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { differenceInCalendarDays, format, parseISO } from "date-fns";
import { Copy, Check, Plus, X, Shuffle, Sparkles, Tag, ListChecks, Wand2, Loader2, Music2, Clock3, ArrowRight } from "lucide-react";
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
  raw.split(/[,;/]+/).map((t) => t.trim()).filter(Boolean);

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
      return { ...s, themeList: parseThemes(s.themes || ""), lastPlayed, daysAgo };
    });
  }, [songs, lastPlayedBySong, today]);

  const allThemes = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of enrichedSongs) {
      for (const t of s.themeList) counts.set(t, (counts.get(t) || 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([name, count]) => ({ name, count }));
  }, [enrichedSongs]);

  const suggestions = useMemo(() => {
    const pool = enrichedSongs.filter((s) => {
      const isDue = s.daysAgo === null || s.daysAgo >= 90;
      if (!isDue) return false;
      if (selectedTheme && !s.themeList.some((t) => t.toLowerCase() === selectedTheme.toLowerCase())) return false;
      return !draftIds.includes(s.id);
    });
    if (pool.length <= 5) return pool;
    const offset = (shuffleSeed * 5) % pool.length;
    const rotated = [...pool.slice(offset), ...pool.slice(0, offset)];
    return rotated.slice(0, 5);
  }, [enrichedSongs, selectedTheme, draftIds, shuffleSeed]);

  const matchedSongs = useMemo(() => {
    const q = themeQuery.trim().toLowerCase();
    if (!selectedTheme && !q) return [];
    return enrichedSongs
      .filter((s) => {
        if (selectedTheme && !s.themeList.some((t) => t.toLowerCase() === selectedTheme.toLowerCase())) return false;
        if (q) {
          const inTheme = s.themeList.some((t) => t.toLowerCase().includes(q));
          const inTitle = s.title.toLowerCase().includes(q);
          if (!inTheme && !inTitle) return false;
        }
        return true;
      })
      .sort((a, b) => {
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
    const text = draftSongs.map((s, i) => {
      const meta = [s.defaultKey ? `Key ${s.defaultKey}` : "", s.bpm ? `${s.bpm} BPM` : ""].filter(Boolean).join(", ");
      return `${i + 1}. ${s.title}${meta ? ` (${meta})` : ""}${s.author ? ` — ${s.author}` : ""}`;
    }).join("\n");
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
    <div className="space-y-5">
      <section className="relative overflow-hidden rounded-3xl border border-primary/15 bg-card p-5 shadow-soft sm:p-6">
        <div className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-accent/[0.08]" />
        <div className="pointer-events-none absolute -right-4 -top-8 h-36 w-36 rounded-full border border-accent/15" />
        <div className="relative">
          <div className="mb-5 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-soft">
                <Wand2 className="h-5 w-5 text-accent" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-display text-lg font-semibold text-foreground">AI Sermon-to-Setlist</h3>
                  <span className="rounded-full bg-accent/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-accent-foreground">AI assisted</span>
                </div>
                <p className="mt-1 max-w-2xl text-xs leading-relaxed text-muted-foreground sm:text-sm">
                  Share a passage or topic. We&apos;ll suggest 4–5 songs from your library while steering clear of recent repeats.
                </p>
              </div>
            </div>
            {aiRecs.length > 0 && (
              <Button variant="secondary" size="sm" onClick={() => onSetDraft(aiRecs.map((r) => r.songId))} className="h-9 shrink-0 rounded-xl text-xs">
                Load all <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
              </Button>
            )}
          </div>

          <form onSubmit={handleSuggestSetlist} className="flex flex-col gap-2.5 sm:flex-row">
            <div className="relative flex-1">
              <Sparkles className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder='Try “Romans 8 — no condemnation, assurance, Spirit-led life”'
                value={sermonPrompt}
                onChange={(e) => setSermonPrompt(e.target.value)}
                className="h-12 rounded-xl border-border/70 bg-background pl-11 pr-4 shadow-none focus-visible:ring-primary/20"
              />
            </div>
            <Button type="submit" disabled={aiLoading || !sermonPrompt.trim()} className="h-12 shrink-0 gap-2 rounded-xl px-5">
              {aiLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wand2 className="h-4 w-4" />}
              {aiLoading ? "Finding songs…" : "Suggest setlist"}
            </Button>
          </form>

          {aiRecs.length > 0 && (
            <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-5">
              {aiRecs.map((rec, index) => {
                const song = songById.get(rec.songId);
                if (!song) return null;
                const inDraft = draftIds.includes(song.id);
                return (
                  <article key={rec.songId} className="flex flex-col justify-between gap-3 rounded-2xl border border-primary/10 bg-primary/[0.035] p-4 transition-colors hover:border-primary/25">
                    <div>
                      <div className="mb-3 flex items-center justify-between gap-2">
                        <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-primary">{rec.role}</span>
                        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-card text-[10px] font-bold text-muted-foreground shadow-sm">{index + 1}</span>
                      </div>
                      <h4 className="font-display text-sm font-semibold leading-snug text-foreground">{song.title}</h4>
                      <div className="mt-1.5 text-[11px] text-muted-foreground">
                        {[song.defaultKey ? `Key ${song.defaultKey}` : "", song.bpm ? `${song.bpm} BPM` : "", song.daysAgo !== null ? `${song.daysAgo}d ago` : "Never played"].filter(Boolean).join(" · ")}
                      </div>
                      <p className="mt-2.5 text-xs leading-relaxed text-muted-foreground">{rec.reason}</p>
                    </div>
                    <Button variant={inDraft ? "secondary" : "outline"} size="sm" onClick={() => onToggleDraft(song.id)} className="h-8 w-full gap-1.5 rounded-lg bg-card text-xs">
                      {inDraft ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                      {inDraft ? "Added" : "Add to setlist"}
                    </Button>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>

      <section className="rounded-3xl border border-border/70 bg-card p-5 shadow-soft sm:p-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent/15 text-accent"><Sparkles className="h-5 w-5" /></div>
            <div>
              <h3 className="font-display text-lg font-semibold text-foreground">Fresh suggestions</h3>
              <p className="text-xs text-muted-foreground">{selectedTheme ? `Ready to rotate back in for “${selectedTheme}”` : "Songs resting for 90+ days, ready for a fresh moment"}</p>
            </div>
          </div>
          <Button variant="outline" size="sm" onClick={() => setShuffleSeed((s) => s + 1)} className="h-9 gap-1.5 rounded-xl text-xs">
            <Shuffle className="h-3.5 w-3.5" /> More ideas
          </Button>
        </div>

        {suggestions.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border bg-muted/20 py-8 text-center text-sm text-muted-foreground">No overdue songs match this filter right now.</div>
        ) : (
          <div className="flex snap-x gap-3 overflow-x-auto pb-2">
            {suggestions.map((song) => (
              <article key={song.id} className="group flex min-w-[220px] max-w-[250px] shrink-0 snap-start flex-col justify-between gap-4 rounded-2xl border border-border/70 bg-background p-4 transition-all hover:-translate-y-0.5 hover:border-secondary/40 hover:shadow-soft">
                <div>
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-secondary/10 px-2 py-1 text-[10px] font-semibold text-secondary">
                      <Clock3 className="h-3 w-3" /> {song.daysAgo !== null ? `${song.daysAgo} days ago` : "Never played"}
                    </span>
                    <Music2 className="h-4 w-4 text-muted-foreground/40" />
                  </div>
                  <h4 className="line-clamp-2 min-h-10 font-display text-[15px] font-semibold leading-snug text-foreground" title={song.title}>{song.title}</h4>
                  <p className="mt-1 truncate text-xs text-muted-foreground">{song.author || "Unknown author"}</p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {song.defaultKey && <span className="rounded-md bg-muted/70 px-2 py-1 text-[10px] font-medium text-muted-foreground">Key {song.defaultKey}</span>}
                    {song.bpm && <span className="rounded-md bg-muted/70 px-2 py-1 text-[10px] font-medium text-muted-foreground">{song.bpm} BPM</span>}
                  </div>
                </div>
                <Button variant="outline" size="sm" onClick={() => onToggleDraft(song.id)} className="h-8 w-full gap-1.5 rounded-lg text-xs group-hover:border-primary/30 group-hover:text-primary">
                  <Plus className="h-3.5 w-3.5" /> Add to setlist
                </Button>
              </article>
            ))}
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <section className="rounded-3xl border border-border/70 bg-card p-5 shadow-soft sm:p-6 lg:col-span-2">
          <div className="mb-5 flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-secondary/10 text-secondary"><Tag className="h-5 w-5" /></div>
              <div>
                <h3 className="font-display text-lg font-semibold text-foreground">Match songs by theme</h3>
                <p className="mt-0.5 text-xs text-muted-foreground">Browse your library by message theme — freshest songs first</p>
              </div>
            </div>
            <Input placeholder="Search theme or title…" value={themeQuery} onChange={(e) => setThemeQuery(e.target.value)} className="h-10 w-full rounded-xl border-border/70 bg-background sm:w-[210px]" />
          </div>

          {allThemes.length > 0 ? (
            <div className="mb-5 flex flex-wrap gap-2">
              {selectedTheme && (
                <button onClick={() => setSelectedTheme("")} className="rounded-full bg-destructive/10 px-3 py-1.5 text-xs font-medium text-destructive transition-colors hover:bg-destructive/20">Clear theme ×</button>
              )}
              {allThemes.slice(0, 18).map((t) => {
                const active = selectedTheme.toLowerCase() === t.name.toLowerCase();
                return (
                  <button key={t.name} onClick={() => setSelectedTheme(active ? "" : t.name)} className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-all ${active ? "border-primary bg-primary text-primary-foreground shadow-sm" : "border-border/70 bg-background text-muted-foreground hover:border-secondary/40 hover:bg-secondary/5 hover:text-foreground"}`}>
                    {t.name} <span className={active ? "text-primary-foreground/65" : "text-muted-foreground/60"}>{t.count}</span>
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="mb-4 rounded-xl bg-muted/40 p-3 text-xs text-muted-foreground">Tip: Add themes to songs in Planning Center Services to unlock one-click theme chips here.</p>
          )}

          {!selectedTheme && !themeQuery.trim() ? (
            <div className="flex min-h-[240px] flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-muted/20 px-6 text-center">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-card text-muted-foreground shadow-sm"><Tag className="h-5 w-5" /></div>
              <p className="text-sm font-medium text-foreground">Start with a theme</p>
              <p className="mt-1 max-w-xs text-xs leading-relaxed text-muted-foreground">Choose a topic above or search a keyword to see matching songs.</p>
            </div>
          ) : matchedSongs.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border py-12 text-center text-sm text-muted-foreground">No songs matched that theme.</div>
          ) : (
            <ul className="max-h-[360px] space-y-2 overflow-y-auto pr-1">
              {matchedSongs.map((song) => {
                const inDraft = draftIds.includes(song.id);
                const isRecent = song.daysAgo !== null && song.daysAgo <= 28;
                return (
                  <li key={song.id} className="flex items-center justify-between gap-3 rounded-xl border border-transparent bg-muted/25 px-3 py-3 text-sm transition-colors hover:border-border/70 hover:bg-muted/45">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate font-medium text-foreground">{song.title}</span>
                        {isRecent && <span className="shrink-0 rounded-full bg-accent/15 px-2 py-0.5 text-[10px] font-semibold text-accent-foreground">Played recently</span>}
                      </div>
                      <div className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                        {formatLast(song.lastPlayed, song.daysAgo)}{song.defaultKey ? ` · Key ${song.defaultKey}` : ""}{song.bpm ? ` · ${song.bpm} BPM` : ""}{song.themeList.length > 0 && ` · ${song.themeList.join(", ")}`}
                      </div>
                    </div>
                    <Button variant={inDraft ? "secondary" : "outline"} size="sm" onClick={() => onToggleDraft(song.id)} className="h-8 shrink-0 gap-1 rounded-lg bg-card px-2.5 text-xs">
                      {inDraft ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}{inDraft ? "Added" : "Add"}
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="relative flex flex-col justify-between overflow-hidden rounded-3xl border border-primary bg-primary p-5 text-primary-foreground shadow-card sm:p-6">
          <div className="pointer-events-none absolute -right-20 -top-20 h-56 w-56 rounded-full border-[28px] border-primary-foreground/[0.04]" />
          <div className="relative">
            <div className="mb-5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-foreground/10 text-accent"><ListChecks className="h-5 w-5" /></div>
                <div>
                  <h3 className="font-display text-lg font-semibold">Draft setlist</h3>
                  <p className="text-[11px] text-primary-foreground/55">Your Sunday flow</p>
                </div>
              </div>
              <span className="rounded-full bg-primary-foreground/10 px-2.5 py-1 text-[11px] font-semibold text-primary-foreground/75">{draftSongs.length} songs</span>
            </div>

            {draftSongs.length === 0 ? (
              <div className="flex min-h-[250px] flex-col items-center justify-center rounded-2xl border border-dashed border-primary-foreground/20 px-6 text-center">
                <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-primary-foreground/[0.07] text-primary-foreground/45"><Music2 className="h-5 w-5" /></div>
                <p className="text-sm font-medium">Your setlist starts here</p>
                <p className="mt-1.5 max-w-[220px] text-xs leading-relaxed text-primary-foreground/55">Add any suggestion or theme match to begin shaping your Sunday.</p>
              </div>
            ) : (
              <ol className="space-y-2.5">
                {draftSongs.map((s, idx) => (
                  <li key={s.id} className="group flex items-center justify-between gap-2 rounded-xl border border-primary-foreground/[0.08] bg-primary-foreground/[0.08] px-3 py-3 text-sm">
                    <div className="flex min-w-0 items-start gap-3">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-primary-foreground/10 text-[10px] font-bold text-accent">{idx + 1}</span>
                      <div className="min-w-0">
                        <span className="block truncate font-medium">{s.title}</span>
                        {(s.defaultKey || s.bpm) && <div className="mt-1 text-[11px] text-primary-foreground/55">{[s.defaultKey ? `Key ${s.defaultKey}` : "", s.bpm ? `${s.bpm} BPM` : ""].filter(Boolean).join(" · ")}</div>}
                      </div>
                    </div>
                    <button onClick={() => onToggleDraft(s.id)} aria-label={`Remove ${s.title}`} className="rounded-lg p-1 text-primary-foreground/40 transition-colors hover:bg-primary-foreground/10 hover:text-accent"><X className="h-4 w-4" /></button>
                  </li>
                ))}
              </ol>
            )}
          </div>

          <div className="relative">
            {draftSongs.length >= 2 && (draftSongs.some((s) => s.defaultKey) || draftSongs.some((s) => s.bpm)) && (
              <div className="mt-5 space-y-2 rounded-xl border border-primary-foreground/[0.08] bg-primary-foreground/[0.06] p-3 text-xs">
                <div className="flex items-center gap-1.5 font-semibold text-primary-foreground"><Music2 className="h-3.5 w-3.5 text-accent" /> Key &amp; tempo flow</div>
                {draftSongs.some((s) => s.defaultKey) && <div className="text-primary-foreground/55">Keys: <span className="font-medium text-primary-foreground/90">{draftSongs.map((s) => s.defaultKey || "—").join(" → ")}</span></div>}
                {draftSongs.some((s) => s.bpm) && <div className="text-primary-foreground/55">Tempo: <span className="font-medium text-primary-foreground/90">{draftSongs.map((s) => (s.bpm ? `${s.bpm}` : "—")).join(" → ")} BPM</span></div>}
              </div>
            )}
            {draftSongs.length > 0 && (
              <div className="mt-5 flex items-center gap-2 border-t border-primary-foreground/15 pt-4">
                <Button size="sm" onClick={copySetlist} className="h-9 flex-1 gap-1.5 rounded-xl bg-accent text-accent-foreground hover:bg-accent/90"><Copy className="h-3.5 w-3.5" /> Copy setlist</Button>
                <Button size="sm" variant="ghost" onClick={() => onSetDraft([])} className="h-9 rounded-xl text-xs text-primary-foreground/65 hover:bg-primary-foreground/10 hover:text-primary-foreground">Clear</Button>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};

export default WorshipPlanner;
