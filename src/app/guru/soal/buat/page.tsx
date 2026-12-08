"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

type Step = "kelas" | "materi" | "model" | "metode" | "manual" | "ai-review";
type LearningModel = "PROBLEM_SOLVING" | "PBL" | "TRANSFORMATIF" | "DEEP_LEARNING";

interface KelasItem {
  id: string;
  name: string;
  _count: { members: number; assignments: number };
}

interface AIDraft {
  id: string;
  title: string;
  body: string;
  codeBlock?: string;
  rubrik: string;
  accepted: boolean | null;
}

interface AICorrection {
  hasIssue: boolean;
  message: string;
  suggestion?: string;
}

interface ManualTestCase {
  label: string;
  property: string;
  expected: string;
  isHidden: boolean;
}

const materiByTingkat: Record<string, string[]> = {
  "Kelas X Web": [
    "Logika dan Algoritma Dasar",
    "HTML dan CSS",
    "Pemrograman Javascript",
    "GIT Workflow",
  ],
  "Kelas XI Web": [
    "Rest API",
    "Node JS",
    "Database",
    "Express JS",
  ],
  "Kelas XII Web": [
    "Perancangan Desain Database (ERD)",
    "Analisis dan Desain Sistem",
    "Pembuatan Web App dan Fitur AI",
    "Keamanan dan Kualitas Kode",
    "Deployment ke Hosting",
  ],
};

const models = [
  {
    id: "PROBLEM_SOLVING" as const,
    name: "Problem Solving",
    desc: "Soal berupa kasus/bug yang harus dipecahkan siswa memakai logika pemrograman bertahap.",
    tag: "Studi kasus",
    color: "pcb" as const,
  },
  {
    id: "PBL" as const,
    name: "Project Based Learning",
    desc: "Soal berbentuk potongan proyek nyata yang dikerjakan bertahap hingga jadi satu output utuh.",
    tag: "Multi-tahap",
    color: "copper" as const,
  },
  {
    id: "TRANSFORMATIF" as const,
    name: "Transformatif",
    desc: "Soal reflektif yang mendorong siswa mengaitkan konsep dengan pengalaman nyata di luar kelas.",
    tag: "1 konsep / soal",
    color: "reflect" as const,
  },
  {
    id: "DEEP_LEARNING" as const,
    name: "Deep Learning",
    desc: "Soal berlapis yang menuntun siswa dari memahami konsep, menganalisis, mengevaluasi, hingga mencipta solusi sendiri.",
    tag: "4 lapisan analisis",
    color: "ocean" as const,
  },
];

const modelColorMap: Record<LearningModel, string> = {
  PROBLEM_SOLVING: "pcb",
  PBL: "copper",
  TRANSFORMATIF: "reflect",
  DEEP_LEARNING: "ocean",
};

// SIMULASI: Data contoh untuk fitur AI generate soal.
// Akan diganti saat endpoint /api/soal/generate mendukung model AI sungguhan.
const demoAIDrafts: Record<LearningModel, AIDraft[]> = {
  PROBLEM_SOLVING: [
    {
      id: "ai-1",
      title: "Memperbaiki Navigasi Flexbox",
      body: "Menu navigasi pada situs latihan tampil menumpuk tidak rata. Perbaiki kode Flexbox berikut supaya 4 menu tersusun rata kanan-kiri (space-between), tanpa mengubah struktur HTML.",
      codeBlock: `.navbar {\n  display: flex;\n  justify-content: /* lengkapi */;\n}`,
      rubrik: "Dinilai otomatis lewat test-case pass/fail. Tiap kriteria diberi tag konsep supaya bisa masuk ke Pola Kesalahan Kelas.",
      accepted: null,
    },
    {
      id: "ai-2",
      title: "Debug Perhitungan Loop",
      body: "Fungsi berikut seharusnya menghitung total harga dari array produk, tetapi hasilnya selalu 0. Temukan dan perbaiki bug-nya.",
      codeBlock: `function hitungTotal(produk) {\n  let total = 0;\n  for (let i = 0; i <= produk.length; i++) {\n    total += produk[i].harga;\n  }\n  return total;\n}`,
      rubrik: "Dinilai otomatis: siswa harus menemukan off-by-one error pada kondisi loop (i <= harus i <).",
      accepted: null,
    },
  ],
  PBL: [
    {
      id: "ai-3",
      title: "Galeri Foto Responsif",
      body: "Buat galeri foto responsif menggunakan CSS Grid. Proyek dikerjakan dalam 3 tahap: (1) Struktur HTML dasar, (2) Layout Grid 3 kolom, (3) Media query untuk tampilan mobile.",
      rubrik: "Dinilai bertahap per milestone. Siswa lanjut ke tahap berikutnya setelah tahap sebelumnya disetujui guru.",
      accepted: null,
    },
  ],
  TRANSFORMATIF: [
    {
      id: "ai-4",
      title: "Refleksi: Pengalaman Memakai Aplikasi",
      body: "Ceritakan satu aplikasi atau website yang sering kamu pakai sehari-hari. Bagian mana dari tampilannya yang paling nyaman digunakan? Kaitkan dengan konsep UI/UX yang sudah dipelajari.",
      rubrik: "Tidak ada skor otomatis — dinilai manual oleh guru memakai skala kualitatif: Belum mengaitkan / Cukup mengaitkan / Mengaitkan dengan baik.",
      accepted: null,
    },
  ],
  DEEP_LEARNING: [
    {
      id: "ai-5",
      title: "Analisis Mendalam: Flexbox vs Grid",
      body: "Analisis mendalam tentang tata letak CSS: mulai dari memahami konsep dasar flex container, menganalisis perbedaan justify-content dan align-items, mengevaluasi kapan memakai Flexbox vs Grid, lalu mencipta layout responsif yang menggabungkan keduanya.",
      codeBlock: `/* Lapisan 1: Memahami */\n.container { display: flex; }\n\n/* Lapisan 2: Menganalisis */\n/* Jelaskan perbedaan justify-content vs align-items */\n\n/* Lapisan 3: Mengevaluasi */\n/* Kapan lebih tepat memakai Grid? */\n\n/* Lapisan 4: Mencipta */\n/* Buat layout responsif gabungan */`,
      rubrik: "Dinilai per lapisan analisis (Memahami → Menganalisis → Mengevaluasi → Mencipta). Tiap lapisan punya bobot skor tersendiri.",
      accepted: null,
    },
  ],
};

const stepLabels: Record<Step, string> = {
  kelas: "Pilih kelas",
  materi: "Pilih materi",
  model: "Model pembelajaran",
  metode: "Metode pembuatan",
  manual: "Tulis soal",
  "ai-review": "Review soal AI",
};

export default function BuatSoalPage() {
  const router = useRouter();
  const [step, setStep] = useState<Step>("kelas");
  const [kelasList, setKelasList] = useState<KelasItem[]>([]);
  const [kelasLoaded, setKelasLoaded] = useState(false);
  const [selectedKelas, setSelectedKelas] = useState<string | null>(null);
  const [selectedMateri, setSelectedMateri] = useState<string[]>([]);
  const [selectedModel, setSelectedModel] = useState<LearningModel | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetch("/api/kelas")
      .then((r) => r.json())
      .then((data) => {
        setKelasList(
          Array.isArray(data)
            ? data.map((k: KelasItem) => ({
                id: k.id,
                name: k.name,
                _count: k._count,
              }))
            : []
        );
      })
      .catch(() => {})
      .finally(() => setKelasLoaded(true));
  }, []);

  // Manual form
  const [manualTitle, setManualTitle] = useState("");
  const [manualBody, setManualBody] = useState("");
  const [manualCode, setManualCode] = useState("");
  const [correction, setCorrection] = useState<AICorrection | null>(null);
  const [correcting, setCorrecting] = useState(false);
  const [manualHtml, setManualHtml] = useState("");
  const [manualProps, setManualProps] = useState("");
  const [manualTargetSelectors, setManualTargetSelectors] = useState("");
  const [difficulty, setDifficulty] = useState(1);
  const [estimatedMinutes, setEstimatedMinutes] = useState("");
  const [regime, setRegime] = useState<"verbose" | "silent">("silent");
  const [manualTestCases, setManualTestCases] = useState<ManualTestCase[]>([
    { label: "", property: "", expected: "", isHidden: false },
  ]);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [tcErrors, setTcErrors] = useState<Record<number, string>>({});

  useEffect(() => {
    const joined = selectedMateri.join(" ").toLowerCase();
    const isHtmlCss = joined.includes("html") || joined.includes("css");
    const isJs = joined.includes("javascript") || joined.includes("node") || joined.includes("express");
    if (isHtmlCss && !isJs) setRegime("silent");
    else if (isJs && !isHtmlCss) setRegime("verbose");
  }, [selectedMateri]);

  function addTestCase() {
    setManualTestCases((prev) => [
      ...prev,
      { label: "", property: "", expected: "", isHidden: false },
    ]);
  }

  function removeTestCase(index: number) {
    setManualTestCases((prev) => prev.filter((_, i) => i !== index));
  }

  function updateTestCase(
    index: number,
    field: keyof ManualTestCase,
    value: string | boolean
  ) {
    setManualTestCases((prev) =>
      prev.map((tc, i) => (i === index ? { ...tc, [field]: value } : tc))
    );
    if (field === "property" && typeof value === "string") {
      setTcErrors((prev) => {
        const next = { ...prev };
        if (/[{}.]/.test(value) || /\s/.test(value.trim())) {
          next[index] = "Isi hanya nama properti CSS (contoh: background-color), tanpa selector atau kurung kurawal.";
        } else {
          delete next[index];
        }
        return next;
      });
    }
  }

  // AI drafts
  const [aiDrafts, setAiDrafts] = useState<AIDraft[]>([]);
  const [generating, setGenerating] = useState(false);

  const stepOrder: Step[] = ["kelas", "materi", "model", "metode"];
  const currentIdx = stepOrder.indexOf(step);

  function goBack() {
    if (step === "manual" || step === "ai-review") {
      setStep("metode");
      setCorrection(null);
      return;
    }
    if (currentIdx > 0) setStep(stepOrder[currentIdx - 1]);
  }

  function toggleMateri(topic: string) {
    setSelectedMateri((prev) =>
      prev.includes(topic) ? prev.filter((t) => t !== topic) : [...prev, topic]
    );
  }

  function handleChooseManual() {
    setStep("manual");
  }

  // TODO: Bagian AI generate soal masih simulasi — belum ada endpoint AI.
  function handleChooseAI() {
    setGenerating(true);
    // SIMULASI: menampilkan demoAIDrafts, bukan hasil AI sungguhan
    setTimeout(() => {
      setAiDrafts(
        (demoAIDrafts[selectedModel!] || []).map((d) => ({ ...d, accepted: null }))
      );
      setGenerating(false);
      setStep("ai-review");
    }, 1500);
  }

  // TODO: Validasi AI masih simulasi — belum ada endpoint AI.
  function handleValidateManual() {
    setCorrecting(true);
    // SIMULASI: logika pencocokan string sederhana, bukan model AI
    setTimeout(() => {
      const modelName = models.find((m) => m.id === selectedModel)?.name;
      const bodyLower = manualBody.toLowerCase();
      const isReflective = bodyLower.includes("refleksi") || bodyLower.includes("ceritakan") || bodyLower.includes("pengalaman");
      const isProblemSolving = bodyLower.includes("perbaiki") || bodyLower.includes("debug") || bodyLower.includes("bug");

      let hasIssue = false;
      let message = "";
      let suggestion: string | undefined;

      if (selectedModel === "PROBLEM_SOLVING" && isReflective && !isProblemSolving) {
        hasIssue = true;
        message = `Soal ini terdeteksi lebih cocok sebagai model Transformatif (reflektif), bukan ${modelName}. Model Problem Solving memerlukan kasus/bug nyata yang harus dipecahkan.`;
        suggestion = "Ubah soal menjadi studi kasus: berikan potongan kode dengan bug yang harus ditemukan dan diperbaiki oleh siswa.";
      } else if (selectedModel === "TRANSFORMATIF" && isProblemSolving && !isReflective) {
        hasIssue = true;
        message = `Soal ini terdeteksi lebih cocok sebagai model Problem Solving, bukan ${modelName}. Model Transformatif memerlukan refleksi pengalaman nyata.`;
        suggestion = "Ubah soal agar siswa mengaitkan konsep pemrograman dengan pengalaman sehari-hari mereka.";
      } else {
        message = `Soal sesuai dengan model ${modelName}. Struktur dan rubrik sudah tepat.`;
      }

      setCorrection({ hasIssue, message, suggestion });
      setCorrecting(false);
    }, 1200);
  }

  function acceptDraft(id: string) {
    setAiDrafts((prev) =>
      prev.map((d) => (d.id === id ? { ...d, accepted: true } : d))
    );
  }

  function rejectDraft(id: string) {
    setAiDrafts((prev) =>
      prev.map((d) => (d.id === id ? { ...d, accepted: false } : d))
    );
  }

  // TODO: Penyimpanan soal AI masih simulasi — belum POST ke API.
  function handleFinishAIReview() {
    const accepted = aiDrafts.filter((d) => d.accepted === true);
    if (accepted.length === 0) return;
    setLoading(true);
    // SIMULASI: belum menyimpan ke database, hanya redirect
    setTimeout(() => {
      setLoading(false);
      router.push("/guru/soal");
    }, 800);
  }

  async function handleSubmitManual() {
    if (!manualTitle.trim() || !manualBody.trim() || !selectedModel || !selectedKelas) return;

    const errors: Record<number, string> = {};
    manualTestCases.forEach((tc, i) => {
      if (!tc.property.trim()) return;
      if (/[{}.]/.test(tc.property) || /\s/.test(tc.property.trim())) {
        errors[i] = "Isi hanya nama properti CSS (contoh: background-color), tanpa selector atau kurung kurawal.";
      }
    });
    if (Object.keys(errors).length > 0) {
      setTcErrors(errors);
      setSubmitError("Ada kolom properti yang belum benar. Perbaiki dulu sebelum mengirim.");
      return;
    }

    setLoading(true);
    setSubmitError(null);

    const firstTag = manualHtml.trim().match(/<([a-z][a-z0-9]*)\b[^>]*class\s*=\s*["']([^"']+)["']/i);
    const defaultSelector = firstTag ? `.${firstTag[2].split(/\s+/)[0]}` : "body > *:first-child";

    const validTestCases = manualTestCases
      .filter((tc) => tc.property.trim() && tc.expected.trim())
      .map((tc, i) => ({
        input: `${defaultSelector} { ${tc.property.trim()} }`,
        expected: tc.expected.trim(),
        label: tc.label.trim() || `Test ${i + 1}`,
        isHidden: tc.isHidden,
        order: i,
      }));

    const payload: Record<string, unknown> = {
      title: manualTitle.trim(),
      description: manualBody.trim(),
      learningModel: selectedModel,
      topic: selectedMateri.join(", "),
      difficulty,
      regime,
      language: regime === "silent" ? "css" : "javascript",
      kelasId: selectedKelas,
    };
    if (manualCode.trim()) payload.starterCode = manualCode.trim();
    if (manualHtml.trim()) payload.starterHtml = manualHtml.trim();
    if (manualProps.trim()) {
      payload.relevantProps = manualProps.split(",").map((p) => p.trim()).filter(Boolean);
    }
    if (manualTargetSelectors.trim()) {
      payload.targetSelectors = manualTargetSelectors.split(",").map((s) => s.trim()).filter(Boolean);
    }
    if (estimatedMinutes) payload.estimatedMinutes = Number(estimatedMinutes);
    if (validTestCases.length > 0) payload.testCases = validTestCases;

    try {
      const res = await fetch("/api/soal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: "Gagal menyimpan soal" }));
        throw new Error(err.error || `HTTP ${res.status}`);
      }
      router.push("/guru/soal");
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : "Gagal menyimpan soal");
    } finally {
      setLoading(false);
    }
  }

  const completedSteps = stepOrder.slice(0, currentIdx);
  const isWizardStep = stepOrder.includes(step);

  return (
    <div className="animate-fade-in">
      {/* Stepper */}
      <div className="flex items-center gap-0 mb-6">
        {stepOrder.map((s, i) => {
          const isDone = completedSteps.includes(s);
          const isCurrent = step === s || (step === "manual" && s === "metode") || (step === "ai-review" && s === "metode");
          return (
            <div key={s} className="flex items-center gap-0">
              <div className="text-center">
                <div
                  className={cn(
                    "w-7 h-7 rounded-full border-[1.5px] flex items-center justify-center mx-auto mb-1 font-mono text-[11px] font-semibold",
                    isDone
                      ? "bg-pcb border-pcb text-white"
                      : isCurrent
                      ? "bg-copper border-copper text-white"
                      : "bg-white border-line text-text-dim"
                  )}
                >
                  {isDone ? "✓" : i + 1}
                </div>
                <span className="text-[10px] text-text-dim whitespace-nowrap">
                  {stepLabels[s]}
                </span>
              </div>
              {i < stepOrder.length - 1 && (
                <div
                  className={cn(
                    "w-10 h-0.5 mt-[-12px] mx-1.5",
                    isDone ? "bg-pcb" : "bg-line"
                  )}
                />
              )}
            </div>
          );
        })}
      </div>

      {/* Step 1: Pilih Kelas */}
      {step === "kelas" && (
        <div>
          <h1 className="text-[20px] font-semibold mb-1">Pilih kelas</h1>
          <p className="text-[13.5px] text-text-dim mb-5 max-w-[520px]">
            Soal yang dibuat akan ditugaskan ke kelas yang dipilih.
          </p>

          {!kelasLoaded ? (
            <div className="text-[13px] text-text-dim mb-6">Memuat kelas...</div>
          ) : kelasList.length === 0 ? (
            <div className="border border-dashed border-line bg-white p-6 text-center mb-6 max-w-[560px]">
              <div className="text-[14px] font-semibold mb-1">Belum ada kelas</div>
              <p className="text-[13px] text-text-dim mb-3">
                Buat kelas terlebih dahulu di menu Kelola Kelas sebelum membuat soal.
              </p>
              <Button variant="ghost" onClick={() => router.push("/guru/kelas")}>
                Buka Kelola Kelas →
              </Button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-3 gap-3 mb-6 max-w-[560px]">
                {kelasList.map((k) => (
                  <button
                    key={k.id}
                    onClick={() => setSelectedKelas(k.id)}
                    className={cn(
                      "border bg-white p-3.5 cursor-pointer text-left font-sans transition-colors",
                      selectedKelas === k.id
                        ? "border-pcb bg-pcb-soft border-[1.5px]"
                        : "border-line hover:border-pcb"
                    )}
                  >
                    <div className="font-semibold text-[14px]">{k.name}</div>
                    <div className="text-[12px] text-text-dim mt-0.5">
                      {k._count.members} siswa
                    </div>
                  </button>
                ))}
              </div>
              <Button
                onClick={() => setStep("materi")}
                disabled={!selectedKelas}
              >
                Lanjut ke materi →
              </Button>
            </>
          )}
        </div>
      )}

      {/* Step 2: Pilih Materi */}
      {step === "materi" && (
        <div>
          <h1 className="text-[20px] font-semibold mb-1">Pilih materi</h1>
          <p className="text-[13.5px] text-text-dim mb-5 max-w-[520px]">
            Materi dikelompokkan per tingkat kelas. Pilih satu atau lebih topik
            sebagai cakupan soal.
          </p>
          {Object.entries(materiByTingkat).map(([tingkat, topiks]) => (
            <div key={tingkat} className="mb-5">
              <div className="text-[12px] font-semibold text-text-dim uppercase tracking-wider mb-2">
                {tingkat}
              </div>
              <div className="flex flex-wrap gap-2">
                {topiks.map((t) => (
                  <button
                    key={t}
                    onClick={() => toggleMateri(t)}
                    className={cn(
                      "border bg-white px-3.5 py-2 text-[13px] cursor-pointer font-sans transition-colors",
                      selectedMateri.includes(t)
                        ? "bg-ink text-paper border-ink"
                        : "border-line hover:border-ink"
                    )}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>
          ))}
          <div className="flex gap-2 mt-4">
            <Button variant="ghost" onClick={goBack}>
              ← Kembali
            </Button>
            <Button
              onClick={() => setStep("model")}
              disabled={selectedMateri.length === 0}
            >
              Lanjut ke model →
            </Button>
          </div>
        </div>
      )}

      {/* Step 3: Pilih Model */}
      {step === "model" && (
        <div>
          <h1 className="text-[20px] font-semibold mb-1">
            Pilih model pembelajaran
          </h1>
          <p className="text-[13.5px] text-text-dim mb-5 max-w-[520px]">
            Bentuk dan gaya soal menyesuaikan model yang dipilih. Setiap model
            punya cara penilaian yang berbeda.
          </p>
          <div className="grid grid-cols-2 gap-3.5 mb-6">
            {models.map((m) => (
              <button
                key={m.id}
                onClick={() => setSelectedModel(m.id)}
                className={cn(
                  "border bg-white p-4 cursor-pointer text-left transition-colors font-sans",
                  selectedModel === m.id
                    ? "border-pcb bg-pcb-soft border-[1.5px]"
                    : "border-line hover:border-pcb"
                )}
              >
                <div className="flex items-center gap-2 mb-1">
                  <div className="font-semibold text-[14px]">{m.name}</div>
                </div>
                <div className="text-[12.5px] text-text-dim leading-relaxed">
                  {m.desc}
                </div>
                <span
                  className={cn(
                    "inline-block mt-2.5 text-[10.5px] font-mono bg-white border px-1.5 py-0.5",
                    `text-${m.color} border-${m.color}`
                  )}
                >
                  {m.tag}
                </span>
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={goBack}>
              ← Kembali
            </Button>
            <Button
              onClick={() => setStep("metode")}
              disabled={!selectedModel}
            >
              Lanjut →
            </Button>
          </div>
        </div>
      )}

      {/* Step 4: Pilih Metode */}
      {step === "metode" && (
        <div>
          <h1 className="text-[20px] font-semibold mb-1">
            Metode pembuatan soal
          </h1>
          <p className="text-[13.5px] text-text-dim mb-5 max-w-[520px]">
            Pilih apakah ingin menulis soal sendiri atau menerima rekomendasi
            soal dari AI yang disesuaikan dengan model{" "}
            <strong>{models.find((m) => m.id === selectedModel)?.name}</strong>.
          </p>

          <div className="grid grid-cols-2 gap-4 max-w-[560px] mb-6">
            <button
              onClick={handleChooseManual}
              className="border border-line bg-white p-5 cursor-pointer text-left font-sans hover:border-pcb transition-colors group"
            >
              <div className="w-10 h-10 rounded-full border-[1.5px] border-copper bg-copper-soft flex items-center justify-center mb-3 text-[18px]">
                ✎
              </div>
              <div className="font-semibold text-[14.5px] mb-1.5">
                Tulis soal sendiri
              </div>
              <div className="text-[12.5px] text-text-dim leading-relaxed">
                Buat soal manual. Sistem AI akan memeriksa kesesuaian soal
                dengan model pembelajaran yang dipilih dan memberi koreksi jika
                diperlukan.
              </div>
            </button>

            <button
              onClick={handleChooseAI}
              disabled={generating}
              className="border border-line bg-white p-5 cursor-pointer text-left font-sans hover:border-pcb transition-colors group disabled:opacity-60"
            >
              <div className="w-10 h-10 rounded-full border-[1.5px] border-pcb bg-pcb-soft flex items-center justify-center mb-3 text-[18px]">
                ✦
              </div>
              <div className="font-semibold text-[14.5px] mb-1.5">
                {generating ? "Membuat soal..." : "Terima soal dari AI"}
              </div>
              <div className="text-[12.5px] text-text-dim leading-relaxed">
                Sistem rekomendasi AI akan menghasilkan soal berdasarkan model{" "}
                {models.find((m) => m.id === selectedModel)?.name} dan materi
                yang dipilih. Guru tinggal review dan setujui.
              </div>
            </button>
          </div>

          <Button variant="ghost" onClick={goBack}>
            ← Kembali
          </Button>
        </div>
      )}

      {/* Step 5a: Manual — Tulis Soal */}
      {step === "manual" && (
        <div>
          <h1 className="text-[20px] font-semibold mb-1">Tulis soal</h1>
          <p className="text-[13.5px] text-text-dim mb-5 max-w-[520px]">
            Tulis soal untuk model{" "}
            <Badge
              variant={
                modelColorMap[selectedModel!] as
                  | "pcb"
                  | "copper"
                  | "reflect"
                  | "ocean"
              }
            >
              {models.find((m) => m.id === selectedModel)?.name}
            </Badge>
            . Soal akan disimpan dan ditugaskan ke kelas yang dipilih.
          </p>

          <div className="max-w-[600px]">
            <label className="block text-[13px] font-semibold mb-1.5">
              Judul soal
            </label>
            <input
              type="text"
              value={manualTitle}
              onChange={(e) => setManualTitle(e.target.value)}
              placeholder="Contoh: Memperbaiki Navigasi Flexbox"
              className="w-full border border-line bg-white px-3 py-2.5 text-[13.5px] font-sans mb-4 text-text-primary"
            />

            <label className="block text-[13px] font-semibold mb-1.5">
              Isi soal
            </label>
            <textarea
              value={manualBody}
              onChange={(e) => setManualBody(e.target.value)}
              placeholder="Tulis instruksi soal lengkap di sini..."
              className="w-full min-h-[120px] border border-line bg-white px-3 py-2.5 text-[13.5px] font-sans resize-y mb-4 text-text-primary"
            />

            {/* HTML awal — tampil lebih dulu, untuk PROBLEM_SOLVING */}
            {selectedModel === "PROBLEM_SOLVING" && (
              <>
                <label className="block text-[13px] font-semibold mb-1.5">
                  HTML awal{" "}
                  <span className="font-normal text-text-dim">
                    — markup yang dilihat siswa, tidak bisa diedit
                  </span>
                </label>
                <textarea
                  value={manualHtml}
                  onChange={(e) => setManualHtml(e.target.value)}
                  placeholder={'<div class="kartu">Profil Siswa</div>'}
                  className="w-full min-h-[80px] border border-line bg-white px-3 py-2.5 text-[12.5px] font-mono resize-y mb-4 text-text-primary"
                />
              </>
            )}

            <label className="block text-[13px] font-semibold mb-1.5">
              {`Kode awal ${regime === "silent" ? "CSS" : "JavaScript"}`}{" "}
              <span className="font-normal text-text-dim">
                — isi editor siswa saat pertama dibuka
              </span>
            </label>
            <textarea
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder={regime === "silent" ? ".kartu {\n  /* lengkapi di sini */\n}" : "// tulis kode JavaScript di sini"}
              className="w-full min-h-[80px] border border-line bg-white px-3 py-2.5 text-[12.5px] font-mono resize-y mb-4 text-text-primary"
            />

            {/* Konfigurasi */}
            <div className="grid grid-cols-2 gap-3 mb-4">
              <div>
                <label className="block text-[13px] font-semibold mb-1.5">
                  Tingkat kesulitan
                </label>
                <div className="flex gap-1.5">
                  {([1, 2, 3] as const).map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDifficulty(d)}
                      className={cn(
                        "flex-1 py-2 text-[13px] font-sans border cursor-pointer transition-colors",
                        difficulty === d
                          ? "bg-ink text-paper border-ink"
                          : "bg-white border-line hover:border-ink"
                      )}
                    >
                      {d === 1 ? "Mudah" : d === 2 ? "Sedang" : "Sulit"}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[13px] font-semibold mb-1.5">
                  Jenis materi
                </label>
                <div className="flex gap-1.5">
                  {(["silent", "verbose"] as const).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setRegime(r)}
                      className={cn(
                        "flex-1 py-2 text-[13px] font-sans border cursor-pointer transition-colors",
                        regime === r
                          ? "bg-ink text-paper border-ink"
                          : "bg-white border-line hover:border-ink"
                      )}
                    >
                      {r === "silent" ? "HTML/CSS" : "JS/Node"}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-text-dim mt-1.5">
                  {regime === "silent"
                    ? "Hasil terlihat di panel preview"
                    : "Ada pesan error, tanpa preview"}
                </p>
              </div>

              <div>
                <label className="block text-[13px] font-semibold mb-1.5">
                  Estimasi waktu{" "}
                  <span className="font-normal text-text-dim">(menit)</span>
                </label>
                <input
                  type="number"
                  min="1"
                  value={estimatedMinutes}
                  onChange={(e) => setEstimatedMinutes(e.target.value)}
                  placeholder="30"
                  className="w-full border border-line bg-white px-3 py-2 text-[13.5px] font-sans text-text-primary"
                />
              </div>
            </div>

            {/* Properti CSS — untuk PROBLEM_SOLVING */}
            {selectedModel === "PROBLEM_SOLVING" && (
              <>
                <label className="block text-[13px] font-semibold mb-1.5">
                  Properti CSS yang diukur{" "}
                  <span className="font-normal text-text-dim">
                    (pisahkan dengan koma)
                  </span>
                </label>
                <input
                  type="text"
                  value={manualProps}
                  onChange={(e) => setManualProps(e.target.value)}
                  placeholder="display, justify-content, align-items, gap"
                  className="w-full border border-line bg-white px-3 py-2.5 text-[13.5px] font-sans mb-4 text-text-primary"
                />
              </>
            )}

            {/* Target selectors — untuk PROBLEM_SOLVING */}
            {selectedModel === "PROBLEM_SOLVING" && (
              <>
                <label className="block text-[13px] font-semibold mb-1.5">
                  Target CSS selectors{" "}
                  <span className="font-normal text-text-dim">
                    (elemen yang diperiksa, pisahkan dengan koma)
                  </span>
                </label>
                <input
                  type="text"
                  value={manualTargetSelectors}
                  onChange={(e) => setManualTargetSelectors(e.target.value)}
                  placeholder=".nav, .nav ul, .nav li"
                  className="w-full border border-line bg-white px-3 py-2.5 text-[13.5px] font-sans mb-4 text-text-primary"
                />
              </>
            )}

            {/* Test cases — untuk PROBLEM_SOLVING */}
            {selectedModel === "PROBLEM_SOLVING" && (
              <div className="mb-5">
                <label className="block text-[13px] font-semibold mb-2">
                  Daftar test case
                </label>

                <div className="grid grid-cols-[1.2fr_1fr_1fr_auto_auto] gap-2 mb-1.5 text-[11px] uppercase tracking-wider text-text-dim font-semibold px-0.5">
                  <span>Label</span>
                  <span>Properti CSS</span>
                  <span>Nilai yang diharapkan</span>
                  <span className="w-[52px] text-center" title="Centang hanya untuk soal ujian — pada latihan, kriteria yang terlihat membantu siswa memperbaiki jawabannya">Sembunyi</span>
                  <span className="w-7" />
                </div>
                <p className="text-[10.5px] text-text-dim mb-1 -mt-0.5 px-0.5">
                  <strong>Properti CSS</strong>: isi hanya nama propertinya, misal <code className="bg-pcb-soft px-1 py-0.5 text-[10px] font-mono">background-color</code>. Selector ditambahkan otomatis dari HTML.
                </p>
                <p className="text-[10.5px] text-text-dim mb-2 px-0.5">
                  Centang <strong>Sembunyi</strong> hanya untuk soal ujian — pada latihan, kriteria yang terlihat membantu siswa memperbaiki jawabannya.
                </p>

                {manualTestCases.map((tc, i) => (
                  <div key={i} className="mb-2">
                    <div className="grid grid-cols-[1.2fr_1fr_1fr_auto_auto] gap-2 items-center">
                      <input
                        type="text"
                        value={tc.label}
                        onChange={(e) => updateTestCase(i, "label", e.target.value)}
                        placeholder="Menu tersusun rata"
                        className="border border-line bg-white px-2.5 py-2 text-[12.5px] font-sans text-text-primary"
                      />
                      <input
                        type="text"
                        value={tc.property}
                        onChange={(e) => updateTestCase(i, "property", e.target.value)}
                        placeholder="justify-content"
                        className={cn(
                          "border bg-white px-2.5 py-2 text-[12.5px] font-mono text-text-primary",
                          tcErrors[i] ? "border-rust bg-rust-soft" : "border-line"
                        )}
                      />
                      <input
                        type="text"
                        value={tc.expected}
                        onChange={(e) => updateTestCase(i, "expected", e.target.value)}
                        placeholder="space-between"
                        className="border border-line bg-white px-2.5 py-2 text-[12.5px] font-mono text-text-primary"
                      />
                      <label className="flex items-center justify-center w-[52px]">
                        <input
                          type="checkbox"
                          checked={tc.isHidden}
                          onChange={(e) => updateTestCase(i, "isHidden", e.target.checked)}
                          className="w-4 h-4 cursor-pointer"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => removeTestCase(i)}
                        disabled={manualTestCases.length <= 1}
                        className={cn(
                          "w-7 h-7 flex items-center justify-center border border-line bg-white text-[14px] font-sans cursor-pointer",
                          manualTestCases.length <= 1
                            ? "opacity-30 cursor-not-allowed"
                            : "hover:bg-rust-soft hover:border-rust hover:text-rust"
                        )}
                      >
                        ×
                      </button>
                    </div>
                    {tcErrors[i] && (
                      <div className="text-[11px] text-rust mt-1 px-0.5">{tcErrors[i]}</div>
                    )}
                  </div>
                ))}

                <button
                  type="button"
                  onClick={addTestCase}
                  className="text-[12.5px] font-sans text-pcb font-medium bg-transparent border-none cursor-pointer hover:underline"
                >
                  + Tambah test case
                </button>

                {/* Preview kriteria yang akan tersimpan */}
                {manualTestCases.some((tc) => tc.property.trim() && tc.expected.trim()) && (
                  <div className="mt-3 border border-dashed border-line bg-white p-3">
                    <div className="text-[11px] font-semibold text-text-dim uppercase tracking-wider mb-1.5">Pratinjau kriteria yang akan tersimpan</div>
                    {manualTestCases
                      .filter((tc) => tc.property.trim() && tc.expected.trim())
                      .map((tc, i) => {
                        const firstTag = manualHtml.trim().match(/<([a-z][a-z0-9]*)\b[^>]*class\s*=\s*["']([^"']+)["']/i);
                        const sel = firstTag ? `.${firstTag[2].split(/\s+/)[0]}` : "body > *:first-child";
                        return (
                          <div key={i} className="font-mono text-[11.5px] text-text-primary leading-relaxed">
                            <span className="text-text-dim">{sel}</span>{" { "}
                            <span className="font-semibold">{tc.property.trim()}</span>
                            {" } === "}
                            <span className="text-pcb">{tc.expected.trim()}</span>
                          </div>
                        );
                      })}
                  </div>
                )}
              </div>
            )}

            {/* Error banner */}
            {submitError && (
              <div className="bg-rust-soft border border-rust px-4 py-3 mb-4 text-[13px] text-rust">
                <strong>Gagal menyimpan:</strong> {submitError}
              </div>
            )}

            {/* AI Correction result */}
            {correction && (
              <div
                className={cn(
                  "border-l-[3px] px-4 py-3 mb-5 text-[13px] leading-relaxed",
                  correction.hasIssue
                    ? "bg-rust-soft border-rust"
                    : "bg-pcb-soft border-pcb"
                )}
              >
                <div className="font-semibold text-[12px] font-mono mb-1">
                  {correction.hasIssue
                    ? "⚠ TIDAK SESUAI MODEL"
                    : "✓ SESUAI MODEL"}
                </div>
                <div>{correction.message}</div>
                {correction.suggestion && (
                  <div className="mt-2 border-t border-line pt-2 text-[12.5px] text-text-dim">
                    <strong>Saran perbaikan:</strong> {correction.suggestion}
                  </div>
                )}
              </div>
            )}

            <div className="flex gap-2 flex-wrap">
              <Button variant="ghost" onClick={goBack}>
                ← Kembali
              </Button>
              <Button
                variant="ghost"
                onClick={handleValidateManual}
                disabled={correcting || !manualBody.trim()}
              >
                {correcting ? "Memeriksa..." : "Periksa kesesuaian AI"}
              </Button>
              <Button
                onClick={handleSubmitManual}
                disabled={
                  loading || !manualTitle.trim() || !manualBody.trim()
                }
              >
                {loading
                  ? "Mengirim..."
                  : "Kirim ke verifikasi →"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Step 5b: AI Review */}
      {step === "ai-review" && (
        <div>
          <h1 className="text-[20px] font-semibold mb-1">
            Review soal dari AI
          </h1>
          <p className="text-[13.5px] text-text-dim mb-5 max-w-[600px]">
            AI telah menghasilkan soal berdasarkan model{" "}
            <Badge
              variant={
                modelColorMap[selectedModel!] as
                  | "pcb"
                  | "copper"
                  | "reflect"
                  | "ocean"
              }
            >
              {models.find((m) => m.id === selectedModel)?.name}
            </Badge>{" "}
            dan materi <strong>{selectedMateri.join(", ")}</strong>. Setujui
            soal yang sesuai atau tolak untuk dibuang.
          </p>

          <div className="flex flex-col gap-3.5 mb-5">
            {aiDrafts.map((draft) => (
              <Card
                key={draft.id}
                className={cn(
                  "p-[18px_20px] transition-opacity",
                  draft.accepted === false && "opacity-40"
                )}
              >
                <div className="flex justify-between items-start gap-3 mb-2">
                  <div className="font-semibold text-[14.5px]">
                    {draft.title}
                  </div>
                  {draft.accepted === true && (
                    <span className="text-[11px] font-mono font-semibold text-pcb bg-pcb-soft px-2 py-0.5">
                      ✓ DITERIMA
                    </span>
                  )}
                  {draft.accepted === false && (
                    <span className="text-[11px] font-mono font-semibold text-rust bg-rust-soft px-2 py-0.5">
                      ✕ DITOLAK
                    </span>
                  )}
                </div>

                <div className="text-[13.5px] leading-relaxed mb-3 text-text-dim">
                  {draft.body}
                </div>

                {draft.codeBlock && (
                  <pre className="bg-ink text-[#d7e6dd] font-mono text-[12.5px] p-3 mb-3 overflow-x-auto leading-relaxed whitespace-pre-wrap">
                    {draft.codeBlock}
                  </pre>
                )}

                <div className="border border-dashed border-line p-3 text-[12px] text-text-dim leading-relaxed mb-3">
                  <strong className="text-text-primary">Rubrik:</strong>{" "}
                  {draft.rubrik}
                </div>

                {draft.accepted === null && (
                  <div className="flex gap-2">
                    <Button
                      variant="approve"
                      onClick={() => acceptDraft(draft.id)}
                    >
                      Terima soal ini
                    </Button>
                    <Button
                      variant="reject"
                      onClick={() => rejectDraft(draft.id)}
                    >
                      Tolak
                    </Button>
                  </div>
                )}
              </Card>
            ))}
          </div>

          <div className="flex gap-2 flex-wrap">
            <Button variant="ghost" onClick={goBack}>
              ← Kembali
            </Button>
            <Button
              onClick={handleFinishAIReview}
              disabled={
                loading || aiDrafts.filter((d) => d.accepted === true).length === 0
              }
            >
              {loading
                ? "Mengirim..."
                : `Kirim ${aiDrafts.filter((d) => d.accepted === true).length} soal ke verifikasi →`}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
