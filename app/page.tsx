import Link from "next/link";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center gap-6 px-6">
      <h1 className="text-4xl font-bold tracking-tight">EPL Invincibles</h1>
      <p className="text-lg text-zinc-600 dark:text-zinc-400">
        Draft an XI from 26 seasons of Premier League players. Go 38 games unbeaten.
      </p>
      <Link className="self-start rounded-lg bg-emerald-700 px-6 py-3 text-lg font-semibold text-white hover:bg-emerald-800" href="/play">
        Play Classic
      </Link>
      <p className="text-sm text-zinc-500">
        Data 1992-93 to 2017-18. Full Season mode, accounts and leaderboards are coming.
      </p>
    </main>
  );
}
