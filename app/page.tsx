import Spline from "@splinetool/react-spline/next";
import Chatbot from "./Chatbot";
import HorrorOverlay from "./HorrorOverlay";
import LogoutButton from "./LogoutButton";

export const instant = false;

import { createClient } from "../lib/supabase/server";
import { redirect } from "next/navigation";
import { connection } from "next/server";

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ guest?: string; name?: string }>;
}) {
  await connection();

  const params = await searchParams;
  const isGuest = params.guest === "1";

  let isLoggedIn = false;
  let username = "Guest";

  if (isGuest) {
    username = params.name?.trim().slice(0, 20) || "Guest";
  } else {
    const supabase = await createClient();

    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error || !user) {
      redirect("/login");
    }

    username = user.user_metadata?.username || "User";
    isLoggedIn = true;
  }

  return (
    <main className="horror-scene">

      {/* WEBSITE LOGOUT */}
      {isLoggedIn && <LogoutButton />}

      {/* SPLINE BACKGROUND */}
      <div className="spline-background">
        <Spline scene="https://prod.spline.design/PHdiT1FtiBRINa5W/scene.splinecode" />
      </div>

      {/* HORROR OVERLAY */}
      <HorrorOverlay username={username} />

      {/* USER BADGE */}
      <div className="user-badge">
        ☠ {username}
      </div>

      {/* CHATBOT */}
      <Chatbot username={username} />

    </main>
  );
}