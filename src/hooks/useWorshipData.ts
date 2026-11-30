import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface WorshipTeam {
  name: string;
  planCount: number;
}

export interface WorshipSong {
  id: string;
  title: string;
  author: string;
  ccliNumber: string;
  themes: string;
  lastScheduledAt: string | null;
  defaultKey?: string;
  bpm?: number | null;
}

export interface WorshipPlay {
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
}

export interface WorshipPlan {
  id: string;
  serviceTypeId: string;
  serviceTypeName: string;
  date: string;
  title: string;
  teamName: string;
  songCount: number;
}

export interface WorshipData {
  serviceTypes: { id: string; name: string }[];
  teams: WorshipTeam[];
  songs: WorshipSong[];
  plays: WorshipPlay[];
  plans: WorshipPlan[];
  months: number;
  fetchedAt: string;
}

export function useWorshipData(months: number) {
  return useQuery<WorshipData>({
    queryKey: ["pco-worship", months],
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke("fetch-pco-worship", {
        body: { months },
      });
      if (error) throw new Error(error.message || "Failed to load worship data");
      if (data?.error) throw new Error(data.error);
      return data as WorshipData;
    },
    staleTime: 1000 * 60 * 10,
  });
}