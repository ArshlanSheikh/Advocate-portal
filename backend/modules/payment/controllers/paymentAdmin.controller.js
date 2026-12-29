import * as paymentAdminService from "../services/paymentAdmin.service.js";

const handleError = (res, err, next) => {
  if (err?.status) {
    return res.status(err.status).json({
      success: false,
      message: err.message,
      data: null,
      error: err.errorCode || "PAYMENT_ADMIN_ERROR",
    });
  }
  return next(err);
};

export const getOverview = async (req, res, next) => {
  try {
    const data = await paymentAdminService.getPaymentOverview(req.query);
    return res.status(200).json({
      success: true,
      message: "Payment overview retrieved",
      data,
      error: null,
    });
  } catch (err) {
    return handleError(res, err, next);
  }
};

export const getAnalytics = async (req, res, next) => {
  try {
    const data = await paymentAdminService.getPaymentAnalytics(req.query);
    return res.status(200).json({
      success: true,
      message: "Payment analytics retrieved",
      data,
      error: null,
    });
  } catch (err) {
    return handleError(res, err, next);
  }
};

export const listPayments = async (req, res, next) => {
  try {
    const data = await paymentAdminService.getPayments(req.query);
    return res.status(200).json({
      success: true,
      message: "Admin payment ledger retrieved",
      data,
      error: null,
    });
  } catch (err) {
    return handleError(res, err, next);
  }
};

export const getPaymentDetails = async (req, res, next) => {
  try {
    const data = await paymentAdminService.getPaymentDetails(req.params.id);
    return res.status(200).json({
      success: true,
      message: "Payment detail record retrieved",
      data,
      error: null,
    });
  } catch (err) {
    return handleError(res, err, next);
  }
};

export const exportCsv = async (req, res, next) => {
  try {
    const csv = await paymentAdminService.exportPaymentsCsv(req.query);
    const filename = `payments-report-${new Date().toISOString().slice(0, 10)}.csv`;
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    return res.status(200).send(csv);
  } catch (err) {
    return handleError(res, err, next);
  }
};
