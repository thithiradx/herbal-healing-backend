import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";

// GET - list products with search & filter (SRS 3.2: FR-9, FR-10, FR-11)
// Supports: /api/products?search=aloe&category=<id>&minPrice=100&maxPrice=1000
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const search = searchParams.get("search");
    const categoryId = searchParams.get("category");
    const minPrice = searchParams.get("minPrice");
    const maxPrice = searchParams.get("maxPrice");
    const includeArchived = searchParams.get("includeArchived") === "true";

    const page = Math.max(1, parseInt(searchParams.get("page") || "1"));
    const limit = Math.min(
      50,
      Math.max(1, parseInt(searchParams.get("limit") || "12"))
    );
    const skip = (page - 1) * limit;

    const where: any = {};

    // Soft delete: hide archived products from normal browsing by default.
    // Admin can pass ?includeArchived=true to see them (e.g. in the admin product list).
    if (!includeArchived) {
      where.isArchived = false;
    }

    // FR-10: search by name or keyword
    if (search) {
      where.OR = [
        { name: { contains: search, mode: "insensitive" } },
        { description: { contains: search, mode: "insensitive" } },
      ];
    }

    // FR-11: filter by category
    if (categoryId) {
      where.categoryId = categoryId;
    }

    // FR-11: filter by price range
    if (minPrice || maxPrice) {
      where.price = {};
      if (minPrice) where.price.gte = parseFloat(minPrice);
      if (maxPrice) where.price.lte = parseFloat(maxPrice);
    }

    const [products, totalCount] = await Promise.all([
      prisma.product.findMany({
        where,
        include: {
          category: true,
          reviews: true,
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.product.count({ where }),
    ]);

    // Calculate average rating for each product (for display - SRS 3.5)
    const productsWithRating = products.map((product) => {
      const avgRating =
        product.reviews.length > 0
          ? product.reviews.reduce((sum, r) => sum + r.rating, 0) /
            product.reviews.length
          : 0;

      const hasDiscount =
        product.discountPrice !== null &&
        product.discountPrice !== undefined &&
        product.discountPrice < product.price;

      return {
        ...product,
        averageRating: Math.round(avgRating * 10) / 10,
        reviewCount: product.reviews.length,
        inStock: product.stock > 0,
        hasDiscount,
        effectivePrice: hasDiscount ? product.discountPrice : product.price,
        // Convenience field: all images (cover + gallery) in one array for the frontend
        allImages: [product.imageUrl, ...product.images].filter(Boolean),
      };
    });

    return NextResponse.json(
      {
        products: productsWithRating,
        pagination: {
          page,
          limit,
          totalCount,
          totalPages: Math.ceil(totalCount / limit),
        },
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Get products error:", error);
    return NextResponse.json(
      { error: "Failed to fetch products." },
      { status: 500 }
    );
  }
}

// POST - create a product (Admin only - SRS 3.6: FR-23)
export async function POST(request: NextRequest) {
  try {
    requireAdmin(request);

    const body = await request.json();
    const {
      name,
      description,
      price,
      discountPrice,
      stock,
      categoryId,
      imageUrl,
      images,
    } = body;

    if (!name || !description || price === undefined || !categoryId) {
      return NextResponse.json(
        { error: "Name, description, price, and category are required." },
        { status: 400 }
      );
    }

    if (price < 0) {
      return NextResponse.json(
        { error: "Price cannot be negative." },
        { status: 400 }
      );
    }

    if (discountPrice !== undefined && discountPrice !== null) {
      if (discountPrice < 0) {
        return NextResponse.json(
          { error: "Discount price cannot be negative." },
          { status: 400 }
        );
      }
      if (discountPrice >= price) {
        return NextResponse.json(
          { error: "Discount price must be lower than the regular price." },
          { status: 400 }
        );
      }
    }

    // images, if provided, must be an array of strings (max 5 gallery images)
    if (images !== undefined && (!Array.isArray(images) || images.length > 5)) {
      return NextResponse.json(
        { error: "Images must be an array of at most 5 URLs." },
        { status: 400 }
      );
    }

    // Verify category exists
    const category = await prisma.category.findUnique({
      where: { id: categoryId },
    });
    if (!category) {
      return NextResponse.json(
        { error: "Selected category does not exist." },
        { status: 400 }
      );
    }

    const product = await prisma.product.create({
      data: {
        name,
        description,
        price: parseFloat(price),
        discountPrice:
          discountPrice !== undefined && discountPrice !== null
            ? parseFloat(discountPrice)
            : null,
        stock: stock ? parseInt(stock) : 0,
        categoryId,
        imageUrl: imageUrl || null,
        images: Array.isArray(images) ? images : [],
      },
      include: { category: true },
    });

    return NextResponse.json({ product }, { status: 201 });
  } catch (error: any) {
    if (error.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Please log in." }, { status: 401 });
    }
    if (error.message === "FORBIDDEN") {
      return NextResponse.json(
        { error: "Admin access required." },
        { status: 403 }
      );
    }
    console.error("Create product error:", error);
    return NextResponse.json(
      { error: "Failed to create product." },
      { status: 500 }
    );
  }
}