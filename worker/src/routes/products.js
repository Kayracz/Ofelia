import { Hono } from "hono";
import { requireAdmin } from "../middleware/auth.js";

const products = new Hono();

const VALID_CATEGORIES = ["panolletas", "flecos", "twillys"];

function slugify(value) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function formatProduct(row, variants = []) {
  return {
    _id: row.mongo_id || String(row.id),
    id: row.id,
    name: row.name,
    slug: row.slug,
    category: row.category,
    price: row.price,
    variants,
    isNew: Boolean(row.is_new),
    description: row.description,
    imageUrl: row.image_url || "",
    images: JSON.parse(row.images || "[]"),
    active: Boolean(row.active),
  };
}

async function getVariants(db, productId) {
  const result = await db
    .prepare(
      "SELECT label, price FROM product_variants WHERE product_id = ? ORDER BY id"
    )
    .bind(productId)
    .all();

  return result.results || [];
}

function validateProduct(data) {
  if (!data || typeof data !== "object") {
    return "Datos del producto inválidos.";
  }

  if (!data.name?.trim()) return "El nombre es obligatorio.";

  if (!VALID_CATEGORIES.includes(data.category)) {
    return "La categoría no es válida.";
  }

  if (!Number.isFinite(Number(data.price)) || Number(data.price) < 0) {
    return "El precio no es válido.";
  }

  if (
    data.variants !== undefined &&
    (!Array.isArray(data.variants) ||
      data.variants.some(
        (variant) =>
          !variant.label?.trim() ||
          !Number.isFinite(Number(variant.price)) ||
          Number(variant.price) <= 0
      ))
  ) {
    return "Las variantes no son válidas.";
  }

  if (data.images !== undefined && !Array.isArray(data.images)) {
    return "Las imágenes no son válidas.";
  }

  return null;
}

function productValues(data) {
  return {
    name: data.name.trim(),
    slug: slugify(data.name),
    category: data.category,
    price: Number(data.price),
    isNew: data.isNew ? 1 : 0,
    description: data.description || "",
    imageUrl: data.imageUrl || "",
    images: JSON.stringify(data.images || []),
  };
}

// GET: listar productos activos
products.get("/", async (c) => {
  const result = await c.env.DB
    .prepare(
      "SELECT * FROM products WHERE active = 1 ORDER BY created_at DESC"
    )
    .all();

  const formatted = await Promise.all(
    (result.results || []).map(async (row) => {
      const variants = await getVariants(c.env.DB, row.id);
      return formatProduct(row, variants);
    })
  );

  return c.json(formatted);
});

// GET: obtener producto por slug
products.get("/:slug", async (c) => {
  const row = await c.env.DB
    .prepare("SELECT * FROM products WHERE slug = ? AND active = 1")
    .bind(c.req.param("slug"))
    .first();

  if (!row) {
    return c.json({ message: "Producto no encontrado" }, 404);
  }

  const variants = await getVariants(c.env.DB, row.id);

  return c.json(formatProduct(row, variants));
});

// POST: crear producto
products.post("/", requireAdmin, async (c) => {
  const data = await c.req.json();
  const validationError = validateProduct(data);

  if (validationError) {
    return c.json({ message: validationError }, 400);
  }

  const values = productValues(data);

  try {
    const result = await c.env.DB
      .prepare(`
        INSERT INTO products
          (name, slug, category, price, is_new, description, image_url, images)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        RETURNING *
      `)
      .bind(
        values.name,
        values.slug,
        values.category,
        values.price,
        values.isNew,
        values.description,
        values.imageUrl,
        values.images
      )
      .first();

    if (data.variants?.length) {
      await c.env.DB.batch(
        data.variants.map((variant) =>
          c.env.DB
            .prepare(
              "INSERT INTO product_variants (product_id, label, price) VALUES (?, ?, ?)"
            )
            .bind(result.id, variant.label.trim(), Number(variant.price))
        )
      );
    }

    const variants = await getVariants(c.env.DB, result.id);

    return c.json(formatProduct(result, variants), 201);
  } catch (error) {
    if (String(error.message).includes("UNIQUE")) {
      return c.json({ message: "Ya existe un producto con ese nombre o slug." }, 409);
    }

    console.error("Error creando producto:", error);
    return c.json({ message: "No se pudo crear el producto." }, 500);
  }
});

// PUT: actualizar producto
products.put("/:id", requireAdmin, async (c) => {
  const id = Number(c.req.param("id"));

  if (!Number.isInteger(id) || id <= 0) {
    return c.json({ message: "ID de producto inválido." }, 400);
  }

  const data = await c.req.json();
  const validationError = validateProduct(data);

  if (validationError) {
    return c.json({ message: validationError }, 400);
  }

  const existing = await c.env.DB
    .prepare("SELECT * FROM products WHERE id = ?")
    .bind(id)
    .first();

  if (!existing) {
    return c.json({ message: "Producto no encontrado." }, 404);
  }

  const values = productValues(data);

  try {
    await c.env.DB
      .prepare(`
        UPDATE products SET
          name = ?,
          slug = ?,
          category = ?,
          price = ?,
          is_new = ?,
          description = ?,
          image_url = ?,
          images = ?,
          updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `)
      .bind(
        values.name,
        values.slug,
        values.category,
        values.price,
        values.isNew,
        values.description,
        values.imageUrl,
        values.images,
        id
      )
      .run();

    const statements = [
      c.env.DB
        .prepare("DELETE FROM product_variants WHERE product_id = ?")
        .bind(id),
      ...(data.variants || []).map((variant) =>
        c.env.DB
          .prepare(
            "INSERT INTO product_variants (product_id, label, price) VALUES (?, ?, ?)"
          )
          .bind(id, variant.label.trim(), Number(variant.price))
      ),
    ];

    await c.env.DB.batch(statements);

    const updated = await c.env.DB
      .prepare("SELECT * FROM products WHERE id = ?")
      .bind(id)
      .first();

    const variants = await getVariants(c.env.DB, id);

    return c.json(formatProduct(updated, variants));
  } catch (error) {
    if (String(error.message).includes("UNIQUE")) {
      return c.json({ message: "Ya existe un producto con ese slug." }, 409);
    }

    console.error("Error actualizando producto:", error);
    return c.json({ message: "No se pudo actualizar el producto." }, 500);
  }
});

// DELETE: desactivar producto sin borrar sus datos
products.delete("/:id", requireAdmin, async (c) => {
  const id = Number(c.req.param("id"));

  if (!Number.isInteger(id) || id <= 0) {
    return c.json({ message: "ID de producto inválido." }, 400);
  }

  const result = await c.env.DB
    .prepare(`
      UPDATE products
      SET active = 0, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `)
    .bind(id)
    .run();

  if (!result.meta.changes) {
    return c.json({ message: "Producto no encontrado." }, 404);
  }

  return c.json({ message: "Producto desactivado correctamente." });
});

export default products;
