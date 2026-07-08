import { Request, Response } from "express";
import mongoose from "mongoose";
import Category from "../models/category.model";
import slugify from "slugify";

// ------------------------------------------------------------------
// Helpers
// ------------------------------------------------------------------

/**
 * Build a nested tree (unlimited depth) from a flat list using parentId.
 */
const buildTree = (items: any[], parentId: string | null = null): any[] => {
  return items
    .filter((item) =>
      parentId === null
        ? !item.parentId
        : item.parentId?.toString() === parentId,
    )
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    .map((item) => ({
      ...item,
      children: buildTree(items, item._id.toString()),
    }));
};

/**
 * Get the id itself + all descendant ids (BFS) — dùng để chặn việc
 * gán 1 category làm cha của chính nó hoặc của tổ tiên của nó (vòng lặp).
 */
const getSelfAndDescendantIds = (
  items: { _id: any; parentId?: any }[],
  id: string,
): Set<string> => {
  const result = new Set<string>([id]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const item of items) {
      const itemId = item._id.toString();
      const parentId = item.parentId?.toString();
      if (parentId && result.has(parentId) && !result.has(itemId)) {
        result.add(itemId);
        changed = true;
      }
    }
  }
  return result;
};

// ------------------------------------------------------------------
// GET /categories  (public - chỉ trả danh mục đang hoạt động, dạng cây)
// ------------------------------------------------------------------
export const getCategories = async (req: Request, res: Response) => {
  try {
    const categories = await Category.find({ isActive: true })
      .sort({ order: 1 })
      .select("name slug icon parentId order isActive")
      .lean();

    const categoryTree = buildTree(categories, null);

    res.json({ data: categoryTree });
  } catch (error) {
    res.status(500).json({ message: "Lỗi server" });
  }
};

// ------------------------------------------------------------------
// GET /categories/admin  (admin - trả TẤT CẢ (kể cả đã ẩn), dạng phẳng
// kèm tìm kiếm theo tên & lọc theo trạng thái, để FE tự dựng cây)
// ------------------------------------------------------------------
export const getAdminCategories = async (req: Request, res: Response) => {
  try {
    const { keyword, status } = req.query;

    const filter: Record<string, any> = {};

    if (keyword && typeof keyword === "string") {
      filter.name = { $regex: keyword, $options: "i" };
    }

    if (status === "active") filter.isActive = true;
    if (status === "hidden") filter.isActive = false;

    const categories = await Category.find(filter)
      .sort({ order: 1, createdAt: 1 })
      .select("name slug icon parentId order isActive createdAt")
      .lean();

    res.json({ data: categories });
  } catch (error) {
    res.status(500).json({ message: "Lỗi server" });
  }
};

// ------------------------------------------------------------------
// POST /categories  (tạo mới)
// ------------------------------------------------------------------
export const createCategory = async (req: Request, res: Response) => {
  try {
    const { name, icon, parentId, order } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ message: "Tên danh mục là bắt buộc" });
    }

    if (parentId) {
      if (!mongoose.Types.ObjectId.isValid(parentId)) {
        return res.status(400).json({ message: "Danh mục cha không hợp lệ" });
      }
      const parentExists = await Category.exists({ _id: parentId });
      if (!parentExists) {
        return res.status(400).json({ message: "Danh mục cha không tồn tại" });
      }
    }

    const slug = slugify(name, { lower: true });

    const newCategory = await Category.create({
      name,
      slug,
      icon,
      parentId: parentId || null,
      order: order ?? 0,
      isActive: true,
    });

    res.status(201).json({ data: newCategory });
  } catch (error: any) {
    if (error.code === 11000)
      return res.status(400).json({ message: "Danh mục đã tồn tại" });
    res.status(500).json({ message: error.message });
  }
};

// ------------------------------------------------------------------
// PUT /categories/:id  (cập nhật thông tin + có thể đổi danh mục cha)
// ------------------------------------------------------------------
export const updateCategory = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { name, icon, parentId, order } = req.body;

    if (!mongoose.Types.ObjectId.isValid(id as string)) {
      return res.status(400).json({ message: "ID danh mục không hợp lệ" });
    }

    const category = await Category.findById(id);
    if (!category) {
      return res.status(404).json({ message: "Không tìm thấy danh mục" });
    }

    // --- Validate parentId nếu có thay đổi cha (chặn vòng lặp cha-con) ---
    if (parentId !== undefined && parentId !== null && parentId !== "") {
      if (!mongoose.Types.ObjectId.isValid(parentId)) {
        return res.status(400).json({ message: "Danh mục cha không hợp lệ" });
      }

      if (parentId.toString() === id) {
        return res
          .status(400)
          .json({ message: "Danh mục không thể là cha của chính nó" });
      }

      const parentExists = await Category.exists({ _id: parentId });
      if (!parentExists) {
        return res.status(400).json({ message: "Danh mục cha không tồn tại" });
      }

      // Không cho gán làm cha nếu parentId đang nằm trong cây con của category này
      const all = await Category.find().select("_id parentId").lean();
      const forbidden = getSelfAndDescendantIds(all, id as string);
      if (forbidden.has(parentId.toString())) {
        return res.status(400).json({
          message:
            "Không thể chuyển danh mục vào chính danh mục con của nó (gây vòng lặp)",
        });
      }
    }

    if (name && name.trim()) {
      category.name = name.trim();
      category.slug = slugify(name, { lower: true });
    }
    if (icon !== undefined) category.icon = icon;
    if (order !== undefined) category.order = order;
    if (parentId !== undefined) {
      category.parentId = parentId ? parentId : null;
    }

    await category.save();

    res.json({ data: category });
  } catch (error: any) {
    if (error.code === 11000)
      return res.status(400).json({ message: "Danh mục đã tồn tại" });
    res.status(500).json({ message: error.message });
  }
};

// ------------------------------------------------------------------
// PATCH /categories/:id/status  (kích hoạt / ẩn danh mục)
// body: { isActive: boolean }
// ------------------------------------------------------------------
export const updateCategoryStatus = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { isActive } = req.body;

    if (!mongoose.Types.ObjectId.isValid(id as string)) {
      return res.status(400).json({ message: "ID danh mục không hợp lệ" });
    }

    if (typeof isActive !== "boolean") {
      return res
        .status(400)
        .json({ message: "isActive phải là kiểu boolean (true/false)" });
    }

    const category = await Category.findByIdAndUpdate(
      id,
      { isActive },
      { new: true },
    );

    if (!category) {
      return res.status(404).json({ message: "Không tìm thấy danh mục" });
    }

    res.json({ data: category });
  } catch (error) {
    res.status(500).json({ message: "Lỗi server" });
  }
};

// ------------------------------------------------------------------
// DELETE /categories/:id
// Chặn xoá nếu danh mục còn danh mục con (yêu cầu chuyển/xoá con trước)
// ------------------------------------------------------------------
export const deleteCategory = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id as string)) {
      return res.status(400).json({ message: "ID danh mục không hợp lệ" });
    }

    const childCount = await Category.countDocuments({
      parentId: id as string,
    });
    if (childCount > 0) {
      return res.status(400).json({
        message:
          "Không thể xóa danh mục đang có danh mục con. Vui lòng xóa hoặc chuyển các danh mục con trước.",
      });
    }

    const category = await Category.findByIdAndDelete(id);
    if (!category) {
      return res.status(404).json({ message: "Không tìm thấy danh mục" });
    }

    res.json({ message: "Đã xóa danh mục thành công" });
  } catch (error) {
    res.status(500).json({ message: "Lỗi server" });
  }
};
