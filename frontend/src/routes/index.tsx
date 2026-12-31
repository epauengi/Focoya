import { lazy, Suspense } from "react";
import { createBrowserRouter } from "react-router";
import { RoomsLayout } from "@/features/rooms/RoomsLayout";
import { ExplorePage } from "@/features/rooms/ExplorePage";
import { MyRoomsPage } from "@/features/rooms/MyRoomsPage";
import { RoomPreviewPage } from "@/features/rooms/RoomPreviewPage";
import { ProtectedRoute } from "@/auth/ProtectedRoute";
import { AdminRoute } from "@/auth/AdminRoute";

// Keep the room list independent of live controls, charts and game engines.
const FocusRoomPage = lazy(() => import("@/features/rooms/FocusRoomPage").then(m => ({ default: m.FocusRoomPage })));

const AdminLayout = lazy(() => import("@/features/admin/AdminLayout").then((m) => ({ default: m.AdminLayout })));
const AdminOverviewPage = lazy(() => import("@/features/admin/AdminOverviewPage").then((m) => ({ default: m.AdminOverviewPage })));
const AdminUsersPage = lazy(() => import("@/features/admin/AdminUsersPage").then((m) => ({ default: m.AdminUsersPage })));
const AdminRoomsPage = lazy(() => import("@/features/admin/AdminRoomsPage").then((m) => ({ default: m.AdminRoomsPage })));
const AdminWishesPage = lazy(() => import("@/features/admin/AdminWishesPage").then((m) => ({ default: m.AdminWishesPage })));
const AdminShopPage = lazy(() => import("@/features/admin/AdminShopPage").then((m) => ({ default: m.AdminShopPage })));
const AdminGamificationPage = lazy(() => import("@/features/admin/AdminGamificationPage").then((m) => ({ default: m.AdminGamificationPage })));
const AdminGamesPage = lazy(() => import("@/features/admin/AdminGamesPage").then((m) => ({ default: m.AdminGamesPage })));
const AdminMediaPage = lazy(() => import("@/features/admin/AdminMediaPage").then((m) => ({ default: m.AdminMediaPage })));
const AdminAuditLogPage = lazy(() => import("@/features/admin/AdminAuditLogPage").then((m) => ({ default: m.AdminAuditLogPage })));

const withAdminSuspense = (node: React.ReactNode) => (
  <Suspense fallback={<p role="status" style={{ padding: 24 }}>Đang tải trang quản trị...</p>}>
    {node}
  </Suspense>
);

import { RootLayout } from "@/layouts/RootLayout";
import { LandingPage } from "./landing/LandingPage";
import { LoginPage } from "./authentication/LoginPage";
import { RegisterPage } from "./authentication/RegisterPage";
import { ForgotPasswordPage } from "./authentication/ForgotPasswordPage";
import { NotFoundPage } from "./NotFoundPage";

export const router = createBrowserRouter([
  {
    element: <ProtectedRoute />,
    hydrateFallbackElement: <p role="status">Đang tải trang…</p>,
    children: [
      {
        element: <RoomsLayout />,
        children: [
          { path: "/dashboard", lazy: async () => ({ Component: (await import("@/features/dashboard/DashboardPage")).DashboardPage }) },
          { path: "/leaderboard", lazy: async () => ({ Component: (await import("@/features/dashboard/LeaderboardPage")).LeaderboardPage }) },
          { path: "/rooms", element: <ExplorePage /> },
          { path: "/rooms/:roomId/preview", element: <RoomPreviewPage /> },
          {
            path: "/rooms/:roomId",
            element: <Suspense fallback={<p role="status" className="rooms-empty">Đang mở phòng…</p>}><FocusRoomPage /></Suspense>,
          },
          { path: "/my-rooms", element: <MyRoomsPage /> },
          { path: "/history", lazy: async () => ({ Component: (await import("@/features/history/StudyHistoryPage")).StudyHistoryPage }) },
          { path: "/games", lazy: async () => ({ Component: (await import("@/features/games/GamesHubPage")).GamesHubPage }) },
          { path: "/games/caro/:roomId", lazy: async () => ({ Component: (await import("@/features/games/CaroRoomPage")).CaroRoomPage }) },
          { path: "/games/:gameType", lazy: async () => ({ Component: (await import("@/features/games/GameLobbyPage")).GameLobbyPage }) },
          { path: "/games/:gameType/:roomId", lazy: async () => ({ Component: (await import("@/features/games/GameRoomPage")).GameRoomPage }) },
          { path: "/character", lazy: async () => ({ Component: (await import("@/features/character/CharacterWardrobePage")).CharacterWardrobePage }) },
          { path: "/wishing-tree", lazy: async () => ({ Component: (await import("@/features/wishes/WishingTreePage")).WishingTreePage }) },
          { path: "/profile", lazy: async () => ({ Component: (await import("@/features/profile/ProfilePage")).ProfilePage }) },
        ],
      },
      {
        element: <AdminRoute />,
        children: [
          {
            path: "/admin",
            element: withAdminSuspense(<AdminLayout />),
            children: [
              { index: true, element: withAdminSuspense(<AdminOverviewPage />) },
              { path: "users", element: withAdminSuspense(<AdminUsersPage />) },
              { path: "rooms", element: withAdminSuspense(<AdminRoomsPage />) },
              { path: "wishes", element: withAdminSuspense(<AdminWishesPage />) },
              { path: "shop", element: withAdminSuspense(<AdminShopPage />) },
              { path: "gamification", element: withAdminSuspense(<AdminGamificationPage />) },
              { path: "games", element: withAdminSuspense(<AdminGamesPage />) },
              { path: "media", element: withAdminSuspense(<AdminMediaPage />) },
              { path: "audit", element: withAdminSuspense(<AdminAuditLogPage />) },
            ],
          },
        ],
      },
    ],
  },
  {
    path: "/",
    element: <RootLayout />,
    children: [
      {
        index: true,
        element: <LandingPage />,
      },
      {
        path: "/login",
        element: <LoginPage />,
      },
      {
        path: "/register",
        element: <RegisterPage />,
      },
      {
        path: "/forgot-password",
        element: <ForgotPasswordPage />,
      },
    ],
  },

  {
    path: "*",
    element: <NotFoundPage />,
  },
]);
