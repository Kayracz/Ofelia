import { Hono } from "hono";
import { requireAdmin } from "../middleware/auth.js";

const orders = new Hono();

const VALID_STATUSES = [
  "pendiente",
  "pagado",
  "enviado",
  "cancelado",
];

function normalizeVariant(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/×/g, "x")
    .replace(/\s+/g, "")
    .replace(/cm/g, "");
}

function formatOrder(row, items) {
  return {
    _id: row.id,
    orderNumber: row.order_number,
    customer: {
      name: row.customer_name,
      lastName: row.customer_last_name,
      email: row.customer_email,
      phone: row.customer_phone,
    },
    delivery: {
      method: row.delivery_method,
      department: row.department,
      city: row.city,
      address: row.address,
      reference: row.reference,
    },
    items,
    totalPrice: row.total_price,
    status: row.status,
    createdAt: row.created_at,
  };
}

async function getOrderItems(db, orderId) {
  const result = await db
    .prepare(`
      SELECT product_id, name, price, quantity, image_url, variant_label
      FROM order_items
      WHERE order_id = ?
      ORDER BY id
    `)
    .bind(orderId)
    .all();

  return (result.results || []).map((item) => ({
    productId: item.product_id,
    name: item.name,
    price: item.price,
    quantity: item.quantity,
    imageUrl: item.image_url,
    variantLabel: item.variant_label,
  }));
}

// POST: registrar un pedido desde el checkout
orders.post("/", async (c) => {
  const data = await c.req.json();

  const requiredFields = [
    "name",
    "lastName",
    "email",
    "phone",
    "department",
    "city",
  ];

  for (const field of requiredFields) {
    if (typeof data[field] !== "string" || !data[field].trim()) {
      return c.json({
        message: `El campo ${field} es obligatorio.`,
      }, 400);
    }
  }

  if (!["envio", "retiro"].includes(data.delivery)) {
    return c.json({
      message: "El método de entrega no es válido.",
    }, 400);
  }

  if (!Array.isArray(data.items) || data.items.length === 0) {
    return c.json({
      message: "El pedido debe contener al menos un producto.",
    }, 400);
  }

  if (data.items.length > 50) {
    return c.json({
      message: "El pedido contiene demasiados productos.",
    }, 400);
  }

  const orderItems = [];
  let totalPrice = 0;

  for (const item of data.items) {
    const productId = Number(item.productId);
    const quantity = Number(item.quantity);

    if (
      !Number.isInteger(productId) ||
      productId <= 0 ||
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      quantity > 100
    ) {
      return c.json({
        message: "Los productos o cantidades del pedido no son válidos.",
      }, 400);
    }

    const product = await c.env.DB
      .prepare("SELECT * FROM products WHERE id = ? AND active = 1")
      .bind(productId)
      .first();

    if (!product) {
      return c.json({
        message: "Uno de los productos ya no está disponible.",
      }, 400);
    }

    const variants = await c.env.DB
      .prepare(`
        SELECT label, price
        FROM product_variants
        WHERE product_id = ?
      `)
      .bind(productId)
      .all();

    let price = product.price;
    let variantLabel = "";

    if (item.variantLabel) {
      const selected = (variants.results || []).find(
        (variant) =>
          normalizeVariant(variant.label) ===
          normalizeVariant(item.variantLabel)
      );

      if (!selected) {
        return c.json({
          message: `Selecciona una medida válida para ${product.name}.`,
        }, 400);
      }

      price = selected.price;
      variantLabel = selected.label;
    }

    const subtotal = price * quantity;
    totalPrice += subtotal;

    orderItems.push({
      productId,
      name: product.name,
      price,
      quantity,
      imageUrl: product.image_url || "",
      variantLabel,
    });
  }

  const orderId = crypto.randomUUID();
  const orderNumber =
    `OF-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;

  const statements = [
    c.env.DB.prepare(`
      INSERT INTO orders (
        id,
        order_number,
        customer_name,
        customer_last_name,
        customer_email,
        customer_phone,
        delivery_method,
        department,
        city,
        address,
        reference,
        total_price,
        status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pendiente')
    `).bind(
      orderId,
      orderNumber,
      data.name.trim(),
      data.lastName.trim(),
      data.email.trim(),
      data.phone.trim(),
      data.delivery,
      data.department.trim(),
      data.city.trim(),
      data.address || "",
      data.reference || "",
      totalPrice
    ),

    ...orderItems.map((item) =>
      c.env.DB.prepare(`
        INSERT INTO order_items (
          order_id,
          product_id,
          name,
          price,
          quantity,
          image_url,
          variant_label
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
      `).bind(
        orderId,
        item.productId,
        item.name,
        item.price,
        item.quantity,
        item.imageUrl,
        item.variantLabel
      )
    ),
  ];

  try {
    await c.env.DB.batch(statements);

    return c.json({
      message: "Pedido registrado correctamente.",
      order: {
        orderNumber,
        totalPrice,
        status: "pendiente",
      },
    }, 201);
  } catch (error) {
    console.error("Error registrando pedido:", error);

    return c.json({
      message: "No se pudo registrar el pedido.",
    }, 500);
  }
});

// GET: listar pedidos para el Admin
orders.get("/", requireAdmin, async (c) => {
  const result = await c.env.DB
    .prepare("SELECT * FROM orders ORDER BY created_at DESC")
    .all();

  const formatted = await Promise.all(
    (result.results || []).map(async (row) => {
      const items = await getOrderItems(c.env.DB, row.id);
      return formatOrder(row, items);
    })
  );

  return c.json(formatted);
});

// PATCH: actualizar estado
orders.patch("/:id/status", requireAdmin, async (c) => {
  const { status } = await c.req.json();

  if (!VALID_STATUSES.includes(status)) {
    return c.json({
      message: "El estado del pedido no es válido.",
    }, 400);
  }

  const result = await c.env.DB
    .prepare(`
      UPDATE orders
      SET status = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `)
    .bind(status, c.req.param("id"))
    .run();

  if (!result.meta.changes) {
    return c.json({
      message: "Pedido no encontrado.",
    }, 404);
  }

  return c.json({
    message: "Estado del pedido actualizado correctamente.",
  });
});

// DELETE: eliminar pedido desde el Admin
orders.delete("/:id", requireAdmin, async (c) => {
  const result = await c.env.DB
    .prepare("DELETE FROM orders WHERE id = ?")
    .bind(c.req.param("id"))
    .run();

  if (!result.meta.changes) {
    return c.json({
      message: "Pedido no encontrado.",
    }, 404);
  }

  return c.json({
    message: "Pedido eliminado correctamente.",
  });
});

export default orders;
