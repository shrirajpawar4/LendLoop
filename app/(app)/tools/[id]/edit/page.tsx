import { PageHeader } from "@/components/ui/PageHeader";
import { EditToolForm } from "@/components/tools/EditToolForm";

export default function EditToolPage() {
  return (
    <div className="max-w-xl">
      <PageHeader title="Edit tool" />
      <EditToolForm />
    </div>
  );
}
