import { BackLink } from "@/components/ui/BackLink";
import { PageHeader } from "@/components/ui/PageHeader";
import { EditToolForm } from "@/components/tools/EditToolForm";

export default function EditToolPage() {
  return (
    <div className="max-w-4xl">
      <BackLink href="/my-listings">My tools</BackLink>
      <PageHeader title="Edit tool" />
      <EditToolForm />
    </div>
  );
}
