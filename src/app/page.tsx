import { DailyMessageCard } from "@/components/DailyMessageCard";
import { Logo } from "@/components/Logo";
import { MessageShowcase } from "@/components/MessageShowcase";
import { RotatingMessages } from "@/components/RotatingMessages";
import { SectionLink } from "@/components/ScrollLinks";
import { ButtonLink, Card } from "@/components/ui";
import { getCurrentProfile } from "@/lib/auth";
import { loadSiteContent, pickText, SITE_KEYS } from "@/lib/content";
import { getI18n } from "@/lib/i18n/server";
import { dayOfYear, dhakaClock, loadMessages, messageOfTheDay, messagesFor } from "@/lib/messages";
import { createClient } from "@/lib/supabase/server";

/**
 * Public welcome page. No member names or photos and no money figures.
 * The intro texts under "About us" come from site_content (editable by the super admin);
 * the hadith / ayah / quote cards come from the published rows of public.messages.
 * Buttons follow the session: logged out → /home (the proxy asks to log in) and Sign up / Log in;
 * active member → Home; logged in but not active → the approval status page.
 */
export default async function WelcomePage() {
  const [{ lang, t }, profile, supabase] = await Promise.all([getI18n(), getCurrentProfile(), createClient()]);
  const [texts, { rows: messages }] = await Promise.all([
    loadSiteContent(supabase, [...SITE_KEYS.messages]),
    loadMessages(supabase, { publishedOnly: true }),
  ]);
  const w = t.welcome;
  const intro = pickText(texts.get("home_message_2"), lang, t.landing.fallback2);
  const extra = pickText(texts.get("home_message_3"), lang); // optional: empty = not shown

  // each place has its own list (show_in); the day is counted on the server, Dhaka date
  const day = dayOfYear();
  const daily = messagesFor("daily", messages);
  const showcase = messagesFor("showcase", messages);
  const today = messageOfTheDay(daily, day);
  const todaysSacred =
    today && today.kind !== "quote" ? today : messageOfTheDay(daily.filter((m) => m.kind !== "quote"), day);
  const clock = dhakaClock();
  const kindLabels = { hadith: w.kind_hadith, quran: w.kind_quran, quote: w.kind_quote };

  const mainButton =
    profile && profile.status !== "active" ? (
      <ButtonLink href="/pending">{t.landing.ctaStatus}</ButtonLink>
    ) : (
      <ButtonLink href="/home" className="fd-nav-press">{t.landing.ctaHome}</ButtonLink>
    );

  const values = [
    { title: w.value1Title, body: w.value1Body, icon: "M12 3 4 6v6c0 4.5 3.2 7.8 8 9 4.8-1.2 8-4.5 8-9V6z M8.5 12l2.5 2.5 4.5-5" },
    { title: w.value2Title, body: w.value2Body, icon: "M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z" },
    { title: w.value3Title, body: w.value3Body, icon: "M12 20.5S3.5 15.5 3.5 9.2A4.7 4.7 0 0 1 12 6.4a4.7 4.7 0 0 1 8.5 2.8c0 6.3-8.5 11.3-8.5 11.3z" },
  ];
  // fixed facts about the samiti: never real money figures
  const num = (n: number) => new Intl.NumberFormat(lang === "bn" ? "bn-BD" : "en-US").format(n);
  const stats = [
    { value: num(15), label: w.statFriends },
    { value: num(18), label: w.statMonths },
    { value: `${num(0)}%`, label: w.statInterest },
    { value: `${num(100)}%`, label: w.statTransparent },
  ];

  return (
    <div className="relative isolate overflow-hidden">
      {/* soft floating circles behind everything */}
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
        <div className="fd-orb -left-24 top-0 size-80 [--orb:rgb(184_144_47/0.22)]" />
        <div className="fd-orb -right-20 top-48 size-96 [--orb:rgb(76_117_184/0.22)] [animation-delay:-6s]" />
        <div className="fd-orb left-1/4 top-[52rem] size-72 [--orb:rgb(184_144_47/0.16)] [animation-delay:-11s]" />
      </div>

      <div className="space-y-16 pb-16 pt-10 sm:space-y-24 sm:pt-16">
        <section className="mx-auto grid w-full max-w-6xl px-4 items-center gap-10 lg:grid-cols-[1.2fr_1fr]">
          <div className="fd-stagger space-y-6">
            <p className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1 text-xs font-semibold uppercase tracking-wide text-accent">
              <span className="size-1.5 rounded-full bg-gold" />
              {t.landing.eyebrow}
            </p>
            <h1 lang="bn" className="text-4xl font-extrabold leading-tight text-balance sm:text-5xl">
              {w.headline}
            </h1>
            <p lang="en" className="text-lg text-muted">
              {w.sub}
            </p>
            <div className="flex flex-wrap gap-3">
              {mainButton}
              <SectionLink target="about-us" variant="secondary">
                {w.about}
              </SectionLink>
            </div>
          </div>

          <Card className="mx-auto w-full max-w-md space-y-4 border-t-4 border-t-gold">
            <h2 className="text-center text-lg font-bold">{w.todaysMessage}</h2>
            {today ? (
              <RotatingMessages messages={daily} first={today} kindLabels={kindLabels} />
            ) : (
              <div className="space-y-4 py-4 text-center">
                <Logo size={96} className="mx-auto" />
                <p className="text-sm text-muted">{w.noMessageYet}</p>
              </div>
            )}
          </Card>
        </section>

        {showcase.length > 0 && <MessageShowcase messages={showcase} startIndex={day % showcase.length} />}

        <section id="about-us" className="fd-reveal mx-auto w-full max-w-6xl scroll-mt-32 space-y-6 px-4">
          <div className="mx-auto max-w-2xl space-y-2 text-center">
            <h2 id="about-us-title" tabIndex={-1} className="text-2xl font-bold outline-none sm:text-3xl">
              {w.about}
            </h2>
            <p className="text-muted text-pretty">{intro}</p>
            {extra && <p className="font-medium text-pretty">{extra}</p>}
          </div>
          <ul className="grid gap-4 sm:grid-cols-3">
            {values.map((v) => (
              <li key={v.title}>
                <Card className="h-full space-y-3">
                  <span className="grid size-11 place-items-center rounded-2xl bg-gold/20 text-gold-text">
                    <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                      <path d={v.icon} />
                    </svg>
                  </span>
                  <h3 className="text-lg font-bold">{v.title}</h3>
                  <p className="text-sm text-muted">{v.body}</p>
                </Card>
              </li>
            ))}
          </ul>
        </section>

        <section className="fd-reveal mx-auto w-full max-w-6xl px-4">
          <dl className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {stats.map((s) => (
              <div key={s.label} className="flex flex-col-reverse rounded-3xl border border-hero-border bg-hero p-5 text-center text-hero-fg shadow-card">
                <dt className="text-sm text-hero-muted">{s.label}</dt>
                <dd className="text-3xl font-bold sm:text-4xl">{s.value}</dd>
              </div>
            ))}
          </dl>
        </section>

        {todaysSacred && (
          <section className="fd-reveal px-4">
            <DailyMessageCard
              message={todaysSacred}
              kindLabel={kindLabels[todaysSacred.kind]}
              hour={clock.hour}
              friday={clock.weekday === 5}
              t={t}
            />
          </section>
        )}

        <section className="fd-reveal space-y-4 px-4 text-center">
          <h2 className="text-2xl font-bold sm:text-3xl">{w.finalTitle}</h2>
          <p className="mx-auto max-w-xl text-sm text-muted">{w.finalBody}</p>
          <div className="flex flex-wrap justify-center gap-3">
            {profile ? (
              mainButton
            ) : (
              <>
                <ButtonLink href="/signup">{t.landing.ctaJoin}</ButtonLink>
                <ButtonLink href="/login" variant="secondary">
                  {t.landing.ctaLogin}
                </ButtonLink>
              </>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
