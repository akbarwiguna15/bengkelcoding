"use client";

import { useState, useRef, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

interface KelasItem {
  id: string;
  name: string;
  joinCode: string;
  _count: { members: number; assignments: number };
}

interface MemberItem {
  id: string;
  user: { id: string; name: string; email: string; username: string | null; nis: string | null };
  joinedAt: string;
}

interface PreviewStudent {
  name: string;
  email: string | null;
  nis: string | null;
}

interface Credential {
  name: string;
  nis: string | null;
  username: string | null;
  password: string;
}

interface ParsedEntry {
  nis?: string;
  name: string;
}

function parseEntries(raw: string): { entries: ParsedEntry[]; blankLines: number; withoutNis: number } {
  const lines = raw.split("\n");
  let blankLines = 0;
  let withoutNis = 0;
  const entries: ParsedEntry[] = [];
  for (const line of lines) {
    const stripped = line.replace(/^\d+[.)]\s*/, "").trim();
    if (!stripped) {
      blankLines++;
      continue;
    }
    const sep = stripped.match(/^([^\t;,]+)[\t;,](.+)$/);
    if (sep) {
      const first = sep[1].trim();
      const second = sep[2].trim();
      if (first && second) {
        entries.push({ nis: first, name: second.replace(/\s+/g, " ") });
        continue;
      }
    }
    entries.push({ name: stripped.replace(/\s+/g, " ") });
    withoutNis++;
  }
  return { entries, blankLines, withoutNis };
}

function downloadCSV(students: Credential[], kelasName: string) {
  const BOM = "﻿";
  const header = "No,NIS,Nama,Username,Password\n";
  const rows = students
    .map((s, i) => `${i + 1},"${s.nis ?? ""}","${s.name}",${s.username ?? ""},${s.password}`)
    .join("\n");
  const blob = new Blob([BOM + header + rows], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `kredensial-${kelasName.toLowerCase().replace(/\s+/g, "-")}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function openPrintCredentials(students: Credential[], kelasName: string) {
  const rows = students
    .map(
      (s, i) =>
        `<tr><td style="padding:4px 12px;border:1px solid #ddd;text-align:center">${i + 1}</td>` +
        `<td style="padding:4px 12px;border:1px solid #ddd">${s.nis ?? ""}</td>` +
        `<td style="padding:4px 12px;border:1px solid #ddd">${s.name}</td>` +
        `<td style="padding:4px 12px;border:1px solid #ddd;font-family:monospace">${s.username ?? ""}</td>` +
        `<td style="padding:4px 12px;border:1px solid #ddd;font-family:monospace;letter-spacing:1px">${s.password}</td></tr>`
    )
    .join("");

  const html =
    `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Kredensial ${kelasName}</title>` +
    `<style>body{font-family:system-ui,sans-serif;padding:24px}h2{margin:0 0 4px}` +
    `.sub{color:#666;font-size:13px;margin:0 0 16px}table{border-collapse:collapse;width:100%;font-size:13px}` +
    `th{background:#f5f5f5;padding:6px 12px;border:1px solid #ddd;text-align:left;font-size:11px;text-transform:uppercase;letter-spacing:0.5px}</style>` +
    `</head><body><h2>Kredensial Siswa &mdash; ${kelasName}</h2>` +
    `<p class="sub">Password hanya ditampilkan sekali. Simpan halaman ini.</p>` +
    `<table><thead><tr><th>No</th><th>NIS</th><th>Nama</th><th>Username</th><th>Password</th></tr></thead>` +
    `<tbody>${rows}</tbody></table></body></html>`;

  const w = window.open("", "_blank");
  if (w) {
    w.document.write(html);
    w.document.close();
    w.print();
  }
}

export default function KelolaKelasPage() {
  const [classes, setClasses] = useState<KelasItem[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [saving, setSaving] = useState(false);

  const [activeKelas, setActiveKelas] = useState<string | null>(null);
  const [members, setMembers] = useState<MemberItem[]>([]);
  const [loadingMembers, setLoadingMembers] = useState(false);

  const [importTarget, setImportTarget] = useState<string | null>(null);
  const [importPreview, setImportPreview] = useState<PreviewStudent[] | null>(
    null
  );
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<{
    imported: number;
    skipped: number;
  } | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [uploadingPreview, setUploadingPreview] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const [bulkTarget, setBulkTarget] = useState<string | null>(null);
  const [bulkNames, setBulkNames] = useState("");
  const [bulkParsed, setBulkParsed] = useState<{
    entries: ParsedEntry[];
    blankLines: number;
    withoutNis: number;
  } | null>(null);
  const [bulkCreating, setBulkCreating] = useState(false);
  const [bulkError, setBulkError] = useState<string | null>(null);

  const [credentials, setCredentials] = useState<Credential[] | null>(null);
  const [credentialKelas, setCredentialKelas] = useState<{
    id: string;
    name: string;
  } | null>(null);

  const [resetting, setResetting] = useState<string | null>(null);
  const [resetResult, setResetResult] = useState<Credential | null>(null);

  const [bulkResetting, setBulkResetting] = useState<string | null>(null);

  const [editingNis, setEditingNis] = useState<{ userId: string; value: string } | null>(null);
  const [savingNis, setSavingNis] = useState<string | null>(null);

  // Delete class state
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [deleteSummary, setDeleteSummary] = useState<{
    kelasName: string;
    memberCount: number;
    assignmentCount: number;
    submissionCount: number;
    eventCount: number;
    orphanCount: number;
  } | null>(null);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [loadingDeleteSummary, setLoadingDeleteSummary] = useState(false);

  // Remove student state
  const [removeTarget, setRemoveTarget] = useState<{ kelasId: string; userId: string } | null>(null);
  const [removeSummary, setRemoveSummary] = useState<{
    studentName: string;
    studentNis: string | null;
    studentUsername: string | null;
    submissionCount: number;
    eventCount: number;
    isOrphan: boolean;
    otherClassCount: number;
  } | null>(null);
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const [loadingRemoveSummary, setLoadingRemoveSummary] = useState(false);

  const fetchClasses = useCallback(async () => {
    try {
      const res = await fetch("/api/kelas");
      if (res.ok) {
        const data = await res.json();
        setClasses(data);
      }
    } finally {
      setLoaded(true);
    }
  }, []);

  if (!loaded) {
    fetchClasses();
  }

  async function handleCreate() {
    if (!newName.trim()) return;
    setSaving(true);
    try {
      const res = await fetch("/api/kelas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newName.trim() }),
      });
      if (res.ok) {
        setNewName("");
        setCreating(false);
        await fetchClasses();
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleMembers(kelasId: string) {
    if (activeKelas === kelasId) {
      setActiveKelas(null);
      return;
    }
    setActiveKelas(kelasId);
    setLoadingMembers(true);
    try {
      const res = await fetch(`/api/kelas/${kelasId}/members`);
      if (res.ok) setMembers(await res.json());
    } finally {
      setLoadingMembers(false);
    }
  }

  function startImport(kelasId: string) {
    setImportTarget(kelasId);
    setImportPreview(null);
    setImportResult(null);
    setImportError(null);
    fileRef.current?.click();
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !importTarget) return;
    setImportFile(file);
    e.target.value = "";

    setUploadingPreview(true);
    setImportError(null);
    setImportResult(null);

    try {
      const form = new FormData();
      form.append("file", file);
      form.append("action", "preview");

      const res = await fetch(`/api/kelas/${importTarget}/import`, {
        method: "POST",
        body: form,
      });
      const data = await res.json();
      if (!res.ok) {
        setImportError(data.error);
        return;
      }
      setImportPreview(data.students);
    } catch {
      setImportError("Gagal membaca file");
    } finally {
      setUploadingPreview(false);
    }
  }

  async function handleConfirmImport() {
    if (!importTarget || !importFile) return;
    setImporting(true);
    setImportError(null);

    try {
      const form = new FormData();
      form.append("file", importFile);
      form.append("action", "confirm");

      const res = await fetch(`/api/kelas/${importTarget}/import`, {
        method: "POST",
        body: form,
      });
      const data = await res.json();
      if (!res.ok) {
        setImportError(data.error);
        return;
      }
      setImportResult(data);
      setImportPreview(null);
      await fetchClasses();
      if (activeKelas === importTarget) {
        const memRes = await fetch(`/api/kelas/${importTarget}/members`);
        if (memRes.ok) setMembers(await memRes.json());
      }
    } catch {
      setImportError("Gagal import siswa");
    } finally {
      setImporting(false);
    }
  }

  function cancelImport() {
    setImportTarget(null);
    setImportPreview(null);
    setImportResult(null);
    setImportError(null);
    setImportFile(null);
  }

  /* ── Bulk create ── */

  function startBulkCreate(kelasId: string) {
    setBulkTarget(kelasId);
    setBulkNames("");
    setBulkParsed(null);
    setBulkError(null);
  }

  function handleParseBulk() {
    const parsed = parseEntries(bulkNames);
    if (parsed.entries.length === 0) {
      setBulkError("Tidak ada nama yang terbaca. Tempel satu nama per baris.");
      return;
    }
    const nisSeen = new Map<string, number>();
    const dupes: { nis: string; lines: number[] }[] = [];
    parsed.entries.forEach((e, i) => {
      if (!e.nis) return;
      const prev = nisSeen.get(e.nis);
      if (prev !== undefined) {
        const existing = dupes.find((d) => d.nis === e.nis);
        if (existing) existing.lines.push(i + 1);
        else dupes.push({ nis: e.nis, lines: [prev, i + 1] });
      } else {
        nisSeen.set(e.nis, i + 1);
      }
    });
    if (dupes.length > 0) {
      const detail = dupes.map((d) => `NIS "${d.nis}" di baris ${d.lines.join(", ")}`).join("; ");
      setBulkError(`NIS duplikat: ${detail}`);
      return;
    }
    setBulkError(null);
    setBulkParsed(parsed);
  }

  async function handleConfirmBulk() {
    if (!bulkTarget || !bulkParsed) return;
    setBulkCreating(true);
    setBulkError(null);

    try {
      const res = await fetch(`/api/kelas/${bulkTarget}/bulk-create`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entries: bulkParsed.entries }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBulkError(data.error);
        return;
      }
      const kelas = classes.find((k) => k.id === bulkTarget);
      setCredentials(data.students);
      setCredentialKelas(
        kelas ? { id: kelas.id, name: kelas.name } : { id: bulkTarget, name: "Kelas" }
      );
      setBulkTarget(null);
      setBulkParsed(null);
      setBulkNames("");
      await fetchClasses();
      if (activeKelas === bulkTarget) {
        const memRes = await fetch(`/api/kelas/${bulkTarget}/members`);
        if (memRes.ok) setMembers(await memRes.json());
      }
    } catch {
      setBulkError("Gagal membuat akun siswa");
    } finally {
      setBulkCreating(false);
    }
  }

  function cancelBulk() {
    setBulkTarget(null);
    setBulkNames("");
    setBulkParsed(null);
    setBulkError(null);
  }

  /* ── Password reset ── */

  async function handleResetPassword(kelasId: string, userId: string) {
    setResetting(userId);
    try {
      const res = await fetch(
        `/api/kelas/${kelasId}/members/${userId}/reset-password`,
        { method: "POST" }
      );
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || "Gagal mereset password");
        return;
      }
      setResetResult(data);
    } catch {
      alert("Gagal mereset password");
    } finally {
      setResetting(null);
    }
  }

  async function handleBulkResetPasswords(kelasId: string) {
    setBulkResetting(kelasId);
    try {
      const res = await fetch(`/api/kelas/${kelasId}/reset-passwords`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || "Gagal mereset password");
        return;
      }
      const kelas = classes.find((k) => k.id === kelasId);
      setCredentials(data.students);
      setCredentialKelas(
        kelas ? { id: kelas.id, name: kelas.name } : { id: kelasId, name: "Kelas" }
      );
    } catch {
      alert("Gagal mereset password");
    } finally {
      setBulkResetting(null);
    }
  }

  async function handleSaveNis(kelasId: string, userId: string, nis: string) {
    setSavingNis(userId);
    try {
      const res = await fetch(`/api/kelas/${kelasId}/members/${userId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nis: nis || null }),
      });
      if (!res.ok) {
        const data = await res.json();
        alert(data.error || "Gagal menyimpan NIS");
        return;
      }
      setMembers((prev) =>
        prev.map((m) =>
          m.user.id === userId ? { ...m, user: { ...m.user, nis: nis || null } } : m
        )
      );
      setEditingNis(null);
    } catch {
      alert("Gagal menyimpan NIS");
    } finally {
      setSavingNis(null);
    }
  }

  /* ── Delete class ── */

  async function startDeleteClass(kelasId: string) {
    setDeleteTarget(kelasId);
    setDeleteSummary(null);
    setDeleteConfirmText("");
    setDeleteError(null);
    setLoadingDeleteSummary(true);
    try {
      const res = await fetch(`/api/kelas/${kelasId}/delete-summary`);
      if (!res.ok) {
        const data = await res.json();
        setDeleteError(data.error || "Gagal memuat ringkasan");
        return;
      }
      setDeleteSummary(await res.json());
    } catch {
      setDeleteError("Gagal memuat ringkasan");
    } finally {
      setLoadingDeleteSummary(false);
    }
  }

  async function handleConfirmDeleteClass() {
    if (!deleteTarget || !deleteSummary) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      const res = await fetch(`/api/kelas/${deleteTarget}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm: deleteConfirmText }),
      });
      const data = await res.json();
      if (!res.ok) {
        setDeleteError(data.error);
        return;
      }
      setDeleteTarget(null);
      setDeleteSummary(null);
      if (activeKelas === deleteTarget) {
        setActiveKelas(null);
        setMembers([]);
      }
      await fetchClasses();
    } catch {
      setDeleteError("Gagal menghapus kelas");
    } finally {
      setDeleting(false);
    }
  }

  function cancelDeleteClass() {
    setDeleteTarget(null);
    setDeleteSummary(null);
    setDeleteConfirmText("");
    setDeleteError(null);
  }

  /* ── Remove student ── */

  async function startRemoveStudent(kelasId: string, userId: string) {
    setRemoveTarget({ kelasId, userId });
    setRemoveSummary(null);
    setRemoveError(null);
    setLoadingRemoveSummary(true);
    try {
      const res = await fetch(`/api/kelas/${kelasId}/members/${userId}/delete-summary`);
      if (!res.ok) {
        const data = await res.json();
        setRemoveError(data.error || "Gagal memuat ringkasan");
        return;
      }
      setRemoveSummary(await res.json());
    } catch {
      setRemoveError("Gagal memuat ringkasan");
    } finally {
      setLoadingRemoveSummary(false);
    }
  }

  async function handleConfirmRemoveStudent() {
    if (!removeTarget) return;
    setRemoving(true);
    setRemoveError(null);
    try {
      const res = await fetch(
        `/api/kelas/${removeTarget.kelasId}/members/${removeTarget.userId}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      if (!res.ok) {
        setRemoveError(data.error);
        return;
      }
      setRemoveTarget(null);
      setRemoveSummary(null);
      setMembers((prev) => prev.filter((m) => m.user.id !== removeTarget.userId));
      await fetchClasses();
    } catch {
      setRemoveError("Gagal menghapus siswa");
    } finally {
      setRemoving(false);
    }
  }

  function cancelRemoveStudent() {
    setRemoveTarget(null);
    setRemoveSummary(null);
    setRemoveError(null);
  }

  function closeCredentials() {
    setCredentials(null);
    setCredentialKelas(null);
  }

  return (
    <div className="animate-fade-in">
      <div className="flex items-start justify-between mb-6">
        <div>
          <h1 className="text-[20px] font-semibold mb-1">Kelola kelas</h1>
          <p className="text-[13.5px] text-text-dim max-w-[520px]">
            Buat kelas baru dan kelola daftar siswa. Siswa bisa ditambahkan
            lewat import file Excel/PDF, pembuatan massal, atau bergabung
            mandiri memakai kode kelas.
          </p>
        </div>
        {!creating && (
          <Button onClick={() => setCreating(true)}>+ Buat kelas</Button>
        )}
      </div>

      {/* Create form */}
      {creating && (
        <Card className="p-5 mb-5 max-w-[480px]">
          <label className="block text-[13px] font-semibold mb-1.5">
            Nama kelas
          </label>
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Contoh: X RPL 1, XI TKJ 2, XII PPLG 1"
            className="w-full border border-line bg-white px-3 py-2.5 text-[13.5px] font-sans mb-3 text-text-primary"
            onKeyDown={(e) => e.key === "Enter" && handleCreate()}
            autoFocus
          />
          <div className="flex gap-2">
            <Button
              onClick={handleCreate}
              disabled={saving || !newName.trim()}
            >
              {saving ? "Menyimpan..." : "Simpan kelas"}
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                setCreating(false);
                setNewName("");
              }}
            >
              Batal
            </Button>
          </div>
        </Card>
      )}

      {/* Hidden file input */}
      <input
        ref={fileRef}
        type="file"
        accept=".xlsx,.xls,.pdf,.docx,.doc"
        className="hidden"
        onChange={handleFileSelect}
      />

      {/* Import preview modal (existing) */}
      {(importPreview || importError || importResult) && importTarget && (
        <div className="fixed inset-0 bg-black/30 z-50 flex items-center justify-center p-4">
          <Card className="p-6 max-w-[520px] w-full max-h-[80vh] overflow-y-auto">
            <h2 className="text-[16px] font-semibold mb-1">
              {importResult
                ? "Import selesai"
                : importError
                  ? "Gagal import"
                  : "Preview daftar siswa"}
            </h2>

            {importError && (
              <div className="bg-rust-soft border-l-[3px] border-rust px-4 py-3 mt-3 text-[13px]">
                {importError}
              </div>
            )}

            {importResult && (
              <div className="mt-3 text-[13.5px]">
                <div className="bg-pcb-soft border-l-[3px] border-pcb px-4 py-3 mb-3">
                  <strong>{importResult.imported}</strong> siswa berhasil
                  ditambahkan
                  {importResult.skipped > 0 && (
                    <>
                      , <strong>{importResult.skipped}</strong> sudah terdaftar
                    </>
                  )}
                </div>
              </div>
            )}

            {importPreview && (
              <>
                <p className="text-[13px] text-text-dim mt-2 mb-3">
                  {importPreview.length} siswa ditemukan dalam file. Periksa dan
                  konfirmasi untuk melanjutkan import.
                </p>
                <div className="border border-line max-h-[300px] overflow-y-auto mb-4">
                  <table className="w-full text-[13px]">
                    <thead>
                      <tr className="bg-paper-dim">
                        <th className="text-left px-3 py-2 text-[11px] uppercase tracking-wider text-text-dim font-semibold">
                          No
                        </th>
                        <th className="text-left px-3 py-2 text-[11px] uppercase tracking-wider text-text-dim font-semibold">
                          NIS
                        </th>
                        <th className="text-left px-3 py-2 text-[11px] uppercase tracking-wider text-text-dim font-semibold">
                          Nama
                        </th>
                        <th className="text-left px-3 py-2 text-[11px] uppercase tracking-wider text-text-dim font-semibold">
                          Email
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {importPreview.map((s, i) => (
                        <tr key={i} className="border-t border-line">
                          <td className="px-3 py-2 text-text-dim">{i + 1}</td>
                          <td className="px-3 py-2 text-text-dim text-[12px] font-mono">
                            {s.nis || "—"}
                          </td>
                          <td className="px-3 py-2">{s.name}</td>
                          <td className="px-3 py-2 text-text-dim text-[12px] font-mono">
                            {s.email || "auto-generate"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}

            <div className="flex gap-2 mt-4">
              {importPreview && !importResult && (
                <Button
                  onClick={() => handleConfirmImport()}
                  disabled={importing}
                >
                  {importing
                    ? "Mengimport..."
                    : `Import ${importPreview.length} siswa`}
                </Button>
              )}
              <Button variant="ghost" onClick={cancelImport}>
                {importResult ? "Tutup" : "Batal"}
              </Button>
            </div>
          </Card>
        </div>
      )}

      {/* Bulk create modal */}
      {bulkTarget && (
        <div className="fixed inset-0 bg-black/30 z-50 flex items-center justify-center p-4">
          <Card className="p-6 max-w-[520px] w-full max-h-[80vh] overflow-y-auto">
            <h2 className="text-[16px] font-semibold mb-1">
              Tambah siswa massal
            </h2>
            <p className="text-[13px] text-text-dim mb-4">
              {classes.find((k) => k.id === bulkTarget)?.name} &mdash; Tempel
              daftar siswa. Format: NIS (tab/koma/titik koma) Nama, satu per
              baris. NIS boleh kosong.
            </p>

            {bulkError && (
              <div className="bg-rust-soft border-l-[3px] border-rust px-4 py-3 mb-3 text-[13px]">
                {bulkError}
              </div>
            )}

            {!bulkParsed ? (
              <>
                <textarea
                  value={bulkNames}
                  onChange={(e) => setBulkNames(e.target.value)}
                  placeholder={"12345\tAhmad Fauzan\n12346\tBunga Amelia\nCitra Dewi\n..."}
                  className="w-full border border-line bg-white px-3 py-2.5 text-[13.5px] font-sans text-text-primary min-h-[180px] resize-y mb-3"
                  autoFocus
                />
                <div className="flex gap-2">
                  <Button
                    onClick={handleParseBulk}
                    disabled={!bulkNames.trim()}
                  >
                    Proses nama
                  </Button>
                  <Button variant="ghost" onClick={cancelBulk}>
                    Batal
                  </Button>
                </div>
              </>
            ) : (
              <>
                <div className="bg-paper-dim border border-line px-4 py-3 mb-3 text-[13px]">
                  <strong>{bulkParsed.entries.length}</strong> siswa terbaca
                  {bulkParsed.withoutNis > 0 && (
                    <span className="text-text-dim">
                      {" "}({bulkParsed.withoutNis} tanpa NIS)
                    </span>
                  )}
                  {bulkParsed.blankLines > 0 && (
                    <span className="text-text-dim">
                      , {bulkParsed.blankLines} baris kosong diabaikan
                    </span>
                  )}
                </div>
                <div className="border border-line max-h-[250px] overflow-y-auto mb-4">
                  <table className="w-full text-[13px]">
                    <thead>
                      <tr className="bg-paper-dim">
                        <th className="text-left px-3 py-2 text-[11px] uppercase tracking-wider text-text-dim font-semibold w-10">
                          No
                        </th>
                        <th className="text-left px-3 py-2 text-[11px] uppercase tracking-wider text-text-dim font-semibold">
                          NIS
                        </th>
                        <th className="text-left px-3 py-2 text-[11px] uppercase tracking-wider text-text-dim font-semibold">
                          Nama
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {bulkParsed.entries.map((entry, i) => (
                        <tr key={i} className="border-t border-line">
                          <td className="px-3 py-1.5 text-text-dim">
                            {i + 1}
                          </td>
                          <td className="px-3 py-1.5 font-mono text-[12px] text-text-dim">
                            {entry.nis ?? "—"}
                          </td>
                          <td className="px-3 py-1.5">{entry.name}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="flex gap-2">
                  <Button
                    onClick={handleConfirmBulk}
                    disabled={bulkCreating}
                  >
                    {bulkCreating
                      ? "Membuat akun..."
                      : `Buat ${bulkParsed.entries.length} akun`}
                  </Button>
                  <Button
                    variant="ghost"
                    disabled={bulkCreating}
                    onClick={() => {
                      setBulkParsed(null);
                      setBulkError(null);
                    }}
                  >
                    Kembali
                  </Button>
                  <Button variant="ghost" disabled={bulkCreating} onClick={cancelBulk}>
                    Batal
                  </Button>
                </div>
              </>
            )}
          </Card>
        </div>
      )}

      {/* Credential display modal (shared by bulk create & bulk reset) */}
      {credentials && credentialKelas && (
        <div className="fixed inset-0 bg-black/30 z-50 flex items-center justify-center p-4">
          <Card className="p-6 max-w-[640px] w-full max-h-[85vh] overflow-y-auto">
            <h2 className="text-[16px] font-semibold mb-1">
              Kredensial siswa &mdash; {credentialKelas.name}
            </h2>
            <div className="bg-amber/10 border-l-[3px] border-amber px-4 py-3 mt-2 mb-4 text-[12.5px]">
              <strong>Password hanya ditampilkan sekali.</strong> Cetak atau
              unduh CSV sebelum menutup halaman ini. Setelah ditutup, password
              tidak bisa dilihat lagi &mdash; hanya bisa direset.
            </div>

            <div className="border border-line max-h-[400px] overflow-y-auto mb-4">
              <table className="w-full text-[13px]">
                <thead>
                  <tr className="bg-paper-dim sticky top-0">
                    <th className="text-left px-3 py-2 text-[11px] uppercase tracking-wider text-text-dim font-semibold w-10">
                      No
                    </th>
                    <th className="text-left px-3 py-2 text-[11px] uppercase tracking-wider text-text-dim font-semibold">
                      NIS
                    </th>
                    <th className="text-left px-3 py-2 text-[11px] uppercase tracking-wider text-text-dim font-semibold">
                      Nama
                    </th>
                    <th className="text-left px-3 py-2 text-[11px] uppercase tracking-wider text-text-dim font-semibold">
                      Username
                    </th>
                    <th className="text-left px-3 py-2 text-[11px] uppercase tracking-wider text-text-dim font-semibold">
                      Password
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {credentials.map((s, i) => (
                    <tr key={i} className="border-t border-line">
                      <td className="px-3 py-1.5 text-text-dim">{i + 1}</td>
                      <td className="px-3 py-1.5 font-mono text-[12px] text-text-dim">
                        {s.nis ?? "—"}
                      </td>
                      <td className="px-3 py-1.5">{s.name}</td>
                      <td className="px-3 py-1.5 font-mono text-[12px]">
                        {s.username}
                      </td>
                      <td className="px-3 py-1.5 font-mono text-[12px] tracking-wider">
                        {s.password}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex gap-2">
              <Button
                onClick={() =>
                  openPrintCredentials(credentials, credentialKelas.name)
                }
              >
                Cetak
              </Button>
              <Button
                variant="sm"
                onClick={() =>
                  downloadCSV(credentials, credentialKelas.name)
                }
              >
                Unduh CSV
              </Button>
              <div className="flex-1" />
              <Button variant="ghost" onClick={closeCredentials}>
                Tutup
              </Button>
            </div>
          </Card>
        </div>
      )}

      {/* Single reset result modal */}
      {resetResult && (
        <div className="fixed inset-0 bg-black/30 z-50 flex items-center justify-center p-4">
          <Card className="p-6 max-w-[400px] w-full">
            <h2 className="text-[16px] font-semibold mb-1">
              Password baru
            </h2>
            <div className="bg-amber/10 border-l-[3px] border-amber px-4 py-3 mt-2 mb-4 text-[12.5px]">
              Password hanya ditampilkan sekali.
            </div>
            <div className="border border-line p-4 text-[13px] space-y-2">
              <div>
                <span className="text-text-dim">Nama:</span>{" "}
                {resetResult.name}
              </div>
              {resetResult.nis && (
                <div>
                  <span className="text-text-dim">NIS:</span>{" "}
                  <span className="font-mono">{resetResult.nis}</span>
                </div>
              )}
              <div>
                <span className="text-text-dim">Username:</span>{" "}
                <span className="font-mono">
                  {resetResult.username ?? resetResult.name}
                </span>
              </div>
              <div>
                <span className="text-text-dim">Password baru:</span>{" "}
                <span className="font-mono tracking-wider text-[15px] font-semibold">
                  {resetResult.password}
                </span>
              </div>
            </div>
            <div className="flex gap-2 mt-4">
              <Button variant="ghost" onClick={() => setResetResult(null)}>
                Tutup
              </Button>
            </div>
          </Card>
        </div>
      )}

      {/* Delete class modal */}
      {deleteTarget && (
        <div className="fixed inset-0 bg-black/30 z-50 flex items-center justify-center p-4">
          <Card className="p-6 max-w-[520px] w-full max-h-[80vh] overflow-y-auto">
            <h2 className="text-[16px] font-semibold mb-1 text-rust">
              Hapus kelas
            </h2>

            {loadingDeleteSummary && (
              <div className="text-[13px] text-text-dim py-4">Memuat ringkasan...</div>
            )}

            {deleteError && (
              <div className="bg-rust-soft border-l-[3px] border-rust px-4 py-3 mt-3 text-[13px]">
                {deleteError}
              </div>
            )}

            {deleteSummary && (
              <>
                <p className="text-[13px] text-text-dim mt-2 mb-3">
                  Kelas <strong>{deleteSummary.kelasName}</strong> dan semua data
                  terkait akan dihapus permanen.
                </p>

                <div className="border border-line bg-paper-dim px-4 py-3 mb-3 text-[13px] space-y-1">
                  <div><strong>{deleteSummary.memberCount}</strong> siswa terdaftar</div>
                  <div><strong>{deleteSummary.assignmentCount}</strong> soal ditugaskan</div>
                  <div><strong>{deleteSummary.submissionCount}</strong> submission</div>
                  <div><strong>{deleteSummary.eventCount}</strong> event penelitian</div>
                  {deleteSummary.orphanCount > 0 && (
                    <div className="pt-1 border-t border-line mt-1">
                      <strong>{deleteSummary.orphanCount}</strong> akun siswa akan dihapus permanen
                      <span className="text-text-dim"> (tidak terdaftar di kelas lain)</span>
                    </div>
                  )}
                </div>

                {(deleteSummary.submissionCount > 0 || deleteSummary.eventCount > 0) && (
                  <div className="bg-amber/10 border-l-[3px] border-amber px-4 py-3 mb-3 text-[12.5px]">
                    <strong>Peringatan data penelitian.</strong> Kelas ini memiliki{" "}
                    {deleteSummary.submissionCount > 0 && (
                      <>{deleteSummary.submissionCount} submission</>
                    )}
                    {deleteSummary.submissionCount > 0 && deleteSummary.eventCount > 0 && " dan "}
                    {deleteSummary.eventCount > 0 && (
                      <>{deleteSummary.eventCount} event penelitian</>
                    )}
                    . Data ini tidak bisa dipulihkan setelah dihapus.
                  </div>
                )}

                <label className="block text-[13px] font-semibold mb-1.5">
                  Ketik <span className="font-mono text-rust">{deleteSummary.kelasName}</span> untuk
                  konfirmasi
                </label>
                <input
                  type="text"
                  value={deleteConfirmText}
                  onChange={(e) => setDeleteConfirmText(e.target.value)}
                  placeholder={deleteSummary.kelasName}
                  className="w-full border border-line bg-white px-3 py-2.5 text-[13.5px] font-sans mb-3 text-text-primary"
                  autoFocus
                />
              </>
            )}

            <div className="flex gap-2 mt-2">
              {deleteSummary && (
                <Button
                  onClick={handleConfirmDeleteClass}
                  disabled={deleting || deleteConfirmText !== deleteSummary.kelasName}
                  className="!bg-rust !text-white hover:!bg-rust/90 disabled:!opacity-50"
                >
                  {deleting ? "Menghapus..." : "Hapus kelas permanen"}
                </Button>
              )}
              <Button variant="ghost" onClick={cancelDeleteClass} disabled={deleting}>
                Batal
              </Button>
            </div>
          </Card>
        </div>
      )}

      {/* Remove student modal */}
      {removeTarget && (
        <div className="fixed inset-0 bg-black/30 z-50 flex items-center justify-center p-4">
          <Card className="p-6 max-w-[480px] w-full">
            <h2 className="text-[16px] font-semibold mb-1 text-rust">
              Hapus siswa dari kelas
            </h2>

            {loadingRemoveSummary && (
              <div className="text-[13px] text-text-dim py-4">Memuat ringkasan...</div>
            )}

            {removeError && (
              <div className="bg-rust-soft border-l-[3px] border-rust px-4 py-3 mt-3 text-[13px]">
                {removeError}
              </div>
            )}

            {removeSummary && (
              <>
                <p className="text-[13px] text-text-dim mt-2 mb-3">
                  <strong>{removeSummary.studentName}</strong>
                  {removeSummary.studentNis && (
                    <span className="text-text-dim"> (NIS: {removeSummary.studentNis})</span>
                  )}
                  {" "}akan dihapus dari kelas ini.
                </p>

                <div className="border border-line bg-paper-dim px-4 py-3 mb-3 text-[13px] space-y-1">
                  <div><strong>{removeSummary.eventCount}</strong> event penelitian di kelas ini</div>
                  <div><strong>{removeSummary.submissionCount}</strong> submission total siswa ini</div>
                  {removeSummary.isOrphan ? (
                    <div className="pt-1 border-t border-line mt-1 text-rust font-semibold">
                      Akun siswa akan dihapus permanen (tidak terdaftar di kelas lain)
                    </div>
                  ) : (
                    <div className="pt-1 border-t border-line mt-1 text-text-dim">
                      Siswa masih terdaftar di {removeSummary.otherClassCount} kelas lain
                      &mdash; akun tidak dihapus
                    </div>
                  )}
                </div>

                {(removeSummary.submissionCount > 0 || removeSummary.eventCount > 0) && removeSummary.isOrphan && (
                  <div className="bg-amber/10 border-l-[3px] border-amber px-4 py-3 mb-3 text-[12.5px]">
                    <strong>Peringatan data penelitian.</strong> Semua submission dan event
                    siswa ini akan ikut terhapus karena akun dihapus permanen.
                  </div>
                )}

                {removeSummary.eventCount > 0 && !removeSummary.isOrphan && (
                  <div className="bg-amber/10 border-l-[3px] border-amber px-4 py-3 mb-3 text-[12.5px]">
                    <strong>Peringatan data penelitian.</strong>{" "}
                    {removeSummary.eventCount} event penelitian di kelas ini akan dihapus.
                  </div>
                )}
              </>
            )}

            <div className="flex gap-2 mt-2">
              {removeSummary && (
                <Button
                  onClick={handleConfirmRemoveStudent}
                  disabled={removing}
                  className="!bg-rust !text-white hover:!bg-rust/90 disabled:!opacity-50"
                >
                  {removing ? "Menghapus..." : "Hapus siswa"}
                </Button>
              )}
              <Button variant="ghost" onClick={cancelRemoveStudent} disabled={removing}>
                Batal
              </Button>
            </div>
          </Card>
        </div>
      )}

      {/* Class list */}
      {loaded && classes.length === 0 && !creating && (
        <Card className="p-8 text-center text-text-dim text-[13.5px]">
          Belum ada kelas. Buat kelas pertama untuk memulai.
        </Card>
      )}

      <div className="flex flex-col gap-3">
        {classes.map((k) => (
          <Card key={k.id} className="p-0">
            <div className="flex items-center gap-4 px-5 py-4">
              <div className="flex-1 min-w-0">
                <div className="font-semibold text-[15px]">{k.name}</div>
                <div className="text-[12.5px] text-text-dim mt-0.5 flex items-center gap-3 flex-wrap">
                  <span>{k._count.members} siswa</span>
                  <span className="text-line">|</span>
                  <span>{k._count.assignments} soal</span>
                  <span className="text-line">|</span>
                  <span className="font-mono">Kode: {k.joinCode}</span>
                </div>
              </div>
              <div className="flex gap-2 flex-shrink-0 flex-wrap">
                <Button
                  variant="sm"
                  onClick={() => startBulkCreate(k.id)}
                >
                  Tambah siswa
                </Button>
                <Button variant="sm" onClick={() => startImport(k.id)}>
                  {uploadingPreview && importTarget === k.id
                    ? "Membaca..."
                    : "Import file"}
                </Button>
                <Button
                  variant="sm"
                  onClick={() => handleToggleMembers(k.id)}
                >
                  {activeKelas === k.id ? "Tutup" : "Lihat siswa"}
                </Button>
                <Button
                  variant="sm"
                  onClick={() => startDeleteClass(k.id)}
                  className="!text-rust !border-rust/30 hover:!bg-rust/5"
                >
                  Hapus kelas
                </Button>
              </div>
            </div>

            {/* Members panel */}
            {activeKelas === k.id && (
              <div className="border-t border-line px-5 py-4 bg-paper-dim">
                {loadingMembers ? (
                  <div className="text-[13px] text-text-dim">Memuat...</div>
                ) : members.length === 0 ? (
                  <div className="text-[13px] text-text-dim">
                    Belum ada siswa di kelas ini. Tambah siswa atau bagikan
                    kode kelas{" "}
                    <span className="font-mono font-semibold text-text-primary">
                      {k.joinCode}
                    </span>{" "}
                    ke siswa.
                  </div>
                ) : (
                  <>
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-[12px] text-text-dim">
                        {members.length} siswa terdaftar
                      </span>
                      <Button
                        variant="sm"
                        onClick={() => handleBulkResetPasswords(k.id)}
                        disabled={bulkResetting === k.id}
                      >
                        {bulkResetting === k.id
                          ? "Mereset..."
                          : "Reset semua password"}
                      </Button>
                    </div>
                    <div className="border border-line bg-white overflow-x-auto">
                      <table className="w-full text-[13px]">
                        <thead>
                          <tr className="bg-paper-dim">
                            <th className="text-left px-3 py-2 text-[11px] uppercase tracking-wider text-text-dim font-semibold w-8">
                              No
                            </th>
                            <th className="text-left px-3 py-2 text-[11px] uppercase tracking-wider text-text-dim font-semibold">
                              NIS
                            </th>
                            <th className="text-left px-3 py-2 text-[11px] uppercase tracking-wider text-text-dim font-semibold">
                              Nama
                            </th>
                            <th className="text-left px-3 py-2 text-[11px] uppercase tracking-wider text-text-dim font-semibold">
                              Username
                            </th>
                            <th className="text-left px-3 py-2 text-[11px] uppercase tracking-wider text-text-dim font-semibold w-20">
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {members.map((m, i) => (
                            <tr key={m.id} className="border-t border-line">
                              <td className="px-3 py-1.5 text-text-dim">
                                {i + 1}
                              </td>
                              <td className="px-3 py-1.5 font-mono text-[12px]">
                                {editingNis?.userId === m.user.id ? (
                                  <input
                                    type="text"
                                    value={editingNis.value}
                                    onChange={(e) =>
                                      setEditingNis({ userId: m.user.id, value: e.target.value })
                                    }
                                    onKeyDown={(e) => {
                                      if (e.key === "Enter") handleSaveNis(k.id, m.user.id, editingNis.value);
                                      if (e.key === "Escape") setEditingNis(null);
                                    }}
                                    onBlur={() => handleSaveNis(k.id, m.user.id, editingNis.value)}
                                    className="border border-line px-1.5 py-0.5 text-[12px] font-mono w-24 bg-white"
                                    disabled={savingNis === m.user.id}
                                    autoFocus
                                  />
                                ) : (
                                  <button
                                    className="text-text-dim hover:text-text-primary hover:underline cursor-pointer"
                                    onClick={() =>
                                      setEditingNis({ userId: m.user.id, value: m.user.nis ?? "" })
                                    }
                                    title="Klik untuk edit NIS"
                                  >
                                    {m.user.nis || "—"}
                                  </button>
                                )}
                              </td>
                              <td className="px-3 py-1.5">{m.user.name}</td>
                              <td className="px-3 py-1.5 font-mono text-[12px] text-text-dim">
                                {m.user.username || m.user.email}
                              </td>
                              <td className="px-3 py-1.5 text-right whitespace-nowrap">
                                <button
                                  className="text-[11.5px] text-pcb hover:underline disabled:opacity-50"
                                  onClick={() =>
                                    handleResetPassword(k.id, m.user.id)
                                  }
                                  disabled={resetting === m.user.id}
                                >
                                  {resetting === m.user.id
                                    ? "..."
                                    : "Reset pw"}
                                </button>
                                <span className="text-line mx-1.5">|</span>
                                <button
                                  className="text-[11.5px] text-rust hover:underline"
                                  onClick={() =>
                                    startRemoveStudent(k.id, m.user.id)
                                  }
                                >
                                  Hapus
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </div>
            )}
          </Card>
        ))}
      </div>

      {/* Help text */}
      {loaded && classes.length > 0 && (
        <div className="mt-6 text-[12.5px] text-text-dim leading-relaxed max-w-[560px]">
          <strong>Tambah siswa:</strong> Tempel NIS (tab/koma) Nama, satu per
          baris. NIS opsional. Sistem otomatis membuat username (dari nama
          kelas + nomor urut) dan password acak per siswa.{" "}
          <strong>Import file:</strong> File Excel (.xlsx) harus punya kolom{" "}
          <span className="font-mono">Nama</span> (wajib) dan{" "}
          <span className="font-mono">Email</span> (opsional). File Word
          (.docx) dan PDF dibaca dari daftar bernomor.
        </div>
      )}
    </div>
  );
}
