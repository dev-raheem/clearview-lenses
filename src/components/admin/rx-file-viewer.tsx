"use client";

import * as React from "react";
import { Download, ExternalLink, FileText, RotateCw, ZoomIn, ZoomOut } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * Shows the original prescription file. The src is an authorized route that audits the access and
 * redirects to a signed URL valid for 60 seconds – the storage URL itself is never embedded.
 */
export function RxFileViewer({ prescriptionId, kind, fileName }: { prescriptionId: string; kind: "image" | "pdf"; fileName: string | null }) {
  const src = `/api/prescriptions/${prescriptionId}/file`;
  const [zoom, setZoom] = React.useState(1);
  const [rotation, setRotation] = React.useState(0);
  const [failed, setFailed] = React.useState(false);

  const toolbar = (
    <div className="flex flex-wrap items-center gap-2">
      {kind === "image" && (
        <>
          <Button type="button" variant="outline" size="icon-sm" onClick={() => setZoom((z) => Math.max(0.5, +(z - 0.25).toFixed(2)))} aria-label="Zoom out">
            <ZoomOut />
          </Button>
          <span className="w-12 text-center text-[12.5px] tabular-nums text-muted">{Math.round(zoom * 100)}%</span>
          <Button type="button" variant="outline" size="icon-sm" onClick={() => setZoom((z) => Math.min(4, +(z + 0.25).toFixed(2)))} aria-label="Zoom in">
            <ZoomIn />
          </Button>
          <Button type="button" variant="outline" size="icon-sm" onClick={() => setRotation((r) => (r + 90) % 360)} aria-label="Rotate">
            <RotateCw />
          </Button>
        </>
      )}
      <Button asChild variant="outline" size="sm">
        <a href={src} target="_blank" rel="noopener noreferrer">
          <ExternalLink /> {kind === "pdf" ? "Open PDF" : "Open full size"}
        </a>
      </Button>
      <Button asChild variant="outline" size="sm">
        <a href={`${src}?download=1`} rel="noopener noreferrer">
          <Download /> Download
        </a>
      </Button>
    </div>
  );

  if (kind === "pdf") {
    return (
      <div className="space-y-4">
        <div className="flex items-center gap-3 rounded-[var(--radius-md)] border border-line bg-cream/60 p-4">
          <span className="flex size-10 items-center justify-center rounded-full bg-white text-ink ring-1 ring-line">
            <FileText className="size-5" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-ink">{fileName ?? "Prescription.pdf"}</p>
            <p className="text-[12.5px] text-muted">PDF opens in a new tab through a link that expires after 60 seconds.</p>
          </div>
        </div>
        {toolbar}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {toolbar}
      <div className="relative h-[480px] overflow-auto rounded-[var(--radius-md)] border border-line bg-[repeating-conic-gradient(#f4f1ea_0%_25%,#fff_0%_50%)] bg-[length:20px_20px]">
        {failed ? (
          <div className="flex h-full items-center justify-center p-6 text-center text-sm text-muted">The file could not be loaded. Use “Open full size” to try again.</div>
        ) : (
          <div className="flex min-h-full min-w-full items-center justify-center p-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={src}
              alt="Original prescription uploaded by the customer"
              onError={() => setFailed(true)}
              style={{ transform: `rotate(${rotation}deg)`, width: `${zoom * 100}%`, maxWidth: zoom <= 1 ? "100%" : "none" }}
              className="h-auto origin-center object-contain transition-transform duration-200"
            />
          </div>
        )}
      </div>
    </div>
  );
}
