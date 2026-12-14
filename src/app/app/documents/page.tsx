"use client";

import { useMemo, useRef, useState, type DragEvent } from "react";
import {
  Download,
  File,
  FileImage,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  HardDrive,
  Lock,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  ErrorState,
  Field,
  Input,
  LoadingBlock,
  Modal,
  Notice,
  PageHeader,
  Select,
  Stat,
  Table,
  Tabs,
  Td,
  Th,
  type Tone,
} from "@/components/ui";
import { must, useAsync, useToast } from "@/components/hooks";
import { scoped, useWorkspace } from "@/components/workspace";
import { cn, errorMessage, formatDate } from "@/lib/utils";

type DocCategory = "kyc" | "financial" | "legal" | "business_plan" | "brand" | "general";

type DocumentRow = {
  id: string;
  tenant_id: string;
  business_id: string | null;
  name: string;
  category: string;
  storage_path: string;
  size_bytes: number | null;
  mime_type: string | null;
  uploaded_by: string | null;
  created_at: string;
};

const MAX_BYTES = 20 * 1024 * 1024; // 20 MB

const CATEGORIES: Record<DocCategory, { label: string; tone: Tone }> = {
  kyc: { label: "KYC", tone: "violet" },
  financial: { label: "Financial", tone: "teal" },
  legal: { label: "Legal", tone: "amber" },
  business_plan: { label: "Business Plan", tone: "blue" },
  brand: { label: "Brand", tone: "rose" },
  general: { label: "General", tone: "neutral" },
};

const ALLOWED_MIME_MAP: Record<string, string> = {
  "application/pdf": "PDF",
  "image/png": "PNG",
  "image/jpeg": "JPEG",
  "image/webp": "WEBP",
  "application/msword": "DOC",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "DOCX",
  "application/vnd.ms-excel": "XLS",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "XLSX",
  "text/csv": "CSV",
  "application/csv": "CSV",
};

const EXT_TO_MIME: Record<string, string> = {
  ".pdf": "application/pdf",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".doc": "application/msword",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".xls": "application/vnd.ms-excel",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".csv": "text/csv",
};

const ACCEPT_ATTR =
  ".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.xls,.xlsx,.csv,application/pdf,image/png,image/jpeg,image/webp,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv";

function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes)) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function sanitizeFilename(name: string): string {
  const cleaned = name
    .trim()
    .replace(/[^a-zA-Z0-9._-]+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "");
  return (cleaned || "document").slice(0, 120);
}

function resolveValidatedFile(file: File): { ok: true; mimeType: string } | { ok: false; reason: string } {
  if (file.size <= 0) {
    return { ok: false, reason: "Selected file is empty." };
  }
  if (file.size > MAX_BYTES) {
    return { ok: false, reason: `File exceeds the 20 MB limit (${formatBytes(file.size)}).` };
  }

  const lowerName = file.name.toLowerCase();
  const dotIdx = lowerName.lastIndexOf(".");
  const ext = dotIdx >= 0 ? lowerName.slice(dotIdx) : "";
  const rawType = file.type.toLowerCase().trim();

  if (rawType && rawType in ALLOWED_MIME_MAP) {
    return { ok: true, mimeType: rawType };
  }
  // Windows browsers occasionally report CSV or Office files with empty or generic MIME type.
  if ((!rawType || rawType === "application/octet-stream") && ext in EXT_TO_MIME) {
    return { ok: true, mimeType: EXT_TO_MIME[ext] };
  }

  return {
    ok: false,
    reason: "Unsupported file type. Allowed: PDF, PNG, JPEG, WEBP, DOC, DOCX, XLS, XLSX, CSV.",
  };
}

function FileTypeIcon({ mime }: { mime: string | null }) {
  const m = (mime ?? "").toLowerCase();
  if (m.startsWith("image/")) return <FileImage className="size-4 text-violet" />;
  if (m.includes("spreadsheet") || m.includes("excel") || m.includes("csv")) {
    return <FileSpreadsheet className="size-4 text-teal" />;
  }
  if (m.includes("pdf") || m.includes("word")) return <FileText className="size-4 text-blue" />;
  return <File className="size-4 text-muted" />;
}

export default function DocumentsVaultPage() {
  const { supabase, tenant, businessId, business, user, can } = useWorkspace();
  const toast = useToast();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedMime, setSelectedMime] = useState<string>("");
  const [category, setCategory] = useState<DocCategory>("kyc");
  const [customName, setCustomName] = useState("");
  const [uploading, setUploading] = useState(false);

  const [filterCat, setFilterCat] = useState<"all" | DocCategory>("all");
  const [search, setSearch] = useState("");
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DocumentRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  const { data: docs, error, loading, reload } = useAsync<DocumentRow[]>(async () => {
    const q = scoped(
      supabase.from("documents").select("*"),
      tenant.id,
      businessId,
    ).order("created_at", { ascending: false });
    return must(await q) as DocumentRow[];
  }, [supabase, tenant.id, businessId]);

  const allDocs = useMemo(() => docs ?? [], [docs]);

  const totalBytes = useMemo(
    () => allDocs.reduce((sum, d) => sum + (Number(d.size_bytes) || 0), 0),
    [allDocs],
  );

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { all: allDocs.length };
    for (const key of Object.keys(CATEGORIES)) counts[key] = 0;
    for (const d of allDocs) {
      if (d.category in counts) counts[d.category] += 1;
      else counts.general = (counts.general ?? 0) + 1;
    }
    return counts;
  }, [allDocs]);

  const filteredDocs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allDocs.filter((d) => {
      if (filterCat !== "all" && d.category !== filterCat) return false;
      if (!q) return true;
      return (
        d.name.toLowerCase().includes(q) ||
        d.category.toLowerCase().includes(q) ||
        (d.mime_type ?? "").toLowerCase().includes(q)
      );
    });
  }, [allDocs, filterCat, search]);

  const pickFile = (file: File | null) => {
    if (!file) return;
    const check = resolveValidatedFile(file);
    if (!check.ok) {
      toast("error", check.reason);
      return;
    }
    setSelectedFile(file);
    setSelectedMime(check.mimeType);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    if (!can.write) return;
    const dropped = e.dataTransfer.files?.[0];
    if (dropped) pickFile(dropped);
  };

  const handleUpload = async () => {
    if (!can.write) return;
    if (!selectedFile) {
      toast("error", "Choose a file to upload first.");
      return;
    }
    const check = resolveValidatedFile(selectedFile);
    if (!check.ok) {
      toast("error", check.reason);
      return;
    }

    setUploading(true);
    const safeFilename = sanitizeFilename(selectedFile.name);
    const storagePath = `${tenant.id}/${businessId ?? "general"}/${category}/${crypto.randomUUID()}-${safeFilename}`;
    const displayName = customName.trim() || selectedFile.name;

    try {
      const uploadRes = await supabase.storage.from("tenant-documents").upload(storagePath, selectedFile, {
        contentType: check.mimeType,
        upsert: false,
      });
      if (uploadRes.error) throw uploadRes.error;

      const insertRes = await supabase.from("documents").insert({
        tenant_id: tenant.id,
        business_id: businessId,
        name: displayName,
        category,
        storage_path: storagePath,
        size_bytes: selectedFile.size,
        mime_type: check.mimeType,
        uploaded_by: user.id,
      });

      if (insertRes.error) {
        // Clean up orphaned object if metadata insert fails.
        await supabase.storage.from("tenant-documents").remove([storagePath]);
        throw insertRes.error;
      }

      toast("success", `Uploaded "${displayName}" to your private vault.`);
      setSelectedFile(null);
      setSelectedMime("");
      setCustomName("");
      if (fileInputRef.current) fileInputRef.current.value = "";
      await reload(true);
    } catch (e) {
      toast("error", errorMessage(e));
    } finally {
      setUploading(false);
    }
  };

  const handleDownload = async (doc: DocumentRow) => {
    setDownloadingId(doc.id);
    try {
      const { data, error: signErr } = await supabase.storage
        .from("tenant-documents")
        .createSignedUrl(doc.storage_path, 60);
      if (signErr) throw signErr;
      if (!data?.signedUrl) throw new Error("Could not generate signed download URL.");
      window.open(data.signedUrl, "_blank", "noopener,noreferrer");
    } catch (e) {
      toast("error", errorMessage(e));
    } finally {
      setDownloadingId(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const storageRes = await supabase.storage
        .from("tenant-documents")
        .remove([deleteTarget.storage_path]);
      if (storageRes.error) throw storageRes.error;

      // Detach from any funding checklist rows before deleting metadata.
      await supabase
        .from("funding_checklist")
        .update({ document_id: null })
        .eq("tenant_id", tenant.id)
        .eq("document_id", deleteTarget.id);

      const dbRes = await supabase
        .from("documents")
        .delete()
        .eq("id", deleteTarget.id)
        .eq("tenant_id", tenant.id);
      if (dbRes.error) throw dbRes.error;

      toast("success", `Deleted "${deleteTarget.name}".`);
      setDeleteTarget(null);
      await reload(true);
    } catch (e) {
      toast("error", errorMessage(e));
    } finally {
      setDeleting(false);
    }
  };

  const populatedCategories = (Object.keys(CATEGORIES) as DocCategory[]).filter(
    (c) => (categoryCounts[c] ?? 0) > 0,
  ).length;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Workspace"
        title="Private Document Vault"
        description="Store KYC records, financial statements, legal agreements, and business plans in tenant-isolated encrypted storage."
      />

      <Notice
        tone="teal"
        title="Private encrypted document vault"
        icon={<ShieldCheck className="mt-0.5 size-4 shrink-0 text-teal" />}
      >
        Files are stored in your private encrypted vault. Downloads use short-lived secure links — no public links are
        ever generated.
      </Notice>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Total files" value={allDocs.length} hint={business ? business.name : "All businesses"} icon={<FileText className="size-4" />} tone="violet" />
        <Stat label="Vault size" value={formatBytes(totalBytes)} hint="Max 20 MB per file" icon={<HardDrive className="size-4" />} tone="blue" />
        <Stat label="Categories used" value={`${populatedCategories} / ${Object.keys(CATEGORIES).length}`} hint="Across KYC, finance, legal & more" icon={<FolderOpen className="size-4" />} tone="teal" />
        <Stat label="Access control" value="Private Vault" hint="Short-lived secure links" icon={<Lock className="size-4" />} tone="green" />
      </div>

      {/* Upload Zone */}
      <Card>
        <CardHeader
          title="Upload document"
          subtitle="Allowed: PDF, PNG, JPEG, WEBP, DOC, DOCX, XLS, XLSX, CSV · Up to 20 MB per file."
          icon={<Upload className="size-4" />}
        />

        {!can.write ? (
          <Notice tone="amber" icon={<Lock className="mt-0.5 size-4 shrink-0 text-amber" />}>
            Your current role has read-only access to the document vault. You can download existing files, but uploading
            or deleting requires a writer role.
          </Notice>
        ) : (
          <div className="space-y-4">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              className={cn(
                "flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-8 text-center transition",
                dragging
                  ? "border-violet bg-violet/10"
                  : "border-line-strong bg-bg-soft/60 hover:border-violet/60 hover:bg-bg-soft",
              )}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept={ACCEPT_ATTR}
                className="hidden"
                onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
              />
              <div className="mb-3 grid size-12 place-items-center rounded-2xl bg-violet/15 text-violet">
                <Upload className="size-5" />
              </div>
              <p className="font-display text-sm font-semibold text-fg">
                {selectedFile ? selectedFile.name : "Drag & drop a file here, or click to browse"}
              </p>
              <p className="mt-1 text-xs text-muted">
                {selectedFile
                  ? `${formatBytes(selectedFile.size)} · ${ALLOWED_MIME_MAP[selectedMime] ?? selectedMime}`
                  : "PDF, images (PNG/JPEG/WEBP), Word, Excel, or CSV · Max 20 MB"}
              </p>
              {selectedFile && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedFile(null);
                    setSelectedMime("");
                    if (fileInputRef.current) fileInputRef.current.value = "";
                  }}
                  className="mt-3 inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1 text-xs text-muted hover:text-fg"
                >
                  <X className="size-3" /> Clear selection
                </button>
              )}
            </div>

            <div className="grid gap-3 md:grid-cols-[200px_1fr_auto] md:items-end">
              <Field label="Category">
                <Select value={category} onChange={(e) => setCategory(e.target.value as DocCategory)}>
                  {(Object.keys(CATEGORIES) as DocCategory[]).map((cat) => (
                    <option key={cat} value={cat}>
                      {CATEGORIES[cat].label}
                    </option>
                  ))}
                </Select>
              </Field>

              <Field label="Custom display name (optional)">
                <Input
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  placeholder={selectedFile ? selectedFile.name : "Leave blank to use original filename"}
                />
              </Field>

              <Button
                loading={uploading}
                disabled={!selectedFile}
                icon={<Upload className="size-4" />}
                onClick={handleUpload}
                className="w-full md:w-auto"
              >
                Upload to vault
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* Filter & Search Bar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <Tabs
          value={filterCat}
          onChange={setFilterCat}
          tabs={[
            { value: "all", label: "All", count: categoryCounts.all ?? 0 },
            ...(Object.keys(CATEGORIES) as DocCategory[]).map((cat) => ({
              value: cat,
              label: CATEGORIES[cat].label,
              count: categoryCounts[cat] ?? 0,
            })),
          ]}
        />

        <div className="relative w-full lg:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search documents…"
            className="h-10 pl-9"
          />
        </div>
      </div>

      {/* Document Table */}
      {loading ? (
        <LoadingBlock rows={5} />
      ) : error ? (
        <ErrorState message={error} onRetry={() => reload()} />
      ) : allDocs.length === 0 ? (
        <EmptyState
          icon={<FolderOpen className="size-5" />}
          title="Your document vault is empty"
          description="Upload KYC proofs, bank statements, ITRs, legal agreements, or brand assets using the upload zone above."
        />
      ) : filteredDocs.length === 0 ? (
        <EmptyState
          icon={<Search className="size-5" />}
          title="No matching documents"
          description="Try clearing your search query or switching category tabs."
          action={
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setFilterCat("all");
                setSearch("");
              }}
            >
              Reset filters
            </Button>
          }
        />
      ) : (
        <Card className="p-0 overflow-hidden">
          <Table>
            <thead>
              <tr>
                <Th>Document</Th>
                <Th>Category</Th>
                <Th>Size</Th>
                <Th>Type</Th>
                <Th>Uploaded</Th>
                <Th className="text-right">Actions</Th>
              </tr>
            </thead>
            <tbody>
              {filteredDocs.map((doc) => {
                const catMeta = CATEGORIES[doc.category as DocCategory] ?? {
                  label: doc.category,
                  tone: "neutral" as Tone,
                };
                const shortType = doc.mime_type ? ALLOWED_MIME_MAP[doc.mime_type] ?? doc.mime_type : "File";
                return (
                  <tr key={doc.id} className="transition hover:bg-surface-2/40">
                    <Td>
                      <div className="flex items-center gap-2.5">
                        <div className="grid size-9 shrink-0 place-items-center rounded-xl bg-surface-2">
                          <FileTypeIcon mime={doc.mime_type} />
                        </div>
                        <div className="min-w-0">
                          <p className="max-w-[280px] truncate font-medium text-fg">{doc.name}</p>
                        </div>
                      </div>
                    </Td>
                    <Td>
                      <Badge tone={catMeta.tone}>{catMeta.label}</Badge>
                    </Td>
                    <Td className="whitespace-nowrap text-muted">{formatBytes(doc.size_bytes)}</Td>
                    <Td>
                      <span className="text-xs font-medium text-fg">{shortType}</span>
                      {doc.mime_type && ALLOWED_MIME_MAP[doc.mime_type] && (
                        <p className="max-w-[160px] truncate text-[10px] text-muted">{doc.mime_type}</p>
                      )}
                    </Td>
                    <Td className="whitespace-nowrap text-muted">{formatDate(doc.created_at)}</Td>
                    <Td className="text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <Button
                          size="sm"
                          variant="secondary"
                          loading={downloadingId === doc.id}
                          icon={<Download className="size-3.5" />}
                          onClick={() => handleDownload(doc)}
                        >
                          Download
                        </Button>
                        {can.write && (
                          <Button
                            size="sm"
                            variant="ghost"
                            icon={<Trash2 className="size-3.5 text-rose" />}
                            onClick={() => setDeleteTarget(doc)}
                            aria-label={`Delete ${doc.name}`}
                          />
                        )}
                      </div>
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        </Card>
      )}

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        size="sm"
        title="Delete document?"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button variant="danger" loading={deleting} onClick={handleDelete}>
              Delete permanently
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted">
          This permanently removes <strong className="text-fg">{deleteTarget?.name}</strong> from private storage and
          detaches it from any funding checklist items. This cannot be undone.
        </p>
      </Modal>
    </div>
  );
}
