import { Hono } from "hono";
import { homepage } from "./pages/home";

const app = new Hono();

app.get("/api/health", (c) => c.json({ ok: true, service: "prmonster" }));
app.get("/", (c) => c.html(homepage));

export default app;
