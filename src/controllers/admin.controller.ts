import { Request, Response } from "express";
import User from "../models/user.model";
import Post from "../models/post.model";
import Order from "../models/order.model";

export const getDashboardStats = async (_req: Request, res: Response) => {
  try {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const [
      totalUsers,
      totalProducts,
      totalOrders,
      newUsersToday,
      ordersToday,
      activeProducts,
    ] = await Promise.all([
      User.countDocuments(),
      Post.countDocuments(),
      Order.countDocuments(),
      User.countDocuments({ createdAt: { $gte: startOfToday } }),
      Order.countDocuments({ createdAt: { $gte: startOfToday } }),
      Post.countDocuments({ status: "active" }),
    ]);

    res.status(200).json({
      status: "success",
      data: {
        overview: {
          totalUsers,
          totalProducts,
          totalOrders,
        },
        users: {
          newToday: newUsersToday,
        },
        orders: {
          today: ordersToday,
        },
        products: {
          total: totalProducts,
          active: activeProducts,
        },
      },
    });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};
