import { logout } from "@/app/actions/auth";
import { getCurrentProfile, getUserId, isAdminRole } from "@/lib/auth";
import { countPinnedNotices } from "@/lib/content";
import { getI18n } from "@/lib/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { LanguageToggle } from "./LanguageToggle";
import { LogoutButton } from "./LogoutButton";
import { MainNav } from "./MainNav";
import { MobileTabBar } from "./MobileTabBar";
import { NotificationBell } from "./NotificationBell";
import { Logo } from "./Logo";
import { LogoLink } from "./ScrollLinks";
import { ThemeToggle } from "./ThemeToggle";
import { ButtonLink } from "./ui";

export async function SiteHeader() {
  const userId = await getUserId();
  // The pinned-notice count (RLS-limited) is fetched alongside the profile and only shown to active members.
  const [{ t }, profile, pinnedCount] = await Promise.all([
    getI18n(),
    getCurrentProfile(),
    userId ? createClient().then(countPinnedNotices) : Promise.resolve(0),
  ]);
  const active = profile?.status === "active";
  const pinned = profile && active ? pinnedCount : 0;

  return (
    <>
    <header className="sticky top-0 z-30 border-b border-border bg-bg/85 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-3 min-[360px]:gap-3 min-[360px]:px-4">
        <LogoLink className="fd-nav-press flex min-w-0 items-center gap-2 rounded-[14px] min-[360px]:gap-2.5 min-[360px]:pe-2">
          <Logo size={36} />
          <span className="line-clamp-2 text-xs font-bold leading-tight tracking-tight min-[360px]:text-sm sm:text-base">{t.common.brand}</span>
        </LogoLink>

        <nav className="flex shrink-0 items-center gap-1 sm:gap-2">
          <LanguageToggle />
          <ThemeToggle />
          {profile && active && <NotificationBell />}
          {profile ? (
            <form action={logout}>
              <LogoutButton label={t.common.logout} />
            </form>
          ) : (
            <ButtonLink href="/login" className="fd-nav-press h-10 px-4">
              {t.common.login}
            </ButtonLink>
          )}
        </nav>
      </div>
      {profile && active && <MainNav isAdmin={isAdminRole(profile.role)} pinnedNotices={pinned} />}
    </header>
    {/* outside <header>: its backdrop blur would trap a fixed-position bar */}
    {profile && active && <MobileTabBar pinnedNotices={pinned} />}
    </>
  );
}
