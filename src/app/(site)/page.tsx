import Link from "next/link";
import Image from "next/image";
import { ArrowRight } from "lucide-react";
import { ArticleCarousel } from "@/components/content/ArticleCarousel";
import { HomeSlogan } from "@/components/home/HomeSlogan";
import { SaharaRenewableSection } from "@/components/home/SaharaRenewableSection";
import { EnergyDevelopmentAfricaSection } from "@/components/home/EnergyDevelopmentAfricaSection";
import { GlobalSolarMapCard } from "@/components/resources/GlobalSolarMapCard";
import { CTASection } from "@/components/content/CTASection";
import { FocusAreaCard } from "@/components/content/FocusAreaCard";
import { HomeAssistantSection } from "@/components/content/HomeAssistantSection";
import { T } from "@/components/language/t";
import { getSiteContentByKey } from "@/lib/site-content";
import { getAboutPageContent, getProfileBiography } from "@/lib/about-sections";
import { getPublishedArticles } from "@/lib/articles";
import {
  focusAreas as fallbackFocusAreas,
} from "@/data/homepage";

export default async function HomePage() {
  const [
    pipelineBlock,
    focusBlock,
    ctaBlock,
    about,
    articles,
  ] = await Promise.all([
    getSiteContentByKey("homepage_pipeline_highlight"),
    getSiteContentByKey("homepage_energy_focus"),
    getSiteContentByKey("contact_cta"),
    getAboutPageContent(),
    getPublishedArticles(),
  ]);

  const pipeline = pipelineBlock?.content_json as Record<string, string> | undefined;
  const focusAreas = focusBlock?.content_json as Array<{ title: string; description: string }> | undefined;
  const cta = ctaBlock?.content_json as Record<string, string> | undefined;
  const { profile, mission } = about;
  const biographyText = getProfileBiography(profile);

  const focusList = focusAreas?.length ? focusAreas : fallbackFocusAreas;

  const ctaTitle = cta?.title || "Research, Media & Strategic Energy Collaboration";
  const ctaDesc =
    cta?.description ||
    "For research inquiries, institutional discussions, or strategic energy collaboration, contact RamBelEnergy.";
  const ctaLabel = cta?.button_label || "Contact";
  const ctaHref = cta?.button_href || "/contact";

  return (
    <>
      {/* ═══════════════════════════════════════════════════════════
          ASK ENERGY
          ═══════════════════════════════════════════════════════════ */}
      <HomeAssistantSection />

      {/* ═══════════════════════════════════════════════════════════
          BRAND SLOGAN
          ═══════════════════════════════════════════════════════════ */}
      <HomeSlogan />

      {/* ═══════════════════════════════════════════════════════════
          LATEST ANALYSIS — IFRI-style publication grid
          ═══════════════════════════════════════════════════════════ */}
      <section className="section-light section-py">
        <div className="container-page">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="eyebrow mb-3"><T k="home.analysis.eyebrow" /></p>
              <h2 className="heading-lg"><T k="home.analysis.heading" /></h2>
            </div>
            <Link href="/analysis" className="btn-ghost">
              <T k="home.analysis.viewAll" />
              <ArrowRight size={15} />
            </Link>
          </div>

          <div className="mt-12">
            <ArticleCarousel articles={articles.slice(0, 4)} />
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════════════
          GLOBAL SOLAR MAP
          ═══════════════════════════════════════════════════════════ */}
      <GlobalSolarMapCard />

      {/* ═══════════════════════════════════════════════════════════
          SAHARA RENEWABLE
          ═══════════════════════════════════════════════════════════ */}
      <SaharaRenewableSection />

      {/* ═══════════════════════════════════════════════════════════
          ENERGY & DEVELOPMENT IN AFRICA
          ═══════════════════════════════════════════════════════════ */}
      <EnergyDevelopmentAfricaSection />

      {/* ═══════════════════════════════════════════════════════════
          ABOUT THE ANALYST
          ═══════════════════════════════════════════════════════════ */}
      <section className="section-light section-py">
        <div className="container-page grid gap-12 lg:grid-cols-[0.9fr_1.1fr] lg:items-center">
          {/* Portrait */}
          <div className="img-frame aspect-[3/4] max-h-[520px]">
            <Image
              src="/about.webp"
              alt="Professional portrait of Ramdane Belamri"
              fill
              sizes="(max-width: 1024px) 100vw, 45vw"
              className="object-cover"
            />
          </div>

          {/* Content */}
          <div className="lg:py-4">
            <p className="eyebrow mb-4"><T k="home.about.eyebrow" /></p>
            <h2 className="heading-lg">{profile.title}</h2>

            <div
              className="mt-6 body-base leading-[1.85] [&_p+p]:mt-4"
              dangerouslySetInnerHTML={{ __html: biographyText }}
            />

            <p className="mt-5 body-base max-w-xl">
              {mission.text}
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link
                href="/about"
                className="btn-primary"
              >
                <T k="home.about.viewProfile" />
                <ArrowRight size={15} />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════════════
          ENERGY FOCUS AREAS
          ═══════════════════════════════════════════════════════════ */}
      <section id="energy-focus" className="section-py">
        <div className="container-page">
          <div className="mb-12">
            <p className="eyebrow mb-3"><T k="home.focus.eyebrow" /></p>
            <h2 className="heading-lg"><T k="home.focus.heading" /></h2>
          </div>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {focusList.map((area) => (
              <FocusAreaCard
                key={area.title}
                area={area}
                href={area.title === "Solar Energy & Green Hydrogen" ? "#solar-hydrogen" : undefined}
              />
            ))}
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════════════
          CTA
          ═══════════════════════════════════════════════════════════ */}
      <CTASection
        title={ctaTitle}
        description={ctaDesc}
        buttonLabel={ctaLabel}
        buttonHref={ctaHref}
      />
    </>
  );
}
