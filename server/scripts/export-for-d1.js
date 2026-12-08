const path = require("path");
const fs = require("fs");
const mongoose = require("mongoose");

require("dotenv").config({
  path: path.join(__dirname, "../.env"),
});

const Product = require("../src/models/Product");
const Order = require("../src/models/Order");
const SiteSettings = require("../src/models/SiteSettings");

const outputDir = path.join(__dirname, "../migration-export");

async function exportData() {
  try {
    if (!process.env.MONGODB_URI) {
      throw new Error("No se encontró MONGODB_URI en server/.env");
    }

    await mongoose.connect(process.env.MONGODB_URI, {
      serverSelectionTimeoutMS: 10000,
    });

    console.log("MongoDB conectado. Leyendo datos...");

    const products = await Product.find().sort({ id: 1 }).lean();
    const orders = await Order.find().sort({ createdAt: 1 }).lean();
    const settings = await SiteSettings.findOne({ key: "main" }).lean();

    const exportedProducts = products.map((product) => ({
      ...product,
      _id: String(product._id),
    }));

    const exportedOrders = orders.map((order) => ({
      ...order,
      _id: String(order._id),
    }));

    const exportedSettings = settings
      ? {
          ...settings,
          _id: String(settings._id),
        }
      : null;

    fs.mkdirSync(outputDir, { recursive: true });

    fs.writeFileSync(
      path.join(outputDir, "products.json"),
      JSON.stringify(exportedProducts, null, 2)
    );

    fs.writeFileSync(
      path.join(outputDir, "orders.json"),
      JSON.stringify(exportedOrders, null, 2)
    );

    fs.writeFileSync(
      path.join(outputDir, "site-settings.json"),
      JSON.stringify(exportedSettings, null, 2)
    );

    fs.writeFileSync(
      path.join(outputDir, ".gitignore"),
      "*\n!.gitignore\n"
    );

    console.log("\nExportación completada:");
    console.log(`Productos: ${exportedProducts.length}`);
    console.log(`Pedidos: ${exportedOrders.length}`);
    console.log(`Configuración de imágenes: ${exportedSettings ? "Sí" : "No"}`);
    console.log("\nArchivos guardados en server/migration-export/");
  } catch (error) {
    console.error("Error durante la exportación:", error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

exportData();
