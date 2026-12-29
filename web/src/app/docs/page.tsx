import { DocPage, docMeta } from "@/components/doc-page";
import { slugs } from "@/lib/docs";

// The docs open on their first page. It has an address of its own, and that is the one for search engines.
export const generateMetadata = () => docMeta(slugs()[0]);

export default function Docs() {
  return <DocPage slug={slugs()[0]} />;
}
