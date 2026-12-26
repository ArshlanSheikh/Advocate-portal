export const launchRazorpayCheckout = ({
  order,
  user = {},
  description = "Bar Association Membership Payment",
  onVerify,
  onCancel,
  onSandboxFallback,
}) => {
  if (!order) return;

  if (order.mode === "razorpay" && typeof window !== "undefined" && window.Razorpay) {
    const rzp = new window.Razorpay({
      key: order.keyId,
      amount: order.amount,
      currency: order.currency || "INR",
      name: "District Bar Association",
      description,
      order_id: order.providerOrderId,
      prefill: {
        name: user.fullName || "",
        email: user.email || "",
        contact: user.mobile || "",
      },
      theme: { color: "#12284B" },
      handler: (response) => {
        onVerify?.({
          providerOrderId: response.razorpay_order_id,
          providerPaymentId: response.razorpay_payment_id,
          providerSignature: response.razorpay_signature,
        });
      },
      modal: {
        ondismiss: () => {
          onCancel?.();
        },
      },
    });
    rzp.open();
    return;
  }

  onSandboxFallback?.(order);
};
