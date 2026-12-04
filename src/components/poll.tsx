"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
export function Poll({ versionId }: { versionId: string }) {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(async () => {
      const r = await fetch(`/api/versions/${versionId}/status`).then((x) => x.json()).catch(() => null);
      if (r && r.status !== "EXTRACTING") { clearInterval(t); router.refresh(); }
    }, 4000);
    return () => clearInterval(t);
  }, [versionId, router]);
  return null;
}
