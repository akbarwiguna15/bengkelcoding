import { test, expect } from "playwright/test";

/**
 * Membuktikan bahwa normalisasi perbandingan CSS lewat browser
 * menangani semua bentuk penulisan warna, kata kunci, dan satuan.
 *
 * Alur: buat iframe dengan HTML+CSS, pasang expected pada elemen
 * dummy, baca getComputedStyle kedua sisi, bandingkan.
 */
test.describe("CSS computed-value comparison", () => {
  const cases: { label: string; css: string; selector: string; property: string; expected: string; shouldPass: boolean }[] = [
    { label: "#EEEEEE vs rgb(238,238,238)", css: ".box { background-color: #EEEEEE; }", selector: ".box", property: "background-color", expected: "#EEEEEE", shouldPass: true },
    { label: "#EEE vs rgb(238,238,238)", css: ".box { background-color: #EEE; }", selector: ".box", property: "background-color", expected: "#EEE", shouldPass: true },
    { label: "grey vs rgb(128,128,128)", css: ".box { color: grey; }", selector: ".box", property: "color", expected: "grey", shouldPass: true },
    { label: "bold vs 700", css: ".box { font-weight: bold; }", selector: ".box", property: "font-weight", expected: "bold", shouldPass: true },
    { label: "#EEEEEE vs rgb(0,0,0) must fail", css: ".box { background-color: #000000; }", selector: ".box", property: "background-color", expected: "#EEEEEE", shouldPass: false },
  ];

  for (const c of cases) {
    test(c.label, async ({ page }) => {
      const result = await page.evaluate(
        ({ css, selector, property, expected }) => {
          return new Promise<{ actual: string; expectedComputed: string; passed: boolean }>((resolve) => {
            const iframe = document.createElement("iframe");
            iframe.style.cssText = "position:fixed;left:-9999px;width:1024px;height:768px;border:none;";
            iframe.sandbox.add("allow-same-origin");
            document.body.appendChild(iframe);

            iframe.onload = () => {
              const doc = iframe.contentDocument!;
              const el = doc.querySelector(selector);
              if (!el) { resolve({ actual: "not found", expectedComputed: "", passed: false }); return; }

              const computed = iframe.contentWindow!.getComputedStyle(el);
              const actual = computed.getPropertyValue(property).trim();

              const dummy = doc.createElement("div");
              doc.body.appendChild(dummy);
              dummy.style.setProperty(property, expected);
              const expectedComputed = iframe.contentWindow!.getComputedStyle(dummy).getPropertyValue(property).trim();
              dummy.remove();

              document.body.removeChild(iframe);
              resolve({ actual, expectedComputed, passed: actual === expectedComputed });
            };

            iframe.srcdoc = `<!DOCTYPE html><html><head><style>${css}</style></head><body><div class="box">test</div></body></html>`;
          });
        },
        { css: c.css, selector: c.selector, property: c.property, expected: c.expected }
      );

      if (c.shouldPass) {
        expect(result.passed, `actual="${result.actual}" expectedComputed="${result.expectedComputed}"`).toBe(true);
      } else {
        expect(result.passed, `actual="${result.actual}" expectedComputed="${result.expectedComputed}"`).toBe(false);
      }
    });
  }
});
