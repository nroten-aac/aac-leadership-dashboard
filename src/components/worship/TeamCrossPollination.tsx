import { useMemo } from "react";
import { WorshipPlay, WorshipSong } from "@/hooks/useWorshipData";
import { ArrowLeftRight, Plus, Check, Music2 } from "lucide-react";
import { Button } from "@/components/ui/button";

interface Props {
  teamNames: string[];
  plays: WorshipPlay[];
  songs: WorshipSong[];
  draftIds: string[];
  onToggleDraft: (songId: string) => void;
}

const TeamCrossPollination = ({ teamNames, plays, songs, draftIds, onToggleDraft }: Props) => {
  const primaryTeams = useMemo(() => teamNames.filter((t) => t !== "Unassigned").slice(0, 2), [teamNames]);
  const songMap = useMemo(() => new Map(songs.map((s) => [s.id, s])), [songs]);

  const { onlyA, onlyB } = useMemo(() => {
    if (primaryTeams.length < 2) return { onlyA: [], onlyB: [] };
    const [teamA, teamB] = primaryTeams;
    const countsA = new Map<string, { id: string; title: string; count: number }>();
    const countsB = new Map<string, { id: string; title: string; count: number }>();

    for (const p of plays) {
      if (p.teamName === teamA) {
        const prev = countsA.get(p.songId);
        countsA.set(p.songId, { id: p.songId, title: p.songTitle, count: (prev?.count || 0) + 1 });
      } else if (p.teamName === teamB) {
        const prev = countsB.get(p.songId);
        countsB.set(p.songId, { id: p.songId, title: p.songTitle, count: (prev?.count || 0) + 1 });
      }
    }

    const aList = Array.from(countsA.values()).filter((s) => !countsB.has(s.id)).sort((a, b) => b.count - a.count || a.title.localeCompare(b.title));
    const bList = Array.from(countsB.values()).filter((s) => !countsA.has(s.id)).sort((a, b) => b.count - a.count || a.title.localeCompare(b.title));
    return { onlyA: aList, onlyB: bList };
  }, [primaryTeams, plays]);

  if (primaryTeams.length < 2) return null;
  const [teamA, teamB] = primaryTeams;

  const renderColumn = (
    ledBy: string,
    notLedBy: string,
    items: { id: string; title: string; count: number }[],
    variant: "primary" | "secondary"
  ) => (
    <div className={`rounded-2xl border p-4 sm:p-5 ${variant === "primary" ? "border-primary/15 bg-primary/[0.035]" : "border-secondary/15 bg-secondary/[0.035]"}`}>
      <div className="mb-4 flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm font-bold ${variant === "primary" ? "bg-primary text-primary-foreground" : "bg-secondary text-secondary-foreground"}`}>{ledBy.charAt(0)}</div>
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold text-foreground">{ledBy}&apos;s songbook</div>
            <div className="text-[11px] text-muted-foreground">Not yet led by {notLedBy.split(" ")[0]}</div>
          </div>
        </div>
        <span className="shrink-0 rounded-full bg-card px-2.5 py-1 text-[11px] font-semibold text-muted-foreground shadow-sm">{items.length} songs</span>
      </div>
      {items.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border bg-card/60 py-8 text-center text-xs text-muted-foreground">Every song {ledBy} has led has also been led by {notLedBy}.</p>
      ) : (
        <ul className="max-h-[280px] space-y-2 overflow-y-auto pr-1">
          {items.slice(0, 10).map((item) => {
            const meta = songMap.get(item.id);
            const inDraft = draftIds.includes(item.id);
            return (
              <li key={item.id} className="flex items-center justify-between gap-3 rounded-xl border border-border/50 bg-card px-3 py-2.5 text-sm shadow-sm">
                <div className="flex min-w-0 items-center gap-2.5">
                  <Music2 className={`h-4 w-4 shrink-0 ${variant === "primary" ? "text-primary/50" : "text-secondary/60"}`} />
                  <div className="min-w-0">
                    <div className="truncate font-medium text-foreground">{item.title}</div>
                    <div className="mt-0.5 text-[11px] text-muted-foreground">
                      {item.count}x by {ledBy.split(" ")[0]}{meta?.defaultKey ? ` · Key ${meta.defaultKey}` : ""}{meta?.bpm ? ` · ${meta.bpm} BPM` : ""}
                    </div>
                  </div>
                </div>
                <Button variant={inDraft ? "secondary" : "outline"} size="sm" onClick={() => onToggleDraft(item.id)} className="h-8 shrink-0 gap-1 rounded-lg px-2.5 text-xs">
                  {inDraft ? <Check className="h-3 w-3" /> : <Plus className="h-3 w-3" />}{inDraft ? "Added" : "Add"}
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );

  return (
    <section className="rounded-3xl border border-border/70 bg-card p-5 shadow-soft sm:p-6">
      <div className="mb-5 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><ArrowLeftRight className="h-5 w-5" /></div>
          <div>
            <h3 className="font-display text-lg font-semibold text-foreground">Team cross-pollination</h3>
            <p className="mt-0.5 text-xs text-muted-foreground sm:text-sm">Great songs one team can borrow from the other</p>
          </div>
        </div>
        <span className="self-start rounded-full border border-border/70 bg-background px-3 py-1 text-[11px] font-semibold text-muted-foreground sm:self-auto">Shared repertoire</span>
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {renderColumn(teamA, teamB, onlyA, "primary")}
        {renderColumn(teamB, teamA, onlyB, "secondary")}
      </div>
    </section>
  );
};

export default TeamCrossPollination;
