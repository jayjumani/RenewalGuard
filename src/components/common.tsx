import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ChevronDown, Inbox } from "lucide-react";
import type { Subscription } from "@/lib/model";
import { cn } from "@/lib/utils";

const logos: Record<string, string> = {
  Slack: "slack-icon",
  Figma: "figma",
  GitHub: "github-icon",
  Notion: "notion-icon",
  HubSpot: "hubspot",
  Zoom: "zoom-icon",
  Salesforce: "salesforce",
  "Adobe Creative Cloud": "adobe-icon",
  AWS: "aws",
  "Google Workspace": "google-icon",
  Linear: "linear-icon",
  Datadog: "datadog-icon",
  Loom: "loom-icon",
  Asana: "asana-icon",
  Mailchimp: "mailchimp-freddie",
  Intercom: "intercom-icon",
  Jira: "jira",
  Dropbox: "dropbox",
  Vercel: "vercel-icon",
  Cloudflare: "cloudflare-icon",
  Sentry: "sentry-icon",
  "Microsoft Teams": "microsoft-icon",
  Zendesk: "zendesk-icon",
  Miro: "miro-icon",
  Airtable: "airtable",
  Webflow: "webflow",
  "LinkedIn Sales Navigator": "linkedin-icon",
  Docker: "docker-icon",
  Zapier: "zapier-icon",
  Twilio: "twilio-icon",
  "Google Cloud": "google-cloud",
  Confluence: "atlassian",
  "Google Drive": "google-drive-2020",
  "Google Workspace Plus": "google-icon",
};

export function VendorLogo({ name }: { name: string }) {
  const match = Object.keys(logos).find((v) => v.toLowerCase() === name.toLowerCase());
  return (
    <span className="vendor-logo">
      {match ? (
        <Image src={"/vendors/" + logos[match] + ".svg"} unoptimized width={23} height={23} alt="" />
      ) : (
        name[0]?.toUpperCase()
      )}
    </span>
  );
}

export function Badge({ value }: { value: Subscription["status"] | Subscription["decision"] }) {
  return <span className={"badge badge-" + value}>{value}</span>;
}

export function Select({ className, children, ...props }: React.ComponentProps<"select">) {
  return (
    <span className={cn("select-wrap", className)}>
      <select {...props}>{children}</select>
      <ChevronDown size={15} aria-hidden />
    </span>
  );
}

export function PanelHeader({
  title,
  href,
  children,
}: {
  title: string;
  href?: string;
  children?: React.ReactNode;
}) {
  return (
    <header className="panel-header">
      <h2>{title}</h2>
      {href && (
        <Link href={href} aria-label={"View all " + title.toLowerCase()}>
          View all <ArrowRight size={15} />
        </Link>
      )}
      {children}
    </header>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return (
    <div className="empty">
      <Inbox size={25} />
      {children}
    </div>
  );
}
