import { z } from 'zod';

const COMMON_PASSWORDS = new Set([
  'password123',
  'password1234',
  '1234567890',
  'qwerty12345',
  'admin123456',
  'letmein1234',
  'welcome1234',
  'dragoauth123',
  '0000000000',
  '1111111111',
]);

export const usernameSchema = z
  .string()
  .trim()
  .min(1, 'Username is required.');

export const emailSchema = z
  .string()
  .trim()
  .email('Enter a valid email address.')
  .max(254, 'Email address is too long.');

export const passwordSchema = z
  .string()
  .min(1, 'Password is required.');

export const loginFormSchema = z.object({
  username: usernameSchema,
  password: passwordSchema,
});

export const registerFormSchema = z
  .object({
    username: usernameSchema,
    email: emailSchema,
    password: passwordSchema,
    confirmPassword: z.string().min(1, 'Confirm your password.'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

export const forgotPasswordFormSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(1, 'Enter your username or email address.')
    .max(254),
});

export const resetPasswordFormSchema = z
  .object({
    token: z.string().trim().min(16, 'Enter a valid reset token.'),
    password: passwordSchema,
    confirmPassword: z.string().min(1, 'Confirm your new password.'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

export const recoveryResetFormSchema = z
  .object({
    username: usernameSchema,
    recoveryCode: z
      .string()
      .trim()
      .min(6, 'Enter one of your 8 recovery codes.')
      .max(64),
    password: passwordSchema,
    confirmPassword: z.string().min(1, 'Confirm your new password.'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

export type LoginFormValues = z.infer<typeof loginFormSchema>;
export type RegisterFormValues = z.infer<typeof registerFormSchema>;
export type ForgotPasswordFormValues = z.infer<typeof forgotPasswordFormSchema>;
export type ResetPasswordFormValues = z.infer<typeof resetPasswordFormSchema>;
export type RecoveryResetFormValues = z.infer<typeof recoveryResetFormSchema>;
