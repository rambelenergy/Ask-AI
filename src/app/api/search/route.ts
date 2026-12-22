import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

function escapeIlike(value: string): string {
  return value.replace(/[\\%,_]/g, (c) => `\\${c}`);
}

export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams.get("q")?.trim().toLowerCase() || "";

  if (!q || q.length < 2) {
    return NextResponse.json({ results: [] });
  }

  const supabase = await createClient();
  const term = `%${escapeIlike(q)}%`;

  const [articlesRes, publicationsRes] = await Promise.all([
    supabase
      .from("articles")
      .select("id, title, excerpt, slug")
      .eq("status", "published")
      .or(`title.ilike.${term},category.ilike.${term},excerpt.ilike.${term}`)
      .limit(5),
    supabase
      .from("publications")
      .select("id, title, excerpt, slug")
      .eq("status", "published")
      .or(`title.ilike.${term},excerpt.ilike.${term}`)
      .limit(3),
  ]);

  const articleResults = (articlesRes.data ?? []).map((a) => ({
    id: a.id,
    type: "article" as const,
    title: a.title,
    excerpt: a.excerpt?.substring(0, 120) || "",
    href: `/analysis/${a.slug}`,
  }));

  const publicationResults = (publicationsRes.data ?? []).map((p) => ({
    id: p.id,
    type: "publication" as const,
    title: p.title,
    excerpt: p.excerpt?.substring(0, 120) || "",
    href: `/research/${p.slug}`,
  }));

  return NextResponse.json({
    results: [...articleResults, ...publicationResults].slice(0, 8),
  });
}
