import type { Metadata } from "next";
import Game from "./game";

export const metadata: Metadata = {
  title: "Play Classic | EPL Invincibles",
  description: "Draft an XI from Premier League history and try to go 38 games unbeaten.",
};

export default function PlayPage() {
  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-4 sm:px-6 sm:py-6">
      <Game />
    </main>
  );
}
