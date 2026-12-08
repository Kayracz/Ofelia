import fs from "node:fs";
import path from "node:path";

const exportDir = path.resolve("../server/migration-export");

const readJson = (name) =>
  JSON.parse(fs.readFileSync(path.join(exportDir, name), "utf8"));

const products = readJson("products.json");
const orders = readJson("orders.json");
const rawSettings = readJson("site-settings.json");

const settings = Array.isArray(rawSettings)
  ? rawSettings[0]
  : rawSettings;

function fail(message) {
  throw new Error(message);
}

function sql(value) {
  if (value === null || value === undefined) return "NULL";
  return `'${String(value).replace(/'/g, "''")}'`;
}

function number(value, field) {
  const result = Number(value);
  if (!Number.isFinite(result)) fail(`Número inválido: ${field}`);
  return String(result);
}

function date(value, field) {
  const parsed = new Date(value);
  if (!value || Number.isNaN(parsed.getTime())) {
    fail(`Fecha inválida: ${field}`);
  }

  return sql(parsed.toISOString().replace("T", " ").replace("Z", ""));
}

function json(value, field) {
  if (!Array.isArray(value)) fail(`Se esperaba un array: ${field}`);
  return sql(JSON.stringify(value));
}

function bool(value) {
  return value ? 1 : 0;
}

if (!Array.isArray(products) || !products.length) {
  fail("No hay productos para importar.");
}

if (!Array.isArray(orders)) {
  fail("El archivo de pedidos no contiene un array.");
}

if (!settings) {
  fail("No se encontró la configuración del sitio.");
}

const productIds = new Set();
const productMongoIds = new Set();
const slugs = new Set();

const statements = ["BEGIN TRANSACTION;"];

for (const p of products) {
  const id = Number(p.id);

  if (!Number.isInteger(id) || id <= 0) {
    fail("Producto con ID numérico inválido.");
  }
  if (!p._id || !p.name || !p.slug) {
    fail(`Faltan identificadores o campos obligatorios en producto ${id}.`);
  }
  if (!["panolletas", "flecos", "twillys"].includes(p.category)) {
    fail(`Categoría inválida en producto ${id}.`);
  }
  if (productIds.has(id) || productMongoIds.has(p._id) || slugs.has(p.slug)) {
    fail(`ID o slug duplicado en productos.`);
  }

  productIds.add(id);
  productMongoIds.add(p._id);
  slugs.add(p.slug);

  const variants = p.variants || [];
  if (!Array.isArray(variants)) fail(`Variantes inválidas en producto ${id}.`);

  statements.push(`
INSERT INTO products
(id, mongo_id, name, slug, category, price, is_new, description,
 image_url, images, active, created_at, updated_at)
VALUES (
  ${id},
  ${sql(p._id)},
  ${sql(p.name)},
  ${sql(p.slug)},
  ${sql(p.category)},
  ${number(p.price, `precio producto ${id}`)},
  ${bool(p.isNew)},
  ${sql(p.description || "")},
  ${sql(p.imageUrl || "")},
  ${json(p.images || [], `imágenes producto ${id}`)},
  ${bool(p.active)},
  ${p.createdAt ? date(p.createdAt, `createdAt producto ${id}`) : "CURRENT_TIMESTAMP"},
  ${date(p.updatedAt, `updatedAt producto ${id}`)}
);`);

  for (const v of variants) {
    if (!v.label || Number(v.price) <= 0 || !Number.isFinite(Number(v.price))) {
      fail(`Variante inválida en producto ${id}.`);
    }

    statements.push(`
INSERT INTO product_variants (product_id, label, price)
VALUES (${id}, ${sql(v.label)}, ${number(v.price, "precio variante")});`);
  }
}

const orderIds = new Set();
const orderNumbers = new Set();

for (const o of orders) {
  if (!o._id || !o.orderNumber || !o.customer || !o.delivery) {
    fail("Pedido sin identificador, número, cliente o entrega.");
  }
  if (orderIds.has(o._id) || orderNumbers.has(o.orderNumber)) {
    fail("Hay identificadores o números de pedido duplicados.");
  }
  if (!["envio", "retiro"].includes(o.delivery.method)) {
    fail("Método de entrega inválido.");
  }
  if (!["pendiente", "pagado", "enviado", "cancelado"].includes(o.status)) {
    fail("Estado de pedido inválido.");
  }
  if (!Array.isArray(o.items)) fail("Los artículos del pedido no son válidos.");

  orderIds.add(o._id);
  orderNumbers.add(o.orderNumber);

  statements.push(`
INSERT INTO orders
(id, order_number, customer_name, customer_last_name, customer_email,
 customer_phone, delivery_method, department, city, address, reference,
 total_price, status, created_at, updated_at)
VALUES (
  ${sql(o._id)},
  ${sql(o.orderNumber)},
  ${sql(o.customer.name)},
  ${sql(o.customer.lastName)},
  ${sql(o.customer.email)},
  ${sql(o.customer.phone)},
  ${sql(o.delivery.method)},
  ${sql(o.delivery.department)},
  ${sql(o.delivery.city)},
  ${sql(o.delivery.address || "")},
  ${sql(o.delivery.reference || "")},
  ${number(o.totalPrice, "total del pedido")},
  ${sql(o.status)},
  ${date(o.createdAt, "fecha del pedido")},
  ${date(o.updatedAt, "actualización del pedido")}
);`);

  for (const item of o.items) {
    if (!Number.isInteger(Number(item.productId))) {
      fail("Artículo con productId inválido.");
    }
    if (!Number.isInteger(Number(item.quantity)) || Number(item.quantity) < 1) {
      fail("Cantidad inválida en artículo del pedido.");
    }

    statements.push(`
INSERT INTO order_items
(order_id, product_id, name, price, quantity, image_url, variant_label)
VALUES (
  ${sql(o._id)},
  ${number(item.productId, "productId del artículo")},
  ${sql(item.name)},
  ${number(item.price, "precio del artículo")},
  ${number(item.quantity, "cantidad")},
  ${sql(item.imageUrl || "")},
  ${sql(item.variantLabel || "")}
);`);
  }
}

if (!Array.isArray(settings.stylingImages) || settings.stylingImages.length !== 4) {
  fail("La configuración debe contener exactamente 4 imágenes de styling.");
}

statements.push(`
INSERT INTO site_settings
(key, mongo_id, hero_image, story_image, styling_images, created_at, updated_at)
VALUES (
  ${sql(settings.key || "main")},
  ${sql(settings._id)},
  ${sql(settings.heroImage || "")},
  ${sql(settings.storyImage || "")},
  ${json(settings.stylingImages, "stylingImages")},
  ${date(settings.createdAt, "createdAt configuración")},
  ${date(settings.updatedAt, "updatedAt configuración")}
)
ON CONFLICT(key) DO UPDATE SET
  mongo_id = excluded.mongo_id,
  hero_image = excluded.hero_image,
  story_image = excluded.story_image,
  styling_images = excluded.styling_images,
  created_at = excluded.created_at,
  updated_at = excluded.updated_at;
`);

statements.push("COMMIT;");

const output = path.join(exportDir, "import.sql");
fs.writeFileSync(output, statements.join("\n"), "utf8");

console.log("Validación completada.");
console.log("Productos:", products.length);
console.log("Variantes:", products.reduce((sum, p) => sum + (p.variants?.length || 0), 0));
console.log("Pedidos:", orders.length);
console.log("Artículos de pedidos:", orders.reduce((sum, o) => sum + o.items.length, 0));
console.log("Configuración del sitio: 1");
console.log("Archivo SQL generado:", output);
console.log("No se modificó ninguna base de datos.");
