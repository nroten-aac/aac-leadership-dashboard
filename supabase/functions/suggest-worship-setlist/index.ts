import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";

interface CandidateSong {
  id: string;
  title: string;
  author?: string;
  themes?: string;
  daysAgo: number | null;
  defaultKey?: string;
  bpm?: number | null;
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

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) {
      return new Response(JSON.stringify({ error: "AI service is not configured" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = await req.json().catch(() => null);
    const prompt = typeof body?.prompt === "string" ? body.prompt.trim() : "";
    const songs: CandidateSong[] = Array.isArray(body?.songs) ? body.songs : [];

    if (!prompt || prompt.length > 1000) {
      return new Response(JSON.stringify({ error: "Please enter a sermon passage or theme (up to 1000 characters)." }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (songs.length === 0) {
      return new Response(JSON.stringify({ error: "No songs available in library." }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Provide a compact catalog of up to 200 songs
    const catalog = songs.slice(0, 200).map((s) => ({
      id: s.id,
      title: s.title,
      themes: s.themes || "",
      daysAgo: s.daysAgo,
      key: s.defaultKey || "",
      bpm: s.bpm ?? null,
    }));

    const validIds = new Set(catalog.map((s) => s.id));

    const aiRes = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "openai/gpt-6.1-sol",
        reasoning_effort: "low",
        messages: [
          {
            role: "system",
            content:
              "You are a worship planning assistant for a local church. Given a sermon passage or topic and the church's Planning Center song library, recommend a cohesive 4-to-5 song Sunday setlist strictly using song IDs from the provided library. Strongly prefer songs that have NOT been played in the last 28 days (daysAgo is null or >= 28). Order them with good worship flow (e.g., Opener, Build, Theme Focus, Response, Closer), considering key and BPM when available. Keep each reason to one concise sentence.",
          },
          {
            role: "user",
            content: `Sermon passage or topic: ${prompt}\n\nSong library:\n${JSON.stringify(catalog)}`,
          },
        ],
        response_format: {
          type: "json_schema",
          json_schema: {
            name: "worship_setlist_recommendations",
            strict: true,
            schema: {
              type: "object",
              properties: {
                recommendations: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      songId: { type: "string" },
                      role: { type: "string" },
                      reason: { type: "string" },
                    },
                    required: ["songId", "role", "reason"],
                    additionalProperties: false,
                  },
                },
              },
              required: ["recommendations"],
              additionalProperties: false,
            },
          },
        },
      }),
    });

    if (!aiRes.ok) {
      const errText = await aiRes.text();
      console.error("AI gateway error:", aiRes.status, errText);
      return new Response(JSON.stringify({ error: "Could not generate setlist suggestions right now." }), {
        status: 502,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const aiData = await aiRes.json();
    const rawContent = aiData?.choices?.[0]?.message?.content || "{}";
    const parsed = JSON.parse(rawContent);
    const recommendations = Array.isArray(parsed?.recommendations)
      ? parsed.recommendations.filter((r: any) => r && validIds.has(r.songId)).slice(0, 5)
      : [];

    return new Response(JSON.stringify({ recommendations }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("suggest-worship-setlist error:", e);
    return new Response(
      JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});