export const launchRazorpayCheckout = ({
  order,
  user = {},
  description = "Bar Association Membership Payment",
  onVerify,
  onCancel,
  onError,
}) => {
  if (!order) return;

  if (!order.providerOrderId || !order.keyId) {
    onError?.(new Error("Invalid payment order configuration received from server."));
    return;
  }

  if (typeof window === "undefined" || typeof window.Razorpay !== "function") {
    onError?.(
      new Error(
        "Razorpay Checkout failed to load. Please check your internet connection or disable script blockers and try again."
      )
    );
    return;
  }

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
};
