import type { Metadata } from "next";
import { DocPage } from "@/components/doc-page";
import { slugs } from "@/lib/docs";

export const metadata: Metadata = {
  title: "Docs",
  description: "How to shoot a film with CineShot: the quick start, the styles, the plan format, the GitHub workflow, how it works and its limits.",
  alternates: { canonical: "/docs/" },
};

// The docs open on their first page.
export default function Docs() {
  return <DocPage slug={slugs()[0]} />;
}
