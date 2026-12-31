import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { getWorkspace } from "@/server/subscriptions";
import { Application } from "@/components/application";
import { sections, type Section } from "@/lib/navigation";

export const dynamic = "force-dynamic";

export default async function Page({ params }: PageProps<"/[[...section]]">) {
  const { section } = await params;
  const page = section?.[0] ?? "";
  if ((section && section.length > 1) || !Object.hasOwn(sections, page)) notFound();
  return (
    <Application
      initialCollapsed={(await cookies()).get("rg-sidebar")?.value === "collapsed"}
      key={page}
      section={page as Section}
      data={await getWorkspace()}
    />
  );
}
