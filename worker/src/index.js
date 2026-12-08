import { Hono } from "hono";
import { cors } from "hono/cors";
import productsRoutes from "./routes/products.js";
import authRoutes from "./routes/auth.js";
import ordersRoutes from "./routes/orders.js";
import siteImagesRoutes from "./routes/site-images.js";

const app = new Hono();

const allowedOrigins = [
  "http://localhost:5173",
  "https://ofelia-store.onrender.com",
  "https://ofelia-2ur.pages.dev",
  "https://ofeliadesign.store",
  "https://www.ofeliadesign.store",
];

app.use(
  "*",
  cors({
    origin: (origin) => {
      if (!origin || allowedOrigins.includes(origin)) {
        return origin || allowedOrigins[0];
      }

      return null;
    },
    allowMethods: [
      "GET",
      "POST",
      "PUT",
      "PATCH",
      "DELETE",
      "OPTIONS",
    ],
    allowHeaders: ["Content-Type", "Authorization"],
  })
);

app.get("/", (c) => {
  return c.json({
    message: "API de OFELIA funcionando correctamente ✨",
  });
});

app.get("/api/health", (c) => {
  return c.json({
    success: true,
    service: "ofelia-api",
    database: "D1",
  });
});

app.route("/api/products", productsRoutes);
app.route("/api/auth", authRoutes);
app.route("/api/orders", ordersRoutes);
app.route("/api/site-images", siteImagesRoutes);

app.notFound((c) => {
  return c.json({ message: "Ruta no encontrada" }, 404);
});

export default app;
