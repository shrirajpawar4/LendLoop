import { PageHeader } from "@/components/ui/PageHeader";
import { NewToolForm } from "@/components/tools/NewToolForm";

export default function NewToolPage() {
  return (
    <div className="max-w-xl">
      <PageHeader title="List a tool" description="Share something your neighbors could put to good use." />
      <NewToolForm />
    </div>
  );
}
