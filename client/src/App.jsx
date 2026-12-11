import { Suspense, lazy } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { useAuth } from './context/AuthContext.jsx'
import Toast from './components/common/Toast.jsx'
import LoadingSpinner from './components/common/LoadingSpinner.jsx'
import { PwaProvider } from './context/PwaContext.jsx'
import { PwaOverlay } from './components/common/PwaOverlay.jsx'

// Eager landing page + route-level code splitting for secondary/admin views
import HomePage from './pages/user/HomePage.jsx'

// Auth pages
const LoginPage = lazy(() => import('./pages/auth/LoginPage.jsx'))
const RegisterPage = lazy(() => import('./pages/auth/RegisterPage.jsx'))
const ForgotPasswordPage = lazy(() => import('./pages/auth/ForgotPasswordPage.jsx'))
const ResetPasswordPage = lazy(() => import('./pages/auth/ResetPasswordPage.jsx'))

// User pages
const BrewGuidePage = lazy(() => import('./pages/user/BrewGuidePage.jsx'))
const ProductDetailPage = lazy(() => import('./pages/user/ProductDetailPage.jsx'))
const CartPage = lazy(() => import('./pages/user/CartPage.jsx'))
const CheckoutPage = lazy(() => import('./pages/user/CheckoutPage.jsx'))
const OrderSuccessPage = lazy(() => import('./pages/user/OrderSuccessPage.jsx'))
const OrdersPage = lazy(() => import('./pages/user/OrdersPage.jsx'))
const AccountPage = lazy(() => import('./pages/user/AccountPage.jsx'))

// Admin pages
const AdminLayout = lazy(() => import('./pages/admin/AdminLayout.jsx'))
const AdminDashboard = lazy(() => import('./pages/admin/AdminDashboard.jsx'))
const AdminProducts = lazy(() => import('./pages/admin/AdminProducts.jsx'))
const AdminOrders = lazy(() => import('./pages/admin/AdminOrders.jsx'))
const AdminCancellations = lazy(() => import('./pages/admin/AdminCancellations.jsx'))
const AdminCoupons = lazy(() => import('./pages/admin/AdminCoupons.jsx'))

// Route guards
import PrivateRoute from './components/common/PrivateRoute.jsx'
import AdminRoute from './components/common/AdminRoute.jsx'

export default function App() {
  return (
    <BrowserRouter>
      <PwaProvider>
        <Toast />
        <PwaOverlay />
        <Suspense fallback={<div className="page-wrapper"><LoadingSpinner /></div>}>
          <Routes>
        {/* Public routes */}
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password/:token" element={<ResetPasswordPage />} />
        <Route path="/brew-craft" element={<BrewGuidePage />} />

        {/* Protected routes: redirect to /login if not authenticated */}
        <Route element={<PrivateRoute />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/products/:id" element={<ProductDetailPage />} />
          <Route path="/cart" element={<CartPage />} />
          <Route path="/checkout" element={<CheckoutPage />} />
          <Route path="/order-success/:orderId" element={<OrderSuccessPage />} />
          <Route path="/orders" element={<OrdersPage />} />
          <Route path="/account" element={<AccountPage />} />
        </Route>

        {/* Admin-protected routes */}
        <Route element={<AdminRoute />}>
          <Route path="/admin" element={<AdminLayout />}>
            <Route index element={<Navigate to="/admin/dashboard" replace />} />
            <Route path="dashboard" element={<AdminDashboard />} />
            <Route path="products" element={<AdminProducts />} />
            <Route path="orders" element={<AdminOrders />} />
            <Route path="cancellations" element={<AdminCancellations />} />
            <Route path="coupons" element={<AdminCoupons />} />
          </Route>
        </Route>

          {/* 404 fallback */}
          <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </PwaProvider>
    </BrowserRouter>
  )
}
