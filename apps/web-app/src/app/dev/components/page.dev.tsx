import { PageHeader } from "@/components/ui/page-header";
import { ComponentSections } from "./component-sections";

export const metadata = { title: "Components" };

/** Every shared component, in its sizes and states. Only the dev server has this page. */
export default function ComponentsPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Components" meta={<span>Menus, dialogs, and popovers open in your own theme</span>} />
      <ComponentSections />
    </div>
  );
}
