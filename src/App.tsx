import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import { TenantProvider } from "./context/TenantContext";
import { Layout } from "./components/Layout";
import { HomePage } from "./pages/HomePage";
import { RoomsPage } from "./pages/RoomsPage";
import { RoomDetailPage } from "./pages/RoomDetailPage";
import { AmenitiesPage } from "./pages/AmenitiesPage";
import { BookingPage } from "./pages/BookingPage";
import { PaymentPage } from "./pages/PaymentPage";
import { MyBookingsPage } from "./pages/MyBookingsPage";
import { ContactPage } from "./pages/ContactPage";
import { LoginPage } from "./pages/LoginPage";
import { RegisterPage } from "./pages/RegisterPage";
import { SpecialOffersPage } from "./pages/SpecialOffersPage";
import { TrackBookingPage } from "./pages/TrackBookingPage";
import { ForgotPasswordPage } from "./pages/ForgotPasswordPage";
import { SaasLandingPage } from "./pages/SaasLandingPage";
import { DiningPage, GalleryPage, PolicyPage } from "./pages/InfoPages";
import { AdminLayout } from "./pages/admin/AdminLayout";
import { AdminDashboardPage } from "./pages/admin/AdminDashboardPage";
import { AdminBookingsPage } from "./pages/admin/AdminBookingsPage";
import { AdminRoomsPage } from "./pages/admin/AdminRoomsPage";
import { AdminUsersPage } from "./pages/admin/AdminUsersPage";
import { AdminSettingsPage } from "./pages/admin/AdminSettingsPage";
import { AdminMessagesPage } from "./pages/admin/AdminMessagesPage";
import { AdminPromosPage } from "./pages/admin/AdminPromosPage";
import { AdminFrontDeskPage } from "./pages/admin/AdminFrontDeskPage";
import { AdminHousekeepingPage } from "./pages/admin/AdminHousekeepingPage";
import { AdminFolioPage } from "./pages/admin/AdminFolioPage";
import { AdminGuestsPage } from "./pages/admin/AdminGuestsPage";
import { AdminRatesPage } from "./pages/admin/AdminRatesPage";
import { AdminAuditLogsPage } from "./pages/admin/AdminAuditLogsPage";
import { AdminTenantsPage } from "./pages/admin/AdminTenantsPage";

export function App() {
  return (
    <TenantProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route element={<Layout />}>
              <Route path="/" element={<HomePage />} />
              <Route path="/rooms" element={<RoomsPage defaultType="all" />} />
              <Route path="/meeting-rooms" element={<RoomsPage defaultType="meeting" />} />
              <Route path="/rooms/:id" element={<RoomDetailPage />} />
              <Route path="/amenities" element={<AmenitiesPage />} />
              <Route path="/special-offers" element={<SpecialOffersPage />} />
              <Route path="/track-booking" element={<TrackBookingPage />} />
              <Route path="/saas" element={<SaasLandingPage />} />
              <Route path="/dining" element={<DiningPage />} />
              <Route path="/gallery" element={<GalleryPage />} />
              <Route
                path="/faq"
                element={
                  <PolicyPage
                    title="Frequently Asked Questions"
                    items={[
                      {
                        heading: "What are the check-in and check-out times?",
                        body: "Standard check-in begins at 15:00 and check-out is until 11:00. Early check-in and late check-out are available upon request.",
                      },
                      {
                        heading: "Can I cancel or modify my reservation?",
                        body: "Reservations may be cancelled free of charge up to 48 hours prior to check-in via My Bookings or by contacting our concierge.",
                      },
                    ]}
                  />
                }
              />
              <Route
                path="/cancellation-policy"
                element={
                  <PolicyPage
                    title="Cancellation Policy"
                    items={[
                      {
                        heading: "Standard Flexible Rate",
                        body: "Free cancellation up to 48 hours before check-in. Cancellations within 48 hours incur a one-night charge.",
                      },
                    ]}
                  />
                }
              />
              <Route
                path="/privacy-policy"
                element={
                  <PolicyPage
                    title="Privacy Policy"
                    items={[
                      {
                        heading: "Data Protection",
                        body: "LuxeStay collects only the information required to process your reservation, payments, and guest preferences securely.",
                      },
                    ]}
                  />
                }
              />
              <Route
                path="/terms-conditions"
                element={
                  <PolicyPage
                    title="Terms & Conditions"
                    items={[
                      {
                        heading: "Guest Responsibilities",
                        body: "Valid government-issued photo ID is required upon check-in. All rooms are strictly non-smoking.",
                      },
                    ]}
                  />
                }
              />
              <Route path="/booking" element={<BookingPage />} />
              <Route path="/payment" element={<PaymentPage />} />
              <Route path="/account/bookings" element={<MyBookingsPage />} />
              <Route path="/contact" element={<ContactPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            </Route>

            <Route path="/admin" element={<AdminLayout />}>
              <Route index element={<AdminDashboardPage />} />
              <Route path="front-desk" element={<AdminFrontDeskPage />} />
              <Route path="bookings" element={<AdminBookingsPage />} />
              <Route path="bookings/:id/folio" element={<AdminFolioPage />} />
              <Route path="housekeeping" element={<AdminHousekeepingPage />} />
              <Route path="rooms" element={<AdminRoomsPage />} />
              <Route path="rates" element={<AdminRatesPage />} />
              <Route path="guests" element={<AdminGuestsPage />} />
              <Route path="promos" element={<AdminPromosPage />} />
              <Route path="messages" element={<AdminMessagesPage />} />
              <Route path="users" element={<AdminUsersPage />} />
              <Route path="audit-logs" element={<AdminAuditLogsPage />} />
              <Route path="settings" element={<AdminSettingsPage />} />
              <Route path="tenants" element={<AdminTenantsPage />} />
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </TenantProvider>
  );
}

export default App;
