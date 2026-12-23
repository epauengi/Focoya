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
