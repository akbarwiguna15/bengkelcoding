"use client";

import { useState, useCallback, useRef, useEffect, useMemo } from "react";
import { CodeMirrorEditor } from "./codemirror-editor";
import { PreviewPanel } from "./preview-panel";
import { useEventRecorder } from "@/hooks/use-event-recorder";
import { flushBuffer } from "@/lib/event-buffer";
import { cn } from "@/lib/utils";

import { cssLanguage } from "@codemirror/lang-css";
import { Text } from "@codemirror/state";

const cssParser = cssLanguage.parser;

interface ProblemSolvingEditorProps {
  soalId: string;
  title: string;
  instructions: string;
  criteria: string[];
  starterCode: string;
  starterHtml: string;
  language: "css" | "html" | "javascript";
  fileName: string;
  regime: "silent" | "verbose";
  relevantProps?: string[];
  studentId: string;
  classId: string;
  onClose: () => void;
  onSubmitDone?: () => void;
}

interface CssTestResult {
  testCaseId: string;
  label: string;
  passed: boolean;
  actual: string;
  expected: string;
  error?: string;
}

function normalizePx(val: string): string {
  return val.replace(/[\d.]+px/g, (m) => Math.round(parseFloat(m)) + "px");
}

function hasOnlyIntegerPx(val: string): boolean {
  const matches = val.match(/[\d.]+px/g);
  if (!matches) return true;
  return matches.every((m) => Number.isInteger(parseFloat(m)));
}

function evaluateCssInIframe(
  html: string,
  css: string,
  testCases: { id: string; label: string; input: string; expected: string }[]
): Promise<CssTestResult[]> {
  return new Promise((resolve) => {
    const iframe = document.createElement("iframe");
    iframe.style.cssText = "position:fixed;left:-9999px;width:1024px;height:768px;border:none;";
    iframe.sandbox.add("allow-same-origin");
    document.body.appendChild(iframe);

    const timeout = setTimeout(() => {
      document.body.removeChild(iframe);
      resolve(testCases.map((tc) => ({
        testCaseId: tc.id, label: tc.label, passed: false, actual: "", expected: tc.expected,
      })));
    }, 3000);

    iframe.onload = () => {
      try {
        const doc = iframe.contentDocument;
        if (!doc) throw new Error("no document");
        const results: CssTestResult[] = [];
        const dummy = doc.createElement("div");
        doc.body.appendChild(dummy);
        for (const tc of testCases) {
          const match = tc.input.match(/^([^{]+)\{\s*([^}\s]+)\s*\}$/);
          let selector: string;
          let property: string;
          if (match) {
            selector = match[1].trim();
            property = match[2].trim();
          } else if (/^[a-z-]+$/i.test(tc.input.trim())) {
            selector = "body > *:first-child";
            property = tc.input.trim();
          } else {
            results.push({ testCaseId: tc.id, label: tc.label, passed: false, actual: "", expected: tc.expected, error: "Kriteria tidak bisa diurai — format input salah" });
            continue;
          }
          const el = doc.querySelector(selector);
          if (!el) {
            results.push({ testCaseId: tc.id, label: tc.label, passed: false, actual: "", expected: tc.expected, error: `Elemen "${selector}" tidak ditemukan di HTML` });
            continue;
          }
          const computed = iframe.contentWindow!.getComputedStyle(el);
          const raw = computed.getPropertyValue(property).trim();
          dummy.style.cssText = "";
          dummy.style.setProperty(property, tc.expected);
          const expectedRaw = iframe.contentWindow!.getComputedStyle(dummy).getPropertyValue(property).trim();
          const shouldRound = hasOnlyIntegerPx(tc.expected);
          const normalizedActual = shouldRound ? normalizePx(raw) : raw;
          const normalizedExpected = shouldRound ? normalizePx(expectedRaw) : expectedRaw;
          results.push({
            testCaseId: tc.id, label: tc.label,
            passed: normalizedActual === normalizedExpected,
            actual: raw, expected: tc.expected,
          });
        }
        dummy.remove();
        clearTimeout(timeout);
        document.body.removeChild(iframe);
        resolve(results);
      } catch {
        clearTimeout(timeout);
        document.body.removeChild(iframe);
        resolve(testCases.map((tc) => ({
          testCaseId: tc.id, label: tc.label, passed: false, actual: "error", expected: tc.expected,
        })));
      }
    };

    const srcdoc = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>${css}</style></head><body>${html}</body></html>`;
    iframe.srcdoc = srcdoc;
  });
}

export function ProblemSolvingEditor({
  soalId,
  title,
  instructions,
  criteria,
  starterCode,
  starterHtml,
  language,
  fileName,
  regime,
  relevantProps = [],
  studentId,
  classId,
  onClose,
  onSubmitDone,
}: ProblemSolvingEditorProps) {
  const [attemptId] = useState(
    () => `${soalId}_${studentId}_${Date.now().toString(36)}`
  );

  const [code, setCode] = useState(starterCode);
  const [lintErrors, setLintErrors] = useState<
    { line: number; message: string }[]
  >([]);
  const [handRaised, setHandRaised] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitResult, setSubmitResult] = useState<{
    passed: number;
    total: number;
    score: number;
    failedCriteria: string[];
    details: { label: string; passed: boolean; error?: string }[];
  } | null>(null);

  const { record } = useEventRecorder(studentId, classId, soalId, attemptId);

  const lintTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastLintSigRef = useRef("");
  const closeSentRef = useRef(false);
  const resultRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    record("attempt_open", {
      regime,
      difficulty: "unknown",
      model: "PROBLEM_SOLVING",
      dpr: window.devicePixelRatio,
      zoomRatio: window.outerWidth / window.innerWidth,
    });

    const onPageHide = () => {
      if (closeSentRef.current) return;
      closeSentRef.current = true;
      const payload = {
        events: [{
          studentId,
          classId,
          taskId: soalId,
          attemptId,
          type: "attempt_close",
          payload: { reason: "pagehide" },
          clientTs: new Date().toISOString(),
          seq: -1,
        }],
      };
      navigator.sendBeacon?.(
        "/api/events",
        new Blob([JSON.stringify(payload)], { type: "application/json" })
      );
    };
    window.addEventListener("pagehide", onPageHide);

    return () => {
      window.removeEventListener("pagehide", onPageHide);
      if (!closeSentRef.current) {
        closeSentRef.current = true;
        record("attempt_close", { reason: "unmount" });
      }
      if (lintTimerRef.current) clearTimeout(lintTimerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (submitResult && resultRef.current) {
      resultRef.current.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [submitResult]);

  const handleCodeChange = useCallback(
    (newCode: string) => {
      setCode(newCode);

      if (language === "css") {
        if (lintTimerRef.current) clearTimeout(lintTimerRef.current);
        lintTimerRef.current = setTimeout(() => {
          const errors: { line: number; message: string }[] = [];
          const tree = cssParser.parse(newCode);
          const doc = Text.of(newCode.split("\n"));
          const errorLines = new Set<number>();

          tree.iterate({
            enter(node) {
              if (
                node.name === "PropertyName" &&
                node.node.parent?.name === "Declaration"
              ) {
                const prop = newCode.slice(node.from, node.to);
                if (!CSS.supports(prop, "initial")) {
                  const line = doc.lineAt(node.from).number;
                  errors.push({
                    line,
                    message: `Baris ${line}: properti "${prop}" tidak dikenali`,
                  });
                }
              }
              if (node.name === "⚠") {
                const pos = Math.min(node.from, doc.length - 1);
                const line = doc.lineAt(pos).number;
                if (errorLines.has(line)) return;
                const trimmed = doc.line(line).text.trim();
                if (!trimmed || trimmed === "{" || trimmed === "}") return;
                errorLines.add(line);
                const parent = node.node.parent;
                if (parent?.name === "ImportStatement") {
                  errors.push({
                    line,
                    message: `Baris ${line}: blok CSS tidak lengkap`,
                  });
                } else {
                  errors.push({
                    line,
                    message: `Baris ${line}: missing semicolon`,
                  });
                }
              }
            },
          });
          setLintErrors(errors);
          if (errors.length > 0) {
            const sig = errors.map((e) => `${e.line}:${e.message}`).join("|");
            if (sig !== lastLintSigRef.current) {
              lastLintSigRef.current = sig;
              record("lint_result", {
                errors: errors.map((e) => ({
                  line: e.line,
                  code: "unknown-prop",
                  message: e.message,
                })),
              });
            }
          } else {
            lastLintSigRef.current = "";
          }
        }, 700);
      }
    },
    [language, record]
  );

  const handleEdit = useCallback(
    (agg: {
      charsAdded: number;
      charsRemoved: number;
      linesTouched: number[];
      propsTouched: string[];
      file: string;
    }) => {
      record("code_edit", agg);
    },
    [record]
  );

  const handleSnapshot = useCallback(
    (data: { file: string; content: string; hash: string }) => {
      record("code_snapshot", data);
    },
    [record]
  );

  const handlePasteLarge = useCallback(
    (data: { chars: number; file: string }) => {
      record("paste_large", data);
    },
    [record]
  );

  const handlePreviewRender = useCallback(
    (data: {
      trigger: "auto" | "manual";
      domHash: string;
      styleHash: string;
      changedFromPrev: boolean;
    }) => {
      if (!data.changedFromPrev && data.trigger === "auto") return;
      record("preview_render", {
        ...data,
        dpr: window.devicePixelRatio,
        zoomRatio: window.outerWidth / window.innerWidth,
      });
    },
    [record]
  );

  const handleSelectorProbe = useCallback(
    (data: { selectors: { sel: string; matchCount: number }[] }) => {
      record("selector_probe", data);
    },
    [record]
  );

  const handleVisualDiff = useCallback(
    (data: { changedNodeCount: number; changedPropCount: number }) => {
      record("visual_diff", data);
    },
    [record]
  );

  const handleConsoleError = useCallback(
    (data: {
      message: string;
      signature: string;
      line: number | null;
      repeated: boolean;
      seen: boolean;
    }) => {
      record("console_error", data);
    },
    [record]
  );

  const handleSubmit = useCallback(async () => {
    if (submitting) return;
    setSubmitting(true);
    setSubmitResult(null);
    record("submit", {});

    try {
      const subRes = await fetch("/api/submissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ soalId }),
      });
      if (!subRes.ok) throw new Error("Gagal membuat submission");
      const submission = await subRes.json();

      let result: { testResults: { passed: boolean; label: string }[]; score: number; testsPassed: number; testsTotal: number };
      let clientErrors: Map<string, string> = new Map();

      if (language === "css" || language === "html") {
        console.log("[DEBUG-EVAL] Fetching test cases from /api/soal/" + soalId);
        const tcRes = await fetch(`/api/soal/${soalId}`);
        console.log("[DEBUG-EVAL] /api/soal response status:", tcRes.status);
        if (!tcRes.ok) {
          const errBody = await tcRes.text();
          console.error("[DEBUG-EVAL] /api/soal error body:", errBody);
          throw new Error("Gagal memuat test case");
        }
        const soalData = await tcRes.json();
        console.log("[DEBUG-EVAL] testCases count from /api/soal:", (soalData.testCases ?? []).length);
        console.log("[DEBUG-EVAL] testCases data:", JSON.stringify(soalData.testCases?.map((tc: { id: string; input: string; expected: string }) => ({ id: tc.id, input: tc.input, expected: tc.expected }))));
        const testCases: { id: string; label: string; input: string; expected: string }[] =
          (soalData.testCases ?? []).map((tc: { id: string; label?: string; input: string; expected: string }) => ({
            id: tc.id, label: tc.label ?? "", input: tc.input, expected: tc.expected,
          }));

        const cssResults = await evaluateCssInIframe(starterHtml, code, testCases);
        console.log("[DEBUG-EVAL] cssResults count:", cssResults.length, "passed:", cssResults.filter(r => r.passed).length);
        for (const cr of cssResults) {
          if (cr.error) clientErrors.set(cr.testCaseId, cr.error);
        }

        const runRes = await fetch(`/api/submissions/${submission.id}/run`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code, cssResults }),
        });
        console.log("[DEBUG-EVAL] /run response status:", runRes.status);
        if (!runRes.ok) throw new Error("Gagal menyimpan hasil");
        result = await runRes.json();
        console.log("[DEBUG-EVAL] Server result:", JSON.stringify({ testsPassed: result.testsPassed, testsTotal: result.testsTotal, score: result.score }));
      } else {
        const runRes = await fetch(`/api/submissions/${submission.id}/run`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code }),
        });
        if (!runRes.ok) throw new Error("Gagal menjalankan test");
        result = await runRes.json();
      }

      const passed: number = result.testsPassed ?? 0;
      const total: number = result.testsTotal ?? 0;
      const allTests: { passed: boolean; label: string; testCaseId?: string }[] = result.testResults ?? [];
      const failedCriteria: string[] = allTests
        .filter((t) => !t.passed)
        .map((t) => t.label);
      const details = allTests.map((t) => {
        const err = t.testCaseId ? clientErrors.get(t.testCaseId) : undefined;
        return { label: t.label, passed: t.passed, error: err };
      });

      setSubmitResult({ passed, total, score: result.score ?? 0, failedCriteria, details });
      record("submit_result", { passed, total, failedCriteria });
      onSubmitDone?.();
    } catch (err) {
      console.error("[DEBUG-EVAL] Submit caught error:", err);
      setSubmitResult({ passed: -1, total: -1, score: 0, failedCriteria: [err instanceof Error ? err.message : "Gagal mengirim jawaban"], details: [] });
    } finally {
      setSubmitting(false);
    }
  }, [submitting, code, soalId, language, starterHtml, record, onSubmitDone]);

  const handleRaiseHand = useCallback(() => {
    const next = !handRaised;
    setHandRaised(next);
    if (next) {
      record("hand_raise", {});
    } else {
      record("hand_lower", { by: "student" });
    }
  }, [handRaised, record]);

  const handleClose = useCallback(async () => {
    if (!closeSentRef.current) {
      closeSentRef.current = true;
      await record("attempt_close", { reason: "back" });
      await flushBuffer();
    }
    onClose();
  }, [onClose, record]);

  const stableRelevantProps = useMemo(
    () => relevantProps,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [relevantProps.join(",")]
  );

  const isSilent = regime === "silent";

  return (
    <div className="mt-4 border border-line overflow-hidden">
      {handRaised && (
        <div className="flex items-center gap-2 px-4 py-2.5 bg-amber-soft border-b border-amber">
          <span className="text-[16px] animate-pulse-slow">✋</span>
          <span className="text-[12.5px] text-amber font-medium">
            Tangan diangkat — guru akan melihat permintaan bantuanmu.
          </span>
          <button
            onClick={handleRaiseHand}
            className="ml-auto text-[11px] px-2.5 py-1 border border-amber text-amber bg-transparent font-sans cursor-pointer hover:bg-amber hover:text-white"
          >
            Turunkan
          </button>
        </div>
      )}

      <div
        className={cn(
          "flex flex-col",
          isSilent
            ? "min-[1120px]:grid min-[1120px]:grid-cols-[3fr_2fr] min-[1120px]:grid-rows-[auto_480px] 2xl:grid-cols-[minmax(120px,150px)_7fr_3fr] 2xl:grid-rows-[480px]"
            : "md:grid md:grid-cols-[1fr] md:grid-rows-[auto_480px]"
        )}
      >
        {/* Instructions panel */}
        <div className={cn(
          "bg-white p-5 overflow-y-auto max-h-[140px] border-b border-line",
          isSilent
            ? "min-[1120px]:max-h-[120px] min-[1120px]:col-span-2 2xl:col-span-1 2xl:max-h-none 2xl:border-b-0 2xl:border-r"
            : "md:max-h-[120px]"
        )}>
          <h2 className="text-[15px] font-semibold mb-2.5">{title}</h2>
          <p className="text-[13px] text-text-dim leading-relaxed">
            {instructions}
          </p>
          <ul className="mt-4 list-none p-0 space-y-1.5">
            {criteria.map((c, i) => (
              <li key={i} className="text-[12.5px] text-text-dim">
                ✓ {c}
              </li>
            ))}
          </ul>
        </div>

        {/* Code editor */}
        <div className={cn(
          "flex flex-col bg-ink min-w-0 overflow-y-auto h-[240px]",
          isSilent ? "min-[1120px]:h-auto" : "md:h-auto"
        )}>
          <div className="flex justify-between items-center px-3 py-2 bg-ink-soft border-b border-[#2a3b32]">
            <span className="font-mono text-[12px] text-[#9fb3a8]">
              {fileName}
            </span>
            <div className="flex flex-wrap gap-2 items-center">
              <button
                onClick={handleRaiseHand}
                className={`flex items-center gap-1.5 text-[12px] font-sans px-3 py-1 border cursor-pointer transition-colors whitespace-nowrap ${
                  handRaised
                    ? "border-amber bg-amber text-white animate-pulse-slow"
                    : "border-[#3a4d43] text-[#9fb3a8] bg-transparent hover:border-amber hover:text-amber"
                }`}
              >
                ✋ {handRaised ? "Tangan diangkat" : "Angkat tangan"}
              </button>
              <button
                onClick={handleClose}
                className="bg-transparent border border-[#3a4d43] text-[#cfe0d6] px-3 py-1 text-[12px] font-sans cursor-pointer hover:border-pcb whitespace-nowrap"
              >
                ← Daftar
              </button>
              <button
                onClick={handleSubmit}
                disabled={submitting}
                className={`bg-copper text-white border-none px-3 py-1 text-[12px] font-sans cursor-pointer hover:opacity-85 whitespace-nowrap ${submitting ? "opacity-50" : ""}`}
              >
                {submitting ? "Mengirim..." : "Kirim jawaban"}
              </button>
            </div>
          </div>

          <div className="flex-1 min-h-0">
            <CodeMirrorEditor
              initialCode={starterCode}
              language={language}
              fileName={fileName}
              onChange={handleCodeChange}
              onEdit={handleEdit}
              onSnapshot={handleSnapshot}
              onPasteLarge={handlePasteLarge}
            />
          </div>

          {lintErrors.length > 0 && (
            <div className="bg-[#0f1a15] font-mono text-[12px] px-4 py-2 border-t border-[#2a3b32]">
              {lintErrors.slice(0, 3).map((err, i) => (
                <div key={i} className="text-[#e0967a]">
                  ⚠ {err.message}
                </div>
              ))}
            </div>
          )}

          {submitResult && (
            <div
              ref={resultRef}
              className={`font-mono text-[12px] px-4 py-2.5 border-t border-[#2a3b32] ${
                submitResult.total < 0
                  ? "bg-[#2a0f0f] text-[#e0967a]"
                  : submitResult.total === 0
                  ? "bg-[#1a1a0f] text-[#c0a870]"
                  : submitResult.passed === submitResult.total
                  ? "bg-[#0f2a1a] text-[#4aba80]"
                  : "bg-[#2a0f0f] text-[#e0967a]"
              }`}
            >
              {submitResult.total < 0 ? (
                <div className="font-semibold">
                  Gagal mengirim jawaban: {submitResult.failedCriteria[0] ?? "Terjadi kesalahan"}
                </div>
              ) : submitResult.total === 0 ? (
                <div className="font-semibold">
                  Jawaban terkirim — soal ini belum memiliki kriteria penilaian otomatis.
                </div>
              ) : (
                <>
                  <div className="font-semibold mb-1">
                    Hasil: {submitResult.passed}/{submitResult.total} kriteria terpenuhi ({submitResult.score}%)
                  </div>
                  {submitResult.details.length > 0 && (
                    <div className="mt-1 space-y-0.5">
                      {submitResult.details.map((d, i) => (
                        <div key={i} className={`text-[11px] ${d.error ? "text-[#c0a870]" : d.passed ? "text-[#4aba80]" : "text-[#e0967a]"}`}>
                          {d.error ? "⚠" : d.passed ? "✓" : "✗"} {d.label}
                          {d.error && <span className="ml-1 opacity-80">— {d.error}</span>}
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          <div className="flex items-center gap-1.5 text-[11px] px-4 py-1.5 bg-[#0a120e] border-t border-[#2a3b32]">
            <span className="w-1.5 h-1.5 rounded-full bg-pcb" />
            <span className="text-[#9fb3a8]">
              Tersimpan &amp; tersinkron
            </span>
          </div>
        </div>

        {/* Preview panel — only for silent regime (HTML/CSS) */}
        {isSilent && (
          <div className="border-t min-[1120px]:border-t-0 min-[1120px]:border-l border-line min-w-0 h-[300px] min-[1120px]:h-auto">
            <PreviewPanel
              htmlCode={starterHtml}
              cssCode={code}
              relevantProps={stableRelevantProps}
              onRender={handlePreviewRender}
              onSelectorProbe={handleSelectorProbe}
              onVisualDiff={handleVisualDiff}
              onConsoleError={handleConsoleError}
            />
          </div>
        )}
      </div>
    </div>
  );
}
