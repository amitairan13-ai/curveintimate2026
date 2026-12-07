"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { saveStoreSizeChartAction } from "@/app/admin/(panel)/actions";
import { toast } from "@/components/ui/toast";
import type { SizeGuide } from "@/lib/types";
import { SizeGuideEditor } from "./size-guide-editor";

export function StoreSizeChartForm({ initial }: { initial: SizeGuide | null }) {
  const [guide, setGuide] = useState<SizeGuide | null>(initial);
  const [uploading, setUploading] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();

  function save() {
    setError(null);
    start(async () => {
      const r = await saveStoreSizeChartAction(guide);
      if (!r.ok) { setError(r.error); return; }
      setDirty(false);
      toast(r.message ?? "Saved", "success");
      router.refresh();
    });
  }

  return (
    <div className="card-admin space-y-5">
      <SizeGuideEditor value={guide} onChange={(g) => { setGuide(g); setDirty(true); }} onBusy={setUploading}
        emptyText="No store size chart. Customers will only see product or category charts." />
      {error && <p className="field-error" role="alert">{error}</p>}
      <div className="flex items-center justify-end gap-3 border-t border-line pt-5">
        {dirty && <span className="text-xs text-muted">Unsaved changes</span>}
        <button type="button" onClick={save} disabled={pending || uploading} className="btn-primary">{pending ? "Saving…" : uploading ? "Wait for upload…" : "Save size chart"}</button>
      </div>
    </div>
  );
}
