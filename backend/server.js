import "dotenv/config";
import app from "./app.js";
import connectDB from "./config/db.js";
import { installmentService } from "./modules/membership/index.js";
import { razorpayService } from "./modules/payment/index.js";

const PORT = Number(process.env.PORT) || 5000;
const OVERDUE_SYNC_INTERVAL_MS = 60 * 60 * 1000;

const startMembershipScheduler = () => {
  installmentService.syncAllOverdueStatuses().catch((err) => {
    console.error("Initial membership overdue sync failed:", err.message);
  });
  const timer = setInterval(() => {
    installmentService.syncAllOverdueStatuses().catch((err) => {
      console.error("Scheduled membership overdue sync failed:", err.message);
    });
  }, OVERDUE_SYNC_INTERVAL_MS);
  if (typeof timer.unref === "function") {
    timer.unref();
  }
};

const startServer = async () => {
  try {
    if (process.env.NODE_ENV !== "test") {
      razorpayService.validateRazorpayConfig();
    }
    await connectDB();
    if (process.env.NODE_ENV !== "test") {
      startMembershipScheduler();
    }
    app.listen(PORT, () => {
      console.log(`Bar Association API server listening on port ${PORT}`);
    });
  } catch (err) {
    console.error("Failed to start server:", err.message);
    process.exit(1);
  }
};

startServer();
