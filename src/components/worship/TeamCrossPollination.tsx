import { useMemo } from "react";
import { WorshipPlay, WorshipSong } from "@/hooks/useWorshipData";
import { ArrowLeftRight, Plus, Check } from "lucide-react";
import { Button } from "@/components/ui/button";

interface Props {
  teamNames: string[];
  plays: WorshipPlay[];
  songs: WorshipSong[];
  draftIds: string[];
  onToggleDraft: (songId: string) => void;
}

const TeamCrossPollination = ({ teamNames, plays, songs, draftIds, onToggleDraft }: Props) => {
  // Pick the top two primary worship teams (exclude "Unassigned")
  const primaryTeams = useMemo(
    () => teamNames.filter((t) => t !== "Unassigned").slice(0, 2),
    [teamNames]
  );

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

    const aList = Array.from(countsA.values())
      .filter((s) => !countsB.has(s.id))
      .sort((a, b) => b.count - a.count || a.title.localeCompare(b.title));

    const bList = Array.from(countsB.values())
      .filter((s) => !countsA.has(s.id))
      .sort((a, b) => b.count - a.count || a.title.localeCompare(b.title));

    return { onlyA: aList, onlyB: bList };
  }, [primaryTeams, plays]);

  if (primaryTeams.length < 2) return null;

  const [teamA, teamB] = primaryTeams;

  const renderColumn = (
    ledBy: string,
    notLedBy: string,
    items: { id: string; title: string; count: number }[]
  ) => (
    <div className="rounded-xl border border-border bg-background/50 p-4">
      <div className="flex items-center justify-between mb-3">
        <div className="text-sm font-semibold text-foreground">
          Led by {ledBy}, not yet by {notLedBy}
        </div>
        <span className="text-xs text-muted-foreground">{items.length} songs</span>
      </div>
      {items.length === 0 ? (
        <p className="text-xs text-muted-foreground py-4 text-center">
          Every song {ledBy} has led has also been led by {notLedBy}.
        </p>
      ) : (
        <ul className="divide-y divide-border/50 max-h-[240px] overflow-y-auto pr-1">
          {items.slice(0, 10).map((item) => {
            const meta = songMap.get(item.id);
            const inDraft = draftIds.includes(item.id);
            return (
              <li key={item.id} className="py-2 flex items-center justify-between gap-2 text-sm">
                <div className="min-w-0">
                  <div className="font-medium text-foreground truncate">{item.title}</div>
                  <div className="text-xs text-muted-foreground">
                    {item.count}x by {ledBy.split(" ")[0]}
                    {meta?.defaultKey ? ` · Key ${meta.defaultKey}` : ""}
                    {meta?.bpm ? ` · ${meta.bpm} BPM` : ""}
                  </div>
                </div>
                <Button
                  variant={inDraft ? "secondary" : "outline"}
                  size="sm"
                  onClick={() => onToggleDraft(item.id)}
                  className="shrink-0 h-7 px-2 text-xs rounded-lg gap-1"
                >
                  {inDraft ? <Check className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
                  {inDraft ? "Added" : "Add"}
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );

  return (
    <div className="bg-card rounded-2xl p-6 shadow-soft">
      <div className="mb-4">
        <h2 className="text-lg font-display font-semibold text-foreground flex items-center gap-2">
          <ArrowLeftRight className="h-4 w-4 text-primary" />
          Team Cross-Pollination
        </h2>
        <p className="text-sm text-muted-foreground">
          Songs one lead singer has led that the other hasn&apos;t yet — great candidates to share across teams
        </p>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {renderColumn(teamA, teamB, onlyA)}
        {renderColumn(teamB, teamA, onlyB)}
      </div>
    </div>
  );
};

export default TeamCrossPollination;