import type { ReactNode } from "react";
import { CodeCopy } from "@/components/code-copy";
import { DocsNav } from "@/components/docs-nav";
import { docs } from "@/lib/docs";

export default function DocsLayout({ children }: { children: ReactNode }) {
  return (
    <div className="wrap grid grid-cols-[minmax(0,1fr)] gap-x-16 gap-y-8 pt-2 sm:pt-8 lg:grid-cols-[12rem_minmax(0,1fr)]">
      <DocsNav pages={docs().map((d) => ({ slug: d.slug, title: d.title }))} />
      {children}
      <CodeCopy />
    </div>
  );
}
