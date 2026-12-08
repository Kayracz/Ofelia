import { Hono } from "hono";
import { requireAdmin } from "../middleware/auth.js";

const siteImages = new Hono();

const DEFAULT_IMAGES = {
  heroImage: "",
  storyImage: "",
  stylingImages: ["", "", "", ""],
};

function formatImages(row) {
  if (!row) return DEFAULT_IMAGES;

  let stylingImages = [];

  try {
    stylingImages = JSON.parse(row.styling_images || '["","","",""]');
  } catch {
    stylingImages = ["", "", "", ""];
  }

  return {
    heroImage: row.hero_image || "",
    storyImage: row.story_image || "",
    stylingImages: Array.from(
      { length: 4 },
      (_, index) => stylingImages[index] || ""
    ),
  };
}

function validImageUrl(value) {
  if (value === "") return true;

  if (typeof value !== "string") return false;

  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

// GET: obtener imágenes del sitio
siteImages.get("/", async (c) => {
  const row = await c.env.DB
    .prepare("SELECT * FROM site_settings WHERE key = 'main'")
    .first();

  return c.json(formatImages(row));
});

// PUT: guardar imágenes del sitio
siteImages.put("/", requireAdmin, async (c) => {
  const data = await c.req.json();

  if (
    !data ||
    !validImageUrl(data.heroImage ?? "") ||
    !validImageUrl(data.storyImage ?? "") ||
    !Array.isArray(data.stylingImages) ||
    data.stylingImages.length !== 4 ||
    !data.stylingImages.every(validImageUrl)
  ) {
    return c.json({
      message: "Las URLs de las imágenes deben ser HTTPS y deben existir cuatro imágenes de styling.",
    }, 400);
  }

  const heroImage = data.heroImage || "";
  const storyImage = data.storyImage || "";
  const stylingImages = JSON.stringify(data.stylingImages);

  await c.env.DB
    .prepare(`
      INSERT INTO site_settings (
        key,
        hero_image,
        story_image,
        styling_images,
        updated_at
      )
      VALUES ('main', ?, ?, ?, CURRENT_TIMESTAMP)
      ON CONFLICT(key) DO UPDATE SET
        hero_image = excluded.hero_image,
        story_image = excluded.story_image,
        styling_images = excluded.styling_images,
        updated_at = CURRENT_TIMESTAMP
    `)
    .bind(heroImage, storyImage, stylingImages)
    .run();

  return c.json({
    heroImage,
    storyImage,
    stylingImages: data.stylingImages,
  });
});

export default siteImages;
