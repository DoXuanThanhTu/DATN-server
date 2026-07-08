import { authorize } from "./../middleware/auth.middleware";
// routes/category.route.ts
import { Router } from "express";
import {
  getCategories,
  getAdminCategories,
  createCategory,
  updateCategory,
  updateCategoryStatus,
  deleteCategory,
} from "../controllers/category.controller";
import { protect } from "../middleware/auth.middleware";

const router = Router();

router.get("/", getCategories);

router.get("/admin", protect, authorize("admin"), getAdminCategories);

// Admin - tạo mới danh mục (có thể chỉ định parentId để thêm làm danh mục con)
router.post("/admin", protect, authorize("admin"), createCategory);

// Admin - cập nhật danh mục (tên, icon, order, đổi parentId để chuyển cha/con)
router.put("/admin/:id", protect, authorize("admin"), updateCategory);

// Admin - kích hoạt / ẩn danh mục
router.patch(
  "/admin/:id/status",
  protect,
  authorize("admin"),
  updateCategoryStatus,
);

// Admin - xóa danh mục (chặn nếu còn danh mục con)
router.delete("/admin/:id", protect, authorize("admin"), deleteCategory);

export default router;
