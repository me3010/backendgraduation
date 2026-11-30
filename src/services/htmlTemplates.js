export const passwordOtpHtml = (otp) => `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <style>
    body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f9f9f9; margin: 0; padding: 20px; }
    .container { max-width: 600px; margin: 0 auto; background-color: #ffffff; padding: 30px; border-radius: 8px; border: 1px solid #eaeaea; }
    .header { color: #333333; font-size: 20px; font-weight: 600; margin-bottom: 15px; border-bottom: 2px solid #f0f0f0; padding-bottom: 10px; }
    .content { color: #555555; font-size: 16px; line-height: 1.5; }
    .otp { font-size: 32px; font-weight: bold; color: #2c3e50; text-align: center; margin: 20px 0; letter-spacing: 5px; }
    .footer { margin-top: 30px; font-size: 12px; color: #999999; text-align: center; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">Password Reset Request</div>
    <div class="content">
      <p>We received a request to reset your password. Enter the following code to proceed:</p>
      <div class="otp">${otp}</div>
      <p>This code will expire shortly. <strong>Do not share this code with anyone.</strong></p>
      <p>If you didn't request a password reset, you can safely ignore this email.</p>
    </div>
    <div class="footer">
      <p>&copy; ${new Date().getFullYear()} NutriWise. All rights reserved.</p>
    </div>
  </div>
</body>
</html>
`;
////////////////////////////////////
export const registerOtpHtml = (otp) => `
  <div style="font-family: Arial, sans-serif; padding: 20px; color: #333;">
    <h2>Welcome to NutriWise! 🎉</h2>
    <p>Thank you for registering. Please use the verification code below to activate your account:</p>
    <div style="background: #f4f4f4; padding: 15px; font-size: 24px; font-weight: bold; text-align: center; letter-spacing: 5px; margin: 20px 0;">
      ${otp}
    </div>
    <p>This code expires in 5 minutes.</p>
    <p>If you didn't request this, please ignore this email.</p>
  </div>
`;
