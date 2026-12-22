import { CardTitle } from "@/components/funnel/document-cards";
import { PhotoGrid } from "@/components/app/photo-grid";
import { Card } from "@/components/ui";
import { formatDateTimeLondon } from "@/lib/format";
import { getJobFieldWork } from "@/lib/app/field-work";

/** What the crew brought back from the job: customer signatures, notes and photos. Hidden while there is nothing. */
export async function FieldWorkCard({ jobId }: { jobId: string }) {
  const { signatures, notes } = await getJobFieldWork(jobId);
  if (!signatures.length && !notes.length) return null;
  return (
    <Card className="h-fit p-5 xl:col-span-2">
      <CardTitle>Crew notes & signature</CardTitle>
      {signatures.map((s) => (
        <div key={s.id} className="mb-4 rounded-xl border border-line p-3 text-sm text-ink">
          <p className="font-bold">
            {s.signed ? "✓ Signed by the customer" : `Completed without a signature: ${s.skipReason}`}
          </p>
          <p className="text-ink-soft">{formatDateTimeLondon(s.at)} · {s.by}</p>
          {s.signed ? (
            <>
              <p className="mt-2 text-ink-soft">{s.statement}</p>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/app/files/signature/${s.id}?v=${encodeURIComponent(s.at)}`} alt="Customer signature" className="mt-2 h-28 rounded-lg border border-line bg-white" />
            </>
          ) : null}
        </div>
      ))}
      <div className="space-y-4">
        {notes.map((n) => (
          <article key={n.id} className="border-t border-line pt-3">
            <p className="text-sm text-ink-soft"><span className="font-bold text-ink">{n.author}</span> · {formatDateTimeLondon(n.at)}</p>
            {n.content ? <p className="mt-1 whitespace-pre-wrap text-sm text-ink">{n.content}</p> : null}
            {n.photos.length ? <div className="mt-2 max-w-3xl"><PhotoGrid small files={n.photos.map((p) => ({ ...p, image: true }))} /></div> : null}
          </article>
        ))}
      </div>
    </Card>
  );
}
