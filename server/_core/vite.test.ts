import { describe, expect, it } from "vitest";
import { disabledViteClientScript, stripViteClientScript } from "./vite";

describe("stripViteClientScript", () => {
  it("removes the injected Vite client script from integrated preview HTML", () => {
    const html = `<!doctype html><head>
      <script type="module" src="/@vite/client"></script>
      <script type="module" src="/src/main.tsx"></script>
    </head>`;

    const result = stripViteClientScript(html);

    expect(result).not.toContain("/@vite/client");
    expect(result).toContain('src="/src/main.tsx"');
  });

  it("leaves unrelated scripts unchanged", () => {
    const html = '<script type="module" src="/src/main.tsx"></script>';

    expect(stripViteClientScript(html)).toBe(html);
  });

  it("provides a no-op body for cached legacy Vite client requests", () => {
    expect(disabledViteClientScript).not.toContain("WebSocket");
    expect(disabledViteClientScript).toContain("HMR is disabled");
    expect(disabledViteClientScript).toContain("export function createHotContext()");
    expect(disabledViteClientScript).toContain("accept: noop");
    expect(disabledViteClientScript).toContain("prune: noop");
    expect(disabledViteClientScript).toContain('document.createElement("style")');
    expect(disabledViteClientScript).toContain("data-vite-dev-id");
    expect(disabledViteClientScript).toContain("export function removeStyle(id)");
  });
});
