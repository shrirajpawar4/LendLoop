import { BackLink } from "@/components/ui/BackLink";
import { PageHeader } from "@/components/ui/PageHeader";
import { NewToolForm } from "@/components/tools/NewToolForm";

export default function NewToolPage() {
  return (
    <div className="max-w-4xl">
      <BackLink href="/dashboard">Browse</BackLink>
      <PageHeader title="List a tool" description="Share something your neighbors could put to good use." />
      <NewToolForm />
    </div>
  );
}
