/// Email.mo — thin wrapper around caffeineai-email for C-CORE OS notifications.
/// Only call sendEmail() from actor update functions (it performs an async call).
import EmailClient "mo:caffeineai-email/emailClient";

module {

  /// Send a branded HTML email to `toEmail`.
  /// Uses the "notifications" sender username configured on the Caffeine platform.
  /// Failures are silently swallowed so they never block the business operation.
  public func sendEmail<system>(
    toEmail  : Text,
    subject  : Text,
    bodyText : Text,
  ) : async () {
    let htmlBody =
      "<div style=\"font-family:Arial,sans-serif;font-size:14px;color:#1a1a1a;line-height:1.6;max-width:600px;\">" #
      "<div style=\"background:#1e3a5f;padding:20px 30px;border-radius:8px 8px 0 0;\">" #
      "<h2 style=\"color:#ffffff;margin:0;font-size:18px;letter-spacing:0.5px;\">C-CORE OS</h2>" #
      "<p style=\"color:#a8c4e0;margin:4px 0 0;font-size:12px;\">Professional Services Platform</p>" #
      "</div>" #
      "<div style=\"padding:28px 30px;background:#ffffff;border:1px solid #e5e7eb;border-top:none;\">" #
      "<pre style=\"font-family:Arial,sans-serif;white-space:pre-wrap;margin:0;font-size:14px;line-height:1.7;\">" #
      bodyText #
      "</pre>" #
      "</div>" #
      "<div style=\"background:#f8fafc;padding:14px 30px;font-size:11px;color:#94a3b8;border:1px solid #e5e7eb;border-top:none;border-radius:0 0 8px 8px;\">" #
      "This is an automated notification from C-CORE OS by Data Driven Design Group, LLC. Please do not reply." #
      "</div>" #
      "</div>";

    let _ = await EmailClient.sendServiceEmail("notifications", [toEmail], subject, htmlBody);
  };

}
