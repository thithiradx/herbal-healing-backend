import { Resend } from "resend";

const resend = new Resend(process.env.RESEND_API_KEY);

interface OrderConfirmationParams {
  to: string;
  customerName: string;
  orderId: string;
  items: { name: string; quantity: number; price: number }[];
  totalAmount: number;
  deliveryAddress: string;
}

export async function sendOrderConfirmationEmail({
  to,
  customerName,
  orderId,
  items,
  totalAmount,
  deliveryAddress,
}: OrderConfirmationParams) {
  try {
    console.log("📧 Attempting to send email to:", to);

    const itemsHtml = items
      .map(
        (item) =>
          `<tr>
            <td style="padding: 8px; border-bottom: 1px solid #e0e0e0;">${item.name}</td>
            <td style="padding: 8px; border-bottom: 1px solid #e0e0e0; text-align: center;">${item.quantity}</td>
            <td style="padding: 8px; border-bottom: 1px solid #e0e0e0; text-align: right;">Rs. ${item.price.toFixed(2)}</td>
          </tr>`
      )
      .join("");

    const result = await resend.emails.send({
      from: "Herbal Healing <onboarding@resend.dev>", // default Resend test sender
      to,
      subject: `Order Confirmation - #${orderId.slice(-8).toUpperCase()}`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2 style="color: #2E7D32;">Thank you for your order, ${customerName}!</h2>
          <p>Your order has been placed successfully and is now <strong>Pending</strong>.</p>
          <p><strong>Order ID:</strong> ${orderId}</p>
          <table style="width: 100%; border-collapse: collapse; margin: 20px 0;">
            <thead>
              <tr style="background-color: #E8F1E4;">
                <th style="padding: 8px; text-align: left;">Product</th>
                <th style="padding: 8px; text-align: center;">Qty</th>
                <th style="padding: 8px; text-align: right;">Price</th>
              </tr>
            </thead>
            <tbody>
              ${itemsHtml}
            </tbody>
          </table>
          <p style="font-size: 18px; font-weight: bold;">Total: Rs. ${totalAmount.toFixed(2)}</p>
          <p><strong>Delivery Address:</strong> ${deliveryAddress}</p>
          <p><strong>Payment Method:</strong> Cash on Delivery</p>
          <hr style="border: none; border-top: 1px solid #e0e0e0; margin: 20px 0;" />
          <p style="color: #666; font-size: 14px;">We will notify you once your order status changes. Thank you for choosing Herbal Healing!</p>
        </div>
      `,
    });

    console.log("📧 Resend API response:", JSON.stringify(result));
  } catch (error) {
    // Don't throw - email failure shouldn't block order placement
    console.error("❌ Failed to send order confirmation email:", error);
  }
}

export async function sendOrderStatusUpdateEmail({
  to,
  customerName,
  orderId,
  status,
}: {
  to: string;
  customerName: string;
  orderId: string;
  status: string;
}) {
  try {
    const result = await resend.emails.send({
      from: "Herbal Healing <onboarding@resend.dev>",
      to,
      subject: `Order Update - #${orderId.slice(-8).toUpperCase()}`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2 style="color: #2E7D32;">Hi ${customerName},</h2>
          <p>Your order <strong>#${orderId.slice(-8).toUpperCase()}</strong> status has been updated to:</p>
          <p style="font-size: 20px; font-weight: bold; color: #2E7D32;">${status}</p>
          <p style="color: #666; font-size: 14px;">Thank you for choosing Herbal Healing!</p>
        </div>
      `,
    });

    console.log("📧 Resend API response (status update):", JSON.stringify(result));
  } catch (error) {
    console.error("❌ Failed to send order status update email:", error);
  }
}

export async function sendPasswordResetEmail({
  to,
  customerName,
  resetUrl,
}: {
  to: string;
  customerName: string;
  resetUrl: string;
}) {
  try {
    const result = await resend.emails.send({
      from: "Herbal Healing <onboarding@resend.dev>",
      to,
      subject: "Reset Your Password - Herbal Healing",
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2 style="color: #2E7D32;">Hi ${customerName},</h2>
          <p>We received a request to reset your password. Click the button below to choose a new one:</p>
          <p style="margin: 24px 0;">
            <a href="${resetUrl}" style="background-color: #2E7D32; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; display: inline-block;">Reset Password</a>
          </p>
          <p style="color: #666; font-size: 14px;">This link will expire in 1 hour. If you didn't request this, you can safely ignore this email.</p>
          <hr style="border: none; border-top: 1px solid #e0e0e0; margin: 20px 0;" />
          <p style="color: #666; font-size: 14px;">Herbal Healing</p>
        </div>
      `,
    });

    console.log("📧 Resend API response (password reset):", JSON.stringify(result));
  } catch (error) {
    console.error("❌ Failed to send password reset email:", error);
  }
}