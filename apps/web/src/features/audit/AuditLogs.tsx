import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Badge, Card, EmptyState, Combobox, PageHeader, Pagination, Table, TableSkeleton, Td, Th } from "../../components/ui";
import { get } from "../../lib/api";
import { fmtDateTime } from "../../lib/utils";
import type { AuditLog, Page } from "../../types/api";

const ENTITIES = ["user", "brand", "sub_brand", "lead"];

export default function AuditLogs() {
  const [page, setPage] = useState(1);
  const [entity, setEntity] = useState("");
  const logs = useQuery({
    queryKey: ["audit", page, entity], placeholderData: (p) => p,
    queryFn: () => get<Page<AuditLog>>("/audit-logs", { page, page_size: 20, entity_type: entity || undefined }),
  });
  return (
    <>
      <PageHeader title="Audit logs" description="Who did what, and when. Visitor details and credentials are never recorded here." />
      <Card>
        <div className="border-b p-4">
          <Combobox ariaLabel="Filter by entity" value={entity} onChange={(v) => { setEntity(v); setPage(1); }} allLabel="All activity"
            options={ENTITIES.map((e) => ({ value: e, label: e.replace("_", "-") }))} />
        </div>
        <Table label="Audit logs" min="48rem">
          <thead><tr><Th>When</Th><Th>Actor</Th><Th>Action</Th><Th>Entity</Th><Th>Details</Th></tr></thead>
          {logs.isLoading ? <TableSkeleton cols={5} /> : (
            <tbody className="divide-y">
              {logs.data?.items.map((l) => (
                <tr key={l.id} className="hover:bg-ground">
                  <Td className="whitespace-nowrap text-muted-foreground">{fmtDateTime(l.created_at)}</Td>
                  <Td>{l.user_name ?? <span className="text-muted-foreground">Public form</span>}</Td>
                  <Td><Badge tone="info"><span className="tabular-nums">{l.action}</span></Badge></Td>
                  <Td className="text-muted-foreground">{l.entity_type}{l.entity_id && <span className="ml-1 tabular-nums text-xs">{l.entity_id.slice(0, 8)}</span>}</Td>
                  <Td className="max-w-xs truncate tabular-nums text-xs text-muted-foreground" title={JSON.stringify(l.metadata)}>{Object.keys(l.metadata).length ? JSON.stringify(l.metadata) : "-"}</Td>
                </tr>
              ))}
            </tbody>
          )}
        </Table>
        {logs.data?.items.length === 0 && <EmptyState title="No activity yet" />}
        <Pagination page={page} pageSize={20} total={logs.data?.total ?? 0} onPage={setPage} />
      </Card>
    </>
  );
}
