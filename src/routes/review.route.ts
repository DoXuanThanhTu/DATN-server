import express from "express";
import { protect } from "../middleware/auth.middleware";
import {
  createReview,
  getUserReviews,
  getMyReviews,
  updateReview,
  getUserReviewStats, // Hàm chúng ta vừa viết ở bước trước
} from "../controllers/reviews.controller";

const router = express.Router();

router.post("/", protect, createReview);
router.get("/me", protect, getMyReviews);
router.get("/user/:userId", getUserReviews);
router.get("/user/:userId/stats", getUserReviewStats);
// Route chỉnh sửa đánh giá cụ thể
router.patch("/:reviewId", protect, updateReview);

export default router;
