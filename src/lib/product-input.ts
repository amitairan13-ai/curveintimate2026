import { z } from "zod";
import { parseVideo, sizeGuideSchema, VIDEO_LINK_HELP } from "./size-guide";

const money = z.number({ message: "Enter a price" }).int().min(100, "Price must be at least ₹1").max(100_000_000);

export const productInputSchema = z
  .object({
    id: z.string().uuid().optional(),
    name: z.string().trim().min(2, "Product name is required").max(160),
    slug: z.string().trim().toLowerCase().max(80).regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Use lowercase letters, numbers and dashes").optional().or(z.literal("")),
    categoryId: z.string().uuid().nullable(),
    description: z.string().trim().max(5000).default(""),
    fabric: z.string().trim().max(500).default(""),
    care: z.string().trim().max(1000).default(""),
    fitNotes: z.string().trim().max(1000).default(""),
    modelInfo: z.string().trim().max(300).default(""),
    sizeGuide: sizeGuideSchema.default(null),
    videoUrl: z.string().trim().max(600).default("").refine((v) => v === "" || parseVideo(v) !== null, VIDEO_LINK_HELP),
    specs: z.array(z.object({ label: z.string().trim().max(60), value: z.string().trim().max(300) })).max(30).default([]),
    price: money,
    mrp: money.nullable(),
    status: z.enum(["draft", "published", "archived"]),
    isFeatured: z.boolean().default(false),
    isNew: z.boolean().default(false),
    tags: z.array(z.string().trim().toLowerCase().min(1).max(40)).max(20).default([]),
    seoTitle: z.string().trim().max(70).default(""),
    seoDescription: z.string().trim().max(170).default(""),
    images: z
      .array(
        z.object({
          url: z.string().min(1).max(600).refine((u) => u.startsWith("/media/") || /^https:\/\//.test(u), "Invalid image URL"),
          alt: z.string().trim().max(200).default(""),
          color: z.string().trim().max(40).nullable().default(null),
          width: z.number().int().positive().nullable().default(null),
          height: z.number().int().positive().nullable().default(null),
        }),
      )
      .max(20, "Maximum 20 photos per product"),
    variants: z
      .array(
        z.object({
          id: z.string().uuid().optional(),
          sku: z.string().trim().toUpperCase().min(1, "SKU required").max(60).regex(/^[A-Z0-9-_]+$/, "SKU: letters, numbers, dashes only"),
          size: z.string().trim().min(1).max(20),
          color: z.string().trim().max(40).default(""),
          colorHex: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/).nullable().default(null),
          stock: z.number().int().min(0, "Stock cannot be negative").max(1_000_000),
          // Stock shown when the editor opened. Lets a save apply only the owner's change, so
          // orders placed meanwhile are never undone.
          stockBase: z.number().int().min(0).max(1_000_000).nullable().default(null),
          isActive: z.boolean().default(true),
        }),
      )
      .max(200),
  })
  .superRefine((p, ctx) => {
    if (p.mrp != null && p.mrp < p.price) ctx.addIssue({ code: "custom", path: ["mrp"], message: "MRP must be equal to or higher than the selling price" });
    const combos = new Set<string>();
    const skus = new Set<string>();
    p.variants.forEach((v, i) => {
      const k = `${v.size.toLowerCase()}|${v.color.toLowerCase()}`;
      if (combos.has(k)) ctx.addIssue({ code: "custom", path: ["variants", i, "size"], message: `Duplicate size/colour: ${v.size} ${v.color}` });
      combos.add(k);
      if (skus.has(v.sku)) ctx.addIssue({ code: "custom", path: ["variants", i, "sku"], message: `Duplicate SKU ${v.sku}` });
      skus.add(v.sku);
    });
    if (p.status === "published") {
      if (p.images.length === 0) ctx.addIssue({ code: "custom", path: ["images"], message: "Add at least one photo before publishing" });
      if (p.variants.filter((v) => v.isActive).length === 0) ctx.addIssue({ code: "custom", path: ["variants"], message: "Add at least one size before publishing" });
      if (!p.categoryId) ctx.addIssue({ code: "custom", path: ["categoryId"], message: "Choose a category before publishing" });
    }
  });

export type ProductInput = z.infer<typeof productInputSchema>;
