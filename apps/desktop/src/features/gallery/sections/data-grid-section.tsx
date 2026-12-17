import { DataGrid } from "@/components/data-grid/data-grid.tsx";
import { Button } from "@/components/ui/button.tsx";
import { GalleryExample } from "@/features/gallery/gallery-example.tsx";
import { GallerySection } from "@/features/gallery/gallery-section.tsx";
import { orderColumns } from "@/features/demo/demo-orders.ts";
import { OrdersTable } from "@/features/gallery/sections/orders-table.tsx";

export function DataGridSection(): React.JSX.Element {
  return (
    <GallerySection
      id="data-grid"
      title="Data Grid"
      description="Glide Data Grid on canvas: 100,000 rows, range selection, copy and paste, and edits that wait as pending changes until you save them."
    >
      <GalleryExample
        title="Editable Table"
        description="Double-click or type to edit. Delete sets NULL, Cmd+F searches. Cells, column headers and row numbers each have their own right-click menu; sort from the header menu, drag a header edge to resize."
        className="p-0"
      >
        <OrdersTable />
      </GalleryExample>
      <div className="grid gap-6 md:grid-cols-2">
        <GalleryExample title="Loading" className="p-0">
          <DataGrid className="h-56 rounded-xl" columns={orderColumns} rows={[]} loading />
        </GalleryExample>
        <GalleryExample title="Empty Result" className="p-0">
          <DataGrid
            className="h-56 rounded-xl"
            columns={orderColumns}
            rows={[]}
            emptyMessage="No orders match the current filter."
            emptyAction={
              <Button size="xs" variant="outline">
                Clear Filter
              </Button>
            }
          />
        </GalleryExample>
      </div>
    </GallerySection>
  );
}
