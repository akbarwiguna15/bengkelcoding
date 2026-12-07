"use client";

import { useState, useEffect, useCallback } from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface SoalItem {
  id: string;
  title: string;
  description: string;
  learningModel: string;
  topic: string;
  difficulty: number;
  status: string;
  starterCode: string | null;
  _count: { testCases: number; milestones: number; submissions: number };
}

const modelBadge: Record<string, { variant: "pcb" | "copper" | "reflect" | "ocean"; label: string }> = {
  PROBLEM_SOLVING: { variant: "pcb", label: "Problem Solving" },
  PBL: { variant: "copper", label: "Project Based Learning" },
  TRANSFORMATIF: { variant: "reflect", label: "Transformatif" },
  DEEP_LEARNING: { variant: "ocean", label: "Deep Learning" },
};

const diffLabel = (d: number) =>
  d <= 1 ? "Mudah" : d === 2 ? "Menengah" : "Sulit";

export default function VerifikasiSoalPage() {
  const [soalList, setSoalList] = useState<SoalItem[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [updating, setUpdating] = useState<string | null>(null);
  const [updateError, setUpdateError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    try {
      const res = await fetch("/api/soal?status=DRAFT");
      if (res.ok) {
        setSoalList(await res.json());
      }
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  async function updateStatus(id: string, newStatus: string) {
    setUpdating(id);
    setUpdateError(null);
    try {
      const res = await fetch(`/api/soal/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
        throw new Error(err.error || `HTTP ${res.status}`);
      }
      await fetchData();
    } catch (e) {
      setUpdateError(e instanceof Error ? e.message : "Gagal memperbarui status soal");
    } finally {
      setUpdating(null);
    }
  }

  if (!loaded) {
    return (
      <div className="animate-fade-in">
        <h1 className="text-[20px] font-semibold mb-1">Verifikasi soal</h1>
        <p className="text-[13.5px] text-text-dim mb-6 max-w-[520px]">Memuat...</p>
      </div>
    );
  }

  return (
    <div className="animate-fade-in">
      <h1 className="text-[20px] font-semibold mb-1">Verifikasi soal</h1>
      <p className="text-[13.5px] text-text-dim mb-6 max-w-[520px]">
        Soal yang baru dibuat menunggu verifikasi di sini. Setelah disetujui,
        soal tayang ke siswa dan tidak lagi muncul di daftar ini.
      </p>

      {updateError && (
        <div className="bg-rust-soft border border-rust px-4 py-3 mb-4 text-[13px] text-rust">
          <strong>Gagal:</strong> {updateError}
        </div>
      )}

      {soalList.length === 0 ? (
        <Card className="p-8 text-center text-text-dim text-[13.5px]">
          Tidak ada soal yang menunggu verifikasi.
        </Card>
      ) : (
        <div className="flex flex-col gap-3.5">
          {soalList.map((soal) => {
            const badge = modelBadge[soal.learningModel] ?? {
              variant: "pcb" as const,
              label: soal.learningModel,
            };
            const isUpdating = updating === soal.id;

            return (
              <Card key={soal.id} className="p-[18px_20px]">
                <div className="flex items-center gap-3 text-[11.5px] text-text-dim flex-wrap mb-2.5">
                  <Badge variant={badge.variant}>{badge.label}</Badge>
                  <span>{soal.topic}</span>
                  <span>Sulit: {diffLabel(soal.difficulty)}</span>
                  <span className="text-line">|</span>
                  <span>
                    {soal._count.testCases} test · {soal._count.submissions} submission
                  </span>
                </div>

                <div className="text-[15px] font-semibold mb-1">{soal.title}</div>
                <div className="text-[14px] leading-relaxed mb-3 text-text-dim">
                  {soal.description}
                </div>

                {soal.starterCode && (
                  <pre className="bg-ink text-[#d7e6dd] font-mono text-[12.5px] p-3 mb-3.5 overflow-x-auto leading-relaxed whitespace-pre-wrap">
                    {soal.starterCode}
                  </pre>
                )}

                <div className="flex gap-2">
                  <Button
                    variant="approve"
                    onClick={() => updateStatus(soal.id, "APPROVED")}
                    disabled={isUpdating}
                  >
                    {isUpdating ? "Menyimpan..." : "Setujui & tayangkan"}
                  </Button>
                  <Button
                    variant="reject"
                    onClick={() => updateStatus(soal.id, "REVISION_NEEDED")}
                    disabled={isUpdating}
                  >
                    Tolak
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
