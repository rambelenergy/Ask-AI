import { createClient } from "@/lib/supabase/server";
import { aboutContent } from "@/data/about";

export type AboutSection = {
  id: string;
  section_key: string;
  label: string;
  content_json: Record<string, unknown>;
  sort_order: number;
};

export type AboutProfileContent = {
  title: string;
  biography?: string;
  sumarize?: string;
  summarize?: string;
  replacement_note?: string;
  identities: { title: string }[];
};

export type AboutMissionContent = {
  title: string;
  text: string;
  points: { title: string; description: string }[];
};

export type AboutValueItem = {
  title: string;
  description: string;
};

export type AboutFutureVisionContent = {
  text: string;
  badge: string;
  note: string;
};

export async function getAllAboutSections(): Promise<AboutSection[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("about_sections")
    .select("*")
    .order("sort_order");

  if (error) return [];
  return (data || []) as AboutSection[];
}

export async function getAboutPageContent(): Promise<{
  profile: AboutProfileContent;
  mission: AboutMissionContent;
  values: AboutValueItem[];
  futureVision: AboutFutureVisionContent;
}> {
  const sections = await getAllAboutSections();
  const sectionMap = sections.reduce<Record<string, Record<string, unknown>>>(
    (acc, section) => {
      acc[section.section_key] = section.content_json;
      return acc;
    },
    {}
  );

  return {
    profile: (sectionMap.profile as AboutProfileContent) || aboutContent.profile,
    mission: (sectionMap.mission as AboutMissionContent) || aboutContent.mission,
    values: Array.isArray(sectionMap.values)
      ? (sectionMap.values as AboutValueItem[])
      : aboutContent.values,
    futureVision:
      (sectionMap.future_vision as AboutFutureVisionContent) ||
      aboutContent.futureVision,
  };
}

export function getProfileBiography(profile: AboutProfileContent): string {
  return profile.biography || profile.sumarize || profile.summarize || "";
}
