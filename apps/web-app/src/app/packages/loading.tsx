import { TableSkeleton } from "@/components/ui/table-skeleton";

export default function PackagesLoading() {
  return (
    <div className="-mt-2 sm:-mt-3">
      <TableSkeleton flush toolbar rows={8} columns={6} />
    </div>
  );
}
