import Link from "next/link";
import { getCurrentUser } from "@/lib/session";
import { creditsLeft } from "@/lib/analysis/repository";
import { MONTHLY_CREDITS } from "@/lib/analysis/credits";

export async function UserStatus() {
  const user = await getCurrentUser();
  const credits = await creditsLeft(user.id);
  return (
    <div className="flex items-center gap-6">
      <span className="hud text-muted">
        {credits} / {MONTHLY_CREDITS} credits
      </span>
      <Link href="/core" className="hud hover:text-glow">
        {user.name.split(" ")[0]}
      </Link>
    </div>
  );
}
