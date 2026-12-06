import Link from "next/link";

const A = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <a href={href} target="_blank" rel="noopener noreferrer" className="underline decoration-line underline-offset-2 hover:text-warm">
    {children}
  </a>
);

export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center gap-6 px-6 py-12">
      <h1 className="font-display text-5xl font-bold uppercase tracking-wide sm:text-6xl">
        EPL <span className="text-amber">Invincibles</span>
      </h1>
      <p className="text-lg text-muted">
        Draft an XI from 34 seasons of Premier League players, 1992–93 to 2025–26. Go 38 games unbeaten.
      </p>
      <Link className="self-start rounded-lg bg-amber px-8 py-3 font-display text-2xl font-bold uppercase tracking-wide text-charcoal hover:bg-amber-soft" href="/play">
        Play Classic
      </Link>
      <p className="text-sm text-muted">Full Season mode, accounts and leaderboards are coming.</p>

      <details className="group mt-6 text-xs leading-relaxed text-muted">
        <summary className="cursor-pointer list-none font-display text-sm font-semibold uppercase tracking-wide hover:text-warm">
          Data credits <span className="text-amber group-open:hidden" aria-hidden>+</span>
        </summary>
        <ul className="mt-2 flex flex-col gap-1">
          <li>
            <span className="text-warm">1992–93 to 2017–18:</span> match and player stats from{" "}
            <A href="https://github.com/pssguy/epldata">epldata</A> by Andrew Clark (MIT). Scores checked against the{" "}
            <A href="https://github.com/jfjelstul/englishfootball">English Football Database</A> by Joshua C. Fjelstul (CC BY-SA 4.0).
          </li>
          <li>
            <span className="text-warm">2018–19 to 2025–26:</span> player season stats from{" "}
            <A href="https://fbref.com/en/comps/9/Premier-League-Stats">FBref.com</A>. Results from{" "}
            <A href="https://github.com/openfootball/football.json">openfootball</A> (CC0).
          </li>
          <li>
            <span className="text-warm">Positions:</span> <A href="https://www.transfermarkt.com">Transfermarkt</A>, via{" "}
            <A href="https://github.com/Samoilov2004/premier_league_dataset">Samoilov2004/premier_league_dataset</A>.
          </li>
          <li>Ratings are our own, worked out from these stats. Not affiliated with the Premier League or any club.</li>
        </ul>
      </details>
    </main>
  );
}
