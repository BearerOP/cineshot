import type { Metadata } from "next";
import { DocPage } from "@/components/doc-page";
import { doc, slugs } from "@/lib/docs";

export const dynamicParams = false;
export const generateStaticParams = () => slugs().map((slug) => ({ slug }));

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const page = doc(slug);
  return { title: page?.title ?? "Docs", alternates: { canonical: `/docs/${slug}/` } };
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <DocPage slug={slug} />;
}
