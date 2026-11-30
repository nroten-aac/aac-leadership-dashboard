import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";

const PCO_SERVICES_BASE = "https://api.planningcenteronline.com/services/v2";

async function pcFetch(path: string, appId: string, secret: string, retries = 2): Promise<any> {
  const url = path.startsWith("http") ? path : `${PCO_SERVICES_BASE}${path}`;
  const res = await fetch(url, {
    headers: {
      Authorization: "Basic " + btoa(`${appId}:${secret}`),
      "Content-Type": "application/json",
    },
  });
  if (res.status === 429 && retries > 0) {
    const retryAfter = Number(res.headers.get("Retry-After") || "2");
    await new Promise((r) => setTimeout(r, Math.min(retryAfter, 5) * 1000));
    return pcFetch(path, appId, secret, retries - 1);
  }
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Planning Center Services API error [${res.status}]: ${body}`);
  }
  return res.json();
}

async function pcFetchAll(initialPath: string, appId: string, secret: string, maxPages = 20): Promise<any[]> {
  const items: any[] = [];
  let nextUrl: string | null = initialPath;
  let page = 0;
  while (nextUrl && page < maxPages) {
    const data = await pcFetch(nextUrl, appId, secret);
    if (Array.isArray(data.data)) items.push(...data.data);
    nextUrl = data.links?.next || null;
    page++;
  }
  return items;
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    const apiKeyHeader = req.headers.get("apikey");
    if (!authHeader?.startsWith("Bearer ") && !apiKeyHeader) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const PC_APP_ID = Deno.env.get("PLANNING_CENTER_APP_ID");
    const PC_SECRET = Deno.env.get("PLANNING_CENTER_SECRET");
    if (!PC_APP_ID || !PC_SECRET) {
      return new Response(
        JSON.stringify({ error: "Planning Center credentials not configured" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    let body: { months?: number; inspect?: boolean } = {};
    try {
      if (req.method === "POST") {
        body = await req.json();
      }
    } catch {
      // empty body is fine
    }

    const months = Math.min(Math.max(Number(body.months) || 12, 1), 36);
    const cutoffDate = new Date();
    cutoffDate.setMonth(cutoffDate.getMonth() - months);
    const cutoffIso = cutoffDate.toISOString().slice(0, 10);

    // 1. Fetch service types
    const serviceTypesRaw = await pcFetchAll("/service_types?per_page=100", PC_APP_ID, PC_SECRET);
    const serviceTypes = serviceTypesRaw.map((st: any) => ({
      id: st.id,
      name: st.attributes?.name || "Unnamed Service",
    }));

    // 2. Fetch all songs from PCO Services song database
    const songsRaw = await pcFetchAll("/songs?per_page=100&order=title", PC_APP_ID, PC_SECRET, 25);
    const songs = songsRaw
      .filter((s: any) => !s.attributes?.hidden)
      .map((s: any) => ({
        id: s.id,
        title: s.attributes?.title || "Untitled",
        author: s.attributes?.author || "",
        ccliNumber: s.attributes?.ccli_number ? String(s.attributes.ccli_number) : "",
        themes: s.attributes?.themes || "",
        lastScheduledAt: s.attributes?.last_scheduled_at || null,
        defaultKey: "" as string,
        bpm: null as number | null,
      }));

    const songById = new Map(songs.map((s) => [s.id, s]));

    // 3. Fetch plans for each service type within the date window
    const plays: Array<{
      songId: string;
      songTitle: string;
      author: string;
      ccliNumber: string;
      serviceTypeId: string;
      serviceTypeName: string;
      teamName: string;
      planId: string;
      planDate: string;
      planTitle: string;
    }> = [];

    const plansSummary: Array<{
      id: string;
      serviceTypeId: string;
      serviceTypeName: string;
      date: string;
      title: string;
      teamName: string;
      songCount: number;
    }> = [];

    const teamPlanCounts = new Map<string, number>();

    for (const st of serviceTypes) {
      const plansRaw = await pcFetchAll(
        `/service_types/${st.id}/plans?filter=past&order=-sort_date&per_page=100`,
        PC_APP_ID,
        PC_SECRET,
        5
      );

      const recentPlans = plansRaw.filter((p: any) => {
        const sortDate = (p.attributes?.sort_date || "").slice(0, 10);
        return sortDate >= cutoffIso;
      });

      // Fetch items and team members for plans in small batches to respect PCO rate limits
      const BATCH_SIZE = 4;
      for (let i = 0; i < recentPlans.length; i += BATCH_SIZE) {
        const batch = recentPlans.slice(i, i + BATCH_SIZE);
        await Promise.all(
          batch.map(async (plan: any) => {
            const planDate = (plan.attributes?.sort_date || "").slice(0, 10);
            const planTitle = plan.attributes?.title || plan.attributes?.dates || planDate;
            try {
              const [itemsRes, teamRes] = await Promise.all([
                pcFetch(
                  `/service_types/${st.id}/plans/${plan.id}/items?include=song,arrangement,key&per_page=100`,
                  PC_APP_ID,
                  PC_SECRET
                ),
                pcFetch(
                  `/service_types/${st.id}/plans/${plan.id}/team_members?per_page=100`,
                  PC_APP_ID,
                  PC_SECRET
                ),
              ]);

              // Determine worship team from scheduled Worship Leader (excluding declined)
              const leaders = (teamRes.data || [])
                .filter((m: any) => {
                  const pos = (m.attributes?.team_position_name || "").toLowerCase();
                  const status = m.attributes?.status || "";
                  return pos.includes("worship leader") && status !== "D";
                })
                .map((m: any) => (m.attributes?.name || "").trim())
                .filter(Boolean);
              const uniqueLeaders = Array.from(new Set(leaders));
              const teamName = uniqueLeaders.length > 0 ? uniqueLeaders.join(" & ") : "Unassigned";

              const includedSongs = new Map<string, any>();
              const includedArrangements = new Map<string, any>();
              const includedKeys = new Map<string, any>();
              for (const inc of itemsRes.included || []) {
                if (inc.type === "Song") includedSongs.set(inc.id, inc);
                if (inc.type === "Arrangement") includedArrangements.set(inc.id, inc);
                if (inc.type === "Key") includedKeys.set(inc.id, inc);
              }
              let songCount = 0;
              for (const item of itemsRes.data || []) {
                const songRelId = item.relationships?.song?.data?.id;
                const isSong = item.attributes?.item_type === "song" || !!songRelId;
                if (!isSong) continue;
                const songId = songRelId || `title:${(item.attributes?.title || "").toLowerCase()}`;
                const incSong = songRelId ? includedSongs.get(songRelId) : null;
                const dbSong = songRelId ? songById.get(songRelId) : null;

                // Capture key & BPM from the most recent scheduled arrangement/key
                if (dbSong) {
                  const arrId = item.relationships?.arrangement?.data?.id;
                  const keyId = item.relationships?.key?.data?.id;
                  const incArr = arrId ? includedArrangements.get(arrId) : null;
                  const incKey = keyId ? includedKeys.get(keyId) : null;
                  const foundKey = incKey?.attributes?.starting_key || incArr?.attributes?.chord_chart_key || "";
                  const foundBpm = typeof incArr?.attributes?.bpm === "number" && incArr.attributes.bpm > 0
                    ? Math.round(incArr.attributes.bpm)
                    : null;
                  if (!dbSong.defaultKey && foundKey) dbSong.defaultKey = foundKey;
                  if (dbSong.bpm === null && foundBpm !== null) dbSong.bpm = foundBpm;
                }
                const songTitle =
                  incSong?.attributes?.title ||
                  dbSong?.title ||
                  item.attributes?.title ||
                  "Untitled";
                const author = incSong?.attributes?.author || dbSong?.author || "";
                const ccliNumber =
                  (incSong?.attributes?.ccli_number ? String(incSong.attributes.ccli_number) : "") ||
                  dbSong?.ccliNumber ||
                  "";

                songCount++;
                plays.push({
                  songId,
                  songTitle,
                  author,
                  ccliNumber,
                  serviceTypeId: st.id,
                  serviceTypeName: st.name,
                  teamName,
                  planId: plan.id,
                  planDate,
                  planTitle,
                });
              }
              teamPlanCounts.set(teamName, (teamPlanCounts.get(teamName) || 0) + 1);
              plansSummary.push({
                id: plan.id,
                serviceTypeId: st.id,
                serviceTypeName: st.name,
                date: planDate,
                title: planTitle,
                teamName,
                songCount,
              });
            } catch (e) {
              console.error(`Failed to fetch items for plan ${plan.id}:`, e);
            }
          })
        );
      }
    }

    const teams = Array.from(teamPlanCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([name, planCount]) => ({ name, planCount }));

    return new Response(
      JSON.stringify({
        serviceTypes,
        teams,
        songs,
        plays,
        plans: plansSummary,
        months,
        fetchedAt: new Date().toISOString(),
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (e) {
    console.error("PCO worship fetch error:", e);
    return new Response(
      JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});