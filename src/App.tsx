/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AnimatePresence } from 'motion/react';
import { AuthProvider } from '@/src/context/AuthContext';
import { ToastProvider } from '@/src/context/ToastContext';
import { DragoLoader } from '@/src/components/ui/Skeleton';

const DashboardShell = lazy(() => import('@/src/components/layout/DashboardShell').then((module) => ({ default: module.DashboardShell })));
const HomePage = lazy(() => import('@/src/pages/public/HomePage').then((module) => ({ default: module.HomePage })));
const LoginPage = lazy(() => import('@/src/pages/auth/LoginPage').then((module) => ({ default: module.LoginPage })));
const RegisterPage = lazy(() => import('@/src/pages/auth/RegisterPage').then((module) => ({ default: module.RegisterPage })));
const ForgotPasswordPage = lazy(() => import('@/src/pages/auth/ForgotPasswordPage').then((module) => ({ default: module.ForgotPasswordPage })));
const ResetPasswordPage = lazy(() => import('@/src/pages/auth/ResetPasswordPage').then((module) => ({ default: module.ResetPasswordPage })));
const RecoveryCodeResetPage = lazy(() => import('@/src/pages/auth/RecoveryCodeResetPage').then((module) => ({ default: module.RecoveryCodeResetPage })));
const OverviewPage = lazy(() => import('@/src/pages/dashboard/OverviewPage').then((module) => ({ default: module.OverviewPage })));
const ApplicationsPage = lazy(() => import('@/src/pages/dashboard/ApplicationsPage').then((module) => ({ default: module.ApplicationsPage })));
const UsersPage = lazy(() => import('@/src/pages/dashboard/UsersPage').then((module) => ({ default: module.UsersPage })));
const LicensesPage = lazy(() => import('@/src/pages/dashboard/LicensesPage').then((module) => ({ default: module.LicensesPage })));
const SubscriptionsPage = lazy(() => import('@/src/pages/dashboard/SubscriptionsPage').then((module) => ({ default: module.SubscriptionsPage })));
const DevicesPage = lazy(() => import('@/src/pages/dashboard/DevicesPage').then((module) => ({ default: module.DevicesPage })));
const HwidManagementPage = lazy(() => import('@/src/pages/dashboard/HwidManagementPage').then((module) => ({ default: module.HwidManagementPage })));
const ApiLogsPage = lazy(() => import('@/src/pages/dashboard/ApiLogsPage').then((module) => ({ default: module.ApiLogsPage })));
const SecurityCenterPage = lazy(() => import('@/src/pages/dashboard/SecurityCenterPage').then((module) => ({ default: module.SecurityCenterPage })));
const AnnouncementsPage = lazy(() => import('@/src/pages/dashboard/AnnouncementsPage').then((module) => ({ default: module.AnnouncementsPage })));
const AppVariablesPage = lazy(() => import('@/src/pages/dashboard/AppVariablesPage').then((module) => ({ default: module.AppVariablesPage })));
const AdminManagementPage = lazy(() => import('@/src/pages/dashboard/AdminManagementPage').then((module) => ({ default: module.AdminManagementPage })));
const SystemSettingsPage = lazy(() => import('@/src/pages/dashboard/SystemSettingsPage').then((module) => ({ default: module.SystemSettingsPage })));
const AuditLogsPage = lazy(() => import('@/src/pages/dashboard/AuditLogsPage').then((module) => ({ default: module.AuditLogsPage })));
const SdkDocsPage = lazy(() => import('@/src/pages/dashboard/SdkDocsPage').then((module) => ({ default: module.SdkDocsPage })));
const ProfilePage = lazy(() => import('@/src/pages/dashboard/ProfilePage').then((module) => ({ default: module.ProfilePage })));
const SessionsPage = lazy(() => import('@/src/pages/dashboard/SessionsPage').then((module) => ({ default: module.SessionsPage })));

export function AppRoutes() {
  const location = useLocation();

  return (
    <AnimatePresence mode="wait">
      <Routes location={location} key={location.pathname.split('/').slice(0, 3).join('/')}>
        <Route path="/" element={<HomePage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/recovery-reset" element={<RecoveryCodeResetPage />} />

        <Route path="/dashboard" element={<DashboardShell />}>
          <Route index element={<OverviewPage />} />
          <Route path="applications" element={<ApplicationsPage />} />
          <Route path="users" element={<UsersPage />} />
          <Route path="licenses" element={<LicensesPage />} />
          <Route path="subscriptions" element={<SubscriptionsPage />} />
          <Route path="devices" element={<DevicesPage />} />
          <Route path="hwid" element={<HwidManagementPage />} />
          <Route path="api-logs" element={<ApiLogsPage />} />
          <Route path="security" element={<SecurityCenterPage />} />
          <Route path="announcements" element={<AnnouncementsPage />} />
          <Route path="variables" element={<AppVariablesPage />} />
          <Route path="admins" element={<AdminManagementPage />} />
          <Route path="settings" element={<SystemSettingsPage />} />
          <Route path="audit-logs" element={<AuditLogsPage />} />
          <Route path="sdk-docs" element={<SdkDocsPage />} />
          <Route path="profile" element={<ProfilePage />} />
          <Route path="sessions" element={<SessionsPage />} />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AnimatePresence>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <BrowserRouter>
          <Suspense fallback={<DragoLoader />}>
            <AppRoutes />
          </Suspense>
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  );
}
