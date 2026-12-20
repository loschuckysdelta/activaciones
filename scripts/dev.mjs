import { createServer } from "node:http";
import { readFile } from "node:fs/promises";

const project = new URL("../", import.meta.url);
const assetTypes = { ".js": "text/javascript", ".css": "text/css", ".html": "text/html" };
const sections = new Set(["index", "panel", "usuarios", "historial", "apis"]);
const port = Number(process.env.PORT || 3000);
const host = process.env.HOST || "127.0.0.1";

function json(res, status, body) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body));
}

createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://localhost");
    if (url.pathname === "/api/health") {
      url.pathname = "/api/users";
      url.searchParams.set("health", "1");
    }
    const route = url.pathname.match(/^\/api\/([a-z_]+)$/);
    if (route) {
      let handler;
      try { ({ default: handler } = await import(new URL(`api/${route[1]}.js`, project))); }
      catch (error) {
        if (error.code === "ERR_MODULE_NOT_FOUND" && error.url === new URL(`api/${route[1]}.js`, project).href) {
          return json(res, 404, { success: false, message: "API no encontrada" });
        }
        throw error;
      }
      req.query = Object.fromEntries(url.searchParams);
      const chunks = [];
      let length = 0;
      for await (const chunk of req) {
        length += chunk.length;
        if (length > 65_536) return json(res, 413, { success: false, message: "Petición demasiado grande" });
        chunks.push(chunk);
      }
      if (chunks.length) {
        try { req.body = JSON.parse(Buffer.concat(chunks).toString()); }
        catch { return json(res, 400, { success: false, message: "JSON inválido" }); }
      }
      res.status = status => ({ json: body => json(res, status, body) });
      return await handler(req, res);
    }
    const section = url.pathname.slice(1).replace(/\.html$/, "") || "index";
    if (section === "productos") {
      res.writeHead(302, { Location: "/" });
      return res.end();
    }
    const file = sections.has(section) ? section + ".html" :
      /^\/assets\/(?:views\/)?[a-z]+\.(?:js|css)$/.test(url.pathname) ? url.pathname.slice(1) : null;
    if (!file) return json(res, 404, { success: false });
    const contents = await readFile(new URL(file, project));
    const type = assetTypes[file.slice(file.lastIndexOf("."))];
    res.writeHead(200, { "Content-Type": type + "; charset=utf-8", "X-Content-Type-Options": "nosniff" });
    res.end(req.method === "HEAD" ? undefined : contents);
  } catch (error) {
    console.error("[dev]", error.name, error.code);
    if (!res.headersSent) json(res, 500, { success: false, message: "Error interno del servidor" });
    else res.end();
  }
}).listen(port, host, () => console.log(`Panel de Bot de Activaciones en http://${host}:${port}`));
