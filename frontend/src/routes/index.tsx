import { lazy, Suspense } from "react";
import { createBrowserRouter } from "react-router";
import { RoomsLayout } from "@/features/rooms/RoomsLayout";
import { ExplorePage } from "@/features/rooms/ExplorePage";
import { MyRoomsPage } from "@/features/rooms/MyRoomsPage";
import { RoomPreviewPage } from "@/features/rooms/RoomPreviewPage";
import { FocusRoomPage } from "@/features/rooms/FocusRoomPage";
import { DashboardPage } from "@/features/dashboard/DashboardPage";
import { LeaderboardPage } from "@/features/dashboard/LeaderboardPage";
import { StudyHistoryPage } from "@/features/history/StudyHistoryPage";
import { GamesHubPage } from "@/features/games/GamesHubPage";
import { GameLobbyPage } from "@/features/games/GameLobbyPage";
import { GameRoomPage } from "@/features/games/GameRoomPage";
import { CaroRoomPage } from "@/features/games/CaroRoomPage";
import { CharacterWardrobePage } from "@/features/character/CharacterWardrobePage";
import { WishingTreePage } from "@/features/wishes/WishingTreePage";
import { ProfilePage } from "@/features/profile/ProfilePage";
import { ProtectedRoute } from "@/auth/ProtectedRoute";
import { AdminRoute } from "@/auth/AdminRoute";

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
    children: [
      {
        element: <RoomsLayout />,
        children: [
          { path: "/dashboard", element: <DashboardPage /> },
          { path: "/leaderboard", element: <LeaderboardPage /> },
          { path: "/rooms", element: <ExplorePage /> },
          { path: "/rooms/:roomId/preview", element: <RoomPreviewPage /> },
          { path: "/rooms/:roomId", element: <FocusRoomPage /> },
          { path: "/my-rooms", element: <MyRoomsPage /> },
          { path: "/history", element: <StudyHistoryPage /> },
          { path: "/games", element: <GamesHubPage /> },
          { path: "/games/caro/:roomId", element: <CaroRoomPage /> },
          { path: "/games/:gameType", element: <GameLobbyPage /> },
          { path: "/games/:gameType/:roomId", element: <GameRoomPage /> },
          { path: "/character", element: <CharacterWardrobePage /> },
          { path: "/wishing-tree", element: <WishingTreePage /> },
          { path: "/profile", element: <ProfilePage /> },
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
