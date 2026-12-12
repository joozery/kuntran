import { Suspense } from "react";
import { notFound } from "next/navigation";
import { PlaceholderPage } from "@/components/common/placeholder-page";
import { findMenu, menu } from "@/config/menu";

export function generateStaticParams() {
  return menu.filter((m) => !["dashboard", "contracts", "users", "branches", "products", "customers", "checker-customers", "sales-ledger", "sales-staff", "collectors", "checkers"].includes(m.slug)).map((m) => ({ slug: m.slug }));
}

async function PageContent({ params }: { params: PageProps<"/[slug]">["params"] }) {
  const { slug } = await params;
  const item = findMenu(slug);
  if (!item) notFound();
  return <PlaceholderPage item={item} />;
}

export default function Page({ params }: PageProps<"/[slug]">) {
  return (
    <Suspense
      fallback={
        <div className="space-y-5">
          <div className="h-20 animate-pulse rounded-2xl bg-white" />
          <div className="h-72 animate-pulse rounded-2xl bg-white" />
        </div>
      }
    >
      <PageContent params={params} />
    </Suspense>
  );
}
