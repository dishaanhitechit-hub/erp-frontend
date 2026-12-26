"use client";

import { useEffect, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import MasterHome from "@/components/master-id/MasterHome";
import { isMasterHome } from "@/lib/masterId";
import { getLocalStorage } from "@/lib/localStorage";

const noSubscribe = () => () => {};
const allowed = () => !!getLocalStorage("token") && isMasterHome();

/** First page after a Master ID login: every user, click one to enter. Anyone else is sent home. */
export default function MasterIdPage() {
  const router = useRouter();
  const ok = useSyncExternalStore(noSubscribe, allowed, () => null);
  useEffect(() => { if (ok === false) router.replace("/"); }, [ok, router]);
  return ok ? <MasterHome /> : <div className="min-h-screen bg-[#f5f5f5]" />;
}
