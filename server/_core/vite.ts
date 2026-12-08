import express, { type Express, type Request, type Response } from "express";
import fs from "fs";
import { type Server } from "http";
import { nanoid } from "nanoid";
import path from "path";
import { createServer as createViteServer } from "vite";
import viteConfig from "../../vite.config";

/**
 * The integrated WebDev preview is HTTP-only, so the Vite browser client must
 * not be injected: it attempts an HMR websocket even when `server.hmr` is
 * disabled by the middleware configuration.
 */
export function stripViteClientScript(html: string): string {
  return html.replace(
    /<script\b[^>]*\bsrc=["']\/@vite\/client["'][^>]*><\/script>\s*/i,
    ""
  );
}

export function registerDisabledViteClientRoutes(app: Express) {
  const noOpClient = (_req: Request, res: Response) => {
    res.type("application/javascript").send(disabledViteClientScript);
  };
  app.get("/@vite/client", noOpClient);
  app.get("/@react-refresh", noOpClient);
}

export const disabledViteClientScript =
  `/* Vite HMR is disabled in the HTTP-only WebDev preview. */
const noop = () => {};
export function createHotContext() {
  return {
    accept: noop,
    dispose: noop,
    prune: noop,
    invalidate: noop,
    decline: noop,
    on: noop,
    off: noop,
    send: noop,
  };
}
export function updateStyle() {}
export function removeStyle() {}
export function injectQuery(url) { return url; }
export const ErrorOverlay = {};
`;

export async function setupVite(app: Express, server: Server) {
  const serverOptions = {
    middlewareMode: true,
    // The WebDev preview exposes HTTP request proxying but does not provide a
    // reliable websocket upgrade path. Disable the Vite client websocket so
    // the browser does not emit repeated HMR connection errors; page refreshes
    // still pick up source changes through the integrated middleware.
    hmr: false,
    allowedHosts: true as const,
  };

  const vite = await createViteServer({
    ...viteConfig,
    configFile: false,
    server: serverOptions,
    appType: "custom",
  });

  registerDisabledViteClientRoutes(app);
  app.use(vite.middlewares);
  app.use("/{*splat}", async (req, res, next) => {
    const url = req.originalUrl;

    try {
      const clientTemplate = path.resolve(
        import.meta.dirname,
        "../..",
        "client",
        "index.html"
      );

      // always reload the index.html file from disk incase it changes
      let template = await fs.promises.readFile(clientTemplate, "utf-8");
      template = template.replace(
        `src="/src/main.tsx"`,
        `src="/src/main.tsx?v=${nanoid()}"`
      );
      const page = stripViteClientScript(await vite.transformIndexHtml(url, template));
      res.status(200).set({ "Content-Type": "text/html" }).end(page);
    } catch (e) {
      vite.ssrFixStacktrace(e as Error);
      next(e);
    }
  });
}

export function serveStatic(app: Express) {
  const distPath =
    process.env.NODE_ENV === "development"
      ? path.resolve(import.meta.dirname, "../..", "dist", "public")
      : path.resolve(import.meta.dirname, "public");
  if (!fs.existsSync(distPath)) {
    console.error(
      `Could not find the build directory: ${distPath}, make sure to build the client first`
    );
  }

  app.use(express.static(distPath));

  // fall through to index.html if the file doesn't exist
  app.use("/{*splat}", (_req, res) => {
    res.sendFile(path.resolve(distPath, "index.html"));
  });
}
